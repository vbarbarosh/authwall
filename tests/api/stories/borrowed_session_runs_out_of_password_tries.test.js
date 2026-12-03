const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_auth_event_status = require('../../../src/helpers/const/const_auth_event_status');
const db = require('../../../db');

// See borrowed_session_runs_out_of_password_tries.md.
describe('Borrowed session runs out of password tries | stories', function () {

    async function change_password(ctx, current_password) {
        await ctx.http_post_json('/auth/change-password', {current_password, password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        return (await ctx.http_get_json('/auth/status')).error;
    }

    async function change_password_in_profile(ctx, current_password) {
        await ctx.http_post_json('/auth/profile', {current_password, password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        return (await ctx.http_get_json('/auth/status')).error;
    }

    async function confirm(ctx, password) {
        await ctx.http_post_json('/auth/confirm', {password});
        return (await ctx.http_get_json('/auth/status')).error;
    }

    for (const [door, attempt] of [['the password change form', change_password], ['the profile form', change_password_in_profile]]) {
        it(`refuses even Ann's password at ${door} after five wrong ones`, async function () {
            await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'});
            for (const guess of ['123456', 'password', 'ann2026', 'qwerty', 'letmein']) {
                assert.strictEqual(await attempt(this, guess), 'Current password is incorrect');
            }
            assert.strictEqual(await attempt(this, 'anns-pass-123'), 'Too many attempts, please try again later');
            await this.assert_password({username: 'ann', password: 'anns-pass-123'});
        });
    }

    it('keeps one budget across both forms and "confirm it is you"', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'});
        assert.strictEqual(await change_password(this, '123456'), 'Current password is incorrect');
        assert.strictEqual(await change_password_in_profile(this, 'password'), 'Current password is incorrect');
        assert.strictEqual(await confirm(this, 'ann2026'), 'Password is incorrect');
        assert.strictEqual(await change_password(this, 'qwerty'), 'Current password is incorrect');
        assert.strictEqual(await confirm(this, 'letmein'), 'Password is incorrect');

        assert.strictEqual(await confirm(this, 'anns-pass-123'), 'Too many attempts, please try again later');
        assert.strictEqual(await change_password(this, 'anns-pass-123'), 'Too many attempts, please try again later');
    });

    // AW-87: the tries of a burst are counted before any is compared, not
    // each against a budget the others have not spent yet.
    function burst_fields(url, guess) {
        if (url === '/auth/confirm') {
            return {password: guess};
        }
        return {current_password: guess, password: 'mallorys-pass', password_confirm: 'mallorys-pass'};
    }

    for (const [door, url] of [['the password change form', '/auth/change-password'], ['the profile form', '/auth/profile'], ['"confirm it is you"', '/auth/confirm']]) {
        it(`compares no more than five of 40 passwords sent at once to ${door} [concurrent]`, async function () {
            this.timeout(60000);
            // The shipped cost: each compare long enough for the whole burst
            // to arrive while the first ones run.
            config.bcrypt_rounds = 12;
            const {user_id} = await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'});
            const {csrf_token} = await this.http_get_json('/auth/status');

            const guesses = Array.from({length: 40}, (_, i) => `guess-${i}`);
            await Promise.all(guesses.map(v => this.client.post_json_no_redirects(url, {...burst_fields(url, v), _csrf: csrf_token})));

            const [{failures}] = await db('auth_events').where({user_id, event_type: const_auth_event.identity_confirmed, event_status: const_auth_event_status.failure}).count('* AS failures');
            assert.ok(Number(failures) <= 5, `${failures} passwords compared`);
            await this.assert_password({username: 'ann', password: 'anns-pass-123'});
        });
    }

    it('lets Ann change her password once the 15 minutes pass', async function () {
        const {user_id} = await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-123'});
        for (const guess of ['123456', 'password', 'ann2026', 'qwerty', 'letmein']) {
            await change_password(this, guess);
        }
        assert.strictEqual(await change_password(this, 'anns-pass-123'), 'Too many attempts, please try again later');

        await db('auth_events').where({user_id, event_type: const_auth_event.identity_confirmed}).update({created_at: new Date(Date.now() - 16*60*1000)});
        assert.strictEqual(await change_password(this, 'anns-pass-123'), null);
        await this.assert_password({username: 'ann', password: 'mallorys-pass'});
    });

});
