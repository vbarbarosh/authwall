const Conflict = require('../errors/classes/Conflict');
const confirmation_from_session = require('../confirmation_from_session');
const confirmation_words_from_asked = require('../confirmation_words_from_asked');
const const_auth_event = require('../const/const_auth_event');
const const_auth_event_status = require('../const/const_auth_event_status');
const insert_auth_event = require('../insert_auth_event');

// A mailed code confirms the action its mail names. Another one asked within
// a minute has no mail of its own (send_confirm_code), and under the code of
// the first the owner would confirm what no mail told them. A code of a
// release before the mails named one confirms as it did.
async function assert_code_mailed_for_action(req)
{
    const mailed_words = req.session.confirm_code_words ?? null;
    if (mailed_words === null) {
        return;
    }
    const confirmation_words = confirmation_words_from_asked(confirmation_from_session(req.session));
    if (mailed_words === confirmation_words) {
        return;
    }
    await insert_auth_event({
        req,
        event_type: const_auth_event.identity_confirmed,
        event_status: const_auth_event_status.noop,
        custom: {method: 'code', reason: 'code_for_another_action'},
    });
    throw new Conflict('Nothing was confirmed: the code you were sent is for another action, send a new one');
}

module.exports = assert_code_mailed_for_action;
