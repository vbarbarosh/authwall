const {domainToASCII} = require('url');

const EXAMPLE = 'smtps://user:password@mail.example.com';
const PORT_BY_PROTOCOL = {'smtps:': 465, 'smtp:': 587};

// AUTHWALL_SMTP_URL, read into where the mail server is and how it is
// spoken to: `tls` is 'at_once' (smtps://), 'starttls' (smtp://) or 'off'
// (smtp://…?tls=off), and the user and the password are null for a server
// that asks for none. An address it cannot read stops the start, and the
// error shows no part of the user or the password: a "#", "?" or "/" of a
// password left as it is ends the host early, and the rest of the password
// then stands where a path or a parameter would.
function parse_smtp_url(value)
{
    if (!/^smtps?:\/\//i.test(value)) {
        throw new Error(`AUTHWALL_SMTP_URL must be an smtps:// or smtp:// address, such as ${EXAMPLE}`);
    }
    const url = URL.parse(value);
    if (url === null) {
        throw unreadable_error();
    }
    const rest = `${url.pathname}${url.search}${url.hash}`;
    if ((url.port === '0') || rest.includes('@')) {
        throw unreadable_error();
    }
    if (!url.hostname) {
        throw new Error(`AUTHWALL_SMTP_URL names no host: write it as ${EXAMPLE}`);
    }
    if (!['', '/'].includes(url.pathname) || url.hash) {
        throw new Error(`AUTHWALL_SMTP_URL takes no path and no fragment after its host and port: write it as ${EXAMPLE}`);
    }
    const {user, password, host} = decoded_parts(url);
    if (!host) {
        throw unreadable_error();
    }
    if (Boolean(user) !== Boolean(password)) {
        throw new Error('AUTHWALL_SMTP_URL holds a user with no password, or a password with no user: give both, or neither to a server that asks for none');
    }
    return {
        host,
        port: Number(url.port) || PORT_BY_PROTOCOL[url.protocol],
        tls: tls_from_url(url),
        user: user || null,
        password: password || null,
    };
}

function unreadable_error()
{
    return new Error(`AUTHWALL_SMTP_URL is not an address Authwall can read: check its host and its port, and write a #, ?, / or % of the user or the password as %23, %3F, %2F or %25, as in ${EXAMPLE}`);
}

// A host in another script is written as DNS knows it, an IPv6 address
// without its brackets; an empty host is one that cannot be.
function decoded_parts(url)
{
    try {
        const hostname = decodeURIComponent(url.hostname);
        return {
            user: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
            host: hostname.startsWith('[') ? hostname.slice(1, -1) : domainToASCII(hostname),
        };
    }
    catch {
        throw unreadable_error();
    }
}

function tls_from_url(url)
{
    for (const [name, value] of url.searchParams) {
        if (name !== 'tls') {
            throw new Error(`AUTHWALL_SMTP_URL has a parameter Authwall does not know, ${JSON.stringify(name)}: the one it takes is tls=off`);
        }
        if (value !== 'off') {
            throw new Error(`AUTHWALL_SMTP_URL has tls=${JSON.stringify(value)}: the one value it takes is off; without it the TLS is always there`);
        }
        if (url.protocol === 'smtps:') {
            throw new Error('AUTHWALL_SMTP_URL asks for TLS with smtps:// and for none with tls=off: write smtps:// alone, or smtp:// with tls=off');
        }
    }
    if (url.protocol === 'smtps:') {
        return 'at_once';
    }
    return url.searchParams.has('tls') ? 'off' : 'starttls';
}

module.exports = parse_smtp_url;
