const assert = require('assert');
const make_config = require('../../../config/make_config');

// See start_refusal_names_only_ways_out_that_start.md.
describe('Start refusal names only ways out that start | stories', function () {

    const ALLOW = {AUTHWALL_ALLOWED_DOMAINS: 'corp.test', AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'false', AUTHWALL_MAILER: 'fake'};
    const CONFIRM = 'Email allow rules (AUTHWALL_ALLOWED_DOMAINS) need confirmed addresses: set AUTHWALL_CONFIRM_EMAIL_REQUIRED=true';
    const CONFIRM_OFF = 'Email allow rules (AUTHWALL_ALLOWED_DOMAINS) need confirmed addresses, and AUTHWALL_CONFIRM_EMAIL sends no confirmation: set it to link, code or link_and_code with AUTHWALL_CONFIRM_EMAIL_REQUIRED unset or true';
    const STRICT = 'AUTHWALL_COOKIE_SAMESITE=strict cannot hold a sign-in with Google: the way back from a provider is a navigation its page starts, which carries no SameSite=Strict cookie; set AUTHWALL_COOKIE_SAMESITE=lax';
    const GOOGLE = {AUTHWALL_GOOGLE_CLIENT_ID: 'gid', AUTHWALL_GOOGLE_CLIENT_SECRET: 'gsecret', AUTHWALL_GOOGLE_REDIRECT_URL: 'https://auth.example.com/auth/google/callback', AUTHWALL_COOKIE_SAMESITE: 'strict'};
    const FACEBOOK = {AUTHWALL_FACEBOOK_CLIENT_ID: 'fbid', AUTHWALL_FACEBOOK_CLIENT_SECRET: 'fbsecret', AUTHWALL_FACEBOOK_REDIRECT_URL: 'https://auth.example.com/auth/facebook/callback', ...ALLOW, AUTHWALL_CONFIRM_EMAIL: 'off'};

    // The start's refusal of these variables, or null when they load.
    function refusal(vars) {
        try {
            make_config({...process.env, ...vars});
            return null;
        }
        catch (error) {
            return error.message;
        }
    }

    it('names only the setting when no flow left starts, and the setting starts', function () {
        for (const [vars, message, fix] of [
            [{AUTHWALL_FLOWS: 'email', ...ALLOW}, CONFIRM, {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}],
            [{AUTHWALL_FLOWS: 'username,email', ...ALLOW}, CONFIRM, {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}],
            [{AUTHWALL_FLOWS: 'facebook', ...FACEBOOK}, CONFIRM_OFF, {AUTHWALL_CONFIRM_EMAIL: 'link', AUTHWALL_CONFIRM_EMAIL_REQUIRED: ''}],
            [{AUTHWALL_FLOWS: 'google', ...GOOGLE}, `${STRICT} (docs/config.md)`, {AUTHWALL_COOKIE_SAMESITE: 'lax'}],
        ]) {
            assert.strictEqual(refusal(vars), message);
            assert.strictEqual(refusal({...vars, ...fix}), null, JSON.stringify(fix));
        }
    });

    it('names the flows to write, listed or chosen automatically, and they start', function () {
        for (const [vars, message, flows] of [
            [{AUTHWALL_FLOWS: 'username,email,magic_link_and_code', ...ALLOW}, `${CONFIRM}, or disable the email flow with AUTHWALL_FLOWS=username,magic_link_and_code`, 'username,magic_link_and_code'],
            [{AUTHWALL_FLOWS: '', ...ALLOW}, `${CONFIRM}, or disable the email flow with AUTHWALL_FLOWS=username,magic_link_and_code`, 'username,magic_link_and_code'],
            [{AUTHWALL_FLOWS: '', ...FACEBOOK}, `${CONFIRM_OFF}, or disable Facebook with AUTHWALL_FLOWS=username,magic_link_and_code`, 'username,magic_link_and_code'],
            [{AUTHWALL_FLOWS: 'username,google', ...GOOGLE}, `${STRICT}, or turn the providers off with AUTHWALL_FLOWS=username (docs/config.md)`, 'username'],
            [{AUTHWALL_FLOWS: '', ...GOOGLE, AUTHWALL_MAILER: 'fake'}, `${STRICT}, or turn the providers off with AUTHWALL_FLOWS=username,email,magic_link_and_code (docs/config.md)`, 'username,email,magic_link_and_code'],
        ]) {
            assert.strictEqual(refusal(vars), message);
            assert.strictEqual(refusal({...vars, AUTHWALL_FLOWS: flows}), null, flows);
        }
    });

});
