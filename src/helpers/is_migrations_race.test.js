const assert = require('assert');
const is_migrations_race = require('./is_migrations_race');

const PG_LOCK_TABLE = 'create table "knex_migrations_lock" ("index" serial primary key, "is_locked" integer)';
const PG_TABLE = 'create table "knex_migrations" ("id" serial primary key, "name" varchar(255), "batch" integer, "migration_time" timestamptz)';
const MYSQL_LOCK_TABLE = 'create table `knex_migrations_lock` (`index` int unsigned not null auto_increment primary key, `is_locked` int)';
const SQLITE_TABLE = 'create table `knex_migrations` (`id` integer not null primary key autoincrement, `name` varchar(255), `batch` integer, `migration_time` datetime)';

// The errors as knex throws them: the statement, " - ", the driver's words,
// and the driver's fields kept.
describe('is_migrations_race', function () {

    it('takes knex\'s lock held for a race', function () {
        assert.strictEqual(is_migrations_race(Object.assign(new Error('Migration table is already locked'), {name: 'MigrationLocked'})), true);
    });

    it('takes the lock by name of the migrations held, on MySQL, for a race', function () {
        assert.strictEqual(is_migrations_race(Object.assign(new Error('The lock by name authwall_migrations:authwall is held'), {name: 'MigrationsLockByNameHeld'})), true);
    });

    it('takes knex\'s table made by another copy for a race, in the words of each engine', function () {
        const errors = [
            knex_error(SQLITE_TABLE, 'table `knex_migrations` already exists', {code: 'SQLITE_ERROR'}),
            knex_error(MYSQL_LOCK_TABLE, 'Table \'knex_migrations_lock\' already exists', {code: 'ER_TABLE_EXISTS_ERROR'}),
            knex_error(PG_TABLE, 'relation "knex_migrations" already exists', {code: '42P07', schema: undefined}),
        ];
        for (const error of errors) {
            assert.strictEqual(is_migrations_race(error), true, error.message);
        }
    });

    it('takes it for a race in the language the server\'s administrator set', function () {
        const errors = [
            knex_error(MYSQL_LOCK_TABLE, 'Tabelle \'knex_migrations_lock\' bereits vorhanden', {code: 'ER_TABLE_EXISTS_ERROR'}),
            knex_error(PG_TABLE, 'Relation »knex_migrations« existiert bereits', {code: '42P07', schema: undefined}),
            knex_error(PG_TABLE, 'Typ »knex_migrations« existiert bereits', {code: '42710', schema: undefined}),
        ];
        for (const error of errors) {
            assert.strictEqual(is_migrations_race(error), true, error.message);
        }
    });

    it('takes a name PostgreSQL refuses in its catalog on knex\'s own create for a race', function () {
        const errors = [
            knex_error(PG_TABLE, 'duplicate key value violates unique constraint "pg_type_typname_nsp_index"', {code: '23505', schema: 'pg_catalog', table: 'pg_type', constraint: 'pg_type_typname_nsp_index'}),
            knex_error(PG_TABLE, 'duplicate key value violates unique constraint "pg_class_relname_nsp_index"', {code: '23505', schema: 'pg_catalog', table: 'pg_class', constraint: 'pg_class_relname_nsp_index'}),
            knex_error(PG_LOCK_TABLE, 'duplicate key value violates unique constraint "pg_class_relname_nsp_index"', {code: '23505', schema: 'pg_catalog', table: 'pg_class', constraint: 'pg_class_relname_nsp_index'}),
        ];
        for (const error of errors) {
            assert.strictEqual(is_migrations_race(error), true, error.message);
        }
    });

    // As a start stopped by it printed it: the other create ended between
    // this one's look at the table's name and its look at the row type's.
    it('takes the row type PostgreSQL finds made by the other create, on knex\'s own create, for a race', function () {
        const errors = [
            knex_error(PG_TABLE, 'type "knex_migrations" already exists', {code: '42710', schema: undefined, table: undefined, constraint: undefined, file: 'pg_type.c', line: '435', routine: 'TypeCreate'}),
            knex_error(PG_LOCK_TABLE, 'type "knex_migrations_lock" already exists', {code: '42710', schema: undefined, table: undefined, constraint: undefined, file: 'pg_type.c', line: '435', routine: 'TypeCreate'}),
        ];
        for (const error of errors) {
            assert.strictEqual(is_migrations_race(error), true, error.message);
        }
    });

    it('takes no other error for a race', function () {
        const errors = [
            knex_error('create table "users" ("id" serial primary key)', 'relation "users" already exists', {code: '42P07'}),
            knex_error('create table "users" ("id" serial primary key)', 'type "users" already exists', {code: '42710'}),
            knex_error('create table "users" ("id" serial primary key)', 'duplicate key value violates unique constraint "pg_class_relname_nsp_index"', {code: '23505', schema: 'pg_catalog', table: 'pg_class'}),
            knex_error(PG_TABLE, 'permission denied for schema public', {code: '42501'}),
            knex_error('insert into "knex_migrations_lock" ("is_locked") values (0)', 'duplicate key value violates unique constraint "knex_migrations_lock_pkey"', {code: '23505', schema: 'public', table: 'knex_migrations_lock'}),
            Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {code: 'ECONNREFUSED'}),
        ];
        for (const error of errors) {
            assert.strictEqual(is_migrations_race(error), false, error.message);
        }
    });

});

function knex_error(sql, message, fields)
{
    return Object.assign(new Error(`${sql} - ${message}`), fields);
}
