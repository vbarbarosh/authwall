const HttpError = require('./HttpError');
const Unauthorized = require('./Unauthorized');
const assert = require('assert');

describe('Unauthorized', function () {

    it('is an HttpError of 401 with the sentence the person reads', function () {
        const error = new Unauthorized('Invalid username or password');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 401);
        assert.strictEqual(error.message, 'Invalid username or password');
    });

});
