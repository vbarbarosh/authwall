const db = require('../db');

// Runs `fn` while the database refuses each statement `is_refused` takes:
// that statement fails, and the app does what it does then. knex tells of
// a statement before it sends it, and an error thrown there fails it, on
// SQLite, MySQL and PostgreSQL alike. A trigger that refuses would change
// the schema, which MySQL commits at once, the test's transaction with it.
async function queries_refuse(is_refused, fn)
{
    db.on('query', query_refuse);
    try {
        return await fn();
    }
    finally {
        db.removeListener('query', query_refuse);
    }

    function query_refuse(query) {
        if (is_refused(query)) {
            throw new Error(`Refused by the test: ${query.sql}`);
        }
    }
}

module.exports = queries_refuse;
