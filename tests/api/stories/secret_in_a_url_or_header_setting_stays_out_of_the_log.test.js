const assert = require('assert');
const child_process = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See secret_in_a_url_or_header_setting_stays_out_of_the_log.md.
describe('A secret in a URL or header setting stays out of the log | stories', function () {

    this.timeout(30000);

    const SECRET = 'Winter-SECRET-1';
    const SUMMARY = 'console.log(require("./src/helpers/render/render_config_summary")(require("./config")).join("\\n"))';

    // Loads the configuration with these variables, as the start does first,
    // and prints its summary, as the start does next; or runs a script of
    // bin/ with them.
    function start(vars, args = ['-e', SUMMARY]) {
        const run = child_process.spawnSync(process.execPath, args, {
            cwd: ROOT,
            env: {...process.env, AUTHWALL_PUBLIC_URL: 'https://notes.example.com', AUTHWALL_SEED: '', AUTHWALL_SEED_FILE: '', ...vars},
            encoding: 'utf8',
        });
        return {status: run.status, output: run.stdout + run.stderr};
    }

    it('an upstream at Authwall\'s own address is refused by its origin alone, with no password or key of its URL (AW-178)', function () {
        for (const [upstream, message] of [
            [`http://app:${SECRET}@127.0.0.1:3000/hook?key=${SECRET}`, 'AUTHWALL_UPSTREAM_URL http://127.0.0.1:3000 is Authwall\'s own address, where it listens'],
            [`https://app:${SECRET}@notes.example.com/hook?key=${SECRET}`, 'AUTHWALL_UPSTREAM_URL https://notes.example.com is AUTHWALL_PUBLIC_URL\'s origin, Authwall itself'],
        ]) {
            const run = start({LISTEN: '127.0.0.1', PORT: '3000', AUTHWALL_UPSTREAM_URL: upstream});
            assert.notStrictEqual(run.status, 0, run.output);
            assert.ok(run.output.includes(message), run.output);
            assert.ok(!run.output.includes('SECRET'), run.output);
        }
    });

    it('a value written into AUTHWALL_UNSET_HEADERS is refused by the number of its entry, and the setting is named (AW-179)', function () {
        const run = start({AUTHWALL_UNSET_HEADERS: `X-Forwarded-User;X-Api-Key=${SECRET}`});
        assert.notStrictEqual(run.status, 0, run.output);
        assert.ok(run.output.includes('AUTHWALL_UNSET_HEADERS entry 2 must be a header name of letters, digits and -, with no value: Header-Name'), run.output);
        assert.ok(!run.output.includes('SECRET'), run.output);
    });

    it('the summary of a start shows the upstream with no password, no token, no query and no fragment', function () {
        for (const [upstream, shown] of [
            [`http://app:${SECRET}@10.0.0.5:8080/hook?key=${SECRET}#${SECRET}`, '→ http://app:***@10.0.0.5:8080/hook?***#***'],
            [`http://${SECRET}@10.0.0.5:8080`, '→ http://***@10.0.0.5:8080/'],
            ['http://10.0.0.5:8080/app', '→ http://10.0.0.5:8080/app'],
        ]) {
            const run = start({AUTHWALL_UPSTREAM_URL: upstream});
            assert.strictEqual(run.status, 0, run.output);
            assert.ok(run.output.includes(`🧭 Upstream: direct ${shown}`), run.output);
            assert.ok(!run.output.includes('SECRET'), run.output);
        }
    });

    it('the database line shows no password, in the URL\'s query too (AW-148)', function () {
        for (const [database, shown] of [
            [`postgres://authwall:${SECRET}@db:5432/authwall`, 'PostgreSQL postgres://authwall:***@db:5432/authwall'],
            [`postgres://db/authwall?password=${SECRET}&sslpassword=${SECRET}`, 'PostgreSQL postgres://db/authwall?***'],
            [`mysql://root:${SECRET}@db:3306/authwall?ssl=${SECRET}`, 'MySQL mysql://root:***@db:3306/authwall?***'],
        ]) {
            const run = start({AUTHWALL_DB: database});
            assert.strictEqual(run.status, 0, run.output);
            assert.ok(run.output.includes(`🗄️ Database: ${shown}`), run.output);
            assert.ok(!run.output.includes('SECRET'), run.output);
        }
    });

    it('a database URL that does not parse, its port mistyped or a # in its password, stops the start and bin/migrate by the name of its variable (AW-148)', function () {
        for (const database of [`mysql://root:${SECRET}@db:33O6/authwall`, `postgres://authwall:${SECRET}#1@db:5432/authwall`]) {
            for (const args of [undefined, ['bin/migrate'], ['bin/migrate-rollback']]) {
                const run = start({AUTHWALL_DB: database}, args);
                assert.notStrictEqual(run.status, 0, run.output);
                assert.ok(run.output.includes('AUTHWALL_DB is not a URL a database driver can read: check its host and its port, and write a #, ? or / of the password as %23, %3F or %2F'), run.output);
                assert.ok(!run.output.includes('SECRET'), run.output);
            }
        }
    });

});
