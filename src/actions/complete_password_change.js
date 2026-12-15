const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_email = require('../helpers/const/const_email');
const db = require('../../db');
const format_date_pretty_24 = require('../helpers/format/format_date_pretty_24');
const format_mail_user_agent = require('../helpers/format/format_mail_user_agent');
const insert_auth_event = require('../helpers/insert_auth_event');
const redirect = require('../helpers/redirect');
const replace_session = require('../helpers/session/replace_session');
const send_email_nothrow = require('../helpers/send_email_nothrow');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// After the route committed the new password and the end of the old one's
// credentials: a session of its own for the owner, the event, the profile
// and the notice.
async function complete_password_change(req, res, user_id, auth_event_custom)
{
    const user = await db('users').where({id: user_id}).first();
    const replaced_session_uid = req.session.uid;

    await replace_session(req, user);

    await insert_auth_event({
        req,
        user,
        event_type: const_auth_event.password_changed,
        custom: {...auth_event_custom, replaced_session_uid},
    });

    redirect(req, res, config.pages.profile);

    await send_email_nothrow({
        name: const_email.password_changed_from_profile,
        user,
        verified_only: true,
        placeholders: {
            display_name: user.display_name,
            date: format_date_pretty_24(),
            ip: req.session.ip ?? 'n/a',
            ua: format_mail_user_agent(req.session.ua),
            reset_link: config.public_url + urlmod(config.pages.password_reset_request),
        },
    });
}

module.exports = complete_password_change;
