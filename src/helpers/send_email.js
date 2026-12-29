const als = require('./als');
const config = require('../../config');
const is_file_outside_folder = require('./is_file_outside_folder');
const mail_recipient_find = require('./mail_recipient_find');
const parse_email_file = require('./parse_email_file');
const path = require('path');

// Messages addressed by user (rather than an explicit `to`) go to the user's
// verified address when one exists. Pass verified_only for security
// notifications: they must never reach an address nobody has proven.
async function send_email(params)
{
    if (!config.mailer.enabled) {
        throw new Error('Email delivery is disabled');
    }

    const {name, user_id, user, placeholders} = params;

    const email_and_name = await mail_recipient_find(params);
    if (!email_and_name) {
        throw new Error(`User user_id=${user_id ?? user.id} has no associated email`);
    }

    // Read only from inside its folder: a link in a folder of templates made
    // elsewhere mailed a file of the host's, Authwall's root secret among
    // them, to whoever signed up.
    const file = config.emails[name];
    if (await is_file_outside_folder(file, path.dirname(file))) {
        throw new Error(`The email template ${file} is a link that leads out of its folder: copy the file into the folder (docs/emails.md)`);
    }
    const {subject, body} = await parse_email_file(file, placeholders);
    // The address and the reader's name go to the mailer apart: each service
    // takes them its own way, and a string built of both, read back by SES,
    // took a name with a "<" for the address (AW-09).
    const request = {
        to: email_and_name.email,
        to_name: email_and_name.name || null,
        subject,
        text: body,
        name,
        placeholders,
    };

    als.logger.write(`[send_email_request] ${JSON.stringify({name, to: request.to, subject})}`);

    const response = await als.mailer.send(request);

    als.logger.write(`[send_email_response] ${JSON.stringify(response)}`);
}

module.exports = send_email;
