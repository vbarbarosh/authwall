const als = require('./als');
const assert = require('assert');
const config = require('../../config');
const nock = require('nock').default;
const oauth_provider_discord = require('../oauth_providers/oauth_provider_discord');
const oauth_provider_facebook = require('../oauth_providers/oauth_provider_facebook');
const oauth_provider_github = require('../oauth_providers/oauth_provider_github');
const oauth_provider_google = require('../oauth_providers/oauth_provider_google');
const oauth_provider_twitter = require('../oauth_providers/oauth_provider_twitter');
const oauth_secret_check = require('./oauth_secret_check');

const DISCORD = {oauth_provider: oauth_provider_discord, origin: 'https://discord.com', path: '/api/oauth2/token'};
const FACEBOOK = {oauth_provider: oauth_provider_facebook, origin: 'https://graph.facebook.com', path: '/v22.0/oauth/access_token'};
const GITHUB = {oauth_provider: oauth_provider_github, origin: 'https://github.com', path: '/login/oauth/access_token'};
const GOOGLE = {oauth_provider: oauth_provider_google, origin: 'https://oauth2.googleapis.com', path: '/token'};
const TWITTER = {oauth_provider: oauth_provider_twitter, origin: 'https://api.x.com', path: '/2/oauth2/token'};

describe('oauth_secret_check', function () {

    let flows;

    beforeEach(function () {
        flows = structuredClone(config.flows);
        for (const name of ['discord', 'facebook', 'github', 'google', 'twitter']) {
            Object.assign(config.flows[name], {client_id: 'app-id', client_secret: 'app-secret'});
        }
    });

    afterEach(function () {
        Object.assign(config.flows, flows);
        nock.cleanAll();
    });

    const refused = [
        {...GOOGLE, name: 'Google, a deleted app', status: 401, body: {error: 'invalid_client', error_description: 'The OAuth client was not found.'}, told: 'Nobody signs in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and AUTHWALL_GOOGLE_CLIENT_SECRET: invalid_client: The OAuth client was not found.'},
        {...GOOGLE, name: 'Google, a wrong secret', status: 401, body: {error: 'invalid_client', error_description: 'Unauthorized'}, told: 'Nobody signs in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and AUTHWALL_GOOGLE_CLIENT_SECRET: invalid_client: Unauthorized'},
        {...GOOGLE, name: 'Google, an app switched off', status: 401, body: {error: 'disabled_client', error_description: 'The OAuth client was disabled.'}, told: 'Nobody signs in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and AUTHWALL_GOOGLE_CLIENT_SECRET: disabled_client: The OAuth client was disabled.'},
        {...GITHUB, name: 'GitHub, a deleted app', status: 404, body: {error: 'Not Found'}, told: 'Nobody signs in with GitHub: it refuses AUTHWALL_GITHUB_CLIENT_ID and AUTHWALL_GITHUB_CLIENT_SECRET: Not Found'},
        {...GITHUB, name: 'GitHub, a wrong secret', status: 200, body: {error: 'incorrect_client_credentials', error_description: 'The client_id and/or client_secret passed are incorrect.'}, told: 'Nobody signs in with GitHub: it refuses AUTHWALL_GITHUB_CLIENT_ID and AUTHWALL_GITHUB_CLIENT_SECRET: incorrect_client_credentials: The client_id and/or client_secret passed are incorrect.'},
        {...FACEBOOK, name: 'Facebook, a deleted app', status: 400, body: {error: {message: 'Invalid Client ID', type: 'OAuthException', code: 101}}, told: 'Nobody signs in with Facebook: it refuses AUTHWALL_FACEBOOK_CLIENT_ID and AUTHWALL_FACEBOOK_CLIENT_SECRET: Invalid Client ID'},
        {...FACEBOOK, name: 'Facebook, a wrong secret', status: 400, body: {error: {message: 'Error validating client secret.', type: 'OAuthException', code: 1}}, told: 'Nobody signs in with Facebook: it refuses AUTHWALL_FACEBOOK_CLIENT_ID and AUTHWALL_FACEBOOK_CLIENT_SECRET: Error validating client secret.'},
        {...TWITTER, name: 'X, a deleted app', status: 400, body: {error: 'invalid_client', error_description: 'Value passed for the client id was invalid.'}, told: 'Nobody signs in with X: it refuses AUTHWALL_TWITTER_CLIENT_ID and AUTHWALL_TWITTER_CLIENT_SECRET: invalid_client: Value passed for the client id was invalid.'},
        {...TWITTER, name: 'X, a wrong secret', status: 401, body: {error: 'unauthorized_client', error_description: 'Missing valid authorization header'}, told: 'Nobody signs in with X: it refuses AUTHWALL_TWITTER_CLIENT_ID and AUTHWALL_TWITTER_CLIENT_SECRET: unauthorized_client: Missing valid authorization header'},
        {...DISCORD, name: 'Discord, a deleted app', status: 400, body: {error: 'invalid_client'}, told: 'Nobody signs in with Discord: it refuses AUTHWALL_DISCORD_CLIENT_ID and AUTHWALL_DISCORD_CLIENT_SECRET: invalid_client'},
        {...DISCORD, name: 'Discord, a wrong secret', status: 401, body: {error: 'invalid_client'}, told: 'Nobody signs in with Discord: it refuses AUTHWALL_DISCORD_CLIENT_ID and AUTHWALL_DISCORD_CLIENT_SECRET: invalid_client'},
    ];

    for (const {name, oauth_provider, origin, path, status, body, told} of refused) {
        it(`throws what is refused: ${name}`, async function () {
            nock(origin).post(path).reply(status, body);
            const lines = [];
            await assert.rejects(() => als.run({logger: {write: v => lines.push(v)}}, () => oauth_secret_check(oauth_provider)), {message: told});
            assert.deepStrictEqual(lines, []);
        });
    }

    const accepted = [
        {...GOOGLE, name: 'Google', status: 400, body: {error: 'invalid_grant', error_description: 'Malformed auth code.'}, line: '[oauth_secret_accepted] provider=oauth_google'},
        {...GITHUB, name: 'GitHub', status: 200, body: {error: 'bad_verification_code', error_description: 'The code passed is incorrect or expired.'}, line: '[oauth_secret_accepted] provider=oauth_github'},
        {...FACEBOOK, name: 'Facebook', status: 200, body: {access_token: 'app-id|made-of-the-secret', token_type: 'bearer'}, line: '[oauth_secret_accepted] provider=oauth_facebook'},
        {...TWITTER, name: 'X', status: 400, body: {error: 'invalid_request', error_description: 'Value passed for the authorization code was invalid.'}, line: '[oauth_secret_accepted] provider=oauth_twitter'},
        {...DISCORD, name: 'Discord', status: 400, body: {error: 'invalid_grant', error_description: 'Invalid "code" in request.'}, line: '[oauth_secret_accepted] provider=oauth_discord'},
    ];

    for (const {name, oauth_provider, origin, path, status, body, line} of accepted) {
        it(`writes a line for a secret that works: ${name}`, async function () {
            nock(origin).post(path).reply(status, body);
            const lines = [];
            await als.run({logger: {write: v => lines.push(v)}}, () => oauth_secret_check(oauth_provider));
            assert.deepStrictEqual(lines, [line]);
        });
    }

    it('asks Facebook for the app\'s own token, by the ID and secret alone', async function () {
        nock(FACEBOOK.origin).post(FACEBOOK.path, {client_id: 'app-id', client_secret: 'app-secret', grant_type: 'client_credentials'}).reply(200, {access_token: 'app-id|made-of-the-secret'});
        const lines = [];
        await als.run({logger: {write: v => lines.push(v)}}, () => oauth_secret_check(oauth_provider_facebook));
        assert.deepStrictEqual(lines, ['[oauth_secret_accepted] provider=oauth_facebook']);
    });

    it('gives X the ID and secret in the header, as a sign-in does', async function () {
        nock(TWITTER.origin).post(TWITTER.path).basicAuth({user: 'app-id', pass: 'app-secret'}).reply(400, {error: 'invalid_request'});
        const lines = [];
        await als.run({logger: {write: v => lines.push(v)}}, () => oauth_secret_check(oauth_provider_twitter));
        assert.deepStrictEqual(lines, ['[oauth_secret_accepted] provider=oauth_twitter']);
    });

    const unanswered = [
        {...GITHUB, name: 'a firewall\'s page', status: 403, body: '<h1>Blocked by the office firewall</h1>', line: '[oauth_secret_unanswered] ⚠️ provider=oauth_github error="Request failed with status code 403"'},
        {...DISCORD, name: 'too many questions', status: 429, body: {message: 'You are being rate limited.'}, line: '[oauth_secret_unanswered] ⚠️ provider=oauth_discord error="Request failed with status code 429"'},
        {...FACEBOOK, name: 'Facebook\'s own trouble, which has a wrong secret\'s code', status: 500, body: {error: {message: 'An unknown error occurred', type: 'OAuthException', code: 1}}, line: '[oauth_secret_unanswered] ⚠️ provider=oauth_facebook error="Unknown answer: An unknown error occurred"'},
        {...GOOGLE, name: 'a word the check does not know', status: 400, body: {error: 'temporarily_unavailable'}, line: '[oauth_secret_unanswered] ⚠️ provider=oauth_google error="Unknown answer: temporarily_unavailable"'},
    ];

    for (const {name, oauth_provider, origin, path, status, body, line} of unanswered) {
        it(`writes a line, and throws nothing, on ${name}`, async function () {
            nock(origin).post(path).reply(status, body);
            const lines = [];
            await als.run({logger: {write: v => lines.push(v)}}, () => oauth_secret_check(oauth_provider));
            assert.deepStrictEqual(lines, [line]);
        });
    }

});
