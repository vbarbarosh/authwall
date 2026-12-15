const target_path = require('./target_path');

// A post of Authwall's own page, sent with fetch, asks to be told what came
// of it (X-Authwall-Landing: ask): where it lands, {next}, or its refusal,
// {error}, never a redirect. The browser's own forms and links send no such
// header, and keep the redirect.
function is_landing_asked(req)
{
    if ((req.method !== 'POST') || (req.headers['x-authwall-landing'] !== 'ask')) {
        return false;
    }
    const path = target_path(req.originalUrl);
    return (path === '/auth') || Boolean(path?.startsWith('/auth/'));
}

module.exports = is_landing_asked;
