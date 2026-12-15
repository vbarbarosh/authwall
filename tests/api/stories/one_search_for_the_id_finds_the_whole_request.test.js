const assert = require('assert');
const config = require('../../../config');
const nock = require('nock').default;

// See one_search_for_the_id_finds_the_whole_request.md.
describe('One search for the id finds the whole request | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    it('finds every line of Ann\'s failed sign-in by the id her page shows', async function () {
        nock('https://github.com')
            .post('/login/oauth/access_token')
            .reply(400, {error: 'fake'});

        await this.http_get_json('/auth/status');
        await this.client.add_to_session({oauth_state: 'fake', oauth_state_provider: 'oauth_github'});
        await this.http_get_json('/auth/github/callback?code=fake&state=fake');
        const {error} = await this.http_get_json('/auth/status');
        const [, uid] = error.match(/^An error occurred \[(req_[a-z0-9]+)\]$/);

        const lines = this.written_logs.filter(v => v.includes(uid));
        const found = lines.join('\n');
        assert.ok(lines.some(v => v.includes('[req_begin] GET "/auth/github/callback')), found);
        assert.ok(lines.some(v => v.includes('[error_handler]')), found);
        assert.ok(lines.some(v => v.includes('[res_close] 302')), found);
    });

});
