const config = require('../../../config');
const format_email_address = require('../../helpers/format/format_email_address');
const http_get_json = require('../../http/http_get_json');
const http_post_json = require('../../http/http_post_json');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const pkg = require('../../../package.json');

// https://resend.com/docs/api-reference/emails/send-email
function make_mailer_resend()
{
    return {
        send: async function ({to, to_name, subject, text}) {
            const data = {
                from: config.mailer.resend.from,
                to: format_email_address({name: to_name, email: to}),
                subject,
                text,
            };
            const params = {
                headers: {
                    Authorization: `Bearer ${config.mailer.resend.key}`,
                    'User-Agent': `vbarbarosh/authwall:${pkg.version}`,
                },
            };
            const out = await http_post_json('https://api.resend.com/emails', data, params).catch(throw_resend_error);
            if (!out?.id) {
                throw new Error(`Email delivery failed: Invalid Resend response\n\n${JSON.stringify(out)}`);
            }
            return out;
        },
        // What Resend says against the key, or null when it takes it.
        // The list of domains is asked for, and not used: a key made to
        // send alone is refused it by a name of its own, and sends. A
        // refusal with no name is not Resend's: a firewall's page.
        // https://resend.com/docs/api-reference/errors
        check_key: async function ({signal}) {
            const headers = {
                Authorization: `Bearer ${config.mailer.resend.key}`,
                'User-Agent': `vbarbarosh/authwall:${pkg.version}`,
            };
            try {
                await http_get_json('https://api.resend.com/domains', {headers, signal});
                return null;
            }
            catch (error) {
                const {status, data} = error.response ?? {};
                if ((status === 401) && (data?.name === 'restricted_api_key')) {
                    return null;
                }
                if (![400, 401, 403].includes(status) || !data?.name) {
                    throw error;
                }
                return `Resend refuses the key in AUTHWALL_RESEND_KEY: ${data.message}`;
            }
        },
        [Symbol.dispose]: ignore,
    };
}

function throw_resend_error(error)
{
    const response = error.response?.data;
    const refusal = response ?? {};
    const message = refusal.message || refusal.error?.message || error.message;
    throw new Error(`Email delivery failed: ${message}\n\n${JSON.stringify(response ?? {message: error.message})}`);
}

module.exports = make_mailer_resend;
