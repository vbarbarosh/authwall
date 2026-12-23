const Unauthorized = require('./Unauthorized');

// An action refused until the owner confirms it is them: 401, and the
// sentence they read. The ask waits in the session (require_confirmation),
// and the page that posted opens the confirm view for it.
class ConfirmationAsked extends Unauthorized
{
}

module.exports = ConfirmationAsked;
