const account_find = require('../../../src/helpers/account_find');
const assert = require('assert');
const assign_primary_email = require('../../../src/helpers/assign_primary_email');
const bcrypt = require('bcrypt');
const bootstrap_users = require('../../../src/helpers/bootstrap_users');
const child_process = require('child_process');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const fs = require('fs/promises');
const knex = require('knex');
const knexfile = require('../../../knexfile');
const make_config = require('../../../config/make_config');
const one_unicode_spelling = require('../../../db/migrations/20261223000000_user_identities__one_unicode_spelling');
const os = require('os');
const path = require('path');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const users_create = require('../../../src/helpers/models/users_create');

const ROOT = path.resolve(__dirname, '../../..');
const MIGRATION = '20261223000000_user_identities__one_unicode_spelling.js';
const WRONG = 'Invalid username or password';
const TOO_MANY = 'Too many requests, please try again later';

// One name, its accented letter in one character, as keyboards send it, and
// in two, the letter and its accent, as text copied from some systems has it.
const JOSE_IN_ONE = 'Jos\u00e9';
const JOSE_IN_TWO = 'Jose\u0301';
const ZOE_IN_ONE = 'zo\u00eb@corp.test';
const ZOE_IN_TWO = 'zoe\u0308@corp.test';

const SPELLINGS = [
    {title: 'made in one character, typed in two', jose: JOSE_IN_ONE, jose_typed: JOSE_IN_TWO, zoe: ZOE_IN_ONE, zoe_typed: ZOE_IN_TWO},
    {title: 'made in two, typed in one', jose: JOSE_IN_TWO, jose_typed: JOSE_IN_ONE, zoe: ZOE_IN_TWO, zoe_typed: ZOE_IN_ONE},
];

// See one_name_in_two_unicode_spellings_is_one_account.md.
describe('One name in two Unicode spellings is one account | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
    });

    for (const {title, jose, jose_typed} of SPELLINGS) {
        it(`José is in by his username, ${title}, and nobody else signs up as it`, async function () {
            await sign_up(this, {username: jose, password: 'joses-pass'});
            const {uid} = await db('users').first();
            assert.strictEqual(await password_answer(this, jose_typed, 'joses-pass'), uid);
            assert.strictEqual(await sign_up(this, {username: jose_typed, password: 'mallorys-pass'}), 'Username already exists');
            assert.partialDeepStrictEqual(await db('user_identities'), [{value: jose, value_normalized: JOSE_IN_ONE}]);
        });
    }

    for (const {title, zoe, zoe_typed} of SPELLINGS) {
        it(`Zoë is in by her address, ${title}, by password, link, code and reset, and nobody else signs up with it`, async function () {
            await this.add_user({email: zoe, password: 'zoes-pass'});
            const {uid} = await db('users').first();
            await assert_every_way_in(this, zoe_typed.toUpperCase(), {uid, password: 'zoes-pass'}, zoe);
            assert.strictEqual(await sign_up(this, {email: zoe_typed, password: 'mallorys-pass'}), 'Email already exists');
            assert.partialDeepStrictEqual(await db('user_identities'), [{value: zoe, value_normalized: ZOE_IN_ONE}]);
        });
    }

    it('wrong passwords count together for both spellings', async function () {
        await sign_up(this, {username: JOSE_IN_ONE, password: 'joses-pass'});
        for (let i = 0; i < 5; ++i) {
            assert.strictEqual(await password_answer(this, JOSE_IN_ONE, 'wrong'), WRONG);
            assert.strictEqual(await password_answer(this, JOSE_IN_TWO, 'wrong'), WRONG);
        }
        assert.strictEqual(await password_answer(this, JOSE_IN_ONE, 'joses-pass'), TOO_MANY);
        assert.strictEqual(await password_answer(this, JOSE_IN_TWO, 'joses-pass'), TOO_MANY);
    });

    for (const {title, zoe, zoe_typed} of SPELLINGS) {
        it(`the access rules know an address, ${title}`, async function () {
            await this.add_user({email: zoe_typed, password: 'zoes-pass'});
            const {uid} = await db('users').first();

            config.access = access_from_env({AUTHWALL_DENIED_EMAILS: zoe});
            assert.strictEqual(await password_answer(this, zoe_typed, 'zoes-pass'), 'Email is not allowed');
            assert.strictEqual(await sign_up(this, {email: zoe_typed.replace('@', '+1@'), password: 'zoes-pass'}), 'Email is not allowed');

            config.access = access_from_env({AUTHWALL_ALLOWED_EMAILS: zoe});
            assert.strictEqual(await password_answer(this, zoe_typed, 'zoes-pass'), uid);
        });
    }

    it('the access rules know a domain in both spellings', async function () {
        await this.add_user({email: 'ann@b\u00fccher.test', password: 'anns-pass'});
        const {uid} = await db('users').first();
        for (const [listed, typed] of [['b\u00fccher.test', 'bu\u0308cher.test'], ['bu\u0308cher.test', 'b\u00fccher.test']]) {
            config.access = access_from_env({AUTHWALL_ALLOWED_DOMAINS: listed});
            assert.strictEqual(await password_answer(this, `ann@${typed}`, 'anns-pass'), uid);
            config.access = access_from_env({AUTHWALL_DENIED_DOMAINS: listed});
            assert.strictEqual(await password_answer(this, `ann@${typed}`, 'anns-pass'), 'Email domain is not allowed');
            assert.strictEqual(await sign_up(this, {email: `bob@${typed}`, password: 'bobs-pass'}), 'Email domain is not allowed');
        }
    });

    it('the seed and the operator\'s commands find him in both spellings', async function () {
        await sign_up(this, {username: JOSE_IN_ONE, password: 'joses-pass'});
        const {uid} = await db('users').first();
        config.seed_users = [{username: JOSE_IN_TWO, password: 'seeds-pass', email: []}];
        await bootstrap_users();
        assert.partialDeepStrictEqual(await db('users'), [{uid}]);
        for (const name of [JOSE_IN_ONE, JOSE_IN_TWO]) {
            assert.strictEqual((await account_find(name)).user.uid, uid);
        }
    });

    // What is kept as typed has a size of its own: "ᾂ" is one character, and
    // a letter with three marks is four. The Bengali "য়" is one, and composed
    // two.
    it('a name longer in one spelling than in the other is stored, or refused in words', async function () {
        assert.strictEqual(await sign_up(this, {username: 'e\u0301'.repeat(64), password: 'long-pass'}), 'signed up');
        assert.strictEqual(await sign_up(this, {username: '\u1f82'.normalize('NFD').repeat(63), password: 'long-pass'}), 'signed up');
        assert.strictEqual(await sign_up(this, {username: '\u09df'.repeat(64), password: 'long-pass'}), 'signed up');
        for (const username of ['e\u0301'.repeat(65), '\u1f82'.normalize('NFD').repeat(64), `${' '.repeat(255)}ann`]) {
            assert.strictEqual(await sign_up(this, {username, password: 'long-pass'}), 'Invalid username');
        }
        assert.strictEqual(await sign_up(this, {email: `${' '.repeat(255)}ann@corp.test`, password: 'long-pass'}), 'Invalid email');
    });

    it('a name of two accounts from before the upgrade opens each by its own spelling, and the log names them', async function () {
        const jose = await account_of_old({username: JOSE_IN_TWO, password: 'joses-pass'});
        const other = await account_of_old({username: JOSE_IN_ONE, password: 'others-pass'});
        const zoe = await account_of_old({email: ZOE_IN_TWO, password: 'zoes-pass'});
        const zoe_second = await account_of_old({email: ZOE_IN_ONE, password: 'seconds-pass'});

        await one_unicode_spelling.up(db);

        assert.deepStrictEqual(await names(), [JOSE_IN_TWO, JOSE_IN_ONE, ZOE_IN_TWO, ZOE_IN_ONE]);
        assert.deepStrictEqual(kept_lines(this), [
            `[unicode_spelling_kept] ⚠️ user_uid=${jose.uid} username="${JOSE_IN_TWO}" user_uid_same_name=${other.uid} two accounts hold one name in two Unicode spellings: each signs in with its own`,
            `[unicode_spelling_kept] ⚠️ user_uid=${zoe.uid} email="${ZOE_IN_TWO}" user_uid_same_name=${zoe_second.uid} two accounts hold one name in two Unicode spellings: each signs in with its own`,
        ]);

        assert.strictEqual(await password_answer(this, JOSE_IN_TWO, 'joses-pass'), jose.uid);
        assert.strictEqual(await password_answer(this, JOSE_IN_ONE, 'others-pass'), other.uid);
        assert.strictEqual(await password_answer(this, JOSE_IN_ONE, 'joses-pass'), WRONG);
        assert.strictEqual((await account_find(JOSE_IN_TWO)).user.uid, jose.uid);
        assert.strictEqual((await account_find(JOSE_IN_ONE)).user.uid, other.uid);
        await assert_every_way_in(this, ZOE_IN_TWO, zoe, ZOE_IN_TWO);
        await assert_every_way_in(this, ZOE_IN_ONE, zoe_second, ZOE_IN_ONE);
    });

    it('the rules, the count of wrong passwords and her own browser hold for a spelling of its own too', async function () {
        const zoe = await account_of_old({email: ZOE_IN_TWO, password: 'zoes-pass'});
        await account_of_old({email: ZOE_IN_ONE, password: 'seconds-pass'});
        await one_unicode_spelling.up(db);

        config.access = access_from_env({AUTHWALL_ALLOWED_EMAILS: ZOE_IN_ONE});
        assert.strictEqual(await password_answer(this, ZOE_IN_TWO, 'zoes-pass'), zoe.uid);
        assert.strictEqual((await this.client.get_json_no_redirects('/')).status, 200);
        config.access = access_from_env({AUTHWALL_DENIED_EMAILS: ZOE_IN_ONE});
        assert.strictEqual((await this.client.get_json_no_redirects('/')).status, 302);
        config.access = access_from_env({});

        assert.strictEqual(await password_answer(this, ZOE_IN_TWO, 'zoes-pass'), zoe.uid);
        const zoes_browser = this.client.cookies;
        this.client.cookies = new Map();
        for (let i = 0; i < 5; ++i) {
            assert.strictEqual(await password_answer(this, ZOE_IN_ONE, 'wrong'), WRONG);
            assert.strictEqual(await password_answer(this, ZOE_IN_TWO, 'wrong'), WRONG);
        }
        assert.strictEqual(await password_answer(this, ZOE_IN_TWO, 'zoes-pass'), TOO_MANY);
        assert.ok(this.written_logs.some(v => v.includes(`[password_try_refused] user_uid=${zoe.uid} `)));

        this.client.cookies = zoes_browser;
        await this.http_post_json('/auth/sign-out');
        await this.http_post_json('/auth/sign-in', {username: ZOE_IN_TWO, password: 'zoes-pass'});
        assert.strictEqual(await signed_in_or_error(this), zoe.uid);

        // A password set anew takes the guesses at the old one back.
        await password_set_anew(this, ZOE_IN_TWO);
        assert.strictEqual(await password_answer(this, ZOE_IN_TWO, 'set-anew'), zoe.uid);
    });

    it('an account from before the upgrade, alone with its name, is in with both spellings', async function () {
        const jose = await account_of_old({username: JOSE_IN_TWO, password: 'joses-pass'});
        const zoe = await account_of_old({email: ZOE_IN_TWO, password: 'zoes-pass'});
        await one_unicode_spelling.up(db);
        assert.deepStrictEqual(await names(), [JOSE_IN_ONE, ZOE_IN_ONE]);
        assert.deepStrictEqual(await db('user_identities').orderBy('id').pluck('value'), [JOSE_IN_TWO, ZOE_IN_TWO]);
        for (const typed of [JOSE_IN_ONE, JOSE_IN_TWO]) {
            assert.strictEqual(await password_answer(this, typed, 'joses-pass'), jose.uid);
        }
        await assert_every_way_in(this, ZOE_IN_ONE, zoe, ZOE_IN_TWO);
        assert.deepStrictEqual(kept_lines(this), []);
    });

    // An accent below and one above, in either order: three spellings of one
    // letter, none of them with an account but these.
    it('of several spellings that become one, a confirmed address gets it, then the oldest', async function () {
        await account_of_old({email: 'e\u0323\u0302@corp.test', password: 'pass', verified: false});
        await account_of_old({email: '\u1eb9\u0302@corp.test', password: 'pass'});
        await account_of_old({email: '\u00ea\u0323@corp.test', password: 'pass'});
        await one_unicode_spelling.up(db);
        const names_after = ['e\u0323\u0302@corp.test', '\u1ec7@corp.test', '\u00ea\u0323@corp.test'];
        assert.deepStrictEqual(await names(), names_after);

        // Run again, it changes nothing more.
        await one_unicode_spelling.up(db);
        assert.deepStrictEqual(await names(), names_after);
    });

    it('two spellings of one account\'s own are no news, and a provider\'s id is left as it is', async function () {
        const zoe = await account_of_old({email: ZOE_IN_ONE, password: 'zoes-pass'});
        await identity_add(zoe, {type: 'email', value: ZOE_IN_TWO, value_normalized: ZOE_IN_TWO, verified_at: new Date()});
        await identity_add(zoe, {type: 'oauth_discord', value: JOSE_IN_TWO, value_normalized: JOSE_IN_TWO, verified_at: new Date()});
        await one_unicode_spelling.up(db);
        assert.deepStrictEqual(await names(), [ZOE_IN_ONE, ZOE_IN_TWO, JOSE_IN_TWO]);
        assert.deepStrictEqual(kept_lines(this), []);
    });

    it('more accounts than one batch reads are all gone through', async function () {
        const {id: user_id} = await account_of_old({username: 'ann', password: 'pass'});
        const now = new Date();
        const rows = Array.from({length: 2100}).map((_, i) => ({uid: `ident_${i}`, user_id, type: 'username', value: `e\u0301${i}`, value_normalized: `e\u0301${i}`, created_at: now, updated_at: now, verified_at: now}));
        for (let i = 0; i < rows.length; i += 100) {
            await db('user_identities').insert(rows.slice(i, i + 100));
        }
        await one_unicode_spelling.up(db);
        assert.deepStrictEqual((await names()).slice(1), rows.map((_, i) => `\u00e9${i}`));
    });

    // The rows of what was mailed carry the address too, and are compared
    // with the account's.
    it('a verification link and a sign-in code mailed before the upgrade are good after it', async function () {
        config.confirm_email.required = false;
        await sign_up(this, {email: ZOE_IN_ONE, password: 'zoes-pass'});
        await this.wait_for_emails(1);
        const token = new URL(this.sent_emails[0].placeholders.link).searchParams.get('token');
        const lea = await account_of_old({email: 'l\u00e9a@corp.test', password: 'leas-pass'});
        const {code} = await magic_link_mail(this, 'l\u00e9a@corp.test');
        await in_two_characters('user_identities', 'value_normalized');
        await in_two_characters('email_verify_tokens', 'email_normalized');
        await in_two_characters('magic_links', 'email_normalized');

        await one_unicode_spelling.up(db);

        await this.http_post_json('/auth/magic-link/confirm', {email: 'le\u0301a@corp.test', code});
        assert.strictEqual(await signed_in_or_error(this), lea.uid);
        await this.open_link(urlmod(config.pages.email_verify_confirm, {token}));
        assert.notStrictEqual((await db('user_identities').where({value_normalized: ZOE_IN_ONE}).first()).verified_at, null);
    });

    // The version before looks for a name in the spelling it is typed in.
    it('taken back, the migration leaves each name in the spelling its owner typed', async function () {
        await account_of_old({username: JOSE_IN_TWO, password: 'joses-pass'});
        await account_of_old({email: 'e\u0323\u0302@corp.test', password: 'pass'});
        await account_of_old({email: '\u1ec7@corp.test', password: 'pass'});
        await one_unicode_spelling.up(db);
        await sign_up(this, {email: ` ${ZOE_IN_TWO.toUpperCase()} `, password: 'zoes-pass'});
        await sign_up(this, {username: 'Ann', password: 'anns-pass'});

        // The composed name goes free, and a third takes it as the first
        // typed his own.
        await db('user_identities').where({value_normalized: '\u1ec7@corp.test'}).delete();
        await sign_up(this, {email: 'e\u0323\u0302@corp.test', password: 'thirds-pass'});
        assert.deepStrictEqual(await names(), [JOSE_IN_ONE, 'e\u0323\u0302@corp.test', ZOE_IN_ONE, 'Ann', '\u1ec7@corp.test']);

        await one_unicode_spelling.down(db);
        assert.deepStrictEqual(await names(), [JOSE_IN_TWO, 'e\u0323\u0302@corp.test', ZOE_IN_TWO, 'Ann', '\u1ec7@corp.test']);
    });

    it('bin/migrate prints the line of an account left with its own spelling', async function () {
        this.timeout(60000);
        await using dir = await make_temp_dir();
        const file = path.join(dir.path, 'app.sqlite3');
        await sqlite_file_before_the_migration(file, [JOSE_IN_ONE, JOSE_IN_TWO]);
        const {code, output} = await run_bin_migrate(file);
        assert.strictEqual(code, 0, output);
        assert.ok(output.includes(`[unicode_spelling_kept] ⚠️ user_uid=user_1 username="${JOSE_IN_TWO}" user_uid_same_name=user_0 `), output);
    });

});

// An account as the versions before this one stored it: its name, an
// address in lower case or a username, in the spelling it was typed in.
async function account_of_old({email = null, username = null, password, verified = true})
{
    const user = await users_create({password_hash: await bcrypt.hash(password, config.bcrypt_rounds)});
    const name = email ?? username;
    await identity_add(user, {type: email ? 'email' : 'username', value: name, value_normalized: name, verified_at: verified ? new Date() : null});
    if (email) {
        await assign_primary_email(user.id);
    }
    return {id: user.id, uid: user.uid, password};
}

async function identity_add(user, identity)
{
    const now = new Date();
    await db('user_identities').insert({...identity, uid: random_uid_user_identity(), user_id: user.id, created_at: now, updated_at: now});
}

// What the versions before stored for who typed each accent apart.
async function in_two_characters(table, column)
{
    for (const row of await db(table)) {
        await db(table).where({id: row.id}).update({[column]: row[column].normalize('NFD')});
    }
}

async function names()
{
    return await db('user_identities').orderBy('id').pluck('value_normalized');
}

function kept_lines(ctx)
{
    return ctx.written_logs.filter(v => v.includes('[unicode_spelling_kept]')).map(v => v.slice(v.indexOf('[unicode_spelling_kept]')));
}

// The access rules as the start reads them.
function access_from_env(env)
{
    return make_config({AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080', AUTHWALL_MAILER: 'fake', AUTHWALL_FLOWS: 'email', ...env}).access;
}

// The account's uid by its password, by a link and by a code mailed to the
// address as the account holds it, and by a password set anew.
async function assert_every_way_in(ctx, typed, user, mailed_to)
{
    assert.strictEqual(await password_answer(ctx, typed, user.password), user.uid);

    const link = await magic_link_mail(ctx, typed);
    assert.strictEqual(link.to, mailed_to);
    await ctx.open_link(urlmod(config.pages.magic_link_confirm, {token: link.token}));
    assert.strictEqual(await signed_in_or_error(ctx), user.uid);

    const {code} = await magic_link_mail(ctx, typed);
    await ctx.http_post_json('/auth/magic-link/confirm', {email: typed, code});
    assert.strictEqual(await signed_in_or_error(ctx), user.uid);

    const reset = await password_set_anew(ctx, typed);
    assert.strictEqual(reset.to, mailed_to);
    assert.strictEqual(await password_answer(ctx, typed, 'set-anew'), user.uid);
}

async function password_set_anew(ctx, email)
{
    ctx.client.cookies.clear();
    ctx.sent_emails.splice(0);
    await ctx.http_post_json('/auth/password-reset/request', {email});
    const mail = await mail_named(ctx, const_email.password_reset);
    await ctx.http_post_json('/auth/password-reset/confirm', {token: mail.token, password: 'set-anew', password_confirm: 'set-anew'});
    return mail;
}

// Who is in once the password is sent, or what the form says.
async function password_answer(ctx, username, password)
{
    ctx.client.cookies.clear();
    await ctx.http_post_json('/auth/sign-in', {username, password});
    return await signed_in_or_error(ctx);
}

async function sign_up(ctx, {password, ...name})
{
    ctx.client.cookies.clear();
    await ctx.http_post_json('/auth/sign-up', {...name, password, password_confirm: password});
    const status = await ctx.http_get_json('/auth/status');
    return status.error ?? 'signed up';
}

async function magic_link_mail(ctx, email)
{
    ctx.client.cookies.clear();
    ctx.sent_emails.splice(0);

    // An address is mailed once a minute: the last one's is over.
    await db('magic_links').delete();
    await ctx.http_post_json('/auth/magic-link/request', {email});
    return await mail_named(ctx, const_email.magic_link);
}

// The notice of the sign-in before may come first.
async function mail_named(ctx, name)
{
    for (let count = 1; ; ++count) {
        await ctx.wait_for_emails(count);
        const mail = ctx.sent_emails.find(v => v.name === name);
        if (mail) {
            return {...mail.placeholders, to: mail.to};
        }
    }
}

async function signed_in_or_error(ctx)
{
    const status = await ctx.http_get_json('/auth/status');
    return status.user_uid ?? status.error;
}

async function make_temp_dir()
{
    const dir_path = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-spelling-'));
    return {path: dir_path, [Symbol.asyncDispose]: () => fs.rm(dir_path, {recursive: true, force: true})};
}

async function sqlite_file_before_the_migration(file, usernames)
{
    const db_file = knex({...knexfile.sqlite, connection: {filename: file}});
    await using _ = {[Symbol.asyncDispose]: () => db_file.destroy()};
    await db_file.migrate.latest();
    await db_file.migrate.down({name: MIGRATION});
    const now = new Date();
    for (const [i, username] of usernames.entries()) {
        const [user_id] = await db_file('users').insert({uid: `user_${i}`, slug: `user_${i}`, created_at: now, updated_at: now});
        await db_file('user_identities').insert({uid: `username_${i}`, user_id, type: 'username', value: username, value_normalized: username, verified_at: now, created_at: now, updated_at: now});
    }
}

// bin/migrate with none of this run's AUTHWALL_ settings.
function run_bin_migrate(file)
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const env = {...clean_env, AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_DB: `sqlite://${file}`};
    return new Promise(function (resolve) {
        const chunks = [];
        const child = child_process.spawn(path.join(ROOT, 'bin/migrate'), {cwd: ROOT, env});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', (code, signal) => resolve({code: code ?? signal, output: Buffer.concat(chunks).toString()}));
    });
}
