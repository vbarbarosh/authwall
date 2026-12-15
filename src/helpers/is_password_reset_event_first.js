const const_auth_event = require('./const/const_auth_event');
const const_auth_event_status = require('./const/const_auth_event_status');
const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');

// The wait before an address is mailed a reset again, as
// is_password_reset_mail_recent reads it.
const COOLDOWN_MS = 60*1000;

// Whether the reset event uid is the first written for the address within
// the wait: of two asks that both found the wait free, only the first mails
// (AW-10). Its mail goes after the answer, so the next ask comes before it.
async function is_password_reset_event_first(email_normalized, uid)
{
    const first = await db('auth_events')
        .where({event_type: const_auth_event.password_reset_requested, event_status: const_auth_event_status.success, identity_type: const_user_identity.email, identity_value_normalized: email_normalized})
        .where('created_at', '>', new Date(Date.now() - COOLDOWN_MS))
        .orderBy('id')
        .first('uid');
    return first?.uid === uid;
}

module.exports = is_password_reset_event_first;
