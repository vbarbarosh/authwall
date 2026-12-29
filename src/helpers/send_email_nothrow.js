const config = require('../../config');
const mail_recipient_find = require('./mail_recipient_find');
const report_error = require('./errors/report_error');
const send_email = require('./send_email');

// A mail that follows an action already answered: a failure is reported,
// never thrown. An account with no address the mail may go to, none at
// all or with verified_only none confirmed, gets none: nothing failed,
// where the mailer raised an error that was reported each time.
async function send_email_nothrow(params)
{
    if (!config.mailer.enabled) {
        return;
    }

    try {
        const email_and_name = await mail_recipient_find(params);
        if (!email_and_name) {
            return;
        }
        await send_email({...params, to: email_and_name});
    }
    catch (error) {
        report_error(error);
    }
}

module.exports = send_email_nothrow;
