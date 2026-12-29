const assert = require('assert');
const make_config = require('../../../config/make_config');

// See start_refusal_names_only_ways_out_that_start.md.
describe('Start refusal names only ways out that start | stories', function () {

    const allow = {AUTHWALL_ALLOWED_DOMAINS: 'corp.test', AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'false', AUTHWALL_MAILER: 'fake'};
    const confirm = 'Email allow rules (AUTHWALL_ALLOWED_DOMAINS) need confirmed addresses: set AUTHWALL_CONFIRM_EMAIL_REQUIRED=true';
    const confirm_off = 'Email allow rules (AUTHWALL_ALLOWED_DOMAINS) need confirmed addresses, and AUTHWALL_CONFIRM_EMAIL sends no confirmation: set it to link, code or link_and_code with AUTHWALL_CONFIRM_EMAIL_REQUIRED unset or true';
    const strict = 'AUTHWALL_COOKIE_SAMESITE=strict cannot hold a sign-in with Google: the way back from a provider is a navigation its page starts, which carries no SameSite=Strict cookie; set AUTHWALL_COOKIE_SAMESITE=lax';
    const google = {AUTHWALL_GOOGLE_CLIENT_ID: 'gid', AUTHWALL_GOOGLE_CLIENT_SECRET: 'gsecret', AUTHWALL_GOOGLE_REDIRECT_URL: 'https://auth.example.com/auth/google/callback', AUTHWALL_COOKIE_SAMESITE: 'strict'};
    const facebook = {AUTHWALL_FACEBOOK_CLIENT_ID: 'fbid', AUTHWALL_FACEBOOK_CLIENT_SECRET: 'fbsecret', AUTHWALL_FACEBOOK_REDIRECT_URL: 'https://auth.example.com/auth/facebook/callback', ...allow, AUTHWALL_CONFIRM_EMAIL: 'off'};

    // Bob's variables: Facebook, and no mailer yet.
    const no_mailer = {
        AUTHWALL_SECRET: '12345678901234567890123456789012',
        AUTHWALL_PUBLIC_URL: 'https://auth.example.com',
        AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        AUTHWALL_FLOWS: 'facebook',
        AUTHWALL_FACEBOOK_CLIENT_ID: 'fbid',
        AUTHWALL_FACEBOOK_CLIENT_SECRET: 'fbsecret',
        AUTHWALL_FACEBOOK_REDIRECT_URL: 'https://auth.example.com/auth/facebook/callback',
    };
    // The start's refusal of these variables, or null when they load.
    function refusal(vars, env = process.env) {
        try {
            make_config({...env, ...vars});
            return null;
        }
        catch (error) {
            return error.message;
        }
    }

    it('names only the setting when no flow left starts, and the setting starts', function () {
        for (const [vars, message, fix] of [
            [{AUTHWALL_FLOWS: 'email', ...allow}, confirm, {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}],
            [{AUTHWALL_FLOWS: 'username,email', ...allow}, confirm, {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}],
            [{AUTHWALL_FLOWS: 'facebook', ...facebook}, confirm_off, {AUTHWALL_CONFIRM_EMAIL: 'link', AUTHWALL_CONFIRM_EMAIL_REQUIRED: ''}],
            [{AUTHWALL_FLOWS: 'google', ...google}, `${strict} (docs/config.md)`, {AUTHWALL_COOKIE_SAMESITE: 'lax'}],
        ]) {
            assert.strictEqual(refusal(vars), message);
            assert.strictEqual(refusal({...vars, ...fix}), null, JSON.stringify(fix));
        }
    });

    it('names the mailer where there is none, and with it the start gets through', function () {
        for (const [vars, message, way_out] of [
            [{AUTHWALL_ALLOWED_DOMAINS: 'corp.test'}, 'Email allow rules (AUTHWALL_ALLOWED_DOMAINS) need confirmed addresses, and there is no mailer to send a confirmation: configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL and AUTHWALL_CONFIRM_EMAIL_REQUIRED unset', {AUTHWALL_ALLOWED_DOMAINS: 'corp.test'}],
            [{AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}, 'AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and there is no mailer to send it: configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL unset, or turn AUTHWALL_CONFIRM_EMAIL_REQUIRED off', {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}],
            [{AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_CONFIRM_EMAIL: 'off'}, 'AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and there is no mailer to send it: configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL unset, or turn AUTHWALL_CONFIRM_EMAIL_REQUIRED off', {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'}],
            [{AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_ALLOWED_DOMAINS: 'corp.test'}, 'AUTHWALL_CONFIRM_EMAIL_REQUIRED needs a confirmation to send, and there is no mailer to send it: configure a mailer (AUTHWALL_MAILER) with AUTHWALL_CONFIRM_EMAIL unset', {AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true', AUTHWALL_ALLOWED_DOMAINS: 'corp.test'}],
        ]) {
            assert.strictEqual(refusal(vars, no_mailer), message);
            assert.strictEqual(refusal({...way_out, AUTHWALL_MAILER: 'fake'}, no_mailer), null);
        }
    });

    it('names the flows to write, listed or chosen automatically, and they start', function () {
        for (const [vars, message, flows] of [
            [{AUTHWALL_FLOWS: 'username,email,magic_link_and_code', ...allow}, `${confirm}, or disable the email flow with AUTHWALL_FLOWS=username,magic_link_and_code`, 'username,magic_link_and_code'],
            [{AUTHWALL_FLOWS: '', ...allow}, `${confirm}, or disable the email flow with AUTHWALL_FLOWS=username,magic_link_and_code`, 'username,magic_link_and_code'],
            [{AUTHWALL_FLOWS: '', ...facebook}, `${confirm_off}, or disable Facebook with AUTHWALL_FLOWS=username,magic_link_and_code`, 'username,magic_link_and_code'],
            [{AUTHWALL_FLOWS: 'username,google', ...google}, `${strict}, or turn the providers off with AUTHWALL_FLOWS=username (docs/config.md)`, 'username'],
            [{AUTHWALL_FLOWS: '', ...google, AUTHWALL_MAILER: 'fake'}, `${strict}, or turn the providers off with AUTHWALL_FLOWS=username,email,magic_link_and_code (docs/config.md)`, 'username,email,magic_link_and_code'],
        ]) {
            assert.strictEqual(refusal(vars), message);
            assert.strictEqual(refusal({...vars, AUTHWALL_FLOWS: flows}), null, flows);
        }
    });

});
