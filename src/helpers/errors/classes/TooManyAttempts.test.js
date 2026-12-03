const HttpError = require('./HttpError');
const TooManyAttempts = require('./TooManyAttempts');
const assert = require('assert');

describe('TooManyAttempts', function () {

    it('is an HttpError of 429 that says too many attempts', function () {
        const error = new TooManyAttempts();
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 429);
        assert.strictEqual(error.message, 'Too many attempts, please try again later');
    });

});
