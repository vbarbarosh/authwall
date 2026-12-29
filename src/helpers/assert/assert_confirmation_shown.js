const Conflict = require('../errors/classes/Conflict');
const confirmation_from_session = require('../confirmation_from_session');
const const_auth_event = require('../const/const_auth_event');
const const_auth_event_status = require('../const/const_auth_event_status');
const insert_auth_event = require('../insert_auth_event');

// A proof is given for the ask the owner's page showed, named by its uid
// (null: the page showed none). The session keeps one ask, and another tab,
// or whoever else holds the session, may have put another in its place since
// the page was drawn: the proof then confirms nothing, and the page shows
// the ask that waits now (AW-139).
async function assert_confirmation_shown(req, shown_uid, method)
{
    const confirmation = confirmation_from_session(req.session);
    const {uid = null} = confirmation ?? {};
    if (uid === shown_uid) {
        return;
    }
    await insert_auth_event({
        req,
        event_type: const_auth_event.identity_confirmed,
        event_status: const_auth_event_status.noop,
        custom: {method, reason: (confirmation === null) ? 'confirmation_gone' : 'confirmation_changed'},
    });
    if (confirmation === null) {
        throw new Conflict('Nothing was confirmed: the action is no longer waiting, start it again');
    }
    throw new Conflict('Nothing was confirmed: another action is now waiting, check what it is before you confirm');
}

module.exports = assert_confirmation_shown;
