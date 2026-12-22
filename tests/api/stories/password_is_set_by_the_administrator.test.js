const assert = require('assert');
const axios = require('axios');
const bin_run = require('../../bin_run');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

const WRONG = 'Invalid username or password';
const MADE_ON = 'made on \\w+ \\d+, \\d+ · \\d\\d:\\d\\d UTC';

// The environment of an install with no mail service and nothing said of the
// flows: a username and its password are the one way in.
const NO_MAILER = {AUTHWALL_FLOWS: '', AUTHWALL_MAILER: ''};
const NO_MAILER_GITHUB_ALONE = {...NO_MAILER, AUTHWALL_GITHUB_CLIENT_ID: 'mocha', AUTHWALL_GITHUB_CLIENT_SECRET: 'mocha', AUTHWALL_GITHUB_REDIRECT_URL: 'http://127.0.0.1:3000/auth/github/callback'};

// See password_is_set_by_the_administrator.md. The command runs in a process
// of its own, on this run's database, so its tests write there for real:
// they are [concurrent] (mocha.api.js).
describe('Password is set by the administrator | stories', function () {

    this.timeout(30000);

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    it('Bob, who forgot his password where no mail goes out, is in with the new one, and all the old one vouched for is over [concurrent]', async function () {
        config.mailer.enabled = false;
        config.flows.password.allow_email = false;
        config.flows.magic_link.enabled = false;
        await this.sign_in({username: 'bob', password: 'forgotten-1'});
        await this.mark_confirmed({reason: 'pat_create'});
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'laptop'});
        const user = await db('users').first();
        const laptop = this.client.cookies;
        assert.strictEqual(await app_status(token), 200);

        const run = await bin_run('password-set', ['bob'], {input: 'bobs-new-pass\n', env: NO_MAILER});
        assert.strictEqual(run.code, 0, run.output);
        assert.match(run.output, new RegExp(`^🗄️ .+\nAccount: no name, uid ${user.uid}, ${MADE_ON}\n  username bob\nThe password is set\n1 session ended\n1 personal access token ended\n$`));

        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
        assert.strictEqual(await app_status(token), 401);
        assert.deepStrictEqual(await sign_in_afresh(this, 'bob', 'forgotten-1'), {authenticated: false, error: WRONG});
        assert.deepStrictEqual(await sign_in_afresh(this, 'bob', 'bobs-new-pass'), {authenticated: true, error: null});
        assert.strictEqual((await this.http_get_json('/foo')).headers['x-auth-user'], user.uid);
        this.client.cookies = laptop;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);

        const event = await db('auth_events').where({event_type: 'password_changed'}).first();
        assert.partialDeepStrictEqual(event, {user_id: user.id, event_status: 'success', session_uid: null, ip: null});
        assert.deepStrictEqual(JSON.parse(event.custom), {reason: 'set_by_administrator'});
        assert.deepStrictEqual(this.sent_emails, []);
    });

    it('typed twice at a terminal, the password is never shown, and the account is named before it is asked for [concurrent]', async function () {
        await this.add_user({email: 'bob@authwall.test', password: 'forgotten-1'});
        const run = await bin_run('password-set', ['Bob@Authwall.test'], {keys_by_prompt: {'Password: ': 'bobs-new-pass\r', 'Password again: ': 'bobs-new-pass\r'}});
        assert.strictEqual(run.code, 0, run.output);
        assert.match(run.output, /\r\n {2}address bob@authwall\.test, confirmed\r\nPassword: \r\nPassword again: \r\nThe password is set\r\nNo session was open\r\nNo personal access token was in use\r\n$/);
        assert.deepStrictEqual(await sign_in_afresh(this, 'bob@authwall.test', 'bobs-new-pass'), {authenticated: true, error: null});
    });

    it('a new password ends the links on their way, the marks of the browsers and the wrong tries, of Bob alone [concurrent]', async function () {
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass-1'});
        const ann = this.client.cookies;
        this.client.cookies = new Map();
        await this.sign_in({username: 'bob', email: 'bob@authwall.test', password: 'forgotten-1'});
        for (const email of ['ann@authwall.test', 'bob@authwall.test']) {
            await this.http_post_json('/auth/password-reset/request', {email});
            await this.wait_for_emails(1);
            this.sent_emails.splice(0);
        }
        for (let i = 0; i < 10; ++i) {
            assert.strictEqual((await sign_in_afresh(this, 'bob', `guess-${i}`)).error, WRONG);
        }
        assert.strictEqual((await sign_in_afresh(this, 'bob', 'forgotten-1')).error, 'Too many requests, please try again later');

        const run = await bin_run('password-set', ['bob'], {input: 'bobs-new-pass'});
        assert.strictEqual(run.code, 0, run.output);

        const {user_id} = await db('user_identities').where({value_normalized: 'ann'}).first();
        for (const table of ['password_reset_tokens', 'browser_marks', 'sessions']) {
            assert.deepStrictEqual(await db(table).whereNotNull('user_id').pluck('user_id'), [user_id], table);
        }
        assert.deepStrictEqual(await sign_in_afresh(this, 'bob', 'bobs-new-pass'), {authenticated: true, error: null});
        this.client.cookies = ann;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        await this.assert_password({username: 'ann', password: 'anns-pass-1'});
    });

    it('an address held unconfirmed is shown so, with the stranger\'s GitHub beside it [concurrent]', async function () {
        const {user_id} = await this.add_user({email: 'ann@authwall.test', password: 'mallorys-pass', verified: false});
        await provider_add(user_id, const_user_identity.oauth_github, {provider_emails: '["mallory@evil.test","m@evil.test"]'});
        await provider_add(user_id, const_user_identity.oauth_facebook, {provider_emails: '[]', provider_unconfirmed_emails: '["ann@authwall.test"]'});
        await provider_add(user_id, const_user_identity.oauth_twitter, {});
        const run = await bin_run('password-set', ['ann@authwall.test'], {keys_by_prompt: {'Password: ': '\x03'}});
        assert.strictEqual(run.code, 130, run.output);
        assert.match(run.output, /\r\n {2}address ann@authwall\.test, not confirmed\r\n {2}GitHub, mallory@evil\.test\r\n {2}Facebook, ann@authwall\.test, not confirmed by Facebook\r\n {2}X, no address\r\nPassword: \r\n$/);
        await this.assert_password({email: 'ann@authwall.test', password: 'mallorys-pass'});
    });

    it('a name typed to move the terminal is shown with its control characters written out [concurrent]', async function () {
        const {user_id} = await this.add_user({username: 'bob\u009b2J', password: 'forgotten-1'});
        await db('users').where({id: user_id}).update({display_name: 'Bob\u202e\u009b1A"\u007f'});
        const user = await db('users').first();
        const run = await bin_run('password-set', [user.uid], {input: 'bobs-new-pass'});
        assert.strictEqual(run.code, 0, run.output);
        assert.ok(run.output.includes(`Account: "Bob\\u202e\\u009b1A\\"\\u007f", uid ${user.uid}, `), run.output);
        assert.ok(run.output.includes('\n  username "bob\\u009b2J"\n'), run.output);
        assert.doesNotMatch(run.output, /[\u007f-\u009f\u202e]/);
    });

    it('a name that is one account\'s uid and another\'s username is refused, and both are named [concurrent]', async function () {
        await this.add_user({username: 'bob', password: 'forgotten-1'});
        const bob = await db('users').first();
        await this.add_user({username: bob.uid, password: 'mallorys-pass'});
        const mallory = await db('users').whereNot({id: bob.id}).first();
        const hashes = await db('users').orderBy('id').pluck('password_hash');

        const run = await bin_run('password-set', [bob.uid], {input: 'bobs-new-pass'});
        assert.strictEqual(run.code, 1, run.output);
        assert.match(run.output, new RegExp(`\n${bob.uid} names two accounts, by its uid and by its username: name the one you mean another way\nAccount: no name, uid ${bob.uid}, ${MADE_ON}\n  username bob\nAccount: no name, uid ${mallory.uid}, ${MADE_ON}\n  username ${bob.uid}\n$`));
        assert.deepStrictEqual(await db('users').orderBy('id').pluck('password_hash'), hashes);

        assert.strictEqual((await bin_run('password-set', [mallory.uid], {input: 'mallorys-new-pass'})).code, 0);
        await this.assert_password({username: bob.uid, password: 'mallorys-new-pass'});
        await this.assert_password({username: 'bob', password: 'forgotten-1'});
    });

    it('a name no account has is said so [concurrent]', async function () {
        await this.add_user({username: 'bob', email: 'bob@authwall.test', password: 'forgotten-1'});
        const cases = [
            ['bobby', 'No account has the username bobby'],
            ['Bob', 'No account has the username Bob'],
            ['bob smith', 'No account has the username "bob smith"'],
            ['<b>', 'No account has the username <b>'],
            ['bob@home.test', 'No account has the address bob@home.test'],
            ['bob@', 'No account has the address bob@'],
            ['awuser_none', 'No account has the uid awuser_none'],
            ['\u001b[2J', 'No account has the username "\\u001b[2J"'],
        ];
        for (const [name, message] of cases) {
            const run = await bin_run('password-set', [name], {input: 'bobs-new-pass'});
            assert.strictEqual(run.code, 1, run.output);
            assert.strictEqual(run.output.split('\n').slice(1).join('\n'), `${message}\n`);
        }
        await this.assert_password({username: 'bob', password: 'forgotten-1'});
    });

    it('where no password signs the account in, the setting is named before a password is asked for [concurrent]', async function () {
        await this.add_user({username: 'bob', password: 'forgotten-1'});
        await this.add_user({email: 'ann@authwall.test', password: 'anns-pass-1'});
        const {user_id} = await this.add_user({username: 'gil'});
        await db('user_identities').where({user_id}).delete();
        await provider_add(user_id, const_user_identity.oauth_github, {});
        const gil = await db('users').where({id: user_id}).first();
        const cases = [
            ['bob', NO_MAILER_GITHUB_ALONE, 'No password signs in to this account: signing in with a username and a password is off. AUTHWALL_FLOWS=username,github turns it on (docs/config.md)'],
            ['bob', {AUTHWALL_FLOWS: 'email'}, 'No password signs in to this account: signing in with a username and a password is off. AUTHWALL_FLOWS=username,email turns it on (docs/config.md)'],
            ['ann@authwall.test', NO_MAILER, 'No password signs in to this account: signing in with an address and a password is off. AUTHWALL_FLOWS=email,username turns it on, and needs a mail service, AUTHWALL_MAILER (docs/config.md)'],
            [gil.uid, {}, 'No password signs in to this account: it has no address and no username to go with one'],
        ];
        for (const [name, env, message] of cases) {
            const run = await bin_run('password-set', [name], {env, keys_by_prompt: {'Password: ': 'bobs-new-pass\r'}});
            assert.strictEqual(run.code, 1, run.output);
            assert.ok(run.output.endsWith(`\r\n${message}\r\n`), run.output);
            assert.ok(!run.output.includes('Password: '), run.output);
        }
        await this.assert_password({username: 'bob', password: 'forgotten-1'});
        await this.assert_password({email: 'ann@authwall.test', password: 'anns-pass-1'});
    });

    it('an account the access rules refuse is said to be, before a password is asked for [concurrent]', async function () {
        await this.add_user({username: 'bob', email: 'bob@authwall.test', password: 'forgotten-1'});
        const run = await bin_run('password-set', ['bob'], {input: 'bobs-new-pass', env: {AUTHWALL_DENIED_EMAILS: 'bob@authwall.test'}});
        assert.strictEqual(run.code, 0, run.output);
        assert.match(run.output, /\n⚠️ The access rules refuse this account, whatever its password: Email is not allowed \(AUTHWALL_DENIED_EMAILS and the like, docs\/config\.md\)\nThe password is set\n/);
    });

    it('a password the page would refuse, or that is not given once and whole, is not set [concurrent]', async function () {
        await this.add_user({username: 'bob', password: 'forgotten-1'});
        const at_a_terminal = await bin_run('password-set', ['bob'], {keys_by_prompt: {'Password: ': 'bobs-new-pass\r', 'Password again: ': 'bobs-new-past\r'}});
        assert.strictEqual(at_a_terminal.code, 1, at_a_terminal.output);
        assert.ok(at_a_terminal.output.endsWith('\r\nbin/password-set read two passwords that differ, and set neither: type the same one at both prompts\r\n'), at_a_terminal.output);

        const cases = [
            ['short-1', 'Password must be at least 8 characters'],
            ['x'.repeat(73), 'Password must be at most 72 characters, fewer with accented letters, other alphabets or emoji'],
            ['', 'bin/password-set read no password: type it at its prompt, or pipe it in; in a container, run it with -it to type it, or -i to pipe it'],
            ['bobs-new-pass\nbobs-new-pass\n', 'bin/password-set takes one password, on one line'],
        ];
        for (const [input, message] of cases) {
            const run = await bin_run('password-set', ['bob'], {input});
            assert.strictEqual(run.code, 1, run.output);
            assert.ok(run.output.endsWith(`\n  username bob\n${message}\n`), run.output);
        }
        await this.assert_password({username: 'bob', password: 'forgotten-1'});
        assert.deepStrictEqual(await db('auth_events').where({event_type: 'password_changed'}), []);
    });

    it('a password on the command line is refused, saying why and how to give it', async function () {
        const run = await bin_run('password-set', ['bob', 'bobs-new-pass']);
        assert.strictEqual(run.code, 1, run.output);
        assert.strictEqual(run.output, 'bin/password-set takes no password on its command line, where ps and the shell\'s history show it: name the account alone and type the password, or pipe it in, as bin/password-set <account> < password.txt; a username with a space in it goes in quotes\n');
    });

    it('run with no account, the command says how to run it', async function () {
        for (const args of [[], [''], ['--help']]) {
            const run = await bin_run('password-set', args);
            assert.strictEqual(run.code, 1, run.output);
            assert.strictEqual(run.output, 'Usage: bin/password-set <account>\n<account> is an address, a username, or a uid, awuser_…, as the app gets it in X-Auth-User\n');
        }
    });

    it('a database that is not there, or that Authwall never started on, is said so and left as it is', async function () {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-password-set-'));
        await using _ = {[Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true})};
        const missing = path.join(dir, 'missing.sqlite3');
        const empty = path.join(dir, 'empty.sqlite3');
        await fs.writeFile(empty, '');
        const cases = [
            [missing, `AUTHWALL_DB: the SQLite file ${missing} is not there: check its path, and that the data folder is mounted`],
            [empty, `AUTHWALL_DB: SQLite 3 ${empty} holds no accounts: Authwall has never started on it`],
        ];
        for (const [file, message] of cases) {
            const run = await bin_run('password-set', ['bob'], {input: 'bobs-new-pass', env: {AUTHWALL_DB: `sqlite://${file}`}});
            assert.strictEqual(run.code, 1, run.output);
            assert.strictEqual(run.output, `${message}\n`);
        }
        assert.deepStrictEqual(await fs.readdir(dir), ['empty.sqlite3']);
        assert.strictEqual((await fs.stat(empty)).size, 0);
    });

});

// A sign-in in a browser that holds nothing yet
async function sign_in_afresh(test_context, username, password)
{
    test_context.client.cookies = new Map();
    await test_context.http_post_json('/auth/sign-in', {username, password});
    const {authenticated, error} = await test_context.http_get_json('/auth/status');
    return {authenticated, error};
}

// What the app behind Authwall answers a token
async function app_status(token)
{
    const answer = await axios.get('/foo', {baseURL: config.public_url, headers: {Authorization: `Bearer ${token}`}, validateStatus: () => true});
    return answer.status;
}

async function provider_add(user_id, type, emails)
{
    const now = new Date();
    await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type, value: `${type}-id`, value_normalized: `${type}-id`, ...emails, created_at: now, updated_at: now, verified_at: now});
}
