const AccountHasNoEmail = require('./AccountHasNoEmail');
const AccountWouldBeRemoved = require('./AccountWouldBeRemoved');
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

    it('has an account that would be removed as a kind, with the choice the person reads, or the provider\'s wording of it', function () {
        const error = new AccountWouldBeRemoved();
        assert.ok(error instanceof Conflict);
        assert.strictEqual(error.status, 409);
        assert.strictEqual(error.message, 'An account already uses this address and never confirmed it. Yours? Sign in with its password and confirm the address. Not yours? Start a new account: that one is removed.');
        assert.strictEqual(new AccountWouldBeRemoved('Its own words').message, 'Its own words');
    });

});
