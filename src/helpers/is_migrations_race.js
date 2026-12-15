// That a table exists, as MySQL and PostgreSQL name it in any language
// their administrator sets for their messages (lc_messages). SQLite's
// words are English only, and its code says nothing more than an error.
const DUPLICATE_TABLE_CODES = ['ER_TABLE_EXISTS_ERROR', '42P07'];

// knex's own lock, held; on MySQL, the lock by name of the migrations
// another run holds (migrations_run_in_turn.js); or knex's own table made
// by another copy between this one's look and its create: each database
// says it exists. PostgreSQL may instead refuse a name in its catalog that
// the other create took that moment: the table's row type (pg_type), or
// the sequence of its id (pg_class). A table of a migration that exists is
// no race: it stops the start as it is.
function is_migrations_race(error)
{
    if ((error.name === 'MigrationLocked') || (error.name === 'MigrationsLockByNameHeld')) {
        return true;
    }
    return /create table [`"]knex_migrations(_lock)?[`"]/.test(error.message)
        && (is_duplicate_table(error) || is_postgres_catalog_name_taken(error));
}

function is_duplicate_table(error)
{
    if (error.code === 'SQLITE_ERROR') {
        return /already exists/.test(error.message);
    }
    return DUPLICATE_TABLE_CODES.includes(error.code);
}

// PostgreSQL's unique_violation in one of its own catalog tables.
function is_postgres_catalog_name_taken(error)
{
    return (error.code === '23505') && (error.schema === 'pg_catalog');
}

module.exports = is_migrations_race;
