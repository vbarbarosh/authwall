const const_auth_event = require('./const/const_auth_event');
const const_auth_event_status = require('./const/const_auth_event_status');
const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');

// The wait before an address is mailed a reset again, as a magic link's:
// a mail a minute at most, whoever asks and from however many IP addresses.
const COOLDOWN_MS = 60*1000;

// Whether a reset was mailed to the address within the wait (AW-137). Read
// from the mails sent, the reset events, which a recovery that deletes the
// links does not take back; a mail that failed left none, and holds no wait.
async function is_password_reset_mail_recent(email_normalized)
{
    const recent = await db('auth_events')
        .where({event_type: const_auth_event.password_reset_requested, event_status: const_auth_event_status.success, identity_type: const_user_identity.email, identity_value_normalized: email_normalized})
        .where('created_at', '>', new Date(Date.now() - COOLDOWN_MS))
        .first('id');
    return Boolean(recent);
}

module.exports = is_password_reset_mail_recent;
