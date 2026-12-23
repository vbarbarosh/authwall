const Conflict = require('../errors/classes/Conflict');
const const_auth_event = require('../const/const_auth_event');
const const_auth_event_status = require('../const/const_auth_event_status');
const insert_auth_event = require('../insert_auth_event');
const is_code_mailed_for_action = require('../is_code_mailed_for_action');

// A mailed code confirms the action its mail names. Another one asked within
// a minute has no mail of its own (send_confirm_code), and under the code of
// the first the owner would confirm what no mail told them.
async function assert_code_mailed_for_action(req)
{
    if (is_code_mailed_for_action(req.session)) {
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
