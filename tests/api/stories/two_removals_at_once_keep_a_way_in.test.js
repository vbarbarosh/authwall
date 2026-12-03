const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const nock = require('nock').default;
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const users_create = require('../../../src/helpers/models/users_create');

// See two_removals_at_once_keep_a_way_in.md. [concurrent]: each request on
// its own connection, as in production; the race goes red only on
// PostgreSQL and MySQL, SQLite runs one write at a time.
describe('Two removals at once keep a way in | stories', function () {

    beforeEach(function () {
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
        config.flows.twitter.enabled = true;
        config.flows.twitter.client_id = 'mocha_twitter_client_id';
        config.flows.twitter.redirect_url = 'mocha_twitter_redirect_url';
    });

    async function xena_with_github_and_x() {
        const user = await users_create({password: null});
        const now = new Date();
        const base = {user_id: user.id, created_at: now, updated_at: now, verified_at: now};
        await db('user_identities').insert([
            {...base, uid: random_uid_user_identity(), type: 'oauth_github', value: '4242', value_normalized: '4242'},
            {...base, uid: random_uid_user_identity(), type: 'oauth_twitter', value: '9090', value_normalized: '9090'},
        ]);
        return user.id;
    }

    async function gil_with_github_and_address() {
        const user = await users_create({password: null});
        const now = new Date();
        const base = {user_id: user.id, created_at: now, updated_at: now, verified_at: now};
        await db('user_identities').insert([
            {...base, uid: random_uid_user_identity(), type: 'oauth_github', value: '4343', value_normalized: '4343'},
            {...base, uid: random_uid_user_identity(), type: 'email', value: 'gil@authwall.test', value_normalized: 'gil@authwall.test', primary_at: now},
        ]);
        return user.id;
    }

    // Signed in with GitHub on a browser of its own, as the account `id`
    // tells GitHub's API to answer; the page's CSRF token.
    async function sign_in_with_github(client, id, emails) {
        nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
        nock('https://api.github.com').get('/user').reply(200, {id, name: 'Xena', avatar_url: null});
        nock('https://api.github.com').get('/user/emails').reply(200, emails);
        await client.get_json_no_redirects('/auth/github');
        const sess = await client.get_session();
        await client.get_json(urlmod('/auth/github/callback', {state: sess.oauth_state, code: 'fake_code'}));
        const status = await client.get_json('/auth/status');
        assert.strictEqual(status.authenticated, true);
        return status.csrf_token;
    }

    async function laptop_and_phone(test, id, emails) {
        const laptop = test.client;
        const phone = {...test.client, cookies: new Map()};
        return {laptop, phone, laptop_csrf: await sign_in_with_github(laptop, id, emails), phone_csrf: await sign_in_with_github(phone, id, emails)};
    }

    it('Xena disconnects X on her laptop and GitHub on her phone at once, and keeps one [concurrent]', async function () {
        const user_id = await xena_with_github_and_x();
        const {laptop, phone, laptop_csrf, phone_csrf} = await laptop_and_phone(this, 4242, []);
        await laptop.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {reason: 'provider_disconnect', disconnect: 'oauth_twitter'}, confirmed_with: ['provider']});
        await phone.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {reason: 'provider_disconnect', disconnect: 'oauth_github'}, confirmed_with: ['provider']});

        await Promise.all([
            laptop.post_json('/auth/twitter/disconnect', {_csrf: laptop_csrf}),
            phone.post_json('/auth/github/disconnect', {_csrf: phone_csrf}),
        ]);

        assert.strictEqual((await db('user_identities').where({user_id})).length, 1);
    });

    it('Gil removes his address on his laptop and disconnects GitHub on his phone at once, and keeps one [concurrent]', async function () {
        const user_id = await gil_with_github_and_address();
        const {laptop, phone, laptop_csrf, phone_csrf} = await laptop_and_phone(this, 4343, [{email: 'gil@authwall.test', primary: true, verified: true, visibility: 'private'}]);
        await laptop.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {reason: 'email_remove'}, confirmed_with: ['provider']});
        await phone.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {reason: 'provider_disconnect', disconnect: 'oauth_github'}, confirmed_with: ['provider']});

        await Promise.all([
            laptop.post_json('/auth/email/remove', {_csrf: laptop_csrf}),
            phone.post_json('/auth/github/disconnect', {_csrf: phone_csrf}),
        ]);

        assert.strictEqual((await db('user_identities').where({user_id})).length, 1);
    });

    it('Xena\'s two disconnects one after the other: the second is refused [concurrent]', async function () {
        const user_id = await xena_with_github_and_x();
        const {laptop, phone, laptop_csrf, phone_csrf} = await laptop_and_phone(this, 4242, []);
        await laptop.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {reason: 'provider_disconnect', disconnect: 'oauth_twitter'}, confirmed_with: ['provider']});
        await phone.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {reason: 'provider_disconnect', disconnect: 'oauth_github'}, confirmed_with: ['provider']});

        await laptop.post_json('/auth/twitter/disconnect', {_csrf: laptop_csrf});
        await phone.post_json('/auth/github/disconnect', {_csrf: phone_csrf});

        assert.strictEqual((await db('user_identities').where({user_id})).length, 1);
        assert.strictEqual((await phone.get_json('/auth/status')).error, 'Cannot disconnect GitHub: it is your only sign-in method');
    });

});
