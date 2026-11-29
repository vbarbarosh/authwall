// knex's own lock, held; or knex's own table made by another copy between
// this one's look and its create: SQLite and MySQL say it already exists.
// PostgreSQL says so, or refuses a name in its catalog that the other
// create took that moment: the table's row type (pg_type), or the sequence
// of its id (pg_class). A table of a migration that exists is no race: it
// stops the start as it is.
function is_migrations_race(error)
{
    if (error.name === 'MigrationLocked') {
        return true;
    }
    return /create table [`"]knex_migrations(_lock)?[`"]/.test(error.message)
        && (/already exists/.test(error.message) || is_postgres_catalog_name_taken(error));
}

// PostgreSQL's unique_violation in one of its own catalog tables.
function is_postgres_catalog_name_taken(error)
{
    return (error.code === '23505') && (error.schema === 'pg_catalog');
}

module.exports = is_migrations_race;
