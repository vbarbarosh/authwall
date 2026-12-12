const assert = require('assert');
const bcrypt = require('bcrypt');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See seed_read_another_way_stops_the_start.md.
describe('A seed read another way than it was written stops the start | stories', function () {

    this.timeout(30000);

    // Loads the configuration, as the start does first, with this seed, and
    // prints the seed users it read: each one's name, the length of the
    // password and the addresses.
    function load_config(env) {
        const script = 'console.log("SEED " + JSON.stringify(require("./config").seed_users.map(v => [v.username, (v.password ?? "").length, v.email])))';
        return child_process.spawnSync(process.execPath, ['-e', script], {
            cwd: ROOT,
            env: {...process.env, AUTHWALL_SEED: '', AUTHWALL_SEED_FILE: '', ...env},
            encoding: 'utf8',
        });
    }

    function seed_file_with_hash(dir, password_hash) {
        const file = path.join(dir, 'seed.json');
        fs.writeFileSync(file, JSON.stringify([{username: 'admin', emails: ['admin@myapp.test'], password_hash}]));
        return file;
    }

    it('a password with ":" in it is not cut at the ":"', function () {
        const run = load_config({AUTHWALL_SEED: 'ops:pass-1:ops@myapp.test;admin:Winter:PASSWORD-1:admin@myapp.test'});
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes('AUTHWALL_SEED: entry 2 has more than three fields'), output);
        assert.ok(!output.includes('PASSWORD') && !output.includes('Winter') && !output.includes('SEED ['), output);
    });

    it('addresses separated by ";" do not become a user of their own', function () {
        const run = load_config({AUTHWALL_SEED: 'ops:Winter-PASSWORD-1:ops1@myapp.test;ops2@myapp.test'});
        const output = run.stdout + run.stderr;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes('AUTHWALL_SEED: entry 2 has no ":"'), output);
        assert.ok(!output.includes('PASSWORD') && !output.includes('ops2') && !output.includes('SEED ['), output);
    });

    it('an entry of two fields or of three reads as it did', function () {
        const run = load_config({AUTHWALL_SEED: 'alice:change-me-1;ops:change-me-2:ops1@myapp.test,ops2@myapp.test;:change-me-3:cara@myapp.test'});
        assert.strictEqual(run.status, 0, run.stdout + run.stderr);
        assert.ok(run.stdout.includes('SEED [["alice",11,[]],["ops",11,["ops1@myapp.test","ops2@myapp.test"]],["",11,["cara@myapp.test"]]]'), run.stdout);
    });

    it('a seed file hash the sign-in could never check stops the start', async function () {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-seed-'));
        const hash = await bcrypt.hash('Winter-PASSWORD-1', 4);
        try {
            for (const password_hash of [hash.replace('$2b$', '$2y$'), hash.replace('$04$', '$03$'), hash.replace('$04$', '$32$'), hash.replace('$04$', '$99$')]) {
                assert.strictEqual(await bcrypt.compare('Winter-PASSWORD-1', password_hash), false, password_hash.slice(0, 7));
                const run = load_config({AUTHWALL_SEED_FILE: seed_file_with_hash(dir, password_hash)});
                const output = run.stdout + run.stderr;
                assert.notStrictEqual(run.status, 0, password_hash.slice(0, 7));
                assert.ok(output.includes('user 1: "password_hash" is not a bcrypt hash Authwall can check'), output);
                assert.ok(!output.includes(password_hash.slice(7)), output);
            }
            for (const password_hash of [hash, hash.replace('$2b$', '$2a$')]) {
                assert.strictEqual(await bcrypt.compare('Winter-PASSWORD-1', password_hash), true, password_hash.slice(0, 7));
                const run = load_config({AUTHWALL_SEED_FILE: seed_file_with_hash(dir, password_hash)});
                assert.strictEqual(run.status, 0, run.stdout + run.stderr);
            }
        }
        finally {
            fs.rmSync(dir, {recursive: true});
        }
    });

});
