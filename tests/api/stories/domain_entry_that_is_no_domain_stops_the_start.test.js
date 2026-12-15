const assert = require('assert');
const child_process = require('child_process');
const make_config = require('../../../config/make_config');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See domain_entry_that_is_no_domain_stops_the_start.md.
describe('Domain entry that is no domain stops the start | stories', function () {

    this.timeout(30000);

    const FLOWS = {AUTHWALL_FLOWS: 'email', AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'};

    // The start's refusal of these settings, or null when they load.
    function refusal(vars) {
        try {
            make_config({...process.env, ...FLOWS, ...vars});
            return null;
        }
        catch (error) {
            return error.message;
        }
    }

    it('stops the start, naming the variable and the entry', function () {
        const run = child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
            cwd: ROOT,
            env: {...process.env, ...FLOWS, AUTHWALL_DENIED_DOMAINS: '@evil.test'},
            encoding: 'utf8',
        });
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes('AUTHWALL_DENIED_DOMAINS contains invalid domain: "@evil.test"; write each domain alone, as corp.test, split by commas'), output);
    });

    it('stops for a wildcard, a list split by ";", a URL, a port, a path or a stray dot, in either list', function () {
        for (const entry of ['*.evil.test', 'evil.test;other.test', 'https://corp.test', 'corp.test:443', 'corp.test/team', 'evil test', '.evil.test', 'evil.test.', 'evil..test', '-evil.test', 'evil_mail.test']) {
            for (const name of ['AUTHWALL_DENIED_DOMAINS', 'AUTHWALL_ALLOWED_DOMAINS']) {
                assert.strictEqual(refusal({[name]: entry}), `${name} contains invalid domain: ${JSON.stringify(entry)}; write each domain alone, as corp.test, split by commas`, `${name}=${entry}`);
            }
        }
    });

    it('starts with domains split by commas, with spaces, capitals or in another script', function () {
        for (const value of ['evil.test', 'evil.test, Other.test', ' mail.evil.test ,', 'localhost', 'xn--bcher-kva.test', 'bücher.test', '123.test']) {
            for (const name of ['AUTHWALL_DENIED_DOMAINS', 'AUTHWALL_ALLOWED_DOMAINS']) {
                assert.strictEqual(refusal({[name]: value}), null, `${name}=${value}`);
            }
        }
    });

});
