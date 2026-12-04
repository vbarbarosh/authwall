// Whether a query failed because the database broke a deadlock by rolling
// its transaction back, as each database reports it: two transactions each
// waiting for a lock the other holds. SQLite writes one transaction at a
// time and has none.
function is_deadlock(error)
{
    switch (error?.code) {
    case 'ER_LOCK_DEADLOCK':  // MySQL
    case '40P01':             // PostgreSQL, deadlock_detected
        return true;
    default:
        return false;
    }
}

module.exports = is_deadlock;
