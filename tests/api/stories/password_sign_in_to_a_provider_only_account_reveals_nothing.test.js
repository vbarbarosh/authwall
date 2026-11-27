const assert = require('assert');

// User signed up via OAuth (email is verified, but no password was ever set).
// Trying to sign in with email + password must fail.
describe('Password sign-in to a provider-only account reveals nothing | stories', function () {

    it('fails with invalid credentials, not a password-specific error', async function () {
        // Create a user that has a verified email but no password (like an OAuth signup would)
        await this.add_user({email: 'oauth-user@authwall.test', password: null});

        await this.http_post_json('/auth/sign-in', {
            username: 'oauth-user@authwall.test',
            password: 'anything',
        });

        // Must not reveal that the account exists or that no password is set
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            error: 'Invalid username or password',
            authenticated: false,
        });
    });

});
