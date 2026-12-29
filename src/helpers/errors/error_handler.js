const ConfirmationAsked = require('./classes/ConfirmationAsked');
const EmailNotAuthorized = require('./classes/EmailNotAuthorized');
const HttpError = require('./classes/HttpError');
const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const als = require('../als');
const config = require('../../../config');
const const_auth_event = require('../const/const_auth_event');
const const_auth_event_status = require('../const/const_auth_event_status');
const http = require('http');
const insert_auth_event = require('../insert_auth_event');
const is_landing_asked = require('../is_landing_asked');
const personal_access_token_from_authorization = require('../personal_access_token_from_authorization');
const report_error = require('./report_error');
const save_session = require('../session/save_session');
const sentry_report_error = require('../../services/sentry/sentry_report_error');
const target_origin_form = require('../target_origin_form');
const target_path = require('../target_path');
const urlxxx = require('../urlxxx');

// The one place an error ends: it is logged, sent to Sentry, and answered.
async function error_handler(error, req, res, next)
{
    report_error(error, req);

    // Express knows an error handler by its four parameters; `next` is never
    // called, for Express's own handler prints the error's stack, file paths
    // and SQL to the client unless NODE_ENV=production.
    try {
        if (error instanceof EmailNotAuthorized) {
            await insert_email_not_authorized_event(req, error);
        }

        // A WebSocket's upgrade is answered on its socket: its status line
        // while nothing is written to it yet, then the connection is closed.
        if (typeof res.status !== 'function') {
            const status = (error instanceof HttpError) ? error.status : 500;
            if (!res.destroyed && (res.bytesWritten === 0)) {
                res.write(`HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\nConnection: close\r\n\r\n`);
            }
            res.destroy();
            return;
        }

        // A post of Authwall's page asks to be told what came of it, and is
        // told its refusal itself: its status, {error}, and beside it the ask
        // about an account that would be removed, and whether the owner is to
        // confirm it is them. Kept in the session for /auth/status, it went
        // to whichever tab read it first, and the tab that posted said
        // "Profile saved." for a change refused (M-14).
        if (is_landing_asked(req)) {
            if (res.headersSent || res.destroyed) {
                res.destroy();
                return;
            }
            // Saved only when the ask is taken from it: a stranger's
            // session, never sent its cookie with this answer, left a row
            // per refused post (AW-42).
            let ask_not_mine = null;
            if (req.session && Object.hasOwn(req.session, 'ask_not_mine')) {
                ask_not_mine = req.session.ask_not_mine ?? null;
                delete req.session.ask_not_mine;
                await save_session(req);
            }
            const status = (error instanceof HttpError) ? error.status : 500;
            const message = (error instanceof UserFriendlyError) ? error.message : `An error occurred [${req.uid}]`;
            res.status(status).json({error: message, ask_not_mine, is_confirmation_asked: error instanceof ConfirmationAsked});
            return;
        }

        // A refusal no page shows (a script's token, a request turned away
        // before its session) is the answer itself: its status, and its
        // sentence as text. The session is not read, for the refusal may be
        // that it cannot be (a cookie sent twice).
        if (!is_page_request(req)) {
            // An answer already started or cut takes no status: the
            // connection is closed (AW-76).
            if (res.headersSent || res.destroyed) {
                res.destroy();
                return;
            }
            if (error instanceof HttpError) {
                res.status(error.status).type('text').send(error.message);
            }
            else {
                // Nor is any other error such a request meets, outside /auth
                // say: it is answered where it was made, never sent to a page
                // of Authwall's with a session made for it (AW-144).
                send_server_error(req, res);
            }
            return;
        }

        if (error instanceof UserFriendlyError) {
            req.session.error = error.message;
        }
        else {
            req.session.error = `An error occurred [${req.uid}]`;
        }
        // MySQL 8.0 accessed over http://172.17.0.1:30600 required this
        await save_session(req);

        // The path exactly as the request names it, under /auth: the path
        // the raw target reads as, once parsed, could be another site's
        // (//evil.test/auth/sign-in reads as /auth/sign-in on evil.test).
        const path = target_path(req.originalUrl);
        const target = req.session.user_id ? config.pages.profile : config.pages.sign_in;

        if ((path !== config.pages.sign_in) && (path !== target)) {
            // Keep authenticated users inside the signed-in flow after route errors,
            // e.g. a failed OAuth connect attempt that started from /auth/profile.
            res.redirect(target);
        }
        else if (req.method === 'GET') {
            // The page a failing GET would be sent to is this one: a redirect
            // would loop, so the error is answered here.
            send_server_error(req, res);
        }
        else {
            // A post goes back to the page it came from, the query kept
            // (?return=…): one of the two pages above.
            res.redirect(target_origin_form(req.originalUrl));
        }
    }
    catch (error) {
        // The answer failed too, the session's save on a database gone, say.
        als.logger.write(`[error_handler_failed] ⚠️ ${JSON.stringify({stack: error.stack, url: urlxxx(req.url)})}`);
        sentry_report_error(error);
        send_server_error(req, res);
    }
}

// A page of Authwall shows a refusal's sentence from the session, after a
// redirect: a request under /auth, in a session, with no personal access
// token.
function is_page_request(req)
{
    if (!req.session || personal_access_token_from_authorization(req.headers.authorization)) {
        return false;
    }
    const path = target_path(req.originalUrl);
    return (path === '/auth') || Boolean(path?.startsWith('/auth/'));
}

// The answer when nothing better can be sent: the request's uid, to find it
// in the log, and no word of the error. Once the headers are out, only the
// connection can be closed, as Express does.
function send_server_error(req, res)
{
    if (res.headersSent) {
        res.destroy();
        return;
    }
    res.status(500).type('text').send(req.uid ? `An error occurred [${req.uid}]` : 'An error occurred');
}

async function insert_email_not_authorized_event(req, error)
{
    await insert_auth_event({
        req,
        event_type: const_auth_event.change_me_email_not_authorized,
        event_status: const_auth_event_status.failure,
        custom: {
            reason: 'email_not_authorized',
            error: error.message,
        },
    });
}

module.exports = error_handler;
