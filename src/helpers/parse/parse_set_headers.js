const http = require('http');
const is_connection_header = require('../is_connection_header');

function parse_set_headers(value)
{
    if (!value) {
        return [];
    }

    return String(value).split(';').map(v => v.trim()).filter(Boolean).map(parse_set_header);
}

// An entry may carry a credential for the upstream, and a wrong one is
// printed to the log at every restart: an error names the entry by its
// number and the form expected, never its text. Node's own checks quote the
// name, which holds the value when a space stands for the "=" (AW-173).
function parse_set_header(value, index)
{
    const entry = `AUTHWALL_SET_HEADERS entry ${index + 1}`;
    const i = value.indexOf('=');
    if (i === -1) {
        throw new Error(`${entry} must contain "=": Header-Name=value`);
    }

    const name = value.slice(0, i).trim();
    const header_value = value.slice(i + 1).trim();

    if (!name) {
        throw new Error(`${entry} must have a header name: Header-Name=value`);
    }
    try {
        http.validateHeaderName(name);
    }
    catch {
        throw new Error(`${entry} must have a header name of letters, digits and -: Header-Name=value`);
    }
    if (is_connection_header(name)) {
        throw new Error(`${entry} names a header that frames the request or carries its connection (Content-Length, Transfer-Encoding, Connection, Keep-Alive, Upgrade, TE, Trailer, Proxy-Connection, Sec-WebSocket-*): Authwall sends those itself (docs/config.md)`);
    }
    // Set for every request, it told the app that every visitor was that
    // person, on a public page too; in the underscore spelling as well,
    // which PHP and Apache read as X-Auth-User.
    if (name.toLowerCase().replaceAll('_', '-') === 'x-auth-user') {
        throw new Error(`${entry} names X-Auth-User, the header Authwall sets alone to tell the app who is signed in (docs/security.md)`);
    }
    try {
        http.validateHeaderValue(name, header_value);
    }
    catch {
        throw new Error(`${entry} must have a value a header can carry: no control characters`);
    }

    return {name, value: header_value};
}

module.exports = parse_set_headers;
