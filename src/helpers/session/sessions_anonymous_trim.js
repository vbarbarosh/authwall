const db = require('../../../db');

// A stranger's request may store a session (a CSRF token, an OAuth state, a
// refusal's sentence to show), and nothing limits how many strangers ask: a
// flood of them filled the disk faster than the rows expired. Past this many,
// the anonymous sessions used longest ago go, whatever the retention.
const ANONYMOUS_SESSIONS_MAX = 1000*1000;
const BATCH_SIZE = 1000;

// Removes the anonymous sessions past `max`, the ones used longest ago first
// (an anonymous row's expiry moves with its every use). Returns how many went.
async function sessions_anonymous_trim(max = ANONYMOUS_SESSIONS_MAX)
{
    const {total} = await db('sessions').whereNull('user_id').count({total: '*'}).first();
    const excess = Number(total) - max;
    if (excess <= 0) {
        return 0;
    }
    // The last row to go, so that a second process trimming at the same
    // time removes the same rows, not as many again.
    const last = await db('sessions')
        .whereNull('user_id')
        .orderBy([{column: 'expires_at'}, {column: 'id'}])
        .offset(excess - 1)
        .first('id', 'expires_at');
    if (!last) {
        return 0;
    }
    let removed = 0;
    while (true) {
        const ids = await db('sessions')
            .whereNull('user_id')
            .where(function () {
                this.where('expires_at', '<', last.expires_at)
                    .orWhere(function () {
                        this.where('expires_at', last.expires_at).where('id', '<=', last.id);
                    });
            })
            .orderBy([{column: 'expires_at'}, {column: 'id'}])
            .limit(BATCH_SIZE)
            .pluck('id');
        if (ids.length) {
            await db('sessions').whereIn('id', ids).delete();
            removed += ids.length;
        }
        if (ids.length < BATCH_SIZE) {
            return removed;
        }
    }
}

module.exports = sessions_anonymous_trim;
