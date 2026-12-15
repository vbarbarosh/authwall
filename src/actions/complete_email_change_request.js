const config = require('../../config');
const const_email = require('../helpers/const/const_email');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const redirect = require('../helpers/redirect');
const send_email_or_remove_row = require('../helpers/send_email_or_remove_row');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// Mails the confirmation link to the new address: straight after the request
// for an account without a primary, after the primary's approval otherwise.
async function complete_email_change_request(req, res, user_id, new_email, token)
{
    // A link that failed to leave holds no wait: the change is asked again at
    // once. No name: the new address is not confirmed and may be a stranger's,
    // and the name is the account's own words, mailed from Authwall's address.
    await send_email_or_remove_row({
        name: const_email.email_change_requested,
        to: {email: new_email},
        placeholders: {
            display_name: '',
            confirm_link: config.public_url + urlmod(config.pages.email_change_confirm, {token}),
            new_email,
            token,
        },
    }, 'email_change_tokens', {token_hash: crypto_hash_sha256(token).toString('base64url')});

    redirect(req, res, config.pages.email_change_notice);
}

module.exports = complete_email_change_request;
