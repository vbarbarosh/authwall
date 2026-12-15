const assert = require('assert');
const child_process = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See mistyped_confirmation_setting_stops_the_start.md.
describe('A mistyped confirmation setting stops the start | stories', function () {

    this.timeout(30000);

    // Loads the configuration, as the start does first, with an operator's
    // variables: a mailer and the email flow.
    function config_load(vars) {
        const env = {
            ...process.env,
            AUTHWALL_CONFIRM_EMAIL_REQUIRED: '',
            AUTHWALL_FLOWS: 'email',
            AUTHWALL_MAILER: 'resend',
            AUTHWALL_RESEND_KEY: 're_test_key',
            AUTHWALL_RESEND_FROM: 'auth@example.com',
            ...vars,
        };
        const script = 'const config = require("./config"); console.log(JSON.stringify({confirm: config.confirm_email.enabled, magic_link: config.flows.magic_link.enabled}))';
        const run = child_process.spawnSync(process.execPath, ['-e', script], {cwd: ROOT, env, encoding: 'utf8'});
        return {status: run.status, output: `${run.stdout}${run.stderr}`};
    }

    for (const [name, value] of [['AUTHWALL_CONFIRM_EMAIL', 'lnik'], ['AUTHWALL_MAGIC_LINK', 'no']]) {
        it(`${name}=${value} stops the start, naming the variable and the values it takes`, function () {
            const run = config_load({[name]: value});
            assert.notStrictEqual(run.status, 0, run.output);
            assert.ok(run.output.includes(`${name} must be one of auto, off, disabled, link, code, link_and_code; got "${value}"`), run.output);
        });
    }

    it('a value of the list in capitals is read as written in small letters', function () {
        const run = config_load({AUTHWALL_CONFIRM_EMAIL: 'Link', AUTHWALL_MAGIC_LINK: 'OFF'});
        assert.strictEqual(run.status, 0, run.output);
        assert.ok(run.output.includes('{"confirm":true,"magic_link":false}'), run.output);
    });

});
