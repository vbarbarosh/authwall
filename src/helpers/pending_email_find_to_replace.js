const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');
const email_verification_required = require('./email_verification_required');

// The address the right one takes the place of: a user held at the verify
// step, whose only address is not confirmed, may have mistyped it. Null for
// everyone else: an account that is not held, one with a confirmed address,
// one with no address yet, and one with several, which removes the wrong
// one by its button.
async function pending_email_find_to_replace(req)
{
    if (!await email_verification_required(req)) {
        return null;
    }
    const idents = await db('user_identities').where({user_id: req.session.user_id, type: const_user_identity.email});
    return ((idents.length === 1) && !idents[0].verified_at) ? idents[0] : null;
}

module.exports = pending_email_find_to_replace;
