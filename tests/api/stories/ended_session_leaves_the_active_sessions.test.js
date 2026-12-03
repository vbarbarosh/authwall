const assert = require('assert');
const date_trunc_ms = require('../../../src/helpers/date/date_trunc_ms');
const db = require('../../../db');

// See ended_session_leaves_the_active_sessions.md. The sessions page is
// "Active sessions: manage where you're signed in" and lists what
// /auth/status answers in `sessions`.
describe('Ended session leaves the active sessions | stories', function () {

    async function laptop_and_phone(ctx) {
        await ctx.add_user({username: 'ann', password: 'anns-pass'});
        const laptop = new Map();
        const phone = new Map();
        ctx.client.cookies = laptop;
        await ctx.http_post_json('/auth/sign-in', {username: 'ann', password: 'anns-pass'});
        ctx.client.cookies = phone;
        await ctx.http_post_json('/auth/sign-in', {username: 'ann', password: 'anns-pass'});
        const [laptop_session] = await db('sessions').orderBy('id');
        return {laptop, phone, laptop_session};
    }

    it('Ann\'s laptop session ends after its 30 days, and her phone no longer lists it among her active sessions', async function () {
        const {laptop, phone, laptop_session} = await laptop_and_phone(this);
        await db('sessions').where({id: laptop_session.id}).update({expires_at: date_trunc_ms()});

        this.client.cookies = laptop;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
        this.client.cookies = phone;
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(status.sessions.map(v => v.uid).includes(laptop_session.uid), false);
    });

    it('Ann\'s laptop session runs out its 30 days from the sign-in with its expiry still ahead, and her phone no longer lists it', async function () {
        const {laptop, phone, laptop_session} = await laptop_and_phone(this);
        await db('sessions').where({id: laptop_session.id}).update({created_at: new Date(Date.now() - 31*86400000)});

        this.client.cookies = laptop;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
        this.client.cookies = phone;
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(status.sessions.map(v => v.uid).includes(laptop_session.uid), false);
    });

    it('while the laptop session lasts, the phone lists it', async function () {
        const {phone, laptop_session} = await laptop_and_phone(this);

        this.client.cookies = phone;
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(status.sessions.map(v => v.uid).includes(laptop_session.uid), true);
    });

});
