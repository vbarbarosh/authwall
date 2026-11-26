const assert = require('assert');
const child_process = require('child_process');
const config = require('../../../config');
const make_config = require('../../../config/make_config');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See a_mistyped_url_stops_the_start.md.
describe('A mistyped URL stops the start | stories', function () {

    this.timeout(30000);

    // Loads the configuration, as the start does first, with these variables.
    function load_config(vars) {
        return child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
            cwd: ROOT,
            env: {...process.env, ...vars},
            encoding: 'utf8',
        });
    }

    it('stops the start, naming the variable and never printing its value', function () {
        for (const [vars, message] of [
            [{AUTHWALL_PUBLIC_URL: 'auth.example.com'}, 'AUTHWALL_PUBLIC_URL must be an http:// or https:// URL, such as https://auth.example.com'],
            [{AUTHWALL_PUBLIC_URL: 'https://auth.example.com/?ref=mail'}, 'AUTHWALL_PUBLIC_URL must have no query and no fragment, such as https://auth.example.com'],
            [{AUTHWALL_UPSTREAM_URL: 'http//ann:S3CRET@internal:8080'}, 'AUTHWALL_UPSTREAM_URL must be an http:// or https:// URL, such as http://127.0.0.1:8080'],
            [{
                AUTHWALL_GOOGLE_CLIENT_ID: 'id',
                AUTHWALL_GOOGLE_CLIENT_SECRET: 'secret',
                AUTHWALL_GOOGLE_REDIRECT_URL: 'auth.example.com/auth/google/callback',
            }, 'AUTHWALL_GOOGLE_REDIRECT_URL must be an http:// or https:// URL, such as https://auth.example.com/auth/google/callback'],
        ]) {
            const run = load_config(vars);
            const output = run.stdout + run.stderr;
            assert.notStrictEqual(run.status, 0, output);
            assert.ok(output.includes(message), output);
            assert.ok(!output.includes('S3CRET'), output);
        }
    });

    it('drops a trailing slash, so a mailed link opens its page', async function () {
        config.public_url = make_config({...process.env, AUTHWALL_PUBLIC_URL: `${config.public_url}/`}).public_url;
        await this.add_user({email: 'ann@authwall.test'});

        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        await this.wait_for_emails(1);

        assert.strictEqual(new URL(this.sent_emails[0].placeholders.link).pathname, config.pages.magic_link_confirm);
    });

});
