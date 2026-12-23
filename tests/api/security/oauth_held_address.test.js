const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const mock_discord = require('../../mock_discord');
const mock_facebook = require('../../mock_facebook');
const mock_github = require('../../mock_github');
const mock_google = require('../../mock_google');
const mock_microsoft = require('../../mock_microsoft');
const mock_twitter = require('../../mock_twitter');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// The address each provider vouches for, held by an account of its own:
// GitHub's is the second of its three.
const PROVIDERS = [
    {name: 'google', label: 'Google', held: 'test@example.com', mock: mock_google},
    {name: 'github', label: 'GitHub', held: 'jack.m@domain2.com', mock: mock_github},
    {name: 'microsoft', label: 'Microsoft', held: 'test@example.com', mock: mock_microsoft},
    {name: 'twitter', label: 'X', held: 'test@example.com', mock: mock_twitter},
    {name: 'discord', label: 'Discord', held: 'test@example.com', mock: mock_discord},
];

// A provider sign-in whose verified address another account holds makes no
// second account: the person is sent to sign in to that one and connect the
// provider (matching_email_never_links_a_provider.md), or, where nothing that is on signs
// in to it, to ask the administrator (provider_account_is_connected_by_the_administrator.md).
// Facebook vouches for no address, so its sign-in is never told whether an
// address has an account.
describe('a provider sign-in with an address another account holds | security', function () {

    beforeEach(function () {
        for (const name of ['google', 'github', 'microsoft', 'facebook', 'twitter', 'discord']) {
            const flow = config.flows[name];
            flow.enabled = true;
            flow.client_id = `mocha_${name}_client_id`;
            flow.client_secret = `mocha_${name}_client_secret`;
            flow.redirect_url = `mocha_${name}_redirect_url`;
        }
    });

    for (const provider of PROVIDERS) {
        it(`${provider.name}: asks to sign in and connect, and makes no account`, async function () {
            const holder = await this.add_user({email: provider.held, password: 'pass123'});
            await provider_sign_in(this, provider);
            assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
                authenticated: false,
                error: `An account already uses this address: sign in to it, then connect ${provider.label} from your profile`,
            });
            assert.deepStrictEqual((await db('users')).map(v => v.id), [holder.user_id]);
            assert.deepStrictEqual(await db('user_identities').whereNot({user_id: holder.user_id}), []);
        });
    }

    for (const provider of PROVIDERS) {
        it(`${provider.name}: asks to turn to the administrator when nothing else signs in to the account`, async function () {
            config.flows.password.enabled = false;
            config.flows.magic_link.enabled = false;
            const holder = await this.add_user({email: provider.held, password: 'pass123'});
            await provider_sign_in(this, provider);
            assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
                authenticated: false,
                error: `An account already uses this address: ask your administrator to connect this ${provider.label} account to it`,
            });
            assert.deepStrictEqual((await db('users')).map(v => v.id), [holder.user_id]);
            assert.deepStrictEqual(await db('user_identities').whereNot({user_id: holder.user_id}), []);
        });
    }

    // GitHub gives every address of its account. Two accounts here hold one
    // each: while one of them lets the person in, they need nobody.
    it('github: asks to sign in when one of the two accounts its addresses find lets the person in', async function () {
        config.flows.password.enabled = false;
        config.flows.magic_link.enabled = false;
        await this.add_user({email: 'jack.m@domain2.com', password: 'pass123'});
        const other = await this.add_user({email: 'jj@domain3.com'});
        await db('user_identities').insert({uid: 'mocha_google', user_id: other.user_id, type: const_user_identity.oauth_google, value: 'google-sub', value_normalized: 'google-sub', created_at: new Date(), updated_at: new Date(), verified_at: new Date()});
        await provider_sign_in(this, PROVIDERS[1]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'An account already uses this address: sign in to it, then connect GitHub from your profile',
        });
    });

    it('says the same with sign-up closed', async function () {
        const holder = await this.add_user({email: 'test@example.com', password: 'pass123'});
        config.sign_up.enabled = false;
        await provider_sign_in(this, PROVIDERS[0]);
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'An account already uses this address: sign in to it, then connect Google from your profile',
        });
        assert.deepStrictEqual((await db('users')).map(v => v.id), [holder.user_id]);
    });

    it('facebook: is never told, and the address stays with its holder', async function () {
        const holder = await this.add_user({email: 'test@example.com', password: 'pass123'});
        await provider_sign_in(this, {name: 'facebook', mock: mock_facebook});
        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.notStrictEqual(status.user_uid, (await db('users').where({id: holder.user_id}).first()).uid);
        assert.deepStrictEqual((await db('user_identities').where({type: const_user_identity.email})).map(v => v.user_id), [holder.user_id]);
    });

});

async function provider_sign_in(test_context, provider)
{
    provider.mock();
    await test_context.client.get_json_no_redirects(`/auth/${provider.name}`);
    const {oauth_state} = await test_context.client.get_session();
    await test_context.http_get_json(urlmod(`/auth/${provider.name}/callback`, {state: oauth_state, code: 'fake_code'}));
}
