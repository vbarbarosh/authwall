const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const nock = require('nock').default;
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const CORP = {email: 'mia@corp.test', primary: true, verified: true, visibility: 'private'};
const HOME = {email: 'mia@home.test', primary: false, verified: true, visibility: null};

// See provider_address_outside_the_allow_list_is_left_out.md.
describe('Provider address outside the allow list is left out | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.access.allowed_domains = ['corp.test'];
    });

    it('lets Mia in by mia@corp.test, and keeps mia@home.test out of her account', async function () {
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.deepStrictEqual(emails(status), [['mia@corp.test', true]]);
        assert.ok(!JSON.stringify(status).includes('home.test'));
        assert.deepStrictEqual(await provider_emails_stored(), {provider_emails: ['mia@corp.test'], provider_unconfirmed_emails: []});
        assert.deepStrictEqual(await rows_naming('mia@home.test'), []);

        await this.wait_for_emails(1);
        const sent = JSON.stringify(this.sent_emails);
        assert.ok(sent.includes('mia@corp.test'));
        assert.ok(!sent.includes('home.test'));
    });

    it('lets her in the same where GitHub lists mia@home.test as its primary', async function () {
        mock_github([{...HOME, primary: true}, {...CORP, primary: false}]);
        await github_callback(this, '/auth/github');

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.deepStrictEqual(emails(status), [['mia@corp.test', true]]);
        assert.strictEqual(status.providers.find(v => v.primary_at).value, 'mia@corp.test');
    });

    it('keeps the same addresses at a connect from the profile', async function () {
        await this.sign_in({email: 'mia@corp.test', password: 'mia-pass-1234'});
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github?connect=1');

        const status = await this.http_get_json('/auth/status');
        assert.ok(status.providers.find(v => v.type === const_user_identity.oauth_github));
        assert.deepStrictEqual(emails(status), [['mia@corp.test', true]]);
        assert.deepStrictEqual(await provider_emails_stored(), {provider_emails: ['mia@corp.test'], provider_unconfirmed_emails: []});
        assert.deepStrictEqual(await rows_naming('mia@home.test'), []);
    });

    it('refuses her when a deny rule names her other address, by the address or its domain, in any spelling', async function () {
        const denials = [
            [{denied_emails: ['mia@home.test']}, HOME, 'Email is not allowed'],
            [{denied_emails: ['mia@home.test']}, {...HOME, email: 'mia+gh@home.test'}, 'Email is not allowed'],
            [{denied_domains: ['home.test']}, HOME, 'Email domain is not allowed'],
            [{denied_domains: ['home.test']}, {...HOME, email: 'mia@eu.home.test'}, 'Email domain is not allowed'],
        ];
        for (const [access, other, message] of denials) {
            Object.assign(config.access, {denied_emails: [], denied_domains: []}, access);
            this.client.cookies.clear();
            mock_github([CORP, other]);
            await github_callback(this, '/auth/github');
            assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: message});
        }
        assert.strictEqual(await github_identity(), undefined);
    });

    it('refuses a GitHub account whose corp.test address it never verified', async function () {
        mock_github([{...CORP, verified: false}, {...HOME, primary: true}]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});
        assert.strictEqual(await github_identity(), undefined);
    });

    it('refuses a GitHub account with mia@home.test alone, in the words it read before', async function () {
        mock_github([{...HOME, primary: true}]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});
        assert.strictEqual(await github_identity(), undefined);
    });

    it('signs in to no account that holds mia@home.test confirmed, and links none', async function () {
        config.access.allowed_domains = [];
        mock_github([{...HOME, primary: true}], 5151);
        await github_callback(this, '/auth/github');
        const bob = (await this.http_get_json('/auth/status')).user_uid;
        this.client.cookies.clear();

        config.access.allowed_domains = ['corp.test'];
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null});
        assert.notStrictEqual(status.user_uid, bob);
        assert.deepStrictEqual(emails(status), [['mia@corp.test', true]]);
        assert.deepStrictEqual(await identities_of(bob), [[const_user_identity.email, 'mia@home.test', true], [const_user_identity.oauth_github, '5151', true]]);
    });

    it('takes nothing from an account that holds mia@home.test unconfirmed', async function () {
        config.access.allowed_domains = [];
        await this.http_post_json('/auth/sign-up', {email: 'mia@home.test', password: 'pat-pass-1234', password_confirm: 'pat-pass-1234'});
        const pat = (await this.http_get_json('/auth/status')).user_uid;
        this.client.cookies.clear();

        config.access.allowed_domains = ['corp.test'];
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');

        const status = await this.http_get_json('/auth/status');
        assert.partialDeepStrictEqual(status, {authenticated: true, error: null, ask_not_mine: null});
        assert.notStrictEqual(status.user_uid, pat);
        assert.deepStrictEqual(emails(status), [['mia@corp.test', true]]);
        assert.deepStrictEqual(await identities_of(pat), [[const_user_identity.email, 'mia@home.test', false]]);
    });

    it('refuses her next request once corp.test leaves the allow list, or her address is denied', async function () {
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});

        config.access.allowed_domains = ['other.test'];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});
        assert.strictEqual((await this.client.get_json_no_redirects('/private')).status, 302);

        config.access.allowed_domains = ['corp.test'];
        config.access.denied_emails = ['mia@corp.test'];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});

        config.access.denied_emails = [];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
    });

    it('turns her away at her next GitHub sign-in once mia@home.test is denied, her session holding no such address', async function () {
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');

        config.access.denied_emails = ['mia@home.test'];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});

        this.client.cookies.clear();
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
    });

    it('judges a GitHub identity that keeps mia@home.test from before by the address the rules admit', async function () {
        config.access.allowed_domains = [];
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');
        await db('user_identities').where({type: const_user_identity.email}).delete();
        assert.deepStrictEqual(await provider_emails_stored(), {provider_emails: ['mia@corp.test', 'mia@home.test'], provider_unconfirmed_emails: []});

        config.access.allowed_domains = ['corp.test'];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});

        config.access.denied_domains = ['home.test'];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});

        config.access.denied_domains = [];
        this.client.cookies.clear();
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
        assert.deepStrictEqual(await provider_emails_stored(), {provider_emails: ['mia@corp.test'], provider_unconfirmed_emails: []});
    });

    it('keeps refusing an account that holds mia@home.test as an address of its own', async function () {
        config.access.allowed_domains = [];
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');

        config.access.allowed_domains = ['corp.test'];
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});

        this.client.cookies.clear();
        mock_github([CORP, HOME]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email domain is not allowed'});
    });

});

// GitHub as its API answers: a token, the user (Mia's, or the id given), and
// the addresses given.
function mock_github(user_emails, id = 4242)
{
    nock.cleanAll();
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id, name: 'Mia', avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, user_emails);
}

// "Continue with GitHub" from the page given, and GitHub's way back.
async function github_callback(t, start)
{
    await t.client.get_json_no_redirects(start);
    await t.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: await t.client.get_session().then(v => v.oauth_state)}));
}

// The account's addresses as [value, confirmed], sorted.
function emails(status)
{
    return status.providers.filter(v => v.type === const_user_identity.email).map(v => [v.value, Boolean(v.verified_at)]).sort();
}

// Mia's GitHub identity (id 4242), if one was made.
async function github_identity()
{
    return db('user_identities').where({type: const_user_identity.oauth_github, value_normalized: '4242'}).first();
}

// What Mia's GitHub identity keeps of the addresses GitHub gave.
async function provider_emails_stored()
{
    const ident = await github_identity();
    return {provider_emails: JSON.parse(ident.provider_emails), provider_unconfirmed_emails: JSON.parse(ident.provider_unconfirmed_emails)};
}

// The identities of the account with this uid, as [type, value_normalized,
// confirmed], sorted.
async function identities_of(user_uid)
{
    const user = await db('users').where({uid: user_uid}).first();
    const rows = await db('user_identities').where({user_id: user.id});
    return rows.map(v => [v.type, v.value_normalized, Boolean(v.verified_at)]).sort();
}

// Every row that names the address, as [type, value_normalized, confirmed],
// an identity's or in the addresses a provider identity keeps.
async function rows_naming(email)
{
    const rows = await db('user_identities')
        .where({value_normalized: email})
        .orWhere('provider_emails', 'like', `%${email}%`)
        .orWhere('provider_unconfirmed_emails', 'like', `%${email}%`)
        .orderBy('id');
    return rows.map(v => [v.type, v.value_normalized, Boolean(v.verified_at)]);
}
