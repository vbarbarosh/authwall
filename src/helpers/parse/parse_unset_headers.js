const http = require('http');
const is_connection_header = require('../is_connection_header');

function parse_unset_headers(value)
{
    if (!value) {
        return [];
    }

    return String(value)
        .split(';')
        .map(v => v.trim())
        .filter(Boolean)
        .map(parse_unset_header);
}

// An entry may hold a value by mistake, written Name=value as the set list
// takes it: an error names the entry by its number and the form expected,
// never its text. Node's own check quotes it, and names no setting.
function parse_unset_header(value, index)
{
    try {
        http.validateHeaderName(value);
    }
    catch {
        throw new Error(`AUTHWALL_UNSET_HEADERS entry ${index + 1} must be a header name of letters, digits and -, with no value: Header-Name`);
    }
    if (is_connection_header(value)) {
        throw new Error(`AUTHWALL_UNSET_HEADERS entry ${index + 1} names a header that frames the request or carries its connection (Content-Length, Transfer-Encoding, Connection, Keep-Alive, Upgrade, TE, Trailer, Proxy-Connection, Sec-WebSocket-*): Authwall sends those itself (docs/config.md)`);
    }
    // Taken away, it told the app that nobody was signed in; a client's own
    // never reaches the app (docs/security.md).
    if (value.toLowerCase().replaceAll('_', '-') === 'x-auth-user') {
        throw new Error(`AUTHWALL_UNSET_HEADERS entry ${index + 1} names X-Auth-User, the header Authwall sets alone to tell the app who is signed in (docs/security.md)`);
    }
    return value;
}

module.exports = parse_unset_headers;
