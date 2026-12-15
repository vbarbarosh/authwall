const assert = require('assert');
const make_rate_limit_middleware = require('./rate_limit_middleware');

describe('make_rate_limit_middleware', function () {

    function make_req(ip = '1.2.3.4') {
        return {ip};
    }

    function collect_next() {
        const errors = [];
        const next = (err) => errors.push(err ?? null);
        next.errors = errors;
        return next;
    }

    it('allows requests under the limit', function () {
        const middleware = make_rate_limit_middleware(3, 60000);
        const req = make_req();
        for (let i = 0; i < 3; i++) {
            const next = collect_next();
            middleware(req, {}, next);
            assert.strictEqual(next.errors[0], null);
        }
    });

    it('blocks requests over the limit', function () {
        const middleware = make_rate_limit_middleware(3, 60000);
        const req = make_req();
        for (let i = 0; i < 3; i++) {
            middleware(req, {}, collect_next());
        }
        const next = collect_next();
        middleware(req, {}, next);
        assert.ok(next.errors[0] instanceof Error);
        assert.strictEqual(next.errors[0].message, 'Too many requests, please try again later');
    });

    it('tracks limits per IP independently', function () {
        const middleware = make_rate_limit_middleware(2, 60000);
        const req_a = make_req('1.1.1.1');
        const req_b = make_req('2.2.2.2');
        middleware(req_a, {}, collect_next());
        middleware(req_a, {}, collect_next());
        // req_a is now at limit; req_b should still be allowed
        const next_a = collect_next();
        middleware(req_a, {}, next_a);
        assert.ok(next_a.errors[0] instanceof Error);
        const next_b = collect_next();
        middleware(req_b, {}, next_b);
        assert.strictEqual(next_b.errors[0], null);
    });

    it('resets count after window expires', function () {
        const middleware = make_rate_limit_middleware(2, 1);
        const req = make_req();
        middleware(req, {}, collect_next());
        middleware(req, {}, collect_next());
        // exceed limit
        const blocked = collect_next();
        middleware(req, {}, blocked);
        assert.ok(blocked.errors[0] instanceof Error);
        // wait for window to expire
        return new Promise(resolve => setTimeout(() => {
            const next = collect_next();
            middleware(req, {}, next);
            assert.strictEqual(next.errors[0], null);
            resolve();
        }, 10));
    });

    // 10,000: the most clients a limit holds at once (make_client_counter).
    it('holds at most 10,000 clients, and forgets the one counted least recently first', function () {
        const middleware = make_rate_limit_middleware(1, 60000, true);
        const blocked = collect_next();
        middleware(make_req('10.0.0.1'), {}, collect_next());
        middleware(make_req('10.0.0.2'), {}, collect_next());
        middleware(make_req('10.0.0.1'), {}, blocked);
        assert.ok(blocked.errors[0] instanceof Error);
        for (let i = 0; i < 9999; i++) {
            middleware(make_req(`10.1.${i >> 8}.${i & 255}`), {}, collect_next());
        }
        const next_1 = collect_next();
        const next_2 = collect_next();
        middleware(make_req('10.0.0.1'), {}, next_1);
        middleware(make_req('10.0.0.2'), {}, next_2);
        assert.ok(next_1.errors[0] instanceof Error);
        assert.strictEqual(next_2.errors[0], null);
    });

    it('is bypassed when disabled', function () {
        const middleware = make_rate_limit_middleware(1, 60000, false);
        const req = make_req();
        for (let i = 0; i < 5; i++) {
            const next = collect_next();
            middleware(req, {}, next);
            assert.strictEqual(next.errors[0], null);
        }
    });

});
