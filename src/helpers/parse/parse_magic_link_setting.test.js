const assert = require('assert');
const parse_magic_link_setting = require('./parse_magic_link_setting');

describe('parse_magic_link_setting', function () {

    it('uses link_and_code automatically when mailer is configured', function () {
        assert.deepStrictEqual(parse_magic_link_setting('auto', {mailer_enabled: true}), {
            enabled: true,
            mode: 'link_and_code',
        });
    });

    it('disables magic links automatically when mailer is not configured', function () {
        assert.deepStrictEqual(parse_magic_link_setting('auto', {mailer_enabled: false}), {
            enabled: false,
            mode: 'link_and_code',
        });
    });

    it('supports explicit modes when mailer is configured', function () {
        for (const mode of ['link', 'code', 'link_and_code']) {
            assert.deepStrictEqual(parse_magic_link_setting(mode, {mailer_enabled: true}), {
                enabled: true,
                mode,
            });
        }
    });

    it('rejects explicit modes when mailer is not configured', function () {
        for (const mode of ['link', 'code', 'link_and_code']) {
            assert.throws(
                () => parse_magic_link_setting(mode, {mailer_enabled: false}),
                new RegExp(`AUTHWALL_MAGIC_LINK=${mode} requires a configured mailer`)
            );
        }
    });

    it('supports explicit disabled values', function () {
        for (const value of ['off', 'disabled']) {
            assert.deepStrictEqual(parse_magic_link_setting(value, {mailer_enabled: true}), {
                enabled: false,
                mode: 'link_and_code',
            });
        }
    });

    // AW-38: an unknown value started with the flow off and a warning.
    it('refuses an unknown value, naming the variable, the value and the values it takes', function () {
        for (const [value, env_name] of [['no', 'AUTHWALL_MAGIC_LINK'], ['lnik', 'AUTHWALL_CONFIRM_EMAIL'], [' ', 'AUTHWALL_CONFIRM_EMAIL']]) {
            assert.throws(function () {
                parse_magic_link_setting(value, {mailer_enabled: true, env_name});
            }, {message: `${env_name} must be one of auto, off, disabled, link, code, link_and_code; got ${JSON.stringify(value)}`});
        }
    });

});
