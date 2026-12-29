const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const knex = require('knex');
const knexfile = require('../../../knexfile');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See rollback_names_what_goes_and_waits_for_yes.md.
describe('Rollback names what goes and waits for --yes | stories', function () {

    this.timeout(30000);

    it('bin/migrate-rollback alone names the latest batch, newest first, rolls nothing back and exits 1', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'app.sqlite3');
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')).sort());
        assert.strictEqual((await run_bin('migrate', [], file)).code, 0);

        const asked = await run_bin('migrate-rollback', [], file);
        assert.strictEqual(asked.code, 1, asked.output);
        const listed = [...files].reverse().map(v => `  ${v}\n`).join('');
        assert.strictEqual(asked.output, `🗄️ SQLite 3 ${file}\nBatch 1: ${files.length} would be rolled back, each table they made dropped with its rows:\n${listed}Nothing was rolled back: run bin/migrate-rollback --yes to roll them back\n`);
        assert.deepStrictEqual(await read_applied(file), files);
    });

    it('bin/migrate-rollback --yes rolls the latest batch back', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'app.sqlite3');
        assert.strictEqual((await run_bin('migrate', [], file)).code, 0);

        const rolled_back = await run_bin('migrate-rollback', ['--yes'], file);
        assert.strictEqual(rolled_back.code, 0, rolled_back.output);
        assert.match(rolled_back.output, /\nBatch 1: \d+ rolled back\n/);
        assert.deepStrictEqual(await read_applied(file), []);
    });

    it('bin/migrate-rollback on a database with nothing to roll back says so and exits 0, asked or not', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'app.sqlite3');
        await fs.writeFile(file, '');
        for (const args of [[], ['--yes']]) {
            const run = await run_bin('migrate-rollback', args, file);
            assert.strictEqual(run.code, 0, run.output);
            assert.strictEqual(run.output, `🗄️ SQLite 3 ${file}\nNothing to roll back\n`);
        }
    });

    it('bin/migrate-rollback with another argument says how to run it and changes nothing', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'app.sqlite3');
        const files = await fs.readdir(path.join(ROOT, 'db/migrations')).then(v => v.filter(vv => vv.endsWith('.js')).sort());
        assert.strictEqual((await run_bin('migrate', [], file)).code, 0);
        for (const args of [['-y'], ['yes'], ['--yes', '--yes'], ['--yes', 'now']]) {
            const run = await run_bin('migrate-rollback', args, file);
            assert.strictEqual(run.code, 1, run.output);
            assert.strictEqual(run.output, 'Usage: bin/migrate-rollback [--yes]\n');
        }
        assert.deepStrictEqual(await read_applied(file), files);
    });

});

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-rollback-'));
    return {path: dir_path, [Symbol.asyncDispose]: () => fs.rm(dir_path, {recursive: true, force: true})};
}

async function read_applied(file)
{
    const db = knex({...knexfile.sqlite, connection: {filename: file}});
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
    return await db('knex_migrations').orderBy('id').pluck('name');
}

// A script of bin/ on this SQLite file, with none of this run's AUTHWALL_
// settings but a secret, which it would otherwise write to data/secret.key.
function run_bin(name, args, file)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const env = {...clean_env, AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_DB: `sqlite://${file}`};
    return new Promise(function (resolve) {
        const chunks = [];
        const child = child_process.spawn(path.join(ROOT, 'bin', name), args, {cwd: ROOT, env});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, output: Buffer.concat(chunks).toString()});
        });
    });
}
