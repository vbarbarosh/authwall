const allowed_return_url = require('../helpers/allowed_return_url');
const browser_mark_give = require('../helpers/browser_mark_give');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_email = require('../helpers/const/const_email');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const get_user_email_and_name = require('../helpers/models/get_user_email_and_name');
const insert_auth_event = require('../helpers/insert_auth_event');
const redirect = require('../helpers/redirect');
const replace_session = require('../helpers/session/replace_session');
const report_error = require('../helpers/errors/report_error');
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
    await browser_mark_give(req, user);
    await insert_auth_event({
        req,
        user,
        ident,
        event_type: const_auth_event.sign_up,
        custom: {...auth_event_custom, replaced_session_uid},
    });

    // A sign-up still to confirm always lands on the notice, where the mailed
    // code goes. The page it came from, as redirect() would take it, goes
    // along as the notice's own return, followed once the address is
    // confirmed; taken first, it held the person with nowhere to type the code.
    if (token && config.confirm_email.required) {
        const return_url = allowed_return_url(req.query.return) ?? allowed_return_url(res.locals.return_url);
        res.redirect(urlmod(config.pages.email_verify_notice, {return: return_url}));
    }
    else {
        redirect(req, res, '/');
    }

    // The greeting is the name the mail goes to: none at an address nobody
    // confirmed, which a provider's account may have named for someone else.
    const email_and_name = await get_user_email_and_name(user.id);
    if (token) {
        // The account stands when its welcome fails; the link in it goes, so
        // the verify page's Resend sends at once.
        try {
            await send_email_or_remove_row({
                name: welcome_and_confirm_email_mode_to_email[config.confirm_email.mode],
                user,
                to: email_and_name,
                placeholders: {
                    display_name: email_and_name?.name,
                    sign_in_link: config.public_url + config.pages.sign_in,
                    link: config.public_url + urlmod(config.pages.email_verify_confirm, {token}),
                    code,
                    expires_minutes: config.confirm_email.expires_minutes,
                },
            }, 'email_verify_tokens', {token_hash: crypto_hash_sha256(token).toString('base64url')});
        }
        catch (error) {
            report_error(error);
        }
    }
    else {
        await send_email_nothrow({
            name: const_email.welcome,
            user,
            to: email_and_name,
            placeholders: {
                display_name: email_and_name?.name,
                sign_in_link: config.public_url + config.pages.sign_in,
            },
        });
    }
}

module.exports = complete_sign_up;
