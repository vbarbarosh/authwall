const assert = require('assert');
const child_process = require('child_process');
const make_config = require('../../../config/make_config');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See operators_password_never_goes_out_in_a_link.md.
describe('Operator\'s password never goes out in a link | stories', function () {

    this.timeout(30000);

    const providers = ['GOOGLE', 'GITHUB', 'MICROSOFT', 'FACEBOOK', 'TWITTER', 'DISCORD'];

    // The start's refusal of these variables, or null when they load.
    function refusal(vars) {
        try {
            make_config({...process.env, ...vars});
            return null;
        }
        catch (error) {
            return error.message;
        }
    }

    it('stops the start on a public URL with a password, never printing it', function () {
        const run = child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
            cwd: ROOT,
            env: {...process.env, AUTHWALL_PUBLIC_URL: 'https://ann:S3CRET@auth.example.com'},
            encoding: 'utf8',
        });

        assert.notStrictEqual(run.status, 0);
        assert.match(run.stderr, /AUTHWALL_PUBLIC_URL must have no user and no password, such as https:\/\/auth\.example\.com/);
        assert.ok(!`${run.stdout}${run.stderr}`.includes('S3CRET'));
    });

    it('stops the start on a user alone, and on a redirect URL with either', function () {
        assert.match(refusal({AUTHWALL_PUBLIC_URL: 'https://ann@auth.example.com'}), /^AUTHWALL_PUBLIC_URL must have no user and no password/);
        for (const provider of providers) {
            const slug = provider.toLowerCase();
            for (const userinfo of ['ann:S3CRET@', 'ann@']) {
                const message = refusal({[`AUTHWALL_${provider}_REDIRECT_URL`]: `https://${userinfo}auth.example.com/auth/${slug}/callback`});
                assert.strictEqual(message, `AUTHWALL_${provider}_REDIRECT_URL must have no user and no password, such as https://auth.example.com/auth/${slug}/callback`);
            }
        }
    });

    it('starts with the same URLs without them', function () {
        const config = make_config({...process.env, AUTHWALL_PUBLIC_URL: 'https://auth.example.com', AUTHWALL_FLOWS: 'google', AUTHWALL_GOOGLE_CLIENT_ID: 'id', AUTHWALL_GOOGLE_CLIENT_SECRET: 'secret', AUTHWALL_GOOGLE_REDIRECT_URL: 'https://auth.example.com/auth/google/callback'});

        assert.strictEqual(config.public_url, 'https://auth.example.com');
        assert.strictEqual(config.flows.google.redirect_url, 'https://auth.example.com/auth/google/callback');
    });

});
