const const_auth_event_status = require('./const/const_auth_event_status');
const db = require('../../db');
const normalize_text = require('./normalize/normalize_text');
const random_uid_auth_event = require('./random/random_uid_auth_event');
const user_id_from_request = require('./user_id_from_request');

async function insert_auth_event(params)
{
    if (!params.event_type) {
        throw new Error('Empty event_type');
    }

    const uid = params.uid ?? random_uid_auth_event();
    const req = params.req;
    const ident = params.ident ?? {};
    const headers = req.headers ?? {};
    const session = req.session ?? {};

    await db('auth_events').insert({
        uid,
        user_id: event_user_id(params),
        session_uid: req.sessionID ?? null,
        event_type: params.event_type,
        event_status: params.event_status ?? const_auth_event_status.success,
        identity_type: ident.type ?? null,
        identity_value: auth_event_text(ident.value, 255),
        identity_value_normalized: auth_event_text(ident.value_normalized, 255),
        ip: auth_event_text(req.ip ?? session.ip, 64),
        ua: auth_event_text(headers['user-agent'] ?? session.ua, 512),
        custom: JSON.stringify(params.custom ?? null),
        created_at: new Date(),
    });

    return uid;
}

// The account the event is of: the one its caller names, null for none, or
// the one the request acts for.
function event_user_id({user, req})
{
    if (user === undefined) {
        return user_id_from_request(req);
    }
    return user ? user.id : null;
}

// A text field of the event: a sign-in's name is the name as typed, which
// may hold a NUL that PostgreSQL refused, failing the answer and the record.
function auth_event_text(value, length)
{
    return (typeof value === 'string') ? Array.from(normalize_text(value)).slice(0, length).join('') : null;
}

module.exports = insert_auth_event;
