const EmailNotAuthorized = require('../helpers/errors/classes/EmailNotAuthorized');
const account_email_refusal = require('../helpers/account_email_refusal');
const browser_mark_give = require('../helpers/browser_mark_give');
const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_email = require('../helpers/const/const_email');
const format_date_pretty_24 = require('../helpers/format/format_date_pretty_24');
const format_mail_user_agent = require('../helpers/format/format_mail_user_agent');
const get_user_email_and_name = require('../helpers/models/get_user_email_and_name');
const insert_auth_event = require('../helpers/insert_auth_event');
const is_browser_new = require('../helpers/is_browser_new');
const redirect = require('../helpers/redirect');
const replace_session = require('../helpers/session/replace_session');
const send_email_nothrow = require('../helpers/send_email_nothrow');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

async function complete_sign_in(req, res, user, ident, auth_event_custom)
{
    // Every sign-in method ends here, so the access rules see every address
    // the account holds, not only the one presented (AW-28).
    const refusal = await account_email_refusal(user);
    if (refusal) {
        throw new EmailNotAuthorized(refusal.error);
    }

    const replaced_session_uid = req.session.uid;
    await replace_session(req, user);
    // Asked before the mark, which makes the browser one of the account's.
    const is_new_browser = await is_browser_new(req, user);
    await browser_mark_give(req, user);
    await insert_auth_event({
        req,
        user,
        ident,
        event_type: const_auth_event.sign_in,
        custom: {...auth_event_custom, replaced_session_uid, is_new_browser},
    });

    redirect(req, res);

    const email_and_name = await get_user_email_and_name(user.id);
    if (!email_and_name) {
        return;
    }
    // A stranger's sign-in has a letter of its own: in the everyday one it
    // was lost among the owner's.
    await send_email_nothrow({
        name: is_new_browser ? const_email.new_sign_in_from_new_browser : const_email.new_sign_in,
        user,
        verified_only: true,
        placeholders: {
            display_name: user.display_name,
            date: format_date_pretty_24(new Date()),
            ip: req.session.ip ?? 'n/a',
            ua: format_mail_user_agent(req.session.ua),
            reset_link: config.public_url + urlmod(config.pages.password_reset_request, {email: email_and_name?.email}),
            sessions_link: config.public_url + config.pages.sessions,
        },
    });
}

module.exports = complete_sign_in;
