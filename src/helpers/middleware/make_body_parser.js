const HttpError = require('../errors/classes/HttpError');

// What a person reads when a body parser refuses a request, by the parser's
// own name for the refusal (body-parser's `type`)
const REFUSALS = {
    'entity.too.large': 'The form is too large to send: shorten what you typed',
    'parameters.too.many': 'The form has too many fields',
    'charset.unsupported': 'The form is sent in a charset Authwall does not read: send it in UTF-8',
    'encoding.unsupported': 'The form is sent in an encoding Authwall does not read',
};
const REFUSAL_UNREAD = 'The form could not be read: send it again';

// A body parser of Express whose refusals are the project's HttpError: the
// parser's status, and a sentence a person can act on. body-parser refuses
// with an error of its own, which the error handler took for one it did not
// expect: 150,000 letters pasted into a field read "An error occurred" with
// a 500. A 4xx the parser shows the client is refused so; any other error
// goes on as it is.
function make_body_parser(parser)
{
    return function (req, res, next) {
        parser(req, res, function (error) {
            if (error) {
                next(body_refusal(error));
                return;
            }
            next();
        });
    };
}

function body_refusal(error)
{
    if (!error.expose || (error.status < 400) || (error.status > 499)) {
        return error;
    }
    const out = new HttpError(error.status, REFUSALS[error.type] ?? REFUSAL_UNREAD);
    out.cause = error;
    return out;
}

module.exports = make_body_parser;
