const config = require('../../config');
const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');
const promisify = require('./promisify');
const random_base62 = require('./random/random_base62');
const session_email_verification = require('./models/session_email_verification');
const session_ip_from_request = require('./session_ip_from_request');

async function replace_session(req, user)
{
    await promisify(v => req.session.regenerate(v));
    req.session.user_id = user.id;
    req.session.user_uid = user.uid;
    req.session.ip = session_ip_from_request(req);
    req.session.ua = req.headers['user-agent'] ?? 'n/a';
    req.session.csrf_token = random_base62();
    if (config.confirm_email.required) {
        const {email, email_verified_at} = await session_email_verification(user.id);
        req.session.email = email;
        req.session.email_verified_at = email_verified_at;
    }
    await promisify(v => req.session.save(v));
}

module.exports = replace_session;
