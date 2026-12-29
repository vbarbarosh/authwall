const allowed_return_url = require('../helpers/allowed_return_url');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_email = require('../helpers/const/const_email');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const db = require('../../db');
const insert_auth_event = require('../helpers/insert_auth_event');
const send_email_or_remove_row = require('../helpers/send_email_or_remove_row');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const CONFIRM_EMAIL_BY_MODE = {
    link: const_email.confirm_email_without_code,
    code: const_email.confirm_email_without_link,
    link_and_code: const_email.confirm_email,
};

async function complete_email_verify_request(req, res, user_id, ident, token, code)
{
    const user = await db('users').where('id', user_id).first();

    // A link that failed to leave does not hold Resend. No name: the address
    // is not confirmed and may be a stranger's, and the name is the account's
    // own words, mailed from Authwall's address.
    const mail = {
        name: CONFIRM_EMAIL_BY_MODE[config.confirm_email.mode],
        to: {email: ident.value},
        placeholders: {
            display_name: '',
            link: config.public_url + urlmod(config.pages.email_verify_confirm, {token}),
            code,
            expires_minutes: config.confirm_email.expires_minutes,
        },
    };
    await send_email_or_remove_row(mail, 'email_verify_tokens', {token_hash: crypto_hash_sha256(token).toString('base64url')});

    await insert_auth_event({
        req,
        user,
        ident,
        event_type: const_auth_event.email_verification_requested,
    });

    // The notice always, where the mailed code goes; the page the person was
    // held on goes along as its return, followed once the address is confirmed.
    res.redirect(urlmod(config.pages.email_verify_notice, {return: allowed_return_url(req.query.return)}));
}

module.exports = complete_email_verify_request;
