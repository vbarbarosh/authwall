const assert = require('assert');
const fs = require('fs');
const path = require('path');
const personal_access_token_from_authorization = require('../../../src/helpers/personal_access_token_from_authorization');

const ROOT = path.resolve(__dirname, '../../..');

// See sidecars_pass_the_apps_own_authorization.md. nginx and Caddy cannot
// run in this suite: it reads their configs, and checks that the pattern they
// drop is exactly Authwall's own rule, for every kind of Authorization.
describe('Sidecars pass the app\'s own Authorization | stories', function () {

    const authorizations = [
        'Bearer awp_0123456789',
        'bearer awp_0123456789',
        'BEARER   awp_0123456789',
        'Bearer app-token-123',
        'Bearer AWP_upper',
        'Bearer awpx',
        'Basic dXNlcjpwYXNz',
    ];

    function read(file) {
        return fs.readFileSync(path.join(ROOT, file), 'utf8');
    }

    // The regular expression a config drops an Authorization by, as JavaScript reads it.
    function dropped_by(text, line_pattern) {
        const match = line_pattern.exec(text);
        assert.ok(match, `no ${line_pattern} in the config`);
        return new RegExp(match[1]);
    }

    function assert_same_rule(regexp) {
        for (const authorization of authorizations) {
            assert.strictEqual(regexp.test(authorization), personal_access_token_from_authorization(authorization) !== null, authorization);
        }
    }

    for (const file of ['docs/examples/authwall-sidecar-nginx/nginx.conf', 'docs/recipes.md']) {
        it(`nginx, ${file}: drops only Authwall's token, and the app's location sends the rest`, function () {
            const text = read(file);
            assert_same_rule(dropped_by(text, /map \$http_authorization \$authorization_without_authwall \{\s*default \$http_authorization;\s*"~(.+)" "";/));
            assert.match(text, /proxy_set_header Authorization \$authorization_without_authwall;/);
            assert.doesNotMatch(text, /proxy_set_header Authorization "";/);
        });
    }

    it('Caddy: drops only Authwall\'s token, after the auth check, before the app', function () {
        const text = read('docs/examples/authwall-sidecar-caddy/Caddyfile');
        assert_same_rule(dropped_by(text, /@authwall_token header_regexp Authorization (\S+)/));
        assert.match(text, /forward_auth[\s\S]+request_header @authwall_token -Authorization\s+reverse_proxy \{args\[0\]\}/);
        assert.doesNotMatch(text, /header_up -Authorization/);
    });

});
