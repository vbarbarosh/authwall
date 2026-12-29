const assert = require('assert');
const make_failure_counter = require('./make_failure_counter');
const make_rate_limit_middleware = require('./make_rate_limit_middleware');

// One person on IPv6 holds a whole /64, and some proxies write a port into
// X-Forwarded-For: each such address was a fresh count (AW-07).
describe('rate limits | one client', function () {

    // The error each address's request is answered with, null when let through.
    function errors_of(middleware, ips) {
        const out = [];
        for (const ip of ips) {
            middleware({ip}, {}, function (error) {
                out.push(error ?? null);
            });
        }
        return out;
    }

    it('counts the addresses of one IPv6 /64 together', function () {
        const errors = errors_of(make_rate_limit_middleware(3, 60000, true), ['2001:db8:1:2::1', '2001:db8:1:2::2', '2001:db8:1:2::3', '2001:db8:1:2::4']);
        assert.ok(errors[3] instanceof Error);
    });

    it('counts one address with different ports together', function () {
        const errors = errors_of(make_rate_limit_middleware(3, 60000, true), ['198.51.100.9:1000', '198.51.100.9:1001', '198.51.100.9:1002', '198.51.100.9:1003']);
        assert.ok(errors[3] instanceof Error);
    });

    it('counts addresses of different IPv6 networks apart', function () {
        const errors = errors_of(make_rate_limit_middleware(3, 60000, true), ['2001:db8:1::1', '2001:db8:2::1', '2001:db8:3::1', '2001:db8:4::1']);
        assert.deepStrictEqual(errors, [null, null, null, null]);
    });

    it('counts wrong codes of one IPv6 /64 together', function () {
        const counter = make_failure_counter(3, 60000, true);
        for (const ip of ['2001:db8:1:2::1', '2001:db8:1:2::2', '2001:db8:1:2::3']) {
            counter.record_failure(ip);
        }
        assert.strictEqual(counter.is_blocked('2001:db8:1:2::4'), true);
        assert.strictEqual(counter.is_blocked('2001:db8:1:3::1'), false);
    });

});
