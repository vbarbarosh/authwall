const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const db = require('../../db');
const format_date_pretty_24 = require('../helpers/format/format_date_pretty_24');
const format_mail_user_agent = require('../helpers/format/format_mail_user_agent');
const insert_auth_event = require('../helpers/insert_auth_event');
const normalize_email = require('../helpers/normalize/normalize_email');
const redirect = require('../helpers/redirect');
const send_email_nothrow = require('../helpers/send_email_nothrow');

// After the route committed the new address: the event, the success page,
// then the notice to the old address, old_ident as it stood before the
// change. A notice that fails is logged; the change stands (M-06).
async function complete_email_change_confirm(req, res, user_id, old_ident, new_email)
{
    const user = await db('users').where('id', user_id).first();
    const old_email = old_ident.value;

    await insert_auth_event({
        req,
        user,
        ident: {
            type: const_user_identity.email,
            value: new_email,
            value_normalized: normalize_email(new_email),
        },
        event_type: const_auth_event.email_changed,
        custom: {
            old_email,
        },
    });

    redirect(req, res, config.pages.email_change_success);

    // The account's name goes only to an address it confirmed: an address
    // nobody confirmed may be a stranger's, and the name is the account's
    // own words, mailed from Authwall's address.
    const reader_name = old_ident.verified_at ? user.display_name : null;
    await send_email_nothrow({
        name: const_email.email_changed,
        to: {name: reader_name, email: old_email},
        placeholders: {
            display_name: reader_name,
            date: format_date_pretty_24(new Date()),
            ip: req.session.ip ?? 'n/a',
            ua: format_mail_user_agent(req.session.ua),
            new_email,
        },
    });
}

module.exports = complete_email_change_confirm;
