const random_uid = require('./random/random_uid');

// What the session keeps while an action waits for the owner to confirm it
// is them (require_confirmation): the ask, a uid of its own, so a proof says
// which ask it was given for (AW-139), and the time it was asked, for it
// waits ten minutes (confirmation_from_session).
function confirmation_from_asked(asked)
{
    return {uid: random_uid(), ...asked, asked_at: new Date().toJSON()};
}

module.exports = confirmation_from_asked;
