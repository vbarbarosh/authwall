const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const fs = require('fs');
const path = require('path');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const ASKED = ['/files/Tom&Jerry.pdf', '/tags/c++', '/notes/a%23b', '/search?q=books&page=2', '/reports'];
const DOCS = path.join(__dirname, '../../../docs');

// See sidecar_sign_in_comes_back_to_the_page_asked.md. nginx and Caddy do
// not run in this suite: the gateway's part is its config, read below.
describe('Sidecar sign-in comes back to the page asked | stories', function () {

    function sidecar(client, headers) {
        const cookie = Array.from(client.cookies.values()).join('; ');
        return axios.get('/auth/sidecar', {baseURL: config.public_url, headers: {...headers, cookie}, maxRedirects: 0, validateStatus: () => true});
    }

    for (const [gateway, header] of [['nginx', nginx_headers], ['Caddy', caddy_headers]]) {
        it(`Nina signs in through ${gateway} and is on the page she asked`, async function () {
            await this.add_user({username: 'nina', password: 'ninas-pass-1234'});
            for (const asked of ASKED) {
                const refused = await sidecar(this.client, header(asked));
                assert.strictEqual(refused.status, 401, asked);
                assert.strictEqual(refused.headers['x-auth-redirect'], urlmod(config.pages.sign_in, {return: asked}));

                const {csrf_token} = await this.http_get_json('/auth/status');
                const signed_in = await this.client.post_json_no_redirects(refused.headers['x-auth-redirect'], {username: 'nina', password: 'ninas-pass-1234', _csrf: csrf_token});
                assert.strictEqual(signed_in.headers.location, asked);
                assert.strictEqual((await sidecar(this.client, header(asked))).status, 200, asked);
                await this.http_post_json('/auth/sign-out');
            }
        });
    }

    it('Nina, her address not confirmed yet, is sent to confirm it, the page asked kept', async function () {
        config.confirm_email.required = true;
        await this.sign_in({email: 'nina@authwall.test', password: 'ninas-pass-1234', verified: false});
        const held = await sidecar(this.client, {'X-Forwarded-Uri': '/search?q=books&page=2'});
        assert.strictEqual(held.status, 403);
        assert.strictEqual(held.headers['x-auth-redirect'], urlmod(config.pages.email_verify_request, {return: '/search?q=books&page=2'}));
    });

    it('a page the gateway does not name, or names two ways, is sign-in with no return', async function () {
        for (const headers of [{}, {'X-Original-URI': 'http://apps.authwall.test/files', 'X-Forwarded-Uri': '/admin'}, {'X-Forwarded-Uri': '*'}]) {
            const refused = await sidecar(this.client, headers);
            assert.strictEqual(refused.status, 401, JSON.stringify(headers));
            assert.strictEqual(refused.headers['x-auth-redirect'], config.pages.sign_in, JSON.stringify(headers));
        }
    });

    it('the recipes redirect to the address Authwall names, and build none themselves', function () {
        for (const file of ['examples/authwall-sidecar-nginx/nginx.conf', 'recipes.md']) {
            const text = fs.readFileSync(path.join(DOCS, file), 'utf8');
            assert.match(text, /auth_request_set \$authwall_redirect \$upstream_http_x_auth_redirect;/, file);
            assert.match(text, /error_page 401 403 = @authwall_redirect;/, file);
            assert.match(text, /return 302 \$authwall_redirect;/, file);
            assert.doesNotMatch(text, /\?return=/, file);
        }
        const caddy = fs.readFileSync(path.join(DOCS, 'examples/authwall-sidecar-caddy/Caddyfile'), 'utf8');
        assert.match(caddy, /@refused status 401 403\s+handle_response @refused \{\s+redir \* \{rp\.header\.X-Auth-Redirect\}/);
        assert.doesNotMatch(caddy, /\?return=/);
    });

});

// The subrequest each recipe sends names the page asked: nginx in
// X-Original-URI, with its scheme and host, Caddy in X-Forwarded-Uri.
function nginx_headers(asked)
{
    return {'X-Original-URI': `http://apps.authwall.test${asked}`};
}

function caddy_headers(asked)
{
    return {'X-Forwarded-Uri': asked};
}
