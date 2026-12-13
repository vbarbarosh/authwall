// A URL for a line an operator reads, the startup summary and the migrate
// scripts, with every part that can hold a secret as ***: its password, a
// user name that stands alone (a token is written so), its query and its
// fragment. A value that is not a URL is not shown at all: nothing says
// where its secret sits.
function redact_url(value)
{
    const url = URL.parse(value);
    if (url === null) {
        return '(not a URL, not shown)';
    }
    if (url.password) {
        url.password = '***';
    }
    else if (url.username) {
        url.username = '***';
    }
    if (url.search) {
        url.search = '***';
    }
    if (url.hash) {
        url.hash = '***';
    }
    return url.toString();
}

module.exports = redact_url;
