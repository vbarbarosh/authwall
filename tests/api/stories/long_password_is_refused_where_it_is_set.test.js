const assert = require('assert');
const bcrypt = require('bcrypt');
const child_process = require('child_process');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const path = require('path');
const users_create = require('../../../src/helpers/models/users_create');

const ERROR_TOO_LONG = 'Password must be at most 72 characters, fewer with accented letters, other alphabets or emoji';
const ROOT = path.resolve(__dirname, '../../..');
// 73 bytes, and 75: one letter past what bcrypt reads, and 25 euro signs of
// three bytes each.
const LONG_ASCII = `${'a'.repeat(72)}X`;
const LONG_EUROS = '€'.repeat(25);
// 72 bytes each: the most a password may be.
const FULL_ASCII = 'a'.repeat(72);
const FULL_EUROS = '€'.repeat(24);

// See long_password_is_refused_where_it_is_set.md.
describe('A password too long for bcrypt is refused where it is set | stories', function () {

    this.timeout(30000);

    async function sign_up(ctx, email, password) {
        await ctx.http_post_json('/auth/sign-up', {email, password, password_confirm: password});
        return (await ctx.http_get_json('/auth/status')).error;
    }

    for (const [name, password] of [['73 letters', LONG_ASCII], ['25 euro signs', LONG_EUROS]]) {
        it(`Ann signs up with a password of ${name}: refused, and no account is made`, async function () {
            assert.strictEqual(await sign_up(this, 'ann@authwall.test', password), ERROR_TOO_LONG);
            assert.strictEqual((await db('users')).length, 0);
        });
    }

    for (const [name, password] of [['72 letters', FULL_ASCII], ['24 euro signs', FULL_EUROS]]) {
        it(`Ann signs up with a password of ${name}: it is set, and signs her in`, async function () {
            assert.strictEqual(await sign_up(this, 'ann@authwall.test', password), null);
            this.client.cookies.clear();
            await this.http_post_json('/auth/sign-in', {username: 'ann@authwall.test', password});
            assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
        });
    }

    it('Ann resets her password to one of 73 letters: refused, the link unspent and her password kept', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'anns-old-pass', verified: true});
        await this.http_post_json('/auth/password-reset/request', {email: 'ann@authwall.test'});
        await this.wait_for_emails(1);
        const {token} = this.sent_emails.find(v => v.name === const_email.password_reset).placeholders;

        await this.http_post_json('/auth/password-reset/confirm', {token, password: LONG_ASCII, password_confirm: LONG_ASCII});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, ERROR_TOO_LONG);
        assert.strictEqual((await db('password_reset_tokens').whereNull('used_at')).length, 1);
        await this.assert_password({email: 'ann@authwall.test', password: 'anns-old-pass'});
    });

    for (const [where, url] of [['the change-password page', '/auth/change-password'], ['the profile', '/auth/profile']]) {
        it(`Ann changes her password on ${where} to one of 25 euro signs: refused, her password kept`, async function () {
            await this.sign_in({email: 'ann@authwall.test', password: 'anns-old-pass', verified: true});
            await this.http_post_json(url, {current_password: 'anns-old-pass', password: LONG_EUROS, password_confirm: LONG_EUROS});
            assert.strictEqual((await this.http_get_json('/auth/status')).error, ERROR_TOO_LONG);
            await this.assert_password({email: 'ann@authwall.test', password: 'anns-old-pass'});
        });
    }

    it('Bea set a password of 80 letters before: it still signs her in', async function () {
        const password = 'b'.repeat(80);
        const user = await users_create({password_hash: await bcrypt.hash(password, config.bcrypt_rounds)});
        const now = new Date();
        await db('user_identities').insert({uid: 'uid_bea_long_password', user_id: user.id, type: 'username', value: 'bea', value_normalized: 'bea', created_at: now, updated_at: now, verified_at: now});
        await this.http_post_json('/auth/sign-in', {username: 'bea', password});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('the operator hashes a password of 73 letters with bin/password-hash: refused, no hash printed', function () {
        const run = child_process.spawnSync(path.join(ROOT, 'bin/password-hash'), [], {cwd: ROOT, input: `${LONG_ASCII}\n`, encoding: 'utf8'});
        assert.notStrictEqual(run.status, 0, run.stdout);
        assert.ok(run.stderr.includes('72 bytes'), run.stderr);
        assert.ok(!run.stdout.includes('$2'), run.stdout);

        const full = child_process.spawnSync(path.join(ROOT, 'bin/password-hash'), [], {cwd: ROOT, input: `${FULL_EUROS}\n`, encoding: 'utf8'});
        assert.strictEqual(full.status, 0, full.stderr);
        assert.match(full.stdout, /^\$2b\$/);
    });

    it('the operator seeds a user with a password of 25 euro signs: the start stops, naming the entry and never the password', function () {
        const script = 'console.log(JSON.stringify({seeded: require("./config").seed_users.length}))';
        const run = child_process.spawnSync(process.execPath, ['-e', script], {
            cwd: ROOT,
            env: {...process.env, AUTHWALL_SEED: `ops:pass-1:ops@myapp.test;admin:${LONG_EUROS}:admin@myapp.test`, AUTHWALL_SEED_FILE: ''},
            encoding: 'utf8',
        });
        const output = `${run.stdout}${run.stderr}`;
        assert.notStrictEqual(run.status, 0, output);
        assert.ok(output.includes('AUTHWALL_SEED: entry 2 has a password of more than 72 bytes'), output);
        assert.ok(!output.includes('€') && !output.includes('seeded'), output);
    });

});
