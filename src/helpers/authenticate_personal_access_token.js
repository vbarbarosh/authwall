const account_access_refusal = require('./account_access_refusal');
const config = require('../../config');
const db = require('../../db');
const normalize_text = require('./normalize/normalize_text');
const personal_access_token_hash = require('./personal_access_token_hash');
const session_email_verification = require('./models/session_email_verification');

const TOUCH_MIN_INTERVAL_MS = 5*60*1000;
// The sizes of personal_access_tokens.last_used_ip and last_used_ua.
const LAST_USED_IP_LENGTH = 45;
const LAST_USED_UA_LENGTH = 512;

// Validates a bearer token presented over HTTP or WS-upgrade and, on success,
// touches the row's last_used_* columns. Returns one of:
//   {kind: 'invalid'}
//   {kind: 'unverified_email'}     // credential matched, owner not yet verified
//   {kind: 'refused', error}       // credential matched, the access rules refuse its owner
//   {kind: 'ok', user_id, user_uid, personal_access_token_uid}
async function authenticate_personal_access_token({token, ip = null, ua = null, now = new Date()})
{
    const token_hash = personal_access_token_hash(token);
    const personal_access_token = await db('personal_access_tokens')
        .where({token_hash})
        .whereNull('revoked_at')
        .where(function () {
            this.whereNull('expires_at').orWhere('expires_at', '>', now);
        })
        .first();

    if (!personal_access_token) {
        return {kind: 'invalid'};
    }

    const user = await db('users').where({id: personal_access_token.user_id}).first();
    if (!user) {
        return {kind: 'invalid'};
    }

    // The same live decision a session gets (M-03).
    if (config.confirm_email.required && !(await session_email_verification(user.id)).email_verified_at) {
        return {kind: 'unverified_email'};
    }

    const refusal = await account_access_refusal(user.id);
    if (refusal) {
        return {kind: 'refused', error: refusal.error};
    }

    await touch(personal_access_token, {ip, ua, now});

    return {
        kind: 'ok',
        user_id: user.id,
        user_uid: user.uid,
        personal_access_token_uid: personal_access_token.uid,
    };
}

async function touch(personal_access_token, {ip, ua, now})
{
    const last_used_at = personal_access_token.last_used_at && new Date(personal_access_token.last_used_at);
    if (last_used_at && (now.getTime() - last_used_at.getTime() < TOUCH_MIN_INTERVAL_MS)) {
        return;
    }

    await db('personal_access_tokens').where({id: personal_access_token.id}).update({
        last_used_at: now,
        last_used_ip: last_used_text_from_client(ip, LAST_USED_IP_LENGTH),
        last_used_ua: last_used_text_from_client(ua, LAST_USED_UA_LENGTH),
        updated_at: now,
    });
}

// What the client sent, as its column keeps it, cut by character as a
// session's is. Both are the client's own words: any User-Agent, and under
// AUTHWALL_TRUST_PROXY an X-Forwarded-For; a longer one failed the write on
// MySQL and PostgreSQL, and the request with it, once every five minutes.
function last_used_text_from_client(value, length)
{
    if (typeof value !== 'string') {
        return null;
    }
    return Array.from(normalize_text(value)).slice(0, length).join('');
}

module.exports = authenticate_personal_access_token;
