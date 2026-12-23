const browser_mark_find = require('./browser_mark_find');
const const_auth_event = require('./const/const_auth_event');
const const_user_identity = require('./const/const_user_identity');
const is_code_budget_spent = require('./is_code_budget_spent');
const normalize_email = require('./normalize/normalize_email');

// Whether sign-in codes for the address are refused to the request's
// browser: the address's wrong codes of the hour are spent
// (is_code_budget_spent), and the browser carries no mark of the account
// that holds the address. A stranger can ask codes for any address and
// spend its budget with his own; the owner's browsers that signed in before
// are not held by his guesses, and their own count with them (AW-36). The
// codes of an address its account holds in a Unicode spelling of its own
// (name_normalized_find) count with those of the composed one, as its
// passwords do (password_try_reserve).
async function is_sign_in_code_budget_spent(req, email_normalized, now = new Date())
{
    if (!await is_code_budget_spent(const_auth_event.sign_in, normalize_email(email_normalized), now)) {
        return false;
    }
    const mark = await browser_mark_find(req, {type: const_user_identity.email, value_normalized: email_normalized}, now);
    return !mark;
}

module.exports = is_sign_in_code_budget_spent;
