const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See sidecars_carry_no_socket_and_drop_what_the_proxy_drops.md. nginx and
// Caddy cannot run in this suite: it reads their configs, and holds the
// names they drop to the list of Authwall's own proxy.
describe('Sidecars carry no socket and drop what the proxy drops | stories', function () {

    function read(file) {
        return fs.readFileSync(path.join(ROOT, file), 'utf8');
    }

    // The names Authwall's proxy drops before the app, as its source lists them.
    function proxy_drops() {
        const match = /const FORWARDED_HEADERS = new Set\(\[([^\]]+)\]\);/.exec(read('src/create_app.js'));
        assert.ok(match, 'no FORWARDED_HEADERS in src/create_app.js');
        const names = match[1].split(',').map(v => v.trim().replace(/'/g, '')).filter(v => v !== '');
        assert.ok(names.includes('forwarded') && names.includes('x-original-url'), names.join(' '));
        return names;
    }

    // The X-Forwarded-… and X-Auth-… names an app or another gateway uses
    // for the client, the path or the user: Authwall's proxy drops them by
    // their prefix, and nginx, which drops by name alone, names each one.
    const gateway_headers = [
        'X-Forwarded-Port', 'X-Forwarded-Prefix', 'X-Forwarded-Path', 'X-Forwarded-Uri', 'X-Forwarded-Method',
        'X-Forwarded-Server', 'X-Forwarded-Ssl', 'X-Forwarded-Scheme', 'X-Forwarded-Protocol', 'X-Forwarded-Client-Cert',
        'X-Forwarded-User', 'X-Forwarded-Email', 'X-Forwarded-Preferred-Username', 'X-Forwarded-Groups', 'X-Forwarded-Access-Token',
        'X-Auth-Request-User', 'X-Auth-Request-Email', 'X-Auth-Request-Preferred-Username', 'X-Auth-Request-Groups', 'X-Auth-Request-Access-Token',
    ];

    // A block of a config, from its opening line, which ends with "{", to the
    // brace that closes it.
    function block(text, opening) {
        const start = text.indexOf(opening);
        assert.notStrictEqual(start, -1, `no "${opening}" in the config`);
        let depth = 1;
        for (let i = start + opening.length; i < text.length; ++i) {
            if (text[i] === '{') {
                depth += 1;
            }
            if (text[i] === '}') {
                depth -= 1;
            }
            if (depth === 0) {
                return text.slice(start, i + 1);
            }
        }
        throw new Error(`"${opening}" is never closed`);
    }

    // A config without its comments: a rule kept in a comment drops nothing.
    function uncommented(text) {
        return text.split('\n').filter(v => !v.trim().startsWith('#')).join('\n');
    }

    for (const file of ['docs/examples/authwall-sidecar-nginx/nginx.conf', 'docs/recipes.md']) {
        it(`nginx, ${file}: the app's location asks no upgrade of the app`, function () {
            const app = uncommented(block(read(file), '    location / {'));
            assert.doesNotMatch(app, /proxy_set_header\s+Upgrade/i);
            assert.doesNotMatch(app, /proxy_set_header\s+Connection\s+"?(\$|upgrade)/i);
        });

        it(`nginx, ${file}: the app gets the address and the host from nginx, and no header the proxy drops`, function () {
            const app = uncommented(block(read(file), '    location / {'));
            assert.match(app, /proxy_set_header X-Real-IP \$remote_addr;/);
            assert.match(app, /proxy_set_header X-Forwarded-For \$remote_addr;/);
            assert.match(app, /proxy_set_header X-Forwarded-Host \$host;/);
            assert.doesNotMatch(app, /\$proxy_add_x_forwarded_for/);
            for (const name of proxy_drops().filter(v => v !== 'x-real-ip')) {
                assert.match(app, new RegExp(`proxy_set_header ${name} "";`, 'i'), name);
            }
        });

        it(`nginx, ${file}: the app gets none of the gateway headers a client sends`, function () {
            const app = uncommented(block(read(file), '    location / {'));
            for (const gateway_header of gateway_headers) {
                assert.match(app, new RegExp(`proxy_set_header ${gateway_header} "";`), gateway_header);
            }
        });
    }

    it('nginx: the example names the lines for a TLS terminator in front, and its README says why', function () {
        const text = read('docs/examples/authwall-sidecar-nginx/nginx.conf');
        assert.match(text, /# set_real_ip_from \S+;\s+# real_ip_header X-Forwarded-For;/);
        assert.match(read('docs/examples/authwall-sidecar-nginx/README.md'), /`set_real_ip_from`/);
    });

    it('Caddy: no upgrade is passed on, and a CONNECT is answered 403, before the auth check and the app', function () {
        const text = uncommented(read('docs/examples/authwall-sidecar-caddy/Caddyfile'));
        const gate = text.slice(0, text.indexOf('forward_auth '));
        assert.match(gate, /@connect method CONNECT\s+handle @connect \{\s+respond 403\s+\}/);
        assert.match(gate, /route \{[^}]*\srequest_header -Upgrade\s/);
    });

    it('Caddy: a client\'s own X-Auth-*, X-Forwarded-* and Connection go before Authwall answers, and no header the proxy drops reaches the app', function () {
        const text = uncommented(read('docs/examples/authwall-sidecar-caddy/Caddyfile'));
        const gate = text.slice(0, text.indexOf('forward_auth '));
        assert.match(gate, /route \{\s+request_header -X-Auth-\*\s+request_header -X-Forwarded-\*\s/);
        assert.match(gate, /route \{[^}]*\srequest_header -Connection\s/);
        const app = block(text, 'reverse_proxy {args[0]} {');
        for (const name of proxy_drops()) {
            assert.match(app, new RegExp(`header_up -${name}\\s`, 'i'), name);
        }
    });

});
