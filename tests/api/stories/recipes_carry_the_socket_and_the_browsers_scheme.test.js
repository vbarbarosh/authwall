const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See recipes_carry_the_socket_and_the_browsers_scheme.md. nginx and Caddy
// cannot run in this suite: it reads their configs.
describe('Recipes carry the socket and the browser\'s scheme | stories', function () {

    function read(file) {
        return fs.readFileSync(path.join(ROOT, file), 'utf8');
    }

    // A config without its comments: a line kept in a comment does nothing.
    function uncommented(text) {
        return text.split('\n').filter(v => !v.trim().startsWith('#')).join('\n');
    }

    function proxy_caddyfile() {
        return read('docs/examples/authwall-proxy-caddy/Caddyfile');
    }

    // The Caddyfile of the recipe "Several apps, one sign-in".
    function several_apps_caddyfile() {
        const text = read('docs/recipes.md');
        const section = text.slice(text.indexOf('### Several apps, one sign-in'));
        const start = section.indexOf('```\n') + 4;
        return section.slice(start, section.indexOf('```', start));
    }

    it('nginx behind Authwall: an upgrade Authwall let through goes on to the app, any other request with Connection emptied', function () {
        const text = uncommented(read('docs/examples/authwall-proxy-nginx/nginx.conf'));
        assert.match(text, /map \$http_upgrade \$connection_upgrade \{\s+default upgrade;\s+"" "";\s+\}/);
        assert.match(text, /proxy_http_version 1\.1;/);
        assert.match(text, /proxy_set_header Upgrade \$http_upgrade;/);
        assert.match(text, /proxy_set_header Connection \$connection_upgrade;/);
        assert.doesNotMatch(text, /proxy_set_header Connection "";/);
    });

    it('nginx behind Authwall: the scheme, host and port go on as Authwall set them, and the client\'s address first', function () {
        const text = uncommented(read('docs/examples/authwall-proxy-nginx/nginx.conf'));
        assert.doesNotMatch(text, /proxy_set_header (X-Forwarded-Proto|X-Forwarded-Host|X-Forwarded-Port|X-Real-IP|Forwarded) /i);
        assert.match(text, /proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;/);
    });

    const caddyfiles = [
        ['docs/examples/authwall-proxy-caddy/Caddyfile', proxy_caddyfile],
        ['docs/recipes.md, Several apps, one sign-in', several_apps_caddyfile],
    ];
    for (const [name, caddyfile] of caddyfiles) {
        it(`Caddy behind Authwall, ${name}: Authwall is the proxy it trusts`, function () {
            assert.match(uncommented(caddyfile()).trim(), /^\{\s+servers \{\s+trusted_proxies static private_ranges\s+\}\s+\}/);
        });
    }

    it('nginx sidecar: Authwall and the app are told the browser\'s scheme, and the example names the line for a TLS terminator', function () {
        const text = read('docs/examples/authwall-sidecar-nginx/nginx.conf');
        const lines = uncommented(text);
        assert.match(lines, /^\s+set \$browser_scheme \$scheme;$/m);
        assert.match(text, /^\s+# set \$browser_scheme \$http_x_forwarded_proto;$/m);
        assert.strictEqual((lines.match(/proxy_set_header X-Forwarded-Proto \$browser_scheme;/g) ?? []).length, 2);
        assert.match(lines, /proxy_set_header X-Original-URI \$browser_scheme:\/\/\$host\$request_uri;/);
        assert.doesNotMatch(lines, /\$scheme:|X-Forwarded-Proto \$scheme;/);
        assert.match(read('docs/examples/authwall-sidecar-nginx/README.md'), /`\$browser_scheme`/);
    });

    it('nginx sidecar: Authwall is told the host with the port the browser wrote', function () {
        const text = uncommented(read('docs/examples/authwall-sidecar-nginx/nginx.conf'));
        const auth = text.slice(text.indexOf('location /auth/ {'));
        assert.match(auth.slice(0, auth.indexOf('}')), /proxy_set_header Host \$http_host;/);
    });

});
