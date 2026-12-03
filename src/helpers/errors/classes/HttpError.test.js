const HttpError = require('./HttpError');
const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const assert = require('assert');

describe('HttpError', function () {

    it('carries its status and the message the person sees', function () {
        const error = new HttpError(508, 'Loop Detected');
        assert.strictEqual(error.status, 508);
        assert.strictEqual(error.message, 'Loop Detected');
    });

    it('is a UserFriendlyError: the person reads its message', function () {
        assert.ok(new HttpError(401, 'Invalid personal access token') instanceof UserFriendlyError);
    });

});
