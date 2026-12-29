const allowed_return_url = require('./allowed_return_url');

// The request's own `return` first; then the one a sign-in kept while it was
// away at a provider (res.locals.return_url, make_oauth_flow.js).
//
// A browser keeps the fragment it came with over a redirect to an address
// that has none, and tells no server: the "#_=_" Facebook adds to its return
// ended the app's page, and an app that reads its page from the fragment had
// no such page. After a provider that adds one (res.locals.adds_fragment) the
// address has a fragment of its own, empty where the page asked for has none.
function redirect(req, res, default_url = '/')
{
    const return_url = allowed_return_url(req.query.return) ?? allowed_return_url(res.locals.return_url);
    const url = return_url ?? default_url;
    res.redirect((res.locals.adds_fragment && !url.includes('#')) ? `${url}#` : url);
}

module.exports = redirect;
