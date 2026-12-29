const assert = require('assert');
const make_failure_counter = require('./make_failure_counter');

describe('make_failure_counter', function () {

    it('starts unblocked', function () {
        const limiter = make_failure_counter(3, 60000);
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), false);
    });

    it('blocks once max failures are recorded', function () {
        const limiter = make_failure_counter(3, 60000);
        for (let i = 0; i < 3; i++) {
            limiter.record_failure('1.1.1.1');
        }
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), true);
    });

    it('does not block at max minus one', function () {
        const limiter = make_failure_counter(3, 60000);
        for (let i = 0; i < 2; i++) {
            limiter.record_failure('1.1.1.1');
        }
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), false);
    });

    it('tracks limits per key independently', function () {
        const limiter = make_failure_counter(2, 60000);
        limiter.record_failure('1.1.1.1');
        limiter.record_failure('1.1.1.1');
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), true);
        assert.strictEqual(limiter.is_blocked('2.2.2.2'), false);
    });

    it('resets count after window expires', async function () {
        const limiter = make_failure_counter(2, 1);
        limiter.record_failure('1.1.1.1');
        limiter.record_failure('1.1.1.1');
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), true);
        await new Promise(v => setTimeout(v, 10));
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), false);
    });

    it('reports retry_after_seconds when blocked', function () {
        const limiter = make_failure_counter(1, 60000);
        limiter.record_failure('1.1.1.1');
        const retry = limiter.retry_after_seconds('1.1.1.1');
        assert.ok((retry > 0) && (retry <= 60), `expected 1..60, got ${retry}`);
    });

    it('returns 0 retry_after_seconds for unknown keys', function () {
        const limiter = make_failure_counter(1, 60000);
        assert.strictEqual(limiter.retry_after_seconds('1.1.1.1'), 0);
    });

    // 10,000: the most clients a counter holds at once (make_client_counter).
    it('holds at most 10,000 clients, and forgets the one counted least recently first', function () {
        const limiter = make_failure_counter(1, 60000, true);
        limiter.record_failure('10.0.0.1');
        limiter.record_failure('10.0.0.2');
        limiter.record_failure('10.0.0.1');
        for (let i = 0; i < 9999; i++) {
            limiter.record_failure(`10.1.${i >> 8}.${i & 255}`);
        }
        assert.strictEqual(limiter.is_blocked('10.0.0.1'), true);
        assert.strictEqual(limiter.is_blocked('10.0.0.2'), false);
    });

    it('is bypassed when disabled', function () {
        const limiter = make_failure_counter(1, 60000, false);
        for (let i = 0; i < 5; i++) {
            limiter.record_failure('1.1.1.1');
        }
        assert.strictEqual(limiter.is_blocked('1.1.1.1'), false);
        assert.strictEqual(limiter.retry_after_seconds('1.1.1.1'), 0);
    });

});
