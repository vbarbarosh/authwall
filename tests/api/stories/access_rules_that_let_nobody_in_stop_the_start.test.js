const assert = require('assert');
const child_process = require('child_process');
const make_config = require('../../../config/make_config');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See access_rules_that_let_nobody_in_stop_the_start.md.
describe('Access rules that let nobody in stop the start | stories', function () {

    this.timeout(30000);

    const FLOWS = {AUTHWALL_FLOWS: 'email', AUTHWALL_CONFIRM_EMAIL_REQUIRED: 'true'};

    // The start's refusal of these access rules, or null when they load.
    function refusal(vars) {
        try {
            make_config({...process.env, ...FLOWS, ...vars});
            return null;
        }
        catch (error) {
            return error.message;
        }
    }

    it('stops the start, naming the entry and its deny list', function () {
        const run = child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
            cwd: ROOT,
            env: {...process.env, ...FLOWS, AUTHWALL_ALLOWED_DOMAINS: 'corp.test', AUTHWALL_DENIED_DOMAINS: 'corp.test'},
            encoding: 'utf8',
        });
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes('Every allowed entry is also denied (corp.test): nobody can sign in; take one out of AUTHWALL_DENIED_DOMAINS, or allow another'), output);
    });

    it('stops for an allowed address its denied address takes, +tag and case too', function () {
        for (const [allowed, denied] of [['ann@corp.test', 'ann@corp.test'], ['ann+ci@corp.test', 'ann@corp.test'], ['ann@corp.test', 'ann+ci@corp.test'], ['Ann@Corp.test', 'ann@corp.test']]) {
            const message = refusal({AUTHWALL_ALLOWED_EMAILS: allowed, AUTHWALL_DENIED_EMAILS: denied});
            assert.ok(message?.startsWith('Every allowed entry is also denied'), `${allowed}: ${message}`);
        }
    });

    it('starts while one allowed entry stays open', function () {
        for (const vars of [
            {AUTHWALL_ALLOWED_DOMAINS: 'corp.test,other.test', AUTHWALL_DENIED_DOMAINS: 'corp.test'},
            {AUTHWALL_ALLOWED_EMAILS: 'ann@corp.test', AUTHWALL_DENIED_DOMAINS: 'corp.test'},
            {AUTHWALL_ALLOWED_DOMAINS: 'corp.test', AUTHWALL_DENIED_EMAILS: 'ann@corp.test'},
            {AUTHWALL_ALLOWED_EMAILS: 'ann@corp.test,mia@corp.test', AUTHWALL_DENIED_EMAILS: 'ann+ci@corp.test'},
        ]) {
            assert.strictEqual(refusal(vars), null, JSON.stringify(vars));
        }
    });

    it('stops for an allowed domain under a denied one, naming both', function () {
        const message = refusal({AUTHWALL_ALLOWED_DOMAINS: 'eng.corp.test', AUTHWALL_DENIED_DOMAINS: 'corp.test'});
        assert.strictEqual(message, 'Every allowed entry is also denied (eng.corp.test by corp.test): nobody can sign in; take one out of AUTHWALL_DENIED_DOMAINS, or allow another (docs/config.md, Access rules)');
    });

    it('stops for an allowed entry its denied entry takes in another spelling, naming both', function () {
        for (const [vars, entries] of [
            [{AUTHWALL_ALLOWED_EMAILS: 'ann@googlemail.com', AUTHWALL_DENIED_EMAILS: 'ann@gmail.com'}, 'ann@googlemail.com by ann@gmail.com'],
            [{AUTHWALL_ALLOWED_EMAILS: 'ann@corp.test.', AUTHWALL_DENIED_EMAILS: 'ann@corp.test'}, 'ann@corp.test. by ann@corp.test'],
            [{AUTHWALL_ALLOWED_DOMAINS: 'googlemail.com', AUTHWALL_DENIED_DOMAINS: 'gmail.com'}, 'googlemail.com by gmail.com'],
            [{AUTHWALL_ALLOWED_DOMAINS: 'xn--bcher-kva.test', AUTHWALL_DENIED_DOMAINS: 'bücher.test'}, 'xn--bcher-kva.test by bücher.test'],
        ]) {
            assert.ok(refusal(vars)?.startsWith(`Every allowed entry is also denied (${entries}): nobody can sign in`), `${JSON.stringify(vars)}: ${refusal(vars)}`);
        }
    });

    it('starts while one allowed entry stays open beside a denied parent domain', function () {
        for (const vars of [
            {AUTHWALL_ALLOWED_DOMAINS: 'eng.corp.test,other.test', AUTHWALL_DENIED_DOMAINS: 'corp.test'},
            {AUTHWALL_ALLOWED_DOMAINS: 'corp.test', AUTHWALL_DENIED_DOMAINS: 'eng.corp.test'},
            {AUTHWALL_ALLOWED_EMAILS: 'ann@eng.corp.test', AUTHWALL_DENIED_DOMAINS: 'corp.test'},
        ]) {
            assert.strictEqual(refusal(vars), null, JSON.stringify(vars));
        }
    });

});
