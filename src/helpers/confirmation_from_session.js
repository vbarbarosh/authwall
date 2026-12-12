const ASK_WINDOW_MS = 10*60*1000;

// The action waiting in the session for the owner to confirm it is them, or
// null. An ask waits ten minutes: one left behind is not shown later, and a
// proof given then confirms nothing (AW-89). One with no time of its own, of
// a release before asks had one, waits no longer either.
function confirmation_from_session(session)
{
    const confirmation = session.confirmation ?? null;
    if (confirmation === null) {
        return null;
    }
    const age_ms = Date.now() - new Date(confirmation.asked_at).getTime();
    return (age_ms < ASK_WINDOW_MS) ? confirmation : null;
}

module.exports = confirmation_from_session;
