const HttpError = require('./HttpError');
const TooManyRequests = require('./TooManyRequests');
const assert = require('assert');

describe('TooManyRequests', function () {

    it('is an HttpError of 429 with the sentence the person reads', function () {
        const error = new TooManyRequests('Code already sent, please wait');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 429);
        assert.strictEqual(error.message, 'Code already sent, please wait');
    });

    it('says too many requests when given no sentence', function () {
        assert.strictEqual(new TooManyRequests().message, 'Too many requests, please try again later');
    });

});
