// The name a cookie of a Set-Cookie header comes back under, in the Cookie
// header the browser sends, as Authwall reads it; null when it comes back
// with none. The browser takes the name before the first "=" of the part
// before the first ";", trimmed (RFC 6265bis, 5.6). A cookie with an empty
// name comes back as its value alone: "=authwall.sid=x" comes back as
// "authwall.sid=x", so the value's own name is the one read.
function cookie_name_from_set_cookie(set_cookie)
{
    const pair = String(set_cookie).split(';')[0];
    const index = pair.indexOf('=');
    if (index === -1) {
        return null;
    }

    const name = pair.slice(0, index).trim();
    if (name) {
        return name;
    }

    const value = pair.slice(index + 1).trim();
    const value_index = value.indexOf('=');
    if (value_index === -1) {
        return null;
    }

    return value.slice(0, value_index).trim();
}

module.exports = cookie_name_from_set_cookie;
