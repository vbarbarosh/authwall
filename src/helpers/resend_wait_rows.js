const db = require('../../db');

// The rows that hold the wait before another letter: those written for
// `where` within the last `wait_ms`, the first of them first. That one's
// letter went; one after it is an ask made at the same moment, about to take
// its own back (claim_resend_wait).
function resend_wait_rows(table, where, wait_ms)
{
    return db(table)
        .where(where)
        .where('created_at', '>', new Date(Date.now() - wait_ms))
        .orderBy('id');
}

module.exports = resend_wait_rows;
