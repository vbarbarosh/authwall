const Database = require('better-sqlite3');
const assert = require('assert');
const db_from_knexvars = require('./db_from_knexvars');
const fs = require('fs/promises');
const knexfile = require('../../knexfile');
const os = require('os');
const path = require('path');

describe('db_from_knexvars', function () {

    let umask = null;

    beforeEach(function () {
        umask = process.umask(0o022);
    });

    afterEach(function () {
        process.umask(umask);
    });

    // AW-169: SQLite made it 0644 under umask 022, readable by every user.
    it('makes a new SQLite file readable by its owner only', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        const db = db_from_knexvars({...knexfile.sqlite, connection: {filename: file}});
        await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
        await db.raw('CREATE TABLE t (v INTEGER)');
        await db('t').insert({v: 1});
        assert.strictEqual((await fs.stat(file)).mode & 0o777, 0o600);
    });

    it('names the setting when the folder of a new SQLite file is not there', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'missing', 'db.sqlite3');
        assert.throws(() => db_from_knexvars({...knexfile.sqlite, connection: {filename: file}}), {
            message: `AUTHWALL_DB: the SQLite file ${file} cannot be made (check that its folder is there, and the folder's owner and mode)`,
        });
    });

    it('keeps the mode and the data of an existing file', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        const first = db_from_knexvars({...knexfile.sqlite, connection: {filename: file}});
        await first.raw('CREATE TABLE t (v INTEGER)');
        await first('t').insert({v: 1});
        await first.destroy();
        await fs.chmod(file, 0o640);
        const db = db_from_knexvars({...knexfile.sqlite, connection: {filename: file}});
        await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
        assert.deepStrictEqual(await db('t').pluck('v'), [1]);
        assert.strictEqual((await fs.stat(file)).mode & 0o777, 0o640);
    });

    // AW-210: SQLite keeps a transaction whose COMMIT it refused, and knex
    // sent no ROLLBACK: every later BEGIN failed on its one connection.
    it('takes back a transaction SQLite refused at its COMMIT, and runs the next one', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        const db = db_from_knexvars({...knexfile.sqlite, connection: {filename: file}});
        await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
        await db.raw('CREATE TABLE parents (id INTEGER PRIMARY KEY)');
        await db.raw('CREATE TABLE children (parent_id INTEGER REFERENCES parents (id) DEFERRABLE INITIALLY DEFERRED)');

        async function orphan_insert(trx) {
            await trx('children').insert({parent_id: 1});
        }
        await assert.rejects(db.transaction(orphan_insert), {message: 'COMMIT; - FOREIGN KEY constraint failed'});
        await db.transaction(async function (trx) {
            await trx('parents').insert({id: 2});
            await trx('children').insert({parent_id: 2});
        });
        const other = db_from_knexvars({...knexfile.sqlite, connection: {filename: file}});
        await using __ = {[Symbol.asyncDispose]: () => other.destroy()};
        assert.deepStrictEqual(await other('children').pluck('parent_id'), [2]);
    });

    // SQLite refuses the first write of a transaction that has read, where
    // another program writes: "database is locked", with no wait.
    it('takes its turn to write as a transaction begins, before it reads', async function () {
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'db.sqlite3');
        const db = db_from_knexvars({...knexfile.sqlite, connection: {filename: file}});
        await using _ = {[Symbol.asyncDispose]: () => db.destroy()};
        await db.raw('CREATE TABLE t (v INTEGER)');
        const other = new Database(file, {timeout: 0});
        await using __ = {[Symbol.asyncDispose]: async () => other.close()};
        await db.transaction(async function (trx) {
            await trx('t').first();
            assert.throws(() => other.exec('BEGIN IMMEDIATE'), {code: 'SQLITE_BUSY'});
            await trx('t').insert({v: 1});
        });
        other.exec('INSERT INTO t VALUES (2)');
        assert.deepStrictEqual(await db('t').pluck('v'), [1, 2]);
    });

});

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-db-file-'));
    return {path: dir_path, [Symbol.asyncDispose]: () => fs.rm(dir_path, {recursive: true, force: true})};
}
