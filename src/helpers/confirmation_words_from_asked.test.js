const assert = require('assert');
const confirmation_words_from_asked = require('./confirmation_words_from_asked');
const fs = require('fs');
const path = require('path');

const OAUTH_PROVIDERS_DIR = path.join(__dirname, '../oauth_providers');

describe('confirmation_words_from_asked', function () {

    it('names each action that needs the owner', function () {
        const expected = {
            account_remove: 'remove your account',
            email_add: 'add an email address',
            email_change: 'change your email address',
            email_remove: 'remove an email address',
            first_password: 'set a password',
            pat_create: 'create a personal access token',
        };
        for (const [reason, words] of Object.entries(expected)) {
            assert.strictEqual(confirmation_words_from_asked({reason}), words);
        }
    });

    it('names each provider there is, to connect and to disconnect', function () {
        const files = fs.readdirSync(OAUTH_PROVIDERS_DIR).filter(v => !v.endsWith('.test.js'));
        const types = files.map(v => require(path.join(OAUTH_PROVIDERS_DIR, v)).user_identity_type);
        assert.ok(types.length);
        for (const type of types) {
            assert.match(confirmation_words_from_asked({reason: 'provider_connect', provider: type}), /^connect an? [A-Z]\w* account$/, type);
            assert.match(confirmation_words_from_asked({reason: 'provider_disconnect', disconnect: type}), /^disconnect an? [A-Z]\w* account$/, type);
        }
    });

    it('takes no word from the request: an address, a token label or a name', function () {
        const asked = {reason: 'provider_connect', provider: 'oauth_github', provider_emails: ['mallory@evil.test'], email: 'mallory@evil.test', label: 'mallory'};
        assert.strictEqual(confirmation_words_from_asked(asked), 'connect a GitHub account');
    });

    it('names no action when none waits', function () {
        assert.strictEqual(confirmation_words_from_asked(null), 'confirm it is you');
    });

});
