const normalize_ip = require('../normalize/normalize_ip');

// The client first: the address Authwall took as the client, under
// AUTHWALL_TRUST_PROXY, as the limiters and the sign-in history take it.
// bin/log-summary files a request under it, and reads it at the start of
// the fingerprint, where no header a client writes can come before it.
function express_fingerprint(req)
{
    const client = req.ip ?? 'n/a';
    const ip = normalize_ip(req.socket.remoteAddress);
    const forwarded = req.headers['x-forwarded-for'] ?? 'n/a';
    const country = req.headers['cf-ipcountry'] ?? 'n/a';
    const ua = req.headers['user-agent'] ?? 'n/a';
    return `[client=${client}][ip=${ip}][forwarded=${forwarded}][country=${country}][ua=${ua}]`;
}

module.exports = express_fingerprint;
