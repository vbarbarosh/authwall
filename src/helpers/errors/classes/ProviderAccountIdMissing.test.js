const BadGateway = require('./BadGateway');
const ProviderAccountIdMissing = require('./ProviderAccountIdMissing');
const assert = require('assert');

describe('ProviderAccountIdMissing', function () {

    it('is a BadGateway with its own sentence', function () {
        const error = new ProviderAccountIdMissing();
        assert.ok(error instanceof BadGateway);
        assert.strictEqual(error.status, 502);
        assert.strictEqual(error.message, 'The provider did not return an account identifier');
    });

});
