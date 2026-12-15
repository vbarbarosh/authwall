const config = require('../../config');
const const_email = require('../helpers/const/const_email');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const db = require('../../db');
const redirect = require('../helpers/redirect');
const send_email = require('../helpers/send_email');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// Mails the confirmation link to the new address: straight after the request
// for an account without a primary, after the primary's approval otherwise.
// A link that failed to leave holds no wait: the change is asked again at
// once. An approval it came after is given back instead, its row written as
// it was before (before_approval), so that the same approval link sends the
// link again: spent, it read "Invalid or expired approval link" (AW-136).
async function complete_email_change_request(req, res, user_id, new_email, token, before_approval = null)
{
    const token_hash = crypto_hash_sha256(token).toString('base64url');
    try {
        // No name: the new address is not confirmed and may be a stranger's,
        // and the name is the account's own words, mailed from Authwall's
        // address.
        await send_email({
            name: const_email.email_change_requested,
            to: {email: new_email},
            placeholders: {
                display_name: '',
                confirm_link: `${config.public_url}${urlmod(config.pages.email_change_confirm, {token})}`,
                new_email,
                token,
            },
        });
    }
    catch (error) {
        if (before_approval) {
            await db('email_change_tokens').where({token_hash}).update({...before_approval, updated_at: new Date()});
        }
        else {
            await db('email_change_tokens').where({token_hash}).delete();
        }
        throw error;
    }

    redirect(req, res, config.pages.email_change_notice);
}

module.exports = complete_email_change_request;
