// The open WebSockets are asked about once this response is done, whether
// the session or the token each came in with still lets it in
// (make_ws_lease, create_app.js): by then what the request ended, a session,
// a token or an account, is committed. Nothing with WebSockets off.
function ws_lease_check_when_done(res)
{
    const ws_lease = res.app.locals.ws_lease;
    if (ws_lease) {
        res.on('finish', ws_lease.check);
    }
}

module.exports = ws_lease_check_when_done;
