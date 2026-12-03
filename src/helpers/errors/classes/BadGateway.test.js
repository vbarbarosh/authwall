const BadGateway = require('./BadGateway');
const HttpError = require('./HttpError');
const assert = require('assert');

describe('BadGateway', function () {

    it('is an HttpError of 502 with the sentence the person reads', function () {
        const error = new BadGateway('Upstream service unavailable');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 502);
        assert.strictEqual(error.message, 'Upstream service unavailable');
    });

    it('keeps the error met on the way as its cause', function () {
        const cause = new Error('connect ECONNREFUSED 127.0.0.1:9');
        assert.strictEqual(new BadGateway('Upstream service unavailable', cause).cause, cause);
    });

});
