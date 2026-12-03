const AccountHasNoEmail = require('./AccountHasNoEmail');
const Conflict = require('./Conflict');
const HttpError = require('./HttpError');
const assert = require('assert');

describe('Conflict', function () {

    it('is an HttpError of 409 with the sentence the person reads', function () {
        const error = new Conflict('Email already registered');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 409);
        assert.strictEqual(error.message, 'Email already registered');
    });

    it('has an account with no address as a kind, its sentence inside', function () {
        const error = new AccountHasNoEmail();
        assert.ok(error instanceof Conflict);
        assert.strictEqual(error.status, 409);
        assert.strictEqual(error.message, 'This account has no email address yet: add one, and a confirmation is sent to it');
    });

});
