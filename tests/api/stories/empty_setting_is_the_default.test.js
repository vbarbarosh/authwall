const assert = require('assert');
const fs = require('fs');
const make_config = require('../../../config/make_config');
const path = require('path');

// See empty_setting_is_the_default.md.
describe('Empty setting is the default | stories', function () {

    const config_dir = path.join(__dirname, '../../../config');
    const env = {
        AUTHWALL_SECRET: '12345678901234567890123456789012',
        AUTHWALL_PUBLIC_URL: 'https://auth.example.com',
        AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
        AUTHWALL_MAILER: 'fake',
    };

    // The settings these variables give, and what the start warned.
    function load(vars) {
        const warnings = [];
        const warn = console.warn;
        console.warn = function (text) {
            warnings.push(text);
        };
        try {
            return {config: make_config({...env, ...vars}), warnings};
        }
        finally {
            console.warn = warn;
        }
    }

    it('a blank AUTHWALL_SES_REGION is us-east-1, as the template says', function () {
        const ses = {AUTHWALL_MAILER: 'ses', AUTHWALL_SES_KEY: 'key', AUTHWALL_SES_SECRET: 'secret', AUTHWALL_SES_FROM: 'Authwall <noreply@example.com>'};
        assert.strictEqual(load({...ses, AUTHWALL_SES_REGION: ''}).config.mailer.ses.region, 'us-east-1');
        assert.strictEqual(load({...ses, AUTHWALL_SES_REGION: 'eu-west-1'}).config.mailer.ses.region, 'eu-west-1');
    });

    it('a blank AUTHWALL_CONFIRM_EMAIL or AUTHWALL_MAGIC_LINK is the automatic choice, with no warning', function () {
        const {config, warnings} = load({AUTHWALL_CONFIRM_EMAIL: '', AUTHWALL_MAGIC_LINK: ''});
        assert.deepStrictEqual(warnings, []);
        assert.strictEqual(config.confirm_email.enabled, true);
        assert.strictEqual(config.confirm_email.required, true);
        assert.strictEqual(config.flows.magic_link.enabled, true);
    });

    it('every variable left empty gives the settings it gives unset', function () {
        const settings_names = fs.readFileSync(path.join(config_dir, 'settings.yaml'), 'utf8').match(/AUTHWALL_[A-Z0-9_]+/g);
        const other_names = fs.readFileSync(path.join(config_dir, 'authwall_env_vars.txt'), 'utf8').split(/\s+/).filter(Boolean);

        // AUTHWALL_PUBLIC_PATHS apart: an empty list is a list, no public path.
        const names = Array.from(new Set([...settings_names, ...other_names, 'LISTEN', 'PORT'])).filter(v => !(v in env) && (v !== 'AUTHWALL_PUBLIC_PATHS'));

        // A key or an address with no default is not set as an empty text and
        // as none alike: the two are read as one.
        function text_from_config(config) {
            return JSON.stringify(config, (key, value) => ((value === '') ? null : value));
        }
        const unset = text_from_config(load({}).config);
        for (const name of names) {
            assert.strictEqual(text_from_config(load({[name]: ''}).config), unset, name);
        }
        assert.ok(names.length > 60, String(names.length));
    });

});
