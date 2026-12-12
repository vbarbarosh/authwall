const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

// Eve's account has no password, a primary address and Google. The suite's
// Authwall has Google off, as an operator leaves it after turning it off.
describe('account removal counts only providers that are on | story', function () {

    it('asks the code alone while Google is off, and removes the account', async function () {
        const {user_id} = await sign_in_with_google_linked(this);

        await this.http_post_json('/auth/account/remove', {confirmation: 'DELETE'});
        assert.partialDeepStrictEqual((await this.http_get_json('/auth/status')).confirmation, {next: config.pages.profile, reason: 'account_remove', factors: 1});
        await this.confirm();
        await this.http_post_json('/auth/account/remove', {confirmation: 'DELETE'});
        assert.strictEqual(await db('users').where({id: user_id}).first(), undefined);
    });

    describe('with Google on', function () {

        beforeEach(function () {
            config.flows.google.enabled = true;
            config.flows.google.client_id = 'mocha_google_client_id';
            config.flows.google.client_secret = 'mocha_google_client_secret';
            config.flows.google.redirect_url = 'mocha_google_redirect_url';
        });

        it('asks two ways, the code and a sign-in with Google', async function () {
            await sign_in_with_google_linked(this);

            await this.http_post_json('/auth/account/remove', {confirmation: 'DELETE'});
            assert.partialDeepStrictEqual((await this.http_get_json('/auth/status')).confirmation, {next: config.pages.profile, reason: 'account_remove', factors: 2});
        });

    });

});

async function sign_in_with_google_linked(test_context)
{
    const {user_id} = await test_context.sign_in({email: 'eve@authwall.test', password: 'pass123'});
    const now = new Date();
    await db('user_identities').insert({
        uid: random_uid_user_identity(),
        user_id,
        type: const_user_identity.oauth_google,
        value: 'google-eve',
        value_normalized: 'google-eve',
        created_at: now,
        updated_at: now,
        verified_at: now,
    });
    await db('users').where({id: user_id}).update({password_hash: null});
    return {user_id};
}
