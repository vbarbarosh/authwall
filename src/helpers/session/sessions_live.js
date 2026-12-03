const config = require('../../../config');
const db = require('../../../db');

// The session rows that still sign someone in at `now`: before their expiry,
// and within their deadline from the sign-in, however often they were used
// (AW-29). The store, the sockets and the sessions list read the same rows.
function sessions_live(now)
{
    return db('sessions')
        .where('expires_at', '>', now)
        .where('created_at', '>', new Date(now.getTime() - config.cookie.max_age_days*86400000));
}

module.exports = sessions_live;
