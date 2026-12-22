const BadRequest = require('../helpers/errors/classes/BadRequest');
const Forbidden = require('../helpers/errors/classes/Forbidden');
const Unauthorized = require('../helpers/errors/classes/Unauthorized');
const assert_code_mailed_for_action = require('../helpers/assert/assert_code_mailed_for_action');
const assert_confirmation_shown = require('../helpers/assert/assert_confirmation_shown');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const bcrypt = require('bcrypt');
const config = require('../../config');
const confirmation_from_session = require('../helpers/confirmation_from_session');
const const_auth_event = require('../helpers/const/const_auth_event');
const consume_one_time_token = require('../helpers/consume_one_time_token');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const db = require('../../db');
const insert_auth_event = require('../helpers/insert_auth_event');
const make_rate_limit_middleware = require('../helpers/middleware/rate_limit_middleware');
const record_confirmation = require('../helpers/record_confirmation');
const redirect = require('../helpers/redirect');
const release_confirmation_try = require('../helpers/release_confirmation_try');
const reserve_confirmation_try = require('../helpers/reserve_confirmation_try');
const save_session = require('../helpers/session/save_session');
const send_confirm_code = require('../helpers/send_confirm_code');
const spend_attempt = require('../helpers/spend_attempt');

const SECOND = 1000;
const MINUTE = 60*SECOND;

const CODE_MAX_ATTEMPTS = 5;

const confirm_request_limiter = make_rate_limit_middleware(5, 60*MINUTE);

const routes = [
    {prepend: [auth_middleware, csrf_middleware], routes: [
        {req: 'POST /auth/confirm/request', prepend: [confirm_request_limiter], fn: confirm_request_post},
        {req: 'POST /auth/confirm', fn: confirm_post},
    ]},
];

// POST /auth/confirm/request
async function confirm_request_post(req, res)
{
    await send_confirm_code(req);
    redirect(req, res, config.pages.confirm);
}

// POST /auth/confirm (confirmation_uid, code | password)
// confirmation_uid: the ask the page showed above the field; none when it
// showed none.
async function confirm_post(req, res)
{
    const user_id = req.session.user_id;
    const {code, password} = req.body;
    const method = (typeof code === 'string') ? 'code' : 'password';
    if ((typeof code !== 'string') && (typeof password !== 'string')) {
        throw new BadRequest('Missing fields');
    }
    await assert_confirmation_shown(req, req.body.confirmation_uid ?? null, method);
    // Told before it is compared: the answer says nothing of the
    // password.
    if ((method === 'password') && confirmation_from_session(req.session)?.is_password_refused) {
        throw new Forbidden('Your password is not enough to connect an account: confirm with the code sent to your primary address');
    }

    const user = await db('users').where({id: user_id}).first();
    if ((method === 'password') && (user.password_hash === null)) {
        throw new Forbidden('Your account has no password: confirm with a code sent to your primary address');
    }
    if (method === 'code') {
        await assert_code_mailed_for_action(req);
    }

    const now = new Date();
    const tried = await reserve_confirmation_try(req, user_id, method, now);
    const ok = (method === 'code') ? await confirm_by_code(req, code, now) : await bcrypt.compare(password, user.password_hash);
    if (!ok) {
        throw new Unauthorized((method === 'code') ? 'Invalid or expired code' : 'Password is incorrect');
    }
    await release_confirmation_try(tried);

    // For the action that asked, for a few minutes, once (AW-81).
    record_confirmation(req, method);
    await save_session(req);
    await insert_auth_event({req, event_type: const_auth_event.identity_confirmed, custom: {method}});

    redirect(req, res, config.pages.profile);
}

// The code is typed in the browser that asked for it: the one another
// browser of the account asked for confirms nothing here (AW-88).
async function confirm_by_code(req, code, now)
{
    const record = await db('confirm_codes')
        .where({id: req.session.confirm_code_id ?? 0, user_id: req.session.user_id})
        .whereNull('used_at')
        .where('expires_at', '>', now)
        .first();
    if (!record) {
        return false;
    }
    if (!await spend_attempt('confirm_codes', record.id, CODE_MAX_ATTEMPTS, now)) {
        return false;
    }
    if (!await bcrypt.compare(code, record.code_hash)) {
        return false;
    }
    return consume_one_time_token('confirm_codes', record.id, now);
}

module.exports = routes;
