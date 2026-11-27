const assert = require('assert');
const personal_access_token_from_authorization = require('./personal_access_token_from_authorization');
const {create_personal_access_token_secret} = require('./personal_access_tokens');

describe('personal_access_token_from_authorization', function () {

    it('reads a token of Authwall\'s own form, as Authwall makes them', function () {
        const token = create_personal_access_token_secret();
        assert.strictEqual(personal_access_token_from_authorization(`Bearer ${token}`), token);
        assert.strictEqual(personal_access_token_from_authorization(`bearer   ${token} `), token);
        assert.strictEqual(personal_access_token_from_authorization('Bearer awp_unknown'), 'awp_unknown');
    });

    it('is null for a bearer token of another form: the app\'s', function () {
        assert.strictEqual(personal_access_token_from_authorization('Bearer app-token-123'), null);
        assert.strictEqual(personal_access_token_from_authorization('Bearer eyJhbGciOiJIUzI1NiJ9.e30.x'), null);
        assert.strictEqual(personal_access_token_from_authorization('Bearer AWP_upper'), null);
    });

    it('is null for another scheme, an empty bearer or no header', function () {
        assert.strictEqual(personal_access_token_from_authorization('Basic dXNlcjpwYXNz'), null);
        assert.strictEqual(personal_access_token_from_authorization('awp_without_scheme'), null);
        assert.strictEqual(personal_access_token_from_authorization('Bearer '), null);
        assert.strictEqual(personal_access_token_from_authorization(''), null);
        assert.strictEqual(personal_access_token_from_authorization(undefined), null);
    });

});
