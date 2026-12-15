const assert = require('assert');
const child_process = require('child_process');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const make_config = require('../../../config/make_config');
const mock_facebook = require('../../mock_facebook');
const path = require('path');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const ROOT = path.resolve(__dirname, '../../..');

// See confirmation_off_means_off.md.
describe('Confirmation off means off | stories', function () {

    this.timeout(30000);

    // An operator's variables: a mailer, the email flow.
    const env = {
        AUTHWALL_SECRET: '12345678901234567890123456789012',
        AUTHWALL_PUBLIC_URL: 'https://auth.example.com',
        AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        AUTHWALL_FLOWS: 'email',
        AUTHWALL_MAILER: 'resend',
        AUTHWALL_RESEND_KEY: 're_test_key',
        AUTHWALL_RESEND_FROM: 'auth@example.com',
    };

    // Loads the configuration, as the start does first, with these variables.
    function load_config(vars) {
        return child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
            cwd: ROOT,
            env: {...process.env, AUTHWALL_CONFIRM_EMAIL_REQUIRED: '', ...vars},
            encoding: 'utf8',
        });
    }

    it('the start stops when confirmation is required and off, naming both and the ways out', function () {
        const run = load_config({AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_CONFIRM_EMAIL: 'off'});
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes('AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and AUTHWALL_CONFIRM_EMAIL sends none: set AUTHWALL_CONFIRM_EMAIL to link, code or link_and_code, or turn AUTHWALL_CONFIRM_EMAIL_REQUIRED off'), output);

        for (const mode of ['off', 'disabled']) {
            assert.throws(() => make_config({...env, AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_CONFIRM_EMAIL: mode}), /AUTHWALL_CONFIRM_EMAIL sends none/, mode);
        }
        // A typo stops the start for itself, whatever the requirement.
        assert.throws(() => make_config({...env, AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_CONFIRM_EMAIL: 'links'}), /AUTHWALL_CONFIRM_EMAIL must be one of auto, off, disabled, link, code, link_and_code; got "links"/);
    });

    it('confirmation left unset with off is not required; with a channel it is, as before', function () {
        const off = make_config({...env, AUTHWALL_CONFIRM_EMAIL: 'off'});
        assert.strictEqual(off.confirm_email.enabled, false);
        assert.strictEqual(off.confirm_email.required, false);

        for (const mode of ['link', 'code', 'link_and_code']) {
            const on = make_config({...env, AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_CONFIRM_EMAIL: mode});
            assert.strictEqual(on.confirm_email.required, true, mode);
            assert.strictEqual(on.confirm_email.mode, mode);
        }
        assert.strictEqual(make_config(env).confirm_email.required, true);
    });

    it('an allow list with email sign-up and off stops the start: an allowed address must be confirmed', function () {
        assert.throws(
            () => make_config({...env, AUTHWALL_CONFIRM_EMAIL: 'off', AUTHWALL_ALLOWED_DOMAINS: 'corp.test'}),
            /^Error: Email allow rules \(AUTHWALL_ALLOWED_DOMAINS\) need confirmed addresses, and AUTHWALL_CONFIRM_EMAIL sends no confirmation: set it to link, code or link_and_code with AUTHWALL_CONFIRM_EMAIL_REQUIRED unset or true$/
        );
        assert.throws(
            () => make_config({...env, AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_CONFIRM_EMAIL: 'off', AUTHWALL_ALLOWED_DOMAINS: 'corp.test'}),
            /^Error: AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and AUTHWALL_CONFIRM_EMAIL sends none: set AUTHWALL_CONFIRM_EMAIL to link, code or link_and_code$/
        );
    });

    it('Facebook under an allow list with no mailer stops the start: its addresses wait for a mail nobody sends', function () {
        const facebook = {
            AUTHWALL_SECRET: env.AUTHWALL_SECRET,
            AUTHWALL_PUBLIC_URL: env.AUTHWALL_PUBLIC_URL,
            AUTHWALL_UPSTREAM_URL: env.AUTHWALL_UPSTREAM_URL,
            AUTHWALL_FLOWS: 'facebook',
            AUTHWALL_FACEBOOK_CLIENT_ID: 'id',
            AUTHWALL_FACEBOOK_CLIENT_SECRET: 'secret',
            AUTHWALL_FACEBOOK_REDIRECT_URL: 'https://auth.example.com/auth/facebook/callback',
            AUTHWALL_ALLOWED_DOMAINS: 'corp.test',
        };
        assert.throws(() => make_config(facebook), /there is no mailer to send a confirmation: configure a mailer \(AUTHWALL_MAILER\) with AUTHWALL_CONFIRM_EMAIL and AUTHWALL_CONFIRM_EMAIL_REQUIRED unset$/);
    });

    describe('Bea signs up, confirmation off', function () {

        beforeEach(function () {
            // The settings the start makes of AUTHWALL_CONFIRM_EMAIL=off, nothing else set.
            const {AUTHWALL_CONFIRM_EMAIL_REQUIRED, ...vars} = process.env;
            Object.assign(config.confirm_email, make_config({...vars, AUTHWALL_CONFIRM_EMAIL: 'off'}).confirm_email);
            config.flows.password.min_password_length = 4;
        });

        it('by email: a plain welcome, no link and no code, and she is in at once', async function () {
            await this.http_post_json('/auth/sign-up', {email: 'bea@authwall.test', password: 'pass123', password_confirm: 'pass123'});
            await this.wait_for_emails(1);

            assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.welcome]);
            assert.strictEqual(this.sent_emails[0].placeholders.link, undefined);
            assert.strictEqual(this.sent_emails[0].placeholders.code, undefined);
            assert.strictEqual(await db('email_verify_tokens').count('* AS count').first().then(v => Number(v.count)), 0);
            assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);
        });

        describe('with Facebook, which gives her address unconfirmed', function () {

            beforeEach(function () {
                config.flows.facebook.enabled = true;
                config.flows.facebook.client_id = 'mocha_facebook_client_id';
                config.flows.facebook.client_secret = 'mocha_facebook_client_secret';
                config.flows.facebook.redirect_url = 'mocha_facebook_redirect_url';
                mock_facebook();
            });

            it('a plain welcome, and she is in at once', async function () {
                await this.client.get_json_no_redirects('/auth/facebook');
                const sess = await this.client.get_session();
                await this.http_get_json(urlmod('/auth/facebook/callback', {state: sess.oauth_state, code: 'fake_code'}));
                await this.wait_for_emails(1);

                assert.deepStrictEqual(this.sent_emails.map(v => v.name), [const_email.welcome]);
                assert.strictEqual((await this.client.get_json_no_redirects('/private/page')).status, 200);
            });

        });

        it('an address she adds later is still confirmed, by its link alone: no page shows a code box', async function () {
            await this.sign_in({username: 'bea', password: 'pass123'});
            await this.mark_confirmed({reason: 'email_add', email: 'bea@authwall.test'});

            await this.http_post_json('/auth/email/add', {email: 'bea@authwall.test'});
            await this.wait_for_emails(1);

            const mail = this.sent_emails[0];
            assert.strictEqual(mail.name, const_email.confirm_email_without_code);
            assert.strictEqual(mail.placeholders.code, null);
            assert.strictEqual((await this.http_get_json('/auth/status')).flows.confirm_email, undefined);
            const link = new URL(mail.placeholders.link);
            await this.open_link(link.pathname + link.search);
            const ident = await db('user_identities').where({type: 'email', value_normalized: 'bea@authwall.test'}).first();
            assert.ok(ident.verified_at);
        });

    });

});
