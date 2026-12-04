const assert = require('assert');
const child_process = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

const GOOGLE = {
    AUTHWALL_GOOGLE_CLIENT_ID: 'cid',
    AUTHWALL_GOOGLE_CLIENT_SECRET: 'csecret',
    AUTHWALL_GOOGLE_REDIRECT_URL: 'http://127.0.0.1:3000/auth/google/callback',
};
const GITHUB = {
    AUTHWALL_GITHUB_CLIENT_ID: 'cid',
    AUTHWALL_GITHUB_CLIENT_SECRET: 'csecret',
    AUTHWALL_GITHUB_REDIRECT_URL: 'http://127.0.0.1:3000/auth/github/callback',
};

// See strict_cookie_with_a_provider_stops_the_start.md.
describe('Strict cookie with a provider stops the start | stories', function () {

    this.timeout(30000);

    it('stops the start with Google on, naming the variable and the way out', function () {
        const run = load_config({AUTHWALL_COOKIE_SAMESITE: 'strict', AUTHWALL_FLOWS: 'username,google', ...GOOGLE});
        assert.notStrictEqual(run.status, 0, run.output);
        assert.ok(run.output.includes('AUTHWALL_COOKIE_SAMESITE=strict cannot hold a sign-in with Google: the way back from a provider is a navigation its page starts, which carries no SameSite=Strict cookie; set AUTHWALL_COOKIE_SAMESITE=lax, or turn the providers off with AUTHWALL_FLOWS=username (docs/config.md)'), run.output);
    });

    it('names every provider that is on', function () {
        const run = load_config({AUTHWALL_COOKIE_SAMESITE: 'Strict', AUTHWALL_FLOWS: 'username,google,github', ...GOOGLE, ...GITHUB});
        assert.notStrictEqual(run.status, 0, run.output);
        assert.ok(run.output.includes('cannot hold a sign-in with Google, GitHub:'), run.output);
    });

    it('starts with strict and no provider, and with lax and a provider', function () {
        assert.strictEqual(load_config({AUTHWALL_COOKIE_SAMESITE: 'strict', AUTHWALL_FLOWS: 'username'}).status, 0);
        assert.strictEqual(load_config({AUTHWALL_COOKIE_SAMESITE: 'lax', AUTHWALL_FLOWS: 'username,google', ...GOOGLE}).status, 0);
    });

});

// Loads the configuration, as the start does first, with these variables
// and none of this run's other AUTHWALL_ settings but its secret and database.
function load_config(vars)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_') || ['AUTHWALL_SECRET', 'AUTHWALL_DB'].includes(v[0])));
    const run = child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {cwd: ROOT, env: {...clean_env, ...vars}, encoding: 'utf8'});
    return {status: run.status, output: `${run.stdout}${run.stderr}`};
}
