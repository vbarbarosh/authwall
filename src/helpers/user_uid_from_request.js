// The uid of the account a request acts for (user_id_from_request), as the
// app is told it. Null when it acts for none.
function user_uid_from_request(req)
{
    if (req.auth) {
        return req.auth.user_uid;
    }
    if (req.session) {
        return req.session.user_uid ?? null;
    }
    return null;
}

module.exports = user_uid_from_request;
