const db = require('../../db');
const send_email = require('./send_email');

// A mail that never left reached no one, and neither did the token it
// carried: the token's row goes with the failure. A resend wait reads the
// newest row of the address, so it never counts a mail that was not sent.
// The failure itself goes on to the caller.
async function send_email_or_remove_row(params, table, where)
{
    try {
        await send_email(params);
    }
    catch (error) {
        await db(table).where(where).delete();
        throw error;
    }
}

module.exports = send_email_or_remove_row;
