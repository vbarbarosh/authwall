const SMTPConnection = require('nodemailer/lib/smtp-connection');
const config = require('../../../config');
const net = require('net');
const nodemailer = require('nodemailer');
const normalize_text = require('../../helpers/normalize/normalize_text');
const os = require('os');
const parse_smtp_from = require('../../helpers/parse/parse_smtp_from');
const parse_smtp_url = require('../../helpers/parse/parse_smtp_url');
const promisify = require('../../helpers/promisify');

// Some servers take three connections of one mailbox at once, and refuse
// the fourth.
const CONNECTIONS_MAX = 3;

// No answer of the server is waited for longer, as in http_post_json. A
// letter's own deadline counts them all, and its wait for a free connection.
const TIMEOUT_MS = 15*1000;
const LETTER_DEADLINE_MS = 30*1000;

// A letter soon after another takes its connection; one that nobody needs is
// closed before the server does it.
const IDLE_MS = 30*1000;

// https://nodemailer.com/smtp/pooled/
function make_mailer_smtp()
{
    let letters_under_way = 0;
    let is_disposed = false;

    const server = parse_smtp_url(config.mailer.smtp.url);
    const from = parse_smtp_from(config.mailer.smtp.from);
    const connection_options = connection_options_from_server(server);
    const transport = nodemailer.createTransport({
        ...connection_options,
        auth: server.user && {user: server.user, pass: server.password},

        // A server that offers no sign-in is asked all the same, and refuses:
        // the letter would else go out as nobody's.
        forceAuth: true,
        pool: true,
        maxConnections: CONNECTIONS_MAX,
        idleTimeout: IDLE_MS,
        disableFileAccess: true,
        disableUrlAccess: true,
    });

    return {
        // Every address goes apart from its name, in the letter and in the
        // envelope: no string is read back for them, so no name adds a
        // recipient.
        send: async function ({to, to_name, subject, text}) {
            const signal = AbortSignal.timeout(LETTER_DEADLINE_MS);
            letters_under_way++;
            try {
                const {messageId, response} = await transport.sendMail({
                    from,
                    to: {name: normalize_text(to_name ?? ''), address: to},
                    envelope: {from, to: [{address: to}]},
                    subject,
                    text,
                    signal,
                });
                return {message_id: messageId, response: words_without_secrets(response, server)};
            }
            catch (error) {
                const words = signal.aborted ? `no answer in ${LETTER_DEADLINE_MS}ms` : words_from_error(error, server);

                // No cause: the log and Sentry would take its words as they
                // came.
                throw new Error(`Email delivery failed: ${words}`);
            }
            finally {
                letters_under_way--;
                close_when_free();
            }
        },

        // What is wrong with the setup, in the server's own words, or null
        // when it lets Authwall in. No letter is sent. A server that is not
        // there, or puts it off till later (a 4xx), says nothing of the
        // setup: an error.
        check_key: async function ({signal}) {
            try {
                await sign_in_try(connection_options, server, signal);
                return null;
            }
            catch (error) {
                const refusal = refusal_from_error(error, server);
                if (refusal === null) {
                    throw new Error(words_from_error(error, server));
                }
                return refusal;
            }
        },

        // At a stop the letters on their way leave first: a closed pool
        // drops the ones that wait for a connection.
        [Symbol.dispose]: function () {
            is_disposed = true;
            close_when_free();
        },
    };

    function close_when_free() {
        if (is_disposed && (letters_under_way === 0)) {
            transport.close();
        }
    }
}

// STARTTLS is asked for even when the server does not offer it, so one that
// has none, or somebody between who takes the offer out, is turned away
// before the password and before any letter.
function connection_options_from_server({host, port, tls})
{
    return {
        host,
        port,
        name: ehlo_name(),
        secure: tls === 'at_once',
        requireTLS: tls === 'starttls',
        ignoreTLS: tls === 'off',

        // Said, not left to the default, which NODE_TLS_REJECT_UNAUTHORIZED
        // turns off for the whole process.
        tls: {rejectUnauthorized: true},
        dnsTimeout: TIMEOUT_MS,
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,

        // A server that never closes its side is not waited for: a stop
        // ends within the time it is given.
        socketCloseTimeout: 1000,
    };
}

// The name Authwall gives itself: its public host. Without one the library
// says [127.0.0.1] inside a container, which some servers refuse.
function ehlo_name()
{
    const {hostname} = new URL(config.public_url);
    const is_name = hostname.includes('.') && !net.isIP(hostname);
    return is_name ? hostname : undefined;
}

// Connects, begins TLS, signs in when there is a user, says goodbye.
async function sign_in_try(connection_options, {user, password}, signal)
{
    signal.throwIfAborted();
    const connection = new SMTPConnection(connection_options);
    const failure = Promise.withResolvers();
    connection.on('error', failure.reject);
    signal.addEventListener('abort', on_abort);
    try {
        await Promise.race([failure.promise, promisify(v => connection.connect(v))]);
        if (user !== null) {
            await Promise.race([failure.promise, promisify(v => connection.login({user, credentials: {user, pass: password}}, v))]);
        }
        connection.quit();
    }
    finally {
        signal.removeEventListener('abort', on_abort);
        connection.close();
    }

    function on_abort() {
        failure.reject(signal.reason);
    }
}

// The faults of a setup, each of which stays until somebody changes it: a
// sign-in or a STARTTLS refused for good (a 5xx), a certificate, and
// smtps:// to a server that speaks no TLS at once. Every other error is null.
function refusal_from_error(error, server)
{
    const {code, originalCode: cause_code, command, responseCode: response_code} = error;
    const words = words_without_secrets(error.response || error.message, server);
    const is_refused = response_code >= 500;
    if ((code === 'EAUTH') && is_refused) {
        return `the mail server refuses the user and the password in AUTHWALL_SMTP_URL: ${words}`;
    }
    if ((command === 'STARTTLS') && is_refused) {
        return `the mail server in AUTHWALL_SMTP_URL offers no STARTTLS, and nothing is sent to it without: ${words}`;
    }
    if ((server.tls === 'at_once') && (cause_code === 'ERR_SSL_WRONG_VERSION_NUMBER')) {
        return 'the mail server in AUTHWALL_SMTP_URL does not speak TLS from the first byte, as smtps:// has it: the port of a server with STARTTLS is written with smtp://';
    }
    if ((code === 'ESOCKET') && cause_code && is_certificate_code(cause_code)) {
        // For an authority it does not know Node advises a flag of its own;
        // the variable is the way that works in the image too.
        const reason = words.replace(/; if the root CA is installed locally.*$/, '; an authority of your own is trusted once NODE_EXTRA_CA_CERTS names the file of its certificate');
        return `the mail server in AUTHWALL_SMTP_URL shows a certificate that does not hold: ${reason}`;
    }
    return null;
}

// Of the errors of a socket: Node names a certificate it refuses by
// OpenSSL's own name for the reason, CERT_HAS_EXPIRED, one of another host by
// an ERR_TLS_ code, and an error of the network by the system's name for it,
// ECONNRESET.
function is_certificate_code(code)
{
    return (code === 'ERR_TLS_CERT_ALTNAME_INVALID') || (!code.startsWith('ERR_') && !(code in os.constants.errno));
}

// What went wrong, on one line. An error of several addresses tried at once
// has a code and no message.
function words_from_error({message, originalCode: cause_code, code}, server)
{
    return words_without_secrets(message || cause_code || code || 'unknown error', server);
}

// The server's words may repeat what it was sent: the user or the password
// as they are, or as the sign-in sends them, in base64. What is left goes on
// one line.
function words_without_secrets(words, server)
{
    const shown = (server.user === null) ? words : words_hide_sign_in(words, server);
    return normalize_text(shown.replace(/\s+/g, ' ')).trim();
}

// The user is hidden where it stands as a word of its own, the password
// wherever it stands. The longer goes first: one may begin the other.
function words_hide_sign_in(words, {user, password})
{
    const patterns = [`(?<![\\p{L}\\p{N}])${RegExp.escape(user)}(?![\\p{L}\\p{N}])`, RegExp.escape(password)];
    if (password.length > user.length) {
        patterns.reverse();
    }
    const words_without_base64 = words.replace(/[A-Za-z0-9+/]+={0,2}/g, v => is_sign_in_base64(v, {user, password}) ? '***' : v);
    return words_without_base64.replace(new RegExp(patterns.join('|'), 'giu'), '***');
}

// AUTH LOGIN sends the user and the password each alone, AUTH PLAIN the two
// at once, AUTH CRAM-MD5 the user before a digest.
function is_sign_in_base64(word, {user, password})
{
    const text = Buffer.from(word, 'base64').toString('utf8');
    return text.includes(password) || (text === user) || text.startsWith(`${user} `);
}

module.exports = make_mailer_smtp;
