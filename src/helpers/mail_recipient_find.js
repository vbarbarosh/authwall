const get_user_email_and_name = require('./models/get_user_email_and_name');

// Whom a mail goes to: the address its caller names (`to`), or else the
// user's, a verified one alone with verified_only. Null when there is none.
async function mail_recipient_find({to, user_id, user, verified_only = false})
{
    if (to) {
        return to;
    }
    return get_user_email_and_name(user_id ?? user.id, {verified_only});
}

module.exports = mail_recipient_find;
