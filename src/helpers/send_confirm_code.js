const Forbidden = require('./errors/classes/Forbidden');
const TooManyRequests = require('./errors/classes/TooManyRequests');
const bcrypt = require('bcrypt');
const claim_resend_wait = require('./claim_resend_wait');
const config = require('../../config');
const confirmation_from_session = require('./confirmation_from_session');
const confirmation_words_from_asked = require('./confirmation_words_from_asked');
const const_auth_event = require('./const/const_auth_event');
const const_confirm_code = require('./const/const_confirm_code');
const const_email = require('./const/const_email');
const const_user_identity = require('./const/const_user_identity');
const date_add_minutes = require('@vbarbarosh/node-helpers/src/date_add_minutes');
const db = require('../../db');
const insert_auth_event = require('./insert_auth_event');
const random_code = require('./random/random_code');
const resend_wait_rows = require('./resend_wait_rows');
const save_session = require('./session/save_session');
const send_email_or_remove_row = require('./send_email_or_remove_row');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const CODE_MINUTES = const_confirm_code.minutes;
const RESEND_COOLDOWN_MS = const_confirm_code.resend_wait_ms;

// Mails a code to the signed-in account's primary address, for the owner to
// confirm it is them (see routes/confirm.js). The mail names the action that
// waits, so an owner whose session is in other hands reads what they ask for.
async function send_confirm_code(req)
{
    const user_id = req.session.user_id;
    const primary = await db('user_identities').where({user_id, type: const_user_identity.email}).whereNotNull('primary_at').first();
    if (!primary) {
        throw new Forbidden('Your account has no primary address: confirm with your password');
    }
    if (!config.mailer.enabled) {
        throw new Forbidden('Email delivery is disabled: confirm with your password');
    }

    if (await resend_wait_rows('confirm_codes', {user_id}, RESEND_COOLDOWN_MS).first('id')) {
        throw new TooManyRequests('Code already sent, please wait');
    }

    const code = random_code();
    const code_hash = await bcrypt.hash(code, config.bcrypt_rounds);
    const now = new Date();
    await db('confirm_codes').insert({
        user_id,
        email_normalized: primary.value_normalized,
        code_hash,
        created_at: now,
        updated_at: now,
        expires_at: date_add_minutes(new Date(now), CODE_MINUTES),
    });

    const id = await claim_resend_wait('confirm_codes', {user_id, code_hash}, {user_id}, RESEND_COOLDOWN_MS);
    if (!id) {
        throw new TooManyRequests('Code already sent, please wait');
    }

    // The code is typed in this browser only (routes/confirm.js, AW-88).
    req.session.confirm_code_id = id;

    // And for the action its mail names alone (assert_code_mailed_for_action).
    const confirmation_words = confirmation_words_from_asked(confirmation_from_session(req.session));
    req.session.confirm_code_words = confirmation_words;
    await save_session(req);
    await insert_auth_event({req, ident: primary, event_type: const_auth_event.identity_confirmation_requested});

    // A code that failed to leave holds no wait: asked again at once, it is
    // sent.
    const user = await db('users').where({id: user_id}).first();
    const mail = {
        name: const_email.confirm_code,
        to: {name: user.display_name, email: primary.value},
        placeholders: {
            display_name: user.display_name,
            action: confirmation_words,
            code,
            expires_minutes: CODE_MINUTES,
            reset_link: config.public_url + urlmod(config.pages.password_reset_request, {email: primary.value}),
        },
    };
    await send_email_or_remove_row(mail, 'confirm_codes', {user_id, code_hash});
}

module.exports = send_confirm_code;
