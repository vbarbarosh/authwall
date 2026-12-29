const TooManyRequests = require('../errors/classes/TooManyRequests');
const config = require('../../../config');
const make_client_counter = require('./make_client_counter');

function make_rate_limit_middleware(max, window_ms, enabled = config.rate_limiting.enabled)
{
    if (!enabled) {
        return function rate_limit_middleware(req, res, next) {
            next();
        };
    }

    const counter = make_client_counter(max, window_ms, enabled);

    return rate_limit_middleware;

    // A refused request is counted too: a client that keeps asking stays
    // among those counted last, never the first forgotten.
    function rate_limit_middleware(req, res, next) {
        const blocked = counter.is_blocked(req.ip);
        counter.record(req.ip);
        if (blocked) {
            next(new TooManyRequests());
            return;
        }
        next();
    }
}

module.exports = make_rate_limit_middleware;
