const Conflict = require('../errors/classes/Conflict');
const browser_key_give = require('../browser_key_give');
const config = require('../../../config/index');
const const_user_identity = require('../const/const_user_identity');
const db = require('../../../db/index');
const promisify = require('../promisify');
const random_base62 = require('../random/random_base62');
const restart_session = require('./restart_session');
const session_email_verification = require('../models/session_email_verification');
const session_ip_from_request = require('./session_ip_from_request');
const session_ua_from_request = require('./session_ua_from_request');

async function replace_session(req, user)
{
    await promisify(v => req.session.regenerate(v));
    req.session.user_id = user.id;
    req.session.user_uid = user.uid;
    req.session.ip = session_ip_from_request(req);
    req.session.ua = session_ua_from_request(req);
    req.session.csrf_token = random_base62();
    browser_key_give(req);
    if (config.confirm_email.required) {
        const {email, email_verified_at} = await session_email_verification(user.id);
        req.session.email = email;
        req.session.email_verified_at = email_verified_at;
    }
    // All or nothing: a session whose save or check failed is left
    // anonymous, or the error's answer saved it signed in, as it stood. On
    // MySQL the insert deadlocks with a password change's delete of the
    // account's sessions, and the answer's save brought the sign-in back
    // after it.
    try {
        await promisify(v => req.session.save(v));
        await assert_password_unchanged(user);
        await mark_entered(req, user);
    }
    catch (error) {
        await restart_session(req);
        throw error;
    }
}

// A password change or reset ends every session of the account in the
// transaction that writes the new password (AW-110). A request that read the
// account before that commit and saved its session after it, a sign-in whose
// bcrypt compare took a quarter second, stayed signed in with the old
// password. Read again once saved, with the row locked so that a change in
// progress commits first: a password other than the one read throws.
async function assert_password_unchanged(user)
{
    const row = await db.transaction(async function () {
        return db('users').where({id: user.id}).forShare().first('password_hash');
    });
    if (row?.password_hash !== user.password_hash) {
        throw new Conflict('The password changed meanwhile: sign in again');
    }
}

// An account let in with nothing left to confirm is in use from now on. The
// time of the first such session is kept: a confirmed email required later
// holds the account at the confirmation, and a sign-up with its address
// finds an account in use, not one nobody finished signing up for
// (pending_email_find_to_release.js). A session held at the confirmation
// marks nothing.
async function mark_entered(req, user)
{
    const held = config.confirm_email.required && !req.session.email_verified_at;
    if (held || user.entered_at) {
        return;
    }
    await db('users').where({id: user.id}).whereNull('entered_at').update({entered_at: new Date()});
}

module.exports = replace_session;
