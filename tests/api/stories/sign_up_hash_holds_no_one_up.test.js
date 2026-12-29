const assert = require('assert');
const bcrypt = require('bcrypt');
const config = require('../../../config');
const db = require('../../../db');

// See sign_up_hash_holds_no_one_up.md.
describe('Sign-up hash holds no one up | stories', function () {

    this.timeout(60000);

    let bcrypt_rounds;

    beforeEach(function () {
        bcrypt_rounds = config.bcrypt_rounds;
    });

    afterEach(function () {
        config.bcrypt_rounds = bcrypt_rounds;
    });

    it('answers Ann\'s page while the passwords of those signing up are hashed [concurrent]', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const ann = this.client.cookies;
        // One for each connection of the pool: one on SQLite, ten on the rest.
        const newcomers = await newcomers_make(this, db.client.pool.max);

        // A hash of most of a second, to be told from a page's milliseconds.
        config.bcrypt_rounds = 14;
        const hash_ms = await measure_ms(() => bcrypt.hash('how long one takes', config.bcrypt_rounds));

        const sign_ups = [];
        for (const {cookies, body} of newcomers) {
            this.client.cookies = cookies;
            sign_ups.push(this.client.post_json_no_redirects('/auth/sign-up', body));
        }
        await new Promise(v => setTimeout(v, hash_ms/4));
        this.client.cookies = ann;
        const page_ms = await measure_ms(() => this.client.get_json('/auth/status'));
        await Promise.all(sign_ups);

        assert.ok(page_ms < hash_ms/2, `Ann's page took ${page_ms} ms beside hashes of ${hash_ms} ms`);
        assert.strictEqual((await db('users')).length, 1 + newcomers.length);
    });

});

// People with the sign-up form open, each in a browser of their own.
async function newcomers_make(ctx, count)
{
    const out = [];
    for (let i = 0; i < count; i++) {
        ctx.client.cookies = new Map();
        const {csrf_token} = await ctx.client.get_json('/auth/status');
        out.push({
            cookies: ctx.client.cookies,
            body: {_csrf: csrf_token, username: `newcomer-${i}`, password: 'pass-12345', password_confirm: 'pass-12345'},
        });
    }
    return out;
}

async function measure_ms(fn)
{
    const time0 = Date.now();
    await fn();
    return Date.now() - time0;
}
