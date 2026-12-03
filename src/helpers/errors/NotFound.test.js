const HttpError = require('./HttpError');
const NotFound = require('./NotFound');
const PersonalAccessTokenNotFound = require('./PersonalAccessTokenNotFound');
const UserNotFound = require('./UserNotFound');
const WebSocketNotFound = require('./WebSocketNotFound');
const assert = require('assert');

describe('NotFound', function () {

    it('is an HttpError of 404 with the sentence the person reads', function () {
        const error = new NotFound('User not found');
        assert.ok(error instanceof HttpError);
        assert.strictEqual(error.status, 404);
        assert.strictEqual(error.message, 'User not found');
    });

    it('has a class for each thing not found, its sentence inside', function () {
        const expected = [
            [new UserNotFound(), 'User not found'],
            [new PersonalAccessTokenNotFound(), 'Personal access token not found'],
            [new WebSocketNotFound(), 'Authwall\'s own pages take no WebSocket'],
        ];
        for (const [error, message] of expected) {
            assert.ok(error instanceof NotFound);
            assert.strictEqual(error.status, 404);
            assert.strictEqual(error.message, message);
        }
    });

});
