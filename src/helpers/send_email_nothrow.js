const config = require('../../config');
const report_error = require('./errors/report_error');
const send_email = require('./send_email');

async function send_email_nothrow(params)
{
    if (!config.mailer.enabled) {
        return;
    }

    try {
        await send_email(params);
    }
    catch (error) {
        report_error(error);
    }
}

module.exports = send_email_nothrow;
