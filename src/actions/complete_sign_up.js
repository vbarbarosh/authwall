const als = require('../helpers/als');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_email = require('../helpers/const/const_email');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const insert_auth_event = require('../helpers/insert_auth_event');
const redirect = require('../helpers/redirect');
const replace_session = require('../helpers/replace_session');
const send_email_nothrow = require('../helpers/send_email_nothrow');
const send_email_or_remove_row = require('../helpers/send_email_or_remove_row');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const welcome_and_confirm_email_mode_to_email = {
    link: const_email.welcome_and_confirm_email_without_code,
    code: const_email.welcome_and_confirm_email_without_link,
    link_and_code: const_email.welcome_and_confirm_email,
};

async function complete_sign_up(req, res, user, token, ident, auth_event_custom = {}, code = null)
{
    const replaced_session_uid = req.session.uid;
    await replace_session(req, user);
    await insert_auth_event({
        req,
        user,
        ident,
        event_type: const_auth_event.sign_up,
        custom: {...auth_event_custom, replaced_session_uid},
    });

    redirect(req, res, token && config.confirm_email.required ? config.pages.email_verify_notice : '/');

    if (token) {
        // The account stands when its welcome fails; the link in it goes, so
        // the verify page's Resend sends at once.
        try {
            await send_email_or_remove_row({
                name: welcome_and_confirm_email_mode_to_email[config.confirm_email.mode],
                user,
                placeholders: {
                    display_name: user.display_name,
                    sign_in_link: config.public_url + config.pages.sign_in,
                    link: config.public_url + urlmod(config.pages.email_verify_confirm, {token}),
                    code,
                    expires_minutes: config.confirm_email.expires_minutes,
                },
            }, 'email_verify_tokens', {token_hash: crypto_hash_sha256(token).toString('base64url')});
        }
        catch (error) {
            als.logger.write(`[complete_sign_up_email_error] ${JSON.stringify(error.message)}`);
        }
    }
    else {
        await send_email_nothrow({
            name: const_email.welcome,
            user,
            placeholders: {
                display_name: user.display_name,
                sign_in_link: config.public_url + config.pages.sign_in,
            },
        });
    }
}

module.exports = complete_sign_up;
