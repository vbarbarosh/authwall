const BadRequest = require('./BadRequest');
const HttpError = require('./HttpError');
const assert = require('assert');

describe('BadRequest', function () {

    it('is an HttpError of 400 with the sentence the person reads', function () {
        const error = new BadRequest('Passwords do not match');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 400);
        assert.strictEqual(error.message, 'Passwords do not match');
    });

});
