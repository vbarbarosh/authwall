const activity_summary_args_parse = require('../../../src/helpers/render/activity_summary_args_parse');
const activity_summary_events_load = require('../../../src/helpers/render/activity_summary_events_load');
const assert = require('assert');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_auth_event_status = require('../../../src/helpers/const/const_auth_event_status');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');

// Called directly, not through HTTP: only bin/activity-summary uses it.
describe('Activity summary of many people | auth_events', function () {

    it('names a person by the primary address, else the oldest, among 66,000 who signed in', async function () {
        this.timeout(60000);
        const now = new Date();
        await people_sign_in(now);
        const user_ids = await db('users').orderBy('id').pluck('id');
        const ann_id = user_ids.at(0);
        const ben_id = user_ids.at(-1);
        await email_insert(ann_id, 'ann@old.test', null);
        await email_insert(ann_id, 'ann@new.test', now);
        await email_insert(ben_id, 'ben@old.test', null);
        await email_insert(ben_id, 'ben@new.test', null);

        const options = activity_summary_args_parse(['day'], new Date(now.getTime() + 1000));
        const events = await activity_summary_events_load(options);
        assert.strictEqual(new Set(events.map(v => v.user_id)).size, 66306);
        const email_by_user_id = Object.fromEntries(events.filter(v => v.user_email).map(v => [v.user_id, v.user_email]));
        assert.deepStrictEqual(email_by_user_id, {[ann_id]: 'ann@new.test', [ben_id]: 'ben@old.test'});
    });

});

// A query binds 32,766 values at most on SQLite, 65,535 on PostgreSQL: more
// people than either. The database makes them itself, from 257 one more for
// each pair, sooner than 132,000 rows are sent to it.
async function people_sign_in(now)
{
    await db('users').insert(Array.from({length: 257}, (_, i) => ({uid: `u${i}`, slug: `u${i}`, created_at: now, updated_at: now})));
    await db.raw(`
        INSERT INTO users
            (uid, slug, created_at, updated_at)
        SELECT
            CAST(a.id*1000 + b.id AS CHAR(16)), CAST(a.id*1000 + b.id AS CHAR(16)), a.created_at, a.updated_at
        FROM
            users a
        CROSS JOIN
            users b
    `);
    const events_sql = `
        INSERT INTO auth_events
            (uid, user_id, event_type, event_status, created_at)
        SELECT
            uid, id, ?, ?, created_at
        FROM
            users
    `;
    await db.raw(events_sql, [const_auth_event.sign_in, const_auth_event_status.success]);
}

async function email_insert(user_id, email, primary_at)
{
    const now = new Date();
    await db('user_identities').insert({uid: `i-${email}`, user_id, type: const_user_identity.email, value: email, value_normalized: email, created_at: now, updated_at: now, verified_at: now, primary_at});
}
