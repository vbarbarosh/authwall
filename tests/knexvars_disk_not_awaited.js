// The suites' database settings, with no wait for the disk on SQLite. The
// file goes with the run, yet each commit waited until the disk had it: on a
// busy disk the 60 sign-ins of a story took longer than a test's 10 seconds.
// Each connection the pool opens is set so. MySQL and PostgreSQL keep their
// server's setting.
function knexvars_disk_not_awaited(knexvars)
{
    if (knexvars.client !== 'better-sqlite3') {
        return knexvars;
    }
    return {...knexvars, pool: {...knexvars.pool, afterCreate: synchronous_off}};
}

function synchronous_off(conn, done)
{
    conn.pragma('synchronous = OFF');
    done(null, conn);
}

module.exports = knexvars_disk_not_awaited;
