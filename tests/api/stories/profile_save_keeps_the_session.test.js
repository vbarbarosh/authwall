const WebSocket = require('ws');
const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');

const DAY_MS = 24*60*60*1000;
const HOUR_MS = 60*60*1000;

// See profile_save_keeps_the_session.md. Ann signed in 29 days ago and saves
// her name on the profile: her session ends 30 days after sign-in all the
// same (docs/config.md, Session cookie), and the WebSocket her page holds
// open stays open.
describe('Profile save keeps the session | stories', function () {

    it('signs out on day 30 a session whose profile was saved on day 29', async function () {
        await signed_in_days_ago(this, 29);
        await this.http_post_json('/auth/profile', {display_name: 'Ann'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        await time_passes(25*HOUR_MS);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
    });

    it('signs out on day 30 a session only read on day 29', async function () {
        await signed_in_days_ago(this, 29);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        await time_passes(25*HOUR_MS);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
    });

    it('keeps the session and its cookie across a save', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const before = await this.client.get_session();
        await this.http_post_json('/auth/profile', {display_name: 'Ann'});
        const after = await this.client.get_session();
        assert.strictEqual(after.uid, before.uid);
        assert.strictEqual((await this.http_get_json('/auth/status')).display_name, 'Ann');
    });

    describe('with a WebSocket open', function () {

        beforeEach(function () {
            config.websockets.enabled = true;
            config.websockets.recheck_seconds = 0.5;
        });

        it('keeps the page\'s WebSocket open across a save', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-123'});
            await using ws = await open_ws({Cookie: Array.from(this.client.cookies.values()).join('; '), Origin: config.public_url});
            await this.http_post_json('/auth/profile', {display_name: 'Ann'});
            assert.strictEqual(await closes_within(ws, 1500), false);
        });

    });

});

async function signed_in_days_ago(ctx, days)
{
    await ctx.sign_in({username: 'ann', password: 'anns-pass-123'});
    const {uid} = await ctx.client.get_session();
    await db('sessions').where({uid}).update({created_at: new Date(Date.now() - days*DAY_MS), expires_at: new Date(Date.now() + (30 - days)*DAY_MS)});
}

// Every signed-in session made and due that much earlier.
async function time_passes(ms)
{
    for (const row of await db('sessions').whereNotNull('user_id')) {
        const created_at = new Date(new Date(row.created_at).getTime() - ms);
        const expires_at = new Date(new Date(row.expires_at).getTime() - ms);
        await db('sessions').where({id: row.id}).update({created_at, expires_at});
    }
}

// A WebSocket held open through the proxy; `closed` settles when either
// side closes it.
async function open_ws(headers)
{
    const socket = new WebSocket(`${config.public_url.replace(/^http/, 'ws')}/realtime`, {headers});
    const closed = new Promise(v => socket.on('close', v));
    await new Promise(function (resolve, reject) {
        socket.on('message', v => (JSON.parse(v.toString()).type === 'upstream_open') && resolve());
        socket.on('error', reject);
    });
    return {
        socket,
        closed,
        [Symbol.asyncDispose]: async function () {
            socket.terminate();
            await closed;
        },
    };
}

function closes_within(ws, ms)
{
    return Promise.race([ws.closed.then(() => true), new Promise(v => setTimeout(v, ms, false))]);
}
