const config = require('../../config');
const const_auth_event_status = require('../helpers/const/const_auth_event_status');
const const_email = require('../helpers/const/const_email');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const date_add_minutes = require('@vbarbarosh/node-helpers/src/date_add_minutes');
const db = require('../../db');
const is_password_reset_event_first = require('../helpers/is_password_reset_event_first');
const report_error = require('../helpers/errors/report_error');
const send_email = require('../helpers/send_email');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// The reset link of an ask already answered, made and mailed after the
// answer, which read the same for every address (AW-10). The ask's event
// holds the address's minute from before the answer. A failure here is
// reported, never told: the answer is out, and the person reads in it only
// what anyone asking for any address reads.
async function complete_password_reset_request(ident, token, event_uid)
{
    try {
        await password_reset_link_send(ident, token, event_uid);
    }
    catch (error) {
        report_error(error);
    }
}

// Of two asks that both found the minute free, the first mails, and the
// other's event becomes the one an ask within the minute writes. A link that
// fails to leave gives the minute back, its event and its row gone: asked
// again, it is sent.
async function password_reset_link_send(ident, token, event_uid)
{
    if (!await is_password_reset_event_first(ident.value_normalized, event_uid)) {
        await db('auth_events').where({uid: event_uid}).update({event_status: const_auth_event_status.noop, custom: JSON.stringify({reason: 'reset_email_already_sent'})});
        return;
    }

    const now = new Date();
    const token_hash = crypto_hash_sha256(token).toString('base64url');
    await db('password_reset_tokens').insert({
        user_id: ident.user_id,
        token_hash,
        created_at: now,
        updated_at: now,
        expires_at: date_add_minutes(new Date(now), 10),
    });

    const user = await db('users').where('id', ident.user_id).first();
    try {
        await send_email({
            name: const_email.password_reset,
            to: {name: user.display_name, email: ident.value},
            placeholders: {
                display_name: user.display_name,
                link: `${config.public_url}${urlmod(config.pages.password_reset_confirm, {token})}`,
                token,
            },
        });
    }
    catch (error) {
        await db('password_reset_tokens').where({token_hash}).delete();
        await db('auth_events').where({uid: event_uid}).delete();
        throw error;
    }
}

module.exports = complete_password_reset_request;
