const assert = require('assert');
const axios = require('axios');
const child_process = require('child_process');
const config = require('../../../config');
const make_config = require('../../../config/make_config');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See public_path_that_can_never_match_stops_the_start.md.
describe('Public path that can never match stops the start | stories', function () {

    this.timeout(30000);

    // Loads the configuration, as the start does first, with these variables.
    function load_config(vars) {
        return child_process.spawnSync(process.execPath, ['-e', 'require("./config")'], {
            cwd: ROOT,
            env: {...process.env, ...vars},
            encoding: 'utf8',
        });
    }

    it('stops the start, naming the variable, the entry and what to write', function () {
        for (const [vars, message] of [
            [{AUTHWALL_PUBLIC_PATHS: '/favicon.ico,lib/*'}, 'AUTHWALL_PUBLIC_PATHS: "lib/*" never matches a request, whose path starts with "/": write "/lib/*"'],
            [{AUTHWALL_PUBLIC_PATHS: '/lib/*.js'}, 'AUTHWALL_PUBLIC_PATHS: "/lib/*.js" never matches a request, since "*" stands for the rest of a path only as a final "/*", as in "/lib/*"'],
            [{AUTHWALL_PUBLIC_PATHS: '/lib/**'}, 'AUTHWALL_PUBLIC_PATHS: "/lib/**" never matches a request, since "*" stands for the rest of a path only as a final "/*", as in "/lib/*"'],
            [{AUTHWALL_PUBLIC_PATHS: '/docs/../lib/*'}, 'AUTHWALL_PUBLIC_PATHS: "/docs/../lib/*" never matches a request, whose path has no "." or ".." segment, no "//" and no "\\"'],
            [{AUTHWALL_PUBLIC_PATHS: '/files/report%202026.pdf'}, 'AUTHWALL_PUBLIC_PATHS: "/files/report%202026.pdf" never matches a request, whose path is matched decoded: write "/files/report 2026.pdf"'],
            [{AUTHWALL_PUBLIC_PATHS: '/pricing?plan=pro'}, 'AUTHWALL_PUBLIC_PATHS: "/pricing?plan=pro" never matches a request, whose path is matched without its query: write "/pricing"'],
            [{AUTHWALL_OPTIONAL_AUTH_PATHS: '/,landing/*'}, 'AUTHWALL_OPTIONAL_AUTH_PATHS: "landing/*" never matches a request, whose path starts with "/": write "/landing/*"'],
        ]) {
            const run = load_config(vars);
            const output = run.stdout + run.stderr;
            assert.notStrictEqual(run.status, 0, output);
            assert.ok(output.includes(message), output);
        }
    });

    it('loads exact paths and /* prefixes as written', function () {
        const loaded = make_config({
            ...process.env,
            AUTHWALL_PUBLIC_PATHS: '/favicon.ico, /lib/*;/files/report 2026.pdf',
            AUTHWALL_OPTIONAL_AUTH_PATHS: '/,/landing/*',
        });
        assert.deepStrictEqual(loaded.public_paths, ['/favicon.ico', '/lib/*', '/files/report 2026.pdf']);
        assert.deepStrictEqual(loaded.optional_auth_paths, ['/', '/landing/*']);
    });

    it('opens /lib/app.js to a visitor, written as the start asks', async function () {
        config.public_paths = make_config({...process.env, AUTHWALL_PUBLIC_PATHS: '/lib/*'}).public_paths;
        const response = await axios.get('/lib/app.js', {baseURL: config.public_url, maxRedirects: 0, validateStatus: () => true});
        assert.strictEqual(response.status, 200);
        assert.strictEqual(response.data.echo_server, 'authwall_testing_echo_server');
    });

});
