// The account a request acts for: its personal access token's, or the one its
// session is signed in to. Null when it acts for none.
function user_id_from_request(req)
{
    if (req.auth) {
        return req.auth.user_id;
    }
    if (req.session) {
        return req.session.user_id ?? null;
    }
    return null;
}

module.exports = user_id_from_request;
