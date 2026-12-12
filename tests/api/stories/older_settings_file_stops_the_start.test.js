const assert = require('assert');
const fs = require('fs');
const make_config = require('../../../config/make_config');
const path = require('path');

// See older_settings_file_stops_the_start.md.
describe('An older settings file stops the start | stories', function () {

    const SETTINGS_FILE = path.join(__dirname, '../../../config/settings.yaml');
    const ENV = {
        AUTHWALL_SECRET: '12345678901234567890123456789012',
        AUTHWALL_PUBLIC_URL: 'https://auth.example.com',
        AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
    };

    // The settings file of a version that had no AUTHWALL_SIGN_UP yet:
    // today's file without the lines that read it.
    function older_settings_text() {
        const text = fs.readFileSync(SETTINGS_FILE, 'utf8');
        const out = text.replace('sign_up:\n  enabled: ${AUTHWALL_SIGN_UP}\n', '');
        assert.notStrictEqual(out, text);
        return out;
    }

    // The settings these variables give when the settings file holds the text.
    function load(vars, settings_text) {
        const read = fs.readFileSync;
        fs.readFileSync = function (file, ...rest) {
            return (file === SETTINGS_FILE) ? settings_text : read.call(fs, file, ...rest);
        };
        try {
            return make_config({...ENV, ...vars});
        }
        finally {
            fs.readFileSync = read;
        }
    }

    it('sign-up switched off in the environment is not left on by an older settings file', function () {
        assert.throws(run, /^Error: config\/settings\.yaml does not read AUTHWALL_SIGN_UP: /);

        function run() {
            load({AUTHWALL_SIGN_UP: '0'}, older_settings_text());
        }
    });

    it('the older file starts while nothing it does not read is set', function () {
        assert.strictEqual(load({}, older_settings_text()).sign_up.enabled, true);
        assert.strictEqual(load({AUTHWALL_SIGN_UP: ''}, older_settings_text()).sign_up.enabled, true);
    });

    it('a line written over with a value stops the start as well, and a line in a comment reads nothing', function () {
        const text = fs.readFileSync(SETTINGS_FILE, 'utf8');
        const written_over = text.replace('  enabled: ${AUTHWALL_SIGN_UP}\n', '  # enabled: ${AUTHWALL_SIGN_UP}\n  enabled: true\n');
        assert.notStrictEqual(written_over, text);
        assert.throws(run, /^Error: config\/settings\.yaml does not read AUTHWALL_SIGN_UP: /);

        function run() {
            load({AUTHWALL_SIGN_UP: '0'}, written_over);
        }
    });

    it('today\'s file reads every variable Authwall knows', function () {
        const text = fs.readFileSync(SETTINGS_FILE, 'utf8');
        const names = fs.readFileSync(path.join(__dirname, '../../../config/authwall_env_vars.txt'), 'utf8').split(/\s+/).filter(v => v.startsWith('AUTHWALL_'));
        for (const name of names) {
            // A value that is wrong for the variable is refused under the
            // variable's own name, never as one the file does not read.
            assert.doesNotThrow(run, /does not read/, name);

            function run() {
                try {
                    load({[name]: 'x'}, text);
                }
                catch (error) {
                    if (error.message.includes('does not read')) {
                        throw error;
                    }
                }
            }
        }
        assert.ok(names.length > 60, String(names.length));
        assert.strictEqual(load({AUTHWALL_SIGN_UP: '0', AUTHWALL_COOKIE_NAME: 'authwall.qa.sid', AUTHWALL_TRUST_PROXY: 'hops/1', AUTHWALL_LOGGER: 'stdout'}, text).sign_up.enabled, false);
    });

});
