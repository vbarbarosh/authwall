const Database = require('better-sqlite3');
const assert = require('assert');
const child_process = require('child_process');
const config = require('../../../config');
const db_from_knexvars = require('../../../src/helpers/db_from_knexvars');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const RO_USER = 'authwall_ro';
const RO_PASSWORD = 'ro-S3CRET-pw';

// Root writes any file whatever its mode, and CI runs the suite as root:
// Authwall then starts as nobody, and the folder and the file are handed to
// it before their mode is taken away, as on a volume its user cannot write.
// It starts from a copy of the app whose data folder is nobody's: the
// checkout's is root's, and a data folder it cannot write stops the start
// before the database is looked at.
const NOBODY = (process.getuid() === 0) ? {uid: 65534, gid: 65534} : null;

// See unwritable_database_stops_the_start.md.
describe('Unwritable database stops the start | stories', function () {

    this.timeout(30000);

    // What is made read-only, in the folder of the file: the file, or the
    // folder itself, so no journal can be made beside the file. A migration
    // still to apply meets the check first, not the driver's refusal.
    for (const {title, read_only_path, mode, migration_to_apply} of [
        {title: 'a read-only file', read_only_path: 'db.sqlite3', mode: 0o400, migration_to_apply: false},
        {title: 'a file in a read-only directory', read_only_path: '.', mode: 0o500, migration_to_apply: false},
        {title: 'a read-only file with a migration to apply', read_only_path: 'db.sqlite3', mode: 0o400, migration_to_apply: true},
    ]) {
        it(`stops the start, naming the SQLite file: ${title}`, async function () {
            await using dir = await make_temp_dir();
            const file = path.join(dir.path, 'db.sqlite3');
            const migrate = await run_node(['bin/migrate'], {AUTHWALL_DB: `sqlite://${file}`, AUTHWALL_SECRET: 'a'.repeat(32)});
            assert.strictEqual(migrate.code, 0, migrate.output);
            if (migration_to_apply) {
                const sqlite = new Database(file);
                sqlite.exec('DELETE FROM knex_migrations WHERE id = (SELECT MAX(id) FROM knex_migrations)');
                sqlite.close();
            }
            if (NOBODY) {
                await fs.chown(dir.path, NOBODY.uid, NOBODY.gid);
                await fs.chown(file, NOBODY.uid, NOBODY.gid);
            }
            await fs.chmod(path.join(dir.path, read_only_path), mode);
            await using app = await make_app_copy(NOBODY);
            const run = await run_authwall(`sqlite://${file}`, NOBODY, app.path);
            assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
            assert.ok(run.output.includes(`AUTHWALL_DB: the SQLite file ${file} cannot be written (check its owner and mode, and its folder's)`), run.output.slice(-600));
        });
    }

    // No file yet: the start makes it. Its folder is read-only, or is not
    // there, as a path outside the data folder is in the Docker image.
    for (const {title, folder, mode} of [
        {title: 'a read-only directory', folder: '.', mode: 0o500},
        {title: 'a directory that is not there', folder: 'missing', mode: null},
    ]) {
        it(`stops the start, naming the SQLite file it cannot make: ${title}`, async function () {
            await using dir = await make_temp_dir();
            const file = path.join(dir.path, folder, 'db.sqlite3');
            if (NOBODY) {
                await fs.chown(dir.path, NOBODY.uid, NOBODY.gid);
            }
            if (mode !== null) {
                await fs.chmod(dir.path, mode);
            }
            await using app = await make_app_copy(NOBODY);
            const run = await run_authwall(`sqlite://${file}`, NOBODY, app.path);
            assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
            assert.ok(run.output.includes(`AUTHWALL_DB: the SQLite file ${file} cannot be made (check that its folder is there, and the folder's owner and mode)`), run.output.slice(-600));
        });
    }

    it('starts on a SQLite file it can write, and leaves nothing of the check', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        const migrate = await run_node(['bin/migrate'], {AUTHWALL_DB: `sqlite://${file}`, AUTHWALL_SECRET: 'a'.repeat(32)});
        assert.strictEqual(migrate.code, 0, migrate.output);
        const run = await run_authwall(`sqlite://${file}`);
        assert.ok(run.healthy, run.output.slice(-600));
        const sqlite = new Database(file, {readonly: true});
        const lock_rows = sqlite.prepare('SELECT is_locked FROM knex_migrations_lock').all();
        sqlite.close();
        assert.deepStrictEqual(lock_rows, [{is_locked: 0}]);
    });

    // On the suite's own MySQL or PostgreSQL database, migrated, as a user
    // granted SELECT only. Made on a connection of its own: the test's
    // transaction is never committed, and the start runs in another process.
    it('stops the start, naming the user and the database, never the password: MySQL, PostgreSQL', async function () {
        if (config.knexvars.custom.name === 'sqlite') {
            this.skip();
        }
        const url = new URL(process.env.AUTHWALL_DB);
        const database = decodeURIComponent(url.pathname.slice(1));
        await using _ = await make_read_only_user(database);
        url.username = RO_USER;
        url.password = RO_PASSWORD;
        // The suite's own database, which the app refuses to every start but
        // the suites' (tests/start_on_test_database.js).
        const run = await run_authwall(url.href, null, ROOT, 'tests/start_on_test_database.js');
        assert.ok(!run.healthy && run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`AUTHWALL_DB: user ${RO_USER} cannot write to database ${database} (check its grants, and that the database is not read-only)`), run.output.slice(-600));
        assert.ok(!run.output.includes(RO_PASSWORD), 'the password is printed');
    });

});

// A user of this database granted SELECT only, dropped when disposed.
async function make_read_only_user(database)
{
    const db = db_from_knexvars(config.knexvars);
    const mysql = (config.knexvars.custom.name === 'mysql');
    async function read_only_user_drop() {
        if (mysql) {
            await db.raw('DROP USER IF EXISTS ??@\'%\'', [RO_USER]);
            return;
        }
        if (await db('pg_roles').where({rolname: RO_USER}).first()) {
            await db.raw('DROP OWNED BY ??', [RO_USER]);
            await db.raw('DROP ROLE ??', [RO_USER]);
        }
    }
    await read_only_user_drop();
    if (mysql) {
        await db.raw('CREATE USER ??@\'%\' IDENTIFIED BY ?', [RO_USER, RO_PASSWORD]);
        await db.raw('GRANT SELECT ON ??.* TO ??@\'%\'', [database, RO_USER]);
    }
    else {
        await db.raw(`CREATE ROLE ?? LOGIN PASSWORD '${RO_PASSWORD}'`, [RO_USER]);
        await db.raw('GRANT USAGE ON SCHEMA public TO ??', [RO_USER]);
        await db.raw('GRANT SELECT ON ALL TABLES IN SCHEMA public TO ??', [RO_USER]);
    }
    return {
        [Symbol.asyncDispose]: async function () {
            await read_only_user_drop();
            await db.destroy();
        },
    };
}

// Authwall started on this database, until its health check answers: by
// src/index.js, or by a script that starts it so.
async function run_authwall(authwall_db, user = null, cwd = ROOT, script = 'src/index.js')
{
    const port = await find_free_port();
    const env = {AUTHWALL_DB: authwall_db, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port)};
    return run_node([script], env, `http://127.0.0.1:${port}/auth/health`, user, cwd);
}

// The app to start as this user: the checkout itself for no user, else a
// copy whose empty data folder is the user's.
async function make_app_copy(user)
{
    if (!user) {
        return {path: ROOT, [Symbol.asyncDispose]: async function () {}};
    }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-db-app-'));
    await fs.chmod(dir, 0o755);
    for (const name of ['src', 'config', 'db', 'design', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    await fs.mkdir(path.join(dir, 'data'));
    await fs.chown(path.join(dir, 'data'), user.uid, user.gid);
    return {
        path: dir,
        [Symbol.asyncDispose]: async function () {
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-db-ro-'));
    return {
        path: dir_path,
        [Symbol.asyncDispose]: async function () {
            await fs.chmod(dir_path, 0o700);
            await fs.rm(dir_path, {recursive: true, force: true});
        },
    };
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}

// Node with none of this run's AUTHWALL_ settings, only the case's, as this
// user when one is given, in cwd. A server is sent SIGTERM once its
// health_url answers 200.
function run_node(args, env, health_url = null, user = null, cwd = ROOT)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return new Promise(function (resolve) {
        const chunks = [];
        let healthy = false;
        const child = child_process.spawn(process.execPath, args, {cwd, env: {...clean_env, ...env}, ...user});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, healthy, output: Buffer.concat(chunks).toString()});
        });
        if (health_url) {
            health_wait_tick();
        }
        async function health_wait_tick() {
            const response = await fetch(health_url).catch(() => null);
            if (response?.status === 200) {
                healthy = true;
                child.kill('SIGTERM');
                return;
            }
            if (child.exitCode === null) {
                setTimeout(health_wait_tick, 100);
            }
        }
    });
}
