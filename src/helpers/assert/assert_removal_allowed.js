const Forbidden = require('../errors/classes/Forbidden');
const const_auth_event = require('../const/const_auth_event');
const const_auth_event_status = require('../const/const_auth_event_status');
const insert_auth_event = require('../insert_auth_event');

// A removal of a way in that leaves the account none is refused: `refusal`
// names why, as the event's reason and the sentence the person reads; null
// lets it go.
async function assert_removal_allowed(req, ident, refusal)
{
    if (refusal === null) {
        return;
    }
    await insert_auth_event({
        req,
        ident,
        event_type: const_auth_event.identity_removed,
        event_status: const_auth_event_status.failure,
        custom: {reason: refusal.reason},
    });
    throw new Forbidden(refusal.message);
}

module.exports = assert_removal_allowed;
