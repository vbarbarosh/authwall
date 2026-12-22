const assert = require('assert');
const config = require('../../../config');
const mock_facebook = require('../../mock_facebook');
const mock_google = require('../../mock_google');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See facebook_sign_in_leaves_its_fragment_behind.md.
describe('Facebook sign-in leaves its fragment behind | stories', function () {

    beforeEach(function () {
        for (const provider of ['facebook', 'google']) {
            config.flows[provider].enabled = true;
            config.flows[provider].client_id = `mocha_${provider}_client_id`;
            config.flows[provider].client_secret = `mocha_${provider}_client_secret`;
            config.flows[provider].redirect_url = `mocha_${provider}_redirect_url`;
        }
    });

    // The address the browser is sent on to when it is back from the provider.
    async function landing(ctx, provider, return_url) {
        await ctx.client.get_json_no_redirects(urlmod(`/auth/${provider}`, {return: return_url}));
        const {oauth_state} = await ctx.client.get_session();
        const {headers} = await ctx.client.get_json_no_redirects(urlmod(`/auth/${provider}/callback`, {code: 'fake_code', state: oauth_state}));
        return headers.location;
    }

    it('lands Fay on the page asked for with an empty fragment, the first time and every later one', async function () {
        mock_facebook();
        assert.strictEqual(await landing(this, 'facebook', '/notes'), '/notes#');
        await this.http_post_json('/auth/sign-out');

        mock_facebook();
        assert.strictEqual(await landing(this, 'facebook', '/notes'), '/notes#');
    });

    it('lands Fay, who asked for no page, on the first one the same', async function () {
        mock_facebook();
        assert.strictEqual(await landing(this, 'facebook'), '/#');
    });

    it('keeps the fragment of the page asked for', async function () {
        mock_facebook();
        assert.strictEqual(await landing(this, 'facebook', '/notes#install'), '/notes#install');
    });

    it('lands Gil, back from Google, on the page as it was asked for', async function () {
        mock_google();
        assert.strictEqual(await landing(this, 'google', '/notes'), '/notes');
    });

});
