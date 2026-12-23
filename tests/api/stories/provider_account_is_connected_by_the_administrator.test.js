const assert = require('assert');
const child_process = require('child_process');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const nock = require('nock').default;
const path = require('path');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const ROOT = path.resolve(__dirname, '../../..');
const ASK_THE_ADMINISTRATOR = 'An account already uses this address: ask your administrator to connect this Google account to it';

// See provider_account_is_connected_by_the_administrator.md. The command
// runs in a process of its own, on this run's database, so its tests write
// there for real: they are [concurrent] (mocha.api.js).
describe('Provider account is connected by the administrator | stories', function () {

    this.timeout(30000);

    beforeEach(function () {
        config.flows.password.enabled = false;
        config.flows.magic_link.enabled = false;
        for (const name of ['google', 'microsoft']) {
            config.flows[name].enabled = true;
            config.flows[name].client_id = `mocha_${name}_client_id`;
            config.flows[name].client_secret = `mocha_${name}_client_secret`;
            config.flows[name].redirect_url = `mocha_${name}_redirect_url`;
        }
    });

    it('Ann, her Google account made again, is back in the account she had [concurrent]', async function () {
        await google_sign_in(this, 'google-sub-before');
        const user_uid = await this.http_get_json('/foo').then(v => v.headers['x-auth-user']);

        this.client.cookies.clear();
        await google_sign_in(this, 'google-sub-after');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK_THE_ADMINISTRATOR});

        const asked = await provider_connect_run('google', 'ann@authwall.test');
        assert.strictEqual(asked.code, 1, asked.output);
        assert.match(asked.output, /^🗄️ .+\nAccount: "Ann", ann@authwall\.test, made on \w+ \d+, \d+ · \d\d:\d\d UTC\nRefused: its last google sign-in, on \w+ \d+, \d+ · \d\d:\d\d UTC, from \S+, Browser\nNothing was connected: check with the person that both are theirs, then run bin\/provider-connect google ann@authwall\.test --yes\n$/);
        await google_sign_in(this, 'google-sub-after');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK_THE_ADMINISTRATOR});

        const connected = await provider_connect_run('google', 'ann@authwall.test', '--yes');
        assert.strictEqual(connected.code, 0, connected.output);
        assert.match(connected.output, /\nConnected: that google account signs in to it now\n$/);
        await google_sign_in(this, 'google-sub-after');
        assert.strictEqual(await this.http_get_json('/foo').then(v => v.headers['x-auth-user']), user_uid);

        const events = await db('auth_events').whereIn('event_type', ['identity_added', 'identity_removed']).orderBy('id');
        assert.deepStrictEqual(events.map(v => [v.event_type, v.identity_value, JSON.parse(v.custom).reason]), [
            ['identity_removed', 'google-sub-before', 'replaced_by_administrator'],
            ['identity_added', 'google-sub-after', 'connected_by_administrator'],
        ]);
    });

    it('Bob, who signed in with a password before the passwords went off, is in his account by Google [concurrent]', async function () {
        const {user_id} = await this.add_user({email: 'bob@authwall.test', password: 'pass123'});
        await google_sign_in(this, 'google-sub-bob', 'bob@authwall.test');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: ASK_THE_ADMINISTRATOR});

        const connected = await provider_connect_run('google', 'bob@authwall.test', '--yes');
        assert.strictEqual(connected.code, 0, connected.output);
        await google_sign_in(this, 'google-sub-bob', 'bob@authwall.test');
        const user = await db('users').where({id: user_id}).first();
        assert.strictEqual(await this.http_get_json('/foo').then(v => v.headers['x-auth-user']), user.uid);
    });

    it('Ann, at Microsoft, after Authwall moved to another app registration, is back in the account she had [concurrent]', async function () {
        await microsoft_sign_in(this, 'microsoft-app-one', 'sub-at-app-one');
        const user_uid = await this.http_get_json('/foo').then(v => v.headers['x-auth-user']);

        this.client.cookies.clear();
        await microsoft_sign_in(this, 'microsoft-app-two', 'sub-at-app-two');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            authenticated: false,
            error: 'An account already uses this address: ask your administrator to connect this Microsoft account to it',
        });

        const connected = await provider_connect_run('microsoft', 'ann@authwall.test', '--yes');
        assert.strictEqual(connected.code, 0, connected.output);
        await microsoft_sign_in(this, 'microsoft-app-two', 'sub-at-app-two');
        assert.strictEqual(await this.http_get_json('/foo').then(v => v.headers['x-auth-user']), user_uid);
    });

    it('the command connects nobody at an address no account has, or one nobody was refused at [concurrent]', async function () {
        await google_sign_in(this, 'google-sub-before');
        const identities = await db('user_identities').orderBy('id');

        const nobody = await provider_connect_run('google', 'anna@authwall.test', '--yes');
        assert.strictEqual(nobody.code, 1, nobody.output);
        assert.match(nobody.output, /\nNo account has the confirmed address anna@authwall\.test\n$/);

        const not_refused = await provider_connect_run('google', 'ann@authwall.test', '--yes');
        assert.strictEqual(not_refused.code, 1, not_refused.output);
        assert.match(not_refused.output, /\nNo google account waits to be connected to the account of ann@authwall\.test: ask the person to sign in with it once more, then run this again\n$/);

        assert.deepStrictEqual(await db('user_identities').orderBy('id'), identities);
    });

    it('the command run again connects nothing more [concurrent]', async function () {
        await google_sign_in(this, 'google-sub-before');
        this.client.cookies.clear();
        await google_sign_in(this, 'google-sub-after');
        assert.strictEqual((await provider_connect_run('google', 'ann@authwall.test', '--yes')).code, 0);

        const again = await provider_connect_run('google', 'ann@authwall.test', '--yes');
        assert.strictEqual(again.code, 1, again.output);
        assert.match(again.output, /\nNo google account waits to be connected /);
        const identities = await db('user_identities').where({type: const_user_identity.oauth_google});
        assert.deepStrictEqual(identities.map(v => v.value), ['google-sub-after']);
    });

    it('the command says how to run it', async function () {
        for (const args of [[], ['google'], ['facebook', 'ann@authwall.test'], ['google', 'ann@authwall.test', 'yes'], ['google', 'ann@authwall.test', '--yes', 'now']]) {
            const run = await provider_connect_run(...args);
            assert.strictEqual(run.code, 1, run.output);
            assert.strictEqual(run.output, 'Usage: bin/provider-connect google|github|microsoft|twitter|discord <address> [--yes]\n');
        }
    });

});

async function google_sign_in(test_context, sub, email = 'ann@authwall.test')
{
    nock('https://oauth2.googleapis.com').post('/token').reply(200, {access_token: 'fake-token'});
    nock('https://www.googleapis.com').get('/oauth2/v3/userinfo').reply(200, {sub, name: 'Ann', picture: null, email, email_verified: true});
    await provider_sign_in(test_context, 'google');
}

// Microsoft's sub is pairwise: one value for one app registration.
async function microsoft_sign_in(test_context, client_id, sub)
{
    config.flows.microsoft.client_id = client_id;
    const tid = '72f988bf-86f1-41af-91ab-2d7cd011db47';
    const now = Math.floor(Date.now()/1000);
    const claims = {aud: client_id, iss: `https://login.microsoftonline.com/${tid}/v2.0`, tid, sub, email: 'ann@authwall.test', xms_edov: true, ver: '2.0', iat: now, nbf: now, exp: now + 3600};
    const id_token = [{alg: 'RS256', typ: 'JWT', kid: 'mocha'}, claims].map(v => Buffer.from(JSON.stringify(v)).toString('base64url')).concat('mocha-signature').join('.');
    nock('https://login.microsoftonline.com').post('/common/oauth2/v2.0/token').reply(200, {access_token: 'fake-token', token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile', id_token});
    nock('https://login.microsoftonline.com').get('/common/v2.0/.well-known/openid-configuration').reply(200, {userinfo_endpoint: 'https://graph.microsoft.com/oidc/userinfo'});
    nock('https://graph.microsoft.com').get('/oidc/userinfo').reply(200, {sub, name: 'Ann', email: 'ann@authwall.test'});
    await provider_sign_in(test_context, 'microsoft');
}

async function provider_sign_in(test_context, name)
{
    await test_context.client.get_json_no_redirects(`/auth/${name}`);
    const {oauth_state} = await test_context.client.get_session();
    await test_context.client.get_json_no_redirects(urlmod(`/auth/${name}/callback`, {state: oauth_state, code: 'fake_code'}));
}

// bin/provider-connect as the administrator runs it: this process's
// environment names the run's database.
function provider_connect_run(...args)
{
    return new Promise(function (resolve) {
        const chunks = [];
        const child = child_process.spawn(path.join(ROOT, 'bin/provider-connect'), args, {cwd: ROOT});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, output: Buffer.concat(chunks).toString()});
        });
    });
}
