// That a table exists, as MySQL and PostgreSQL name it in any language
// their administrator sets for their messages (lc_messages). SQLite's
// words are English only, and its code says nothing more than an error.
const DUPLICATE_TABLE_CODES = ['ER_TABLE_EXISTS_ERROR', '42P07'];

// knex's own lock, held; on MySQL, the lock by name of the migrations
// another run holds (migrations_run_in_turn.js); or knex's own table made
// by another copy between this one's look and its create: each database
// says it exists. PostgreSQL may instead refuse a name in its catalog that
// the other create took that moment, the table's row type (pg_type) or
// the sequence of its id (pg_class), or say that row type exists. A table
// of a migration that exists is no race: it stops the start as it is.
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

// PostgreSQL's refusal of a name in its catalog that the other create
// took: its unique_violation in one of its catalog tables, that create not
// ended yet; or its duplicate_object, the table's row type found made, that
// create ended between this one's look at the table's name and its look at
// the type's. Races of knex's two creates on empty databases gave these,
// and the table found made, and no other answer.
function is_postgres_catalog_name_taken(error)
{
    if (error.code === '42710') {
        return true;
    }
    return (error.code === '23505') && (error.schema === 'pg_catalog');
}

module.exports = is_migrations_race;
