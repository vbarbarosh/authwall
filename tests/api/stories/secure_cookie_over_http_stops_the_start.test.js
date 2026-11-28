const assert = require('assert');
const child_process = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

const MESSAGE = 'AUTHWALL_COOKIE_SECURE=true needs an https:// AUTHWALL_PUBLIC_URL: browsers keep no Secure cookie from';

// See secure_cookie_over_http_stops_the_start.md.
describe('Secure cookie over http stops the start | stories', function () {

    this.timeout(30000);

    it('stops the start with an http public URL, naming both variables', function () {
        const run = load_config({AUTHWALL_PUBLIC_URL: 'http://auth.example.com', AUTHWALL_COOKIE_SECURE: 'true'});
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes(`${MESSAGE} http://auth.example.com`), output);
    });

    it('stops the start with an http://localhost public URL too', function () {
        const run = load_config({AUTHWALL_PUBLIC_URL: 'http://localhost:3000', AUTHWALL_COOKIE_SECURE: 'true'});
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes(`${MESSAGE} http://localhost:3000`), output);
    });

    it('loads with an https public URL', function () {
        const run = load_config({AUTHWALL_PUBLIC_URL: 'https://auth.example.com', AUTHWALL_COOKIE_SECURE: 'true'});
        assert.strictEqual(run.status, 0, run.stdout + run.stderr);
    });

    it('loads with an http public URL and the cookie left to its default', function () {
        const run = load_config({AUTHWALL_PUBLIC_URL: 'http://auth.example.com'});
        assert.strictEqual(run.status, 0, run.stdout + run.stderr);
    });

});

// Loads the configuration, as the start does first, with none of this run's
// AUTHWALL_ settings but these.
function load_config(vars)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
        cwd: ROOT,
        env: {...clean_env, AUTHWALL_SECRET: 'a'.repeat(32), ...vars},
        encoding: 'utf8',
    });
}
