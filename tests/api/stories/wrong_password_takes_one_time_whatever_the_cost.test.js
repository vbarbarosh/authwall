const assert = require('assert');
const bcrypt = require('bcrypt');
const config = require('../../../config');
const db = require('../../../db');
const {mock} = require('node:test');

const ROUNDS_THEN = 4;
const ROUNDS_NOW = 10;
const TRIES = 5;

// See wrong_password_takes_one_time_whatever_the_cost.md.
describe('A wrong password takes one time, whatever the cost of the hash | stories', function () {

    afterEach(function () {
        mock.restoreAll();
    });

    // Ann's account from before the cost was raised, Bob's from after it.
    async function accounts_then_and_now_add(ctx) {
        config.bcrypt_rounds = ROUNDS_THEN;
        await ctx.add_user({email: 'ann@authwall.test', password: 'anns-pass-1'});
        config.bcrypt_rounds = ROUNDS_NOW;
        await ctx.add_user({email: 'bob@authwall.test', password: 'bobs-pass-1'});
    }

    // The sign-in's answer to a wrong password, with the costs of the hashes
    // it compared and how long it took.
    async function sign_in_wrong(ctx, username) {
        const costs = [];
        const original_compare = bcrypt.compare;
        mock.method(bcrypt, 'compare', function (password, hash) {
            costs.push(bcrypt.getRounds(hash));
            return original_compare(password, hash);
        });
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        const time0 = performance.now();
        const res = await ctx.client.post_json_no_redirects('/auth/sign-in', {username, password: 'wrong-pass-1', _csrf: csrf_token});
        const ms = performance.now() - time0;
        mock.restoreAll();
        const {error} = await ctx.http_get_json('/auth/status');
        return {location: res.headers.location, error, costs, ms};
    }

    it('Mallory\'s wrong password for Ann, for Bob and for nobody each costs a compare at today\'s cost', async function () {
        await accounts_then_and_now_add(this);
        assert.strictEqual(bcrypt.getRounds((await db('users').orderBy('id').first()).password_hash), ROUNDS_THEN);

        for (const username of ['ann@authwall.test', 'bob@authwall.test', 'nobody@authwall.test']) {
            const answer = await sign_in_wrong(this, username);
            assert.deepStrictEqual({location: answer.location, error: answer.error}, {location: config.pages.sign_in, error: 'Invalid username or password'}, username);
            assert.ok(answer.costs.includes(ROUNDS_NOW), `${username}: compared at ${JSON.stringify(answer.costs)}`);
        }
    });

    it('Mallory times the answers: Ann\'s takes as long as nobody\'s', async function () {
        this.timeout(30000);
        await accounts_then_and_now_add(this);

        const ms_by_username = {};
        for (const username of ['ann@authwall.test', 'bob@authwall.test', 'nobody@authwall.test']) {
            const times = [];
            for (let i = 0; i < TRIES; i++) {
                times.push((await sign_in_wrong(this, username)).ms);
            }
            ms_by_username[username] = times.sort((a, b) => a - b)[Math.floor(TRIES/2)];
        }
        // A compare at the cost of then is 64 times shorter than one at the
        // cost of now: half the time of nobody's is far beyond the noise.
        const nobody_ms = ms_by_username['nobody@authwall.test'];
        assert.ok(ms_by_username['ann@authwall.test'] > nobody_ms/2, JSON.stringify(ms_by_username));
        assert.ok(ms_by_username['bob@authwall.test'] > nobody_ms/2, JSON.stringify(ms_by_username));
    });

    it('Ann\'s right password still signs her in', async function () {
        await accounts_then_and_now_add(this);
        await this.http_post_json('/auth/sign-in', {username: 'ann@authwall.test', password: 'anns-pass-1'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

});
