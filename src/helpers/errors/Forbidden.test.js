const Forbidden = require('./Forbidden');
const HttpError = require('./HttpError');
const assert = require('assert');

describe('Forbidden', function () {

    it('is an HttpError of 403 with the sentence the person reads', function () {
        const error = new Forbidden('Registration is closed');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 403);
        assert.strictEqual(error.message, 'Registration is closed');
    });

});
