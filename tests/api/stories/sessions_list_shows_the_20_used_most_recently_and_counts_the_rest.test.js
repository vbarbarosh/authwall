const assert = require('assert');
const db = require('../../../db');
const random_base62 = require('../../../src/helpers/random/random_base62');

// See sessions_list_shows_the_20_used_most_recently_and_counts_the_rest.md.
// The sessions page lists what /auth/status answers in `sessions` and says
// `sessions_unlisted_count` (spa.html, the sessions view).
describe('Sessions list shows the 20 used most recently and counts the rest | stories', function () {

    it('lists Tom\'s laptop and the 20 sessions used most recently of 2,000, newest first, and counts the 1,980 more', async function () {
        const {user_id} = await this.sign_in({username: 'qa', password: 'qa-pass-123'});
        await other_sessions_add(user_id, 2000);

        const status = await this.http_get_json('/auth/status');
        const others = status.sessions.filter(v => v.uid !== status.current_session_uid);
        const expected = await db('sessions').where({user_id}).whereNot({uid: status.current_session_uid})
            .orderBy('last_seen_at', 'desc').orderBy('id', 'desc').limit(20);

        assert.strictEqual(status.sessions.length, 21);
        assert.ok(status.sessions.some(v => v.uid === status.current_session_uid));
        assert.deepStrictEqual(others.map(v => v.uid), expected.map(v => v.uid));
        assert.strictEqual(status.sessions_unlisted_count, 1980);
    });

    it('lists the laptop even when 20 others were used after it', async function () {
        const {user_id} = await this.sign_in({username: 'qa', password: 'qa-pass-123'});
        await db('sessions').where({user_id}).update({last_seen_at: new Date(Date.now() - 2*86400000)});
        await other_sessions_add(user_id, 25);

        const status = await this.http_get_json('/auth/status');

        assert.ok(status.sessions.some(v => v.uid === status.current_session_uid));
        assert.strictEqual(status.sessions.length, 21);
        assert.strictEqual(status.sessions_unlisted_count, 5);
    });

    it('lists all of 20 other sessions with no count, and counts the 21st', async function () {
        const {user_id} = await this.sign_in({username: 'qa', password: 'qa-pass-123'});
        await other_sessions_add(user_id, 20);
        const twenty = await this.http_get_json('/auth/status');
        await other_sessions_add(user_id, 1);
        const twenty_one = await this.http_get_json('/auth/status');

        assert.deepStrictEqual([twenty.sessions.length, twenty.sessions_unlisted_count], [21, 0]);
        assert.deepStrictEqual([twenty_one.sessions.length, twenty_one.sessions_unlisted_count], [21, 1]);
    });

    it('signs out the unlisted sessions too on Revoke all other sessions', async function () {
        const {user_id} = await this.sign_in({username: 'qa', password: 'qa-pass-123'});
        await other_sessions_add(user_id, 30);
        const {csrf_token} = await this.http_get_json('/auth/status');

        await this.http_post_json('/auth/sessions/revoke-all', {_csrf: csrf_token});
        const status = await this.http_get_json('/auth/status');

        assert.deepStrictEqual(status.sessions.map(v => v.uid), [status.current_session_uid]);
        assert.strictEqual(status.sessions_unlisted_count, 0);
        assert.strictEqual(await db('sessions').where({user_id}).count({n: '*'}).first().then(v => Number(v.n)), 1);
    });

});

// More sessions of the same account, as fresh browsers signing in leave
// them, last used within the last day, 40s apart (whole seconds, as MySQL
// keeps them) and out of the order they were made in.
async function other_sessions_add(user_id, count)
{
    const {id, ...own} = await db('sessions').where({user_id}).orderBy('id').first();
    const day_ago = Date.now() - 86400000;
    const rows = [];
    for (let i = 0; i < count; ++i) {
        const last_seen_at = new Date(day_ago + ((i*7919) % count)*40000);
        rows.push({...own, uid: `awsess_${random_base62(24).toLowerCase()}`, last_seen_at, ip: `10.1.${i % 250}.${i % 7}`});
    }
    await db.batchInsert('sessions', rows, 50);
}
