const confirmation_from_session = require('./confirmation_from_session');
const confirmation_words_from_asked = require('./confirmation_words_from_asked');

// Whether the code this browser asked for was mailed for the action that
// waits now: its mail names one. A code of a release before the mails named
// one confirms as it did.
function is_code_mailed_for_action(session)
{
    const mailed_words = session.confirm_code_words ?? null;
    return (mailed_words === null) || (mailed_words === confirmation_words_from_asked(confirmation_from_session(session)));
}

module.exports = is_code_mailed_for_action;
