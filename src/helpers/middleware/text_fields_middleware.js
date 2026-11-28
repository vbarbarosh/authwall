const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');

// Every field a page of Authwall posts is text (AW-41). A number, true, a
// list or an object, sent by hand, reached string methods and bcrypt, and
// the answer was "An error occurred" with an exception for Sentry, or an
// object stored as "[object Object]". Refused here in words, before any
// route reads it; the words never repeat the field, which the sender chose.
function text_fields_middleware(req, res, next)
{
    for (const value of Object.values(req.body ?? {})) {
        if (typeof value !== 'string') {
            next(new UserFriendlyError('Every field must be text'));
            return;
        }
    }
    next();
}

module.exports = text_fields_middleware;
