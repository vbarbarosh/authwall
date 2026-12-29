const config = require('../../../config');
const crypto = require('crypto');
const http_get_json = require('../../http/http_get_json');
const http_post_json = require('../../http/http_post_json');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');

function make_mailer_ses({now = date_now} = {})
{
    return {
        // The address alone, as SES has always been handed it: never a
        // string read back for it, which took a name with a "<" for the
        // address (AW-09).
        send: async function ({to, subject, text}) {
            const endpoint = `https://email.${config.mailer.ses.region}.amazonaws.com/v2/email/outbound-emails`;
            const body = JSON.stringify({
                FromEmailAddress: config.mailer.ses.from,
                Destination: {
                    ToAddresses: [to],
                },
                Content: {
                    Simple: {
                        Subject: {
                            Charset: 'UTF-8',
                            Data: subject,
                        },
                        Body: {
                            Text: {
                                Charset: 'UTF-8',
                                Data: text,
                            },
                        },
                    },
                },
            });
            const headers = sign_ses_request({
                method: 'POST',
                url: endpoint,
                body,
                region: config.mailer.ses.region,
                key: config.mailer.ses.key,
                secret: config.mailer.ses.secret,
                session_token: config.mailer.ses.session_token,
                now: now(),
            });
            const out = await http_post_json(endpoint, JSON.parse(body), {headers}).catch(throw_ses_error);
            if (!out?.MessageId) {
                throw new Error(`Email delivery failed: Invalid SES response\n\n${JSON.stringify(out)}`);
            }
            return out;
        },
        // What SES says against the key, or null when it takes it. The
        // account is asked for, and not used: a key that may send alone
        // is denied it, and sends. A refusal with no type is not SES's:
        // a firewall's page. The first line of the message is kept: the
        // next ones may repeat the request's headers.
        // https://docs.aws.amazon.com/ses/latest/APIReference-V2/CommonErrors.html
        check_key: async function ({signal}) {
            const endpoint = `https://email.${config.mailer.ses.region}.amazonaws.com/v2/email/account`;
            const headers = sign_ses_request({
                method: 'GET',
                url: endpoint,
                body: '',
                region: config.mailer.ses.region,
                key: config.mailer.ses.key,
                secret: config.mailer.ses.secret,
                session_token: config.mailer.ses.session_token,
                now: now(),
            });
            try {
                await http_get_json(endpoint, {headers, signal});
                return null;
            }
            catch (error) {
                const {status, headers: {'x-amzn-errortype': type} = {}, data} = error.response ?? {};
                if ((status !== 403) || !type) {
                    throw error;
                }
                if (type.startsWith('AccessDeniedException')) {
                    return null;
                }
                const {message: ses_message} = data ?? {};
                const message = ses_message ?? error.message;
                return `Amazon SES refuses the key in AUTHWALL_SES_KEY and AUTHWALL_SES_SECRET: ${type.split(':')[0]}: ${message.split('\n')[0]}`;
            }
        },
        [Symbol.dispose]: ignore,
    };
}

function date_now()
{
    return new Date();
}

function sign_ses_request({method, url, body, region, key, secret, session_token, now})
{
    const service = 'ses';
    const parsed = new URL(url);
    const amz_date = format_amz_date(now);
    const date_stamp = amz_date.slice(0, 8);
    const payload_hash = sha256_hex(body);
    const headers = {
        host: parsed.host,
        'content-type': 'application/json',
        'x-amz-content-sha256': payload_hash,
        'x-amz-date': amz_date,
    };

    if (session_token) {
        headers['x-amz-security-token'] = session_token;
    }

    const canonical_headers = Object.keys(headers).sort().map(v => `${v}:${canonicalize_header_value(headers[v])}\n`).join('');
    const signed_headers = Object.keys(headers).sort().join(';');
    const canonical_request = [
        method,
        parsed.pathname,
        '',
        canonical_headers,
        signed_headers,
        payload_hash,
    ].join('\n');
    const credential_scope = `${date_stamp}/${region}/${service}/aws4_request`;
    const signature_text = [
        'AWS4-HMAC-SHA256',
        amz_date,
        credential_scope,
        sha256_hex(canonical_request),
    ].join('\n');

    const signing_key = get_signature_key(secret, date_stamp, region, service);
    const signature = crypto.createHmac('sha256', signing_key).update(signature_text, 'utf8').digest('hex');
    return {
        ...headers,
        Authorization: `AWS4-HMAC-SHA256 Credential=${key}/${credential_scope}, SignedHeaders=${signed_headers}, Signature=${signature}`,
    };
}

function canonicalize_header_value(input)
{
    return String(input).trim().replace(/\s+/g, ' ');
}

function get_signature_key(secret, date_stamp, region, service)
{
    const k_date = crypto.createHmac('sha256', `AWS4${secret}`).update(date_stamp, 'utf8').digest();
    const k_region = crypto.createHmac('sha256', k_date).update(region, 'utf8').digest();
    const k_service = crypto.createHmac('sha256', k_region).update(service, 'utf8').digest();
    return crypto.createHmac('sha256', k_service).update('aws4_request', 'utf8').digest();
}

function sha256_hex(input)
{
    return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function format_amz_date(date)
{
    return date.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[:-]/g, '');
}

function throw_ses_error(error)
{
    const response = error.response?.data;
    const refusal = response ?? {};
    const type = refusal.__type || refusal.Code || refusal.code;
    const message = refusal.message || refusal.Message || error.message;
    throw new Error(`Email delivery failed: ${type ? `${type}: ` : ''}${message}\n\n${JSON.stringify(response ?? {message: error.message})}`, {cause: error});
}

module.exports = make_mailer_ses;
