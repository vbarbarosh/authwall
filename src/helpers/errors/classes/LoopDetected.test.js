const HttpError = require('./HttpError');
const LoopDetected = require('./LoopDetected');
const assert = require('assert');

describe('LoopDetected', function () {

    it('is an HttpError of 508 naming the setting, never its value', function () {
        const error = new LoopDetected();
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 508);
        assert.strictEqual(error.message, 'Loop Detected: AUTHWALL_UPSTREAM_URL points at Authwall itself');
    });

});
