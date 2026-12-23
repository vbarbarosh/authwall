const Forbidden = require('../errors/classes/Forbidden');
const crypto_equal = require('../crypto_equal');

async function csrf_middleware(req, res, next)
{
    if (crypto_equal(req.body?._csrf, req.session.csrf_token)) {
        next();
    }
    else {
        // The pages know this refusal by its words (TOKEN_REFUSED, spa.html).
        next(new Forbidden('Invalid CSRF Token'));
    }
}

module.exports = csrf_middleware;
