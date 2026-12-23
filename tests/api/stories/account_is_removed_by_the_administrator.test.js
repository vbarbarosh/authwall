const assert = require('assert');
const axios = require('axios');
const bin_run = require('../../bin_run');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const fs = require('fs/promises');
const fs_exists = require('@vbarbarosh/node-helpers/src/fs_exists');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const os = require('os');
const path = require('path');
const wait_for_email = require('../../wait_for_email');

const MADE_ON = 'made on \\w+ \\d+, \\d+ · \\d\\d:\\d\\d UTC';

// See account_is_removed_by_the_administrator.md. The command runs in a
// process of its own, on this run's database, so its tests write there for
// real: they are [concurrent] (mocha.api.js).
describe('Account is removed by the administrator | stories', function () {

    this.timeout(30000);

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    it('Bob, signed in with a photo and a token, is out everywhere, and his history stays [concurrent]', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass-1'});
        await this.sign_in({username: 'bob', email: 'bob@authwall.test', password: 'bobs-pass-1'});
        await this.mark_confirmed({reason: 'pat_create'});
        const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'laptop'});
        const status = await this.http_get_json('/auth/status');
        await this.client.post_multipart('/auth/profile', {
            _csrf: status.csrf_token,
            avatar: {path: `${__dirname}/../../../img/logo.png`, filename: 'avatar.png', contentType: 'image/png'},
        });
        const photo = fs_path_resolve(config.uploads_dir, status.user_slug, 'avatar.webp');
        assert.strictEqual(await fs_exists(photo), true);
        const bob = await db('users').where({slug: status.user_slug}).first();
        const events_before = await db('auth_events').orderBy('id').pluck('uid');

        // The letter about the token leaves after its answer.
        await wait_for_email(this.sent_emails, const_email.personal_access_token_created);
        this.sent_emails.splice(0);

        const run = await bin_run('account-remove', ['bob', '--yes']);
        assert.strictEqual(run.code, 0, run.output);
        assert.match(run.output, new RegExp(`^🗄️ .+\nAccount: no name, uid ${bob.uid}, ${MADE_ON}\n  username bob\n  address bob@authwall\\.test, confirmed\nThe account is removed, its sessions, tokens and photo with it\n$`));

        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
        const answer = await axios.get('/foo', {baseURL: config.public_url, headers: {Authorization: `Bearer ${token}`}, validateStatus: () => true});
        assert.strictEqual(answer.status, 401);
        await this.http_post_json('/auth/sign-in', {username: 'bob', password: 'bobs-pass-1'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Invalid username or password'});
        assert.strictEqual(await fs_exists(path.dirname(photo)), false);
        assert.deepStrictEqual(await db('user_identities').pluck('value'), ['ann']);
        assert.strictEqual((await db('users')).length, 1);

        const events = await db('auth_events').orderBy('id');
        assert.deepStrictEqual(events.slice(0, events_before.length).map(v => v.uid), events_before);
        assert.ok(events.every(v => v.user_id === null));
        const removed = events.find(v => v.event_type === 'account_removed');
        assert.strictEqual(removed.identity_value, bob.uid);
        assert.deepStrictEqual(JSON.parse(removed.custom), {user_uid: bob.uid, user_slug: bob.slug, reason: 'removed_by_administrator'});
        assert.deepStrictEqual(this.sent_emails, []);

        await this.http_post_json('/auth/sign-up', {username: 'bob', password: 'bobs-pass-2', password_confirm: 'bobs-pass-2'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('run without --yes, it names the account, removes nothing and says how to remove that account [concurrent]', async function () {
        await this.sign_in({username: 'bob; reboot', password: 'bobs-pass-1'});
        const bob = await db('users').first();
        const run = await bin_run('account-remove', ['bob; reboot']);
        assert.strictEqual(run.code, 1, run.output);
        assert.match(run.output, new RegExp(`^🗄️ .+\nAccount: no name, uid ${bob.uid}, ${MADE_ON}\n  username "bob; reboot"\nNothing is removed: check that this is the account, then run bin/account-remove ${bob.uid} --yes\n$`));
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        assert.deepStrictEqual(await db('auth_events').where({event_type: 'account_removed'}), []);

        const again = await bin_run('account-remove', [bob.uid, '--yes']);
        assert.strictEqual(again.code, 0, again.output);
        assert.deepStrictEqual(await db('users'), []);
    });

    it('while the seed names the account, it says the next start makes it again, before and after [concurrent]', async function () {
        await this.add_user({username: 'bob', email: 'bob@authwall.test', password: 'bobs-pass-1'});
        const env = {AUTHWALL_SEED: 'ann:anns-pass-1;:bobs-pass-1:olga@authwall.test,Bob@authwall.test'};
        const alone = await bin_run('account-remove', ['bob'], {env});
        assert.strictEqual(alone.code, 1, alone.output);
        assert.match(alone.output, /\n⚠️ The seed names it by bob@authwall\.test, and the next start would make it again: take it out of the seed first \(AUTHWALL_SEED or AUTHWALL_SEED_FILE\)\nNothing is removed: /);
        const run = await bin_run('account-remove', ['bob', '--yes'], {env});
        assert.strictEqual(run.code, 0, run.output);
        assert.match(run.output, /\n⚠️ The seed names it by bob@authwall\.test, and the next start would make it again: take it out of the seed first \(AUTHWALL_SEED or AUTHWALL_SEED_FILE\)\nThe account is removed, its sessions, tokens and photo with it\n⚠️ The seed still names bob@authwall\.test: take it out before the next start, which makes the account again\n$/);

        await this.add_user({username: 'bob', password: 'bobs-pass-1'});
        const unnamed = await bin_run('account-remove', ['bob', '--yes'], {env});
        assert.ok(!unnamed.output.includes('seed'), unnamed.output);
    });

    it('a name no account has, or one that fits two, removes nothing [concurrent]', async function () {
        await this.add_user({username: 'bob', password: 'bobs-pass-1'});
        const bob = await db('users').first();
        await this.add_user({username: bob.uid, password: 'mallorys-pass'});

        const nobody = await bin_run('account-remove', ['bob@authwall.test', '--yes']);
        assert.strictEqual(nobody.code, 1, nobody.output);
        assert.match(nobody.output, /^🗄️ .+\nNo account has the address bob@authwall\.test\n$/);
        const both = await bin_run('account-remove', [bob.uid, '--yes']);
        assert.strictEqual(both.code, 1, both.output);
        assert.ok(both.output.includes(`\n${bob.uid} names two accounts, by its uid and by its username: name the one you mean another way\n`), both.output);
        assert.strictEqual((await db('users')).length, 2);
        assert.deepStrictEqual(await db('auth_events').where({event_type: 'account_removed'}), []);
    });

    it('the command says how to run it', async function () {
        for (const args of [[], ['--yes'], ['bob', 'yes'], ['--yes', 'bob'], ['bob', '--yes', 'now'], ['bob', 'smith']]) {
            const run = await bin_run('account-remove', args);
            assert.strictEqual(run.code, 1, run.output);
            assert.strictEqual(run.output, 'Usage: bin/account-remove <account> [--yes]\n<account> is an address, a username, or a uid, awuser_…, as the app gets it in X-Auth-User; quote one with a space in it\n');
        }
    });

    it('a database file that is not there is said so, and none is made', async function () {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-account-remove-'));
        await using _ = {[Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true})};
        const file = path.join(dir, 'missing.sqlite3');
        const run = await bin_run('account-remove', ['bob', '--yes'], {env: {AUTHWALL_DB: `sqlite://${file}`}});
        assert.strictEqual(run.code, 1, run.output);
        assert.strictEqual(run.output, `AUTHWALL_DB: the SQLite file ${file} is not there: check its path, and that the data folder is mounted\n`);
        assert.deepStrictEqual(await fs.readdir(dir), []);
    });

});
