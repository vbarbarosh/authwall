const Forbidden = require('../errors/classes/Forbidden');
const Unauthorized = require('../errors/classes/Unauthorized');
const account_access_refusal = require('../account_access_refusal');
const email_verification_required = require('../email_verification_required');

// What a user held at email verification may still do: verify, fix a
// mistyped address (add the right one, which takes its place, or remove it),
// or leave.
const EMAIL_VERIFICATION_ALLOWED_PATHS = new Set([
    '/auth/email-verify/request',
    '/auth/email-verify/confirm',
    '/auth/email/add',
    '/auth/email/remove',
    '/auth/sign-out',
]);

async function auth_middleware(req, res, next)
{
    // Intentionally checks req.session.user_id only — req.auth (bearer/PAT) is
    // not accepted. The /auth/* management endpoints (creating/revoking PATs,
    // revoking sessions, changing email/password, deleting the account) are
    // browser-only flows: they require an active session + CSRF token. A PAT
    // can authenticate proxied upstream requests, but cannot escalate by
    // managing its owner's authwall account.
    if (!req.session.user_id) {
        // The pages know this refusal by its words (SIGN_IN_ASKED, spa.html).
        next(new Unauthorized('Authentication required'));
        return;
    }

    // A session the access rules came to refuse may only leave (AW-80): its
    // account cannot be changed into one they admit, such as by removing the
    // address they deny.
    const refusal = await account_access_refusal(req.session.user_id);
    if (refusal && (req.path !== '/auth/sign-out')) {
        next(new Forbidden(refusal.error));
        return;
    }

    if (!EMAIL_VERIFICATION_ALLOWED_PATHS.has(req.path) && await email_verification_required(req)) {
        next(new Forbidden('Email verification required'));
        return;
    }

    next();
}

module.exports = auth_middleware;
