const config = require('../../../config');
const http_get_json = require('../../http/http_get_json');
const http_post_json = require('../../http/http_post_json');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');

function make_mailer_mailjet()
{
    return {
        send: async function ({to, to_name, subject, text}) {
            const from = parse_mailjet_email_address(config.mailer.mailjet.from);
            const recipient = to_name ? {Email: to, Name: to_name} : {Email: to};
            const params = {
                auth: {
                    username: config.mailer.mailjet.key,
                    password: config.mailer.mailjet.secret,
                },
            };
            const data = {
                Messages: [
                    {
                        From: from,
                        To: [recipient],
                        Subject: subject,
                        TextPart: text,
                    },
                ],
            };
            const out = await http_post_json('https://api.mailjet.com/v3.1/send', data, params).catch(throw_mailjet_error);
            const {Messages: messages} = out ?? {};
            const message = messages?.[0];
            if (!message) {
                throw new Error(`Email delivery failed: Invalid Mailjet response\n\n${JSON.stringify(out)}`);
            }
            if (String(message.Status).toLowerCase() !== 'success') {
                const details = Array.from(message.Errors ?? []).map(v => v.ErrorMessage || v.ErrorCode || JSON.stringify(v)).join('; ');
                throw new Error(`Email delivery failed: ${details || 'Unknown Mailjet failure'}\n\n${JSON.stringify(out)}`);
            }
            return out;
        },
        // What Mailjet says against the key, or null when it takes it.
        // The senders are counted, and the count is not used. A refusal
        // comes with no reason: its body is empty.
        // https://dev.mailjet.com/email/reference/overview/errors/
        check_key: async function ({signal}) {
            const auth = {
                username: config.mailer.mailjet.key,
                password: config.mailer.mailjet.secret,
            };
            try {
                await http_get_json('https://api.mailjet.com/v3/REST/sender?countOnly=1', {auth, signal});
                return null;
            }
            catch (error) {
                if (error.response?.status !== 401) {
                    throw error;
                }
                return 'Mailjet refuses the key in AUTHWALL_MAILJET_KEY and AUTHWALL_MAILJET_SECRET: it answers 401';
            }
        },
        [Symbol.dispose]: ignore,
    };
}

function parse_mailjet_email_address(input)
{
    if ((typeof input !== 'string') || !input.trim()) {
        throw new Error('Missing email input');
    }

    const value = input.trim();
    const match = value.match(/^(.*)<([^<>]+)>$/);
    if (!match) {
        return {Email: value};
    }

    let name = match[1].trim();
    if (name.startsWith('"') && name.endsWith('"')) {
        name = name.slice(1, -1).replace(/\\"/g, '"');
    }

    const out = {
        Email: match[2].trim(),
    };

    if (name) {
        out.Name = name;
    }

    return out;
}

function throw_mailjet_error(error)
{
    const response = error.response?.data;
    const {ErrorInfo: error_info, ErrorMessage: error_message} = response ?? {};
    const details = Array.isArray(error_info) ? error_info.join('; ') : error_message;
    const message = details || error.message;
    throw new Error(`Email delivery failed: ${message}\n\n${JSON.stringify(response ?? {message: error.message})}`, {cause: error});
}

module.exports = make_mailer_mailjet;
