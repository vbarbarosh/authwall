const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const sessions_anonymous_trim = require('../../../src/helpers/session/sessions_anonymous_trim');

const CAP = 1000*1000;
const DAY_MS = 24*60*60*1000;
const INSERT_BATCH = 400;

// See flood_of_strangers_stops_at_the_cap.md.
describe('Flood of strangers stops at the cap | stories', function () {

    it('keeps the 1,000,000 strangers\' sessions used last, and Ann signs in during the flood', async function () {
        // The cap's worth of rows takes seconds to write
        this.timeout(300000);
        await this.add_user({username: 'ann', password: 'pass-1234-ann'});
        await mallory_rows_insert(CAP);

        const {csrf_token} = await this.http_get_json('/auth/status');

        await mallory_flood(100);
        assert.strictEqual(await sessions_anonymous_count(), CAP + 1 + 2*100);
        assert.strictEqual(Number((await db('sessions').where('ip', 'like', '198.51.100.%').countDistinct({n: 'ip'}).first()).n), 100);

        // A minute passes
        await sessions_anonymous_trim();
        assert.strictEqual(await sessions_anonymous_count(), CAP);

        await this.http_post_json('/auth/sign-in', {_csrf: csrf_token, username: 'ann', password: 'pass-1234-ann'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

});

// The strangers' sessions Mallory left before Ann came, last used in the
// hour before
async function mallory_rows_insert(count)
{
    const now = Date.now();
    for (let i = 0; i < count; i += INSERT_BATCH) {
        const rows = [];
        for (let j = i; j < Math.min(count, i + INSERT_BATCH); ++j) {
            const used_at = new Date(now - 60*60*1000 + Math.floor(j*60*60*1000/count));
            rows.push({uid: `awsess_mallory${j}`, user_id: null, ip: '203.0.113.9', ua: 'mallory', custom: '{}', created_at: used_at, updated_at: used_at, last_seen_at: used_at, expires_at: new Date(used_at.getTime() + DAY_MS)});
        }
        await db('sessions').insert(rows);
    }
}

// From each of `addresses`, a read of /auth/status and a post of the
// sign-in form with no token, no cookie kept
async function mallory_flood(addresses)
{
    for (let i = 0; i < addresses; ++i) {
        const headers = {'x-forwarded-for': `198.51.100.${i}`};
        const status = await fetch(`${config.public_url}/auth/status`, {headers});
        assert.strictEqual(status.status, 200);
        const refused = await fetch(`${config.public_url}/auth/sign-in`, {
            method: 'POST',
            headers: {...headers, 'content-type': 'application/x-www-form-urlencoded'},
            body: 'username=ann&password=guess',
            redirect: 'manual',
        });
        assert.strictEqual(refused.status, 302);
    }
}

async function sessions_anonymous_count()
{
    return Number((await db('sessions').whereNull('user_id').count({n: '*'}).first()).n);
}
