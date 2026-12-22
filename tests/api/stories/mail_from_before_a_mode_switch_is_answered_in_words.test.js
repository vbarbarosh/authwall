const assert = require('assert');
const config = require('../../../config');
const const_auth_event_status = require('../../../src/helpers/const/const_auth_event_status');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// A restart with another mode is the mode changed between two requests: the
// database keeps what was asked before it.
// See mail_from_before_a_mode_switch_is_answered_in_words.md.
describe('Mail from before a mode switch is answered in words | stories', function () {

    const MINUTE = 60*1000;

    // Moves the mails of the table back in time, past the wait for another.
    async function age_mails(table) {
        await db(table).update({created_at: new Date(Date.now() - 2*MINUTE)});
    }

    async function count_failures() {
        const events = await db('auth_events').where({event_status: const_auth_event_status.failure});
        return events.length;
    }

    async function read_error(ctx) {
        return (await ctx.http_get_json('/auth/status')).error;
    }

    describe('a sign-in', function () {

        async function ask(ctx) {
            await ctx.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        }

        async function type_code(ctx, code) {
            await ctx.http_post_json('/auth/magic-link/confirm', {email: 'ann@authwall.test', code});
            return read_error(ctx);
        }

        beforeEach(function () {
            config.flows.magic_link.mode = 'link';
        });

        for (const mode of ['code', 'link_and_code']) {
            it(`a code typed for a link's request reads as any wrong one after a switch to ${mode}`, async function () {
                await this.add_user({email: 'ann@authwall.test'});
                await ask(this);

                config.flows.magic_link.mode = mode;
                assert.strictEqual(await type_code(this, '123456'), 'Invalid or expired code');
                assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
            });
        }

        it('asked again within the minute nothing is sent, after it a code that signs in, however many were typed before', async function () {
            await this.add_user({email: 'ann@authwall.test'});
            await ask(this);

            config.flows.magic_link.mode = 'code';
            for (let i = 0; i < 10; ++i) {
                assert.strictEqual(await type_code(this, '123456'), 'Invalid or expired code');
            }
            assert.strictEqual(await count_failures(), 0);
            await ask(this);
            assert.strictEqual(this.sent_emails.length, 1);

            await age_mails('magic_links');
            await ask(this);
            assert.strictEqual(this.sent_emails.length, 2);
            assert.strictEqual(await type_code(this, this.sent_emails[1].placeholders.code), null);
            assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        });

        it('a code mailed before a switch to link is refused in words, and a link asked for after it signs in', async function () {
            config.flows.magic_link.mode = 'code';
            await this.add_user({email: 'ann@authwall.test'});
            await ask(this);

            config.flows.magic_link.mode = 'link';
            assert.strictEqual(await type_code(this, this.sent_emails[0].placeholders.code), 'Sign-in by code is disabled');
            await age_mails('magic_links');
            await ask(this);
            await this.open_link(urlmod(config.pages.magic_link_confirm, {token: this.sent_emails[1].placeholders.token}));
            assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        });

        describe('with rate limiting on', function () {

            // The per-IP counter is built with the app, which reads the setting.
            beforeEach(function () {
                config.rate_limiting.enabled = true;
            });

            it('each code typed counts as a wrong one of the IP address', async function () {
                await ask(this);

                config.flows.magic_link.mode = 'code';
                for (let i = 0; i < 20; ++i) {
                    assert.strictEqual(await type_code(this, '123456'), 'Invalid or expired code');
                }
                assert.strictEqual(await type_code(this, '123456'), 'Too many attempts, please try again later');
            });

        });

    });

    describe('a confirmation of an address', function () {

        async function type_code(ctx, code) {
            await ctx.http_post_json('/auth/email-verify/confirm', {code});
            return read_error(ctx);
        }

        async function is_confirmed(ctx) {
            const status = await ctx.http_get_json('/auth/status');
            return Boolean(status.providers.find(v => v.type === 'email').verified_at);
        }

        for (const mode of ['code', 'link_and_code']) {
            it(`a code typed for a link's mail reads as any wrong one after a switch to ${mode}, and a new mail's code confirms`, async function () {
                config.confirm_email.mode = 'link';
                await this.sign_in({email: 'ben@authwall.test', password: 'bens-pass-123', verified: false});
                await this.http_post_json('/auth/email-verify/request');

                config.confirm_email.mode = mode;
                assert.strictEqual(await type_code(this, '123456'), 'Invalid or expired verification code');
                assert.strictEqual(await count_failures(), 0);
                await this.http_post_json('/auth/email-verify/request');
                assert.strictEqual(await read_error(this), 'Verification email already sent, please wait');

                await age_mails('email_verify_tokens');
                await this.http_post_json('/auth/email-verify/request');
                assert.strictEqual(await type_code(this, this.sent_emails[1].placeholders.code), null);
                assert.strictEqual(await is_confirmed(this), true);
            });
        }

        it('a code mailed before a switch to link is refused in words, and a link asked for after it confirms', async function () {
            config.confirm_email.mode = 'code';
            await this.sign_in({email: 'ben@authwall.test', password: 'bens-pass-123', verified: false});
            await this.http_post_json('/auth/email-verify/request');

            config.confirm_email.mode = 'link';
            assert.strictEqual(await type_code(this, this.sent_emails[0].placeholders.code), 'Email verification code is disabled');
            await age_mails('email_verify_tokens');
            await this.http_post_json('/auth/email-verify/request');
            const {link} = this.sent_emails[1].placeholders;
            await this.open_link(urlmod(config.pages.email_verify_confirm, {token: new URL(link).searchParams.get('token')}));
            assert.strictEqual(await is_confirmed(this), true);
        });

    });

});
