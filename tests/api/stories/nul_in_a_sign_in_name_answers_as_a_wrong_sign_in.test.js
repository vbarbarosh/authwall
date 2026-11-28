const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');

const NUL = String.fromCharCode(0);

// See nul_in_a_sign_in_name_answers_as_a_wrong_sign_in.md. PostgreSQL text
// holds no NUL: a sign-in name carrying one failed the failure event's write,
// and a token label carrying one failed the token's. CI runs this on every
// engine; PostgreSQL is where it failed.
describe('NUL in a sign-in name answers as a wrong sign-in | stories', function () {

    it('answers Invalid username or password', async function () {
        await this.http_post_json('/auth/sign-in', {username: `mo${NUL}cha`, password: 'wrong-pass-123'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Invalid username or password');
    });

    it('records the failed attempt, the name without the NUL', async function () {
        await this.http_post_json('/auth/sign-in', {username: `mocha@authwall.test${NUL}`, password: 'wrong-pass-123'});
        const rows = await db('auth_events').where({event_type: 'sign_in', event_status: 'failure'}).select('identity_value');
        assert.deepStrictEqual(rows.map(v => v.identity_value), ['mocha@authwall.test']);
    });

    it('answers and records a wrong password as before', async function () {
        await this.add_user({username: 'mocha', password: 'pass1234'});
        await this.http_post_json('/auth/sign-in', {username: 'mocha', password: 'wrong-pass-123'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Invalid username or password');
        const [{n}] = await db('auth_events').where({event_type: 'sign_in', event_status: 'failure'}).count({n: '*'});
        assert.strictEqual(Number(n), 1);
    });

    describe('with personal access tokens on', function () {

        beforeEach(function () {
            config.personal_access_tokens.enabled = true;
        });

        it('keeps a token label without its NUL', async function () {
            await this.sign_in({username: 'mocha', password: 'pass1234'});
            await this.mark_confirmed({reason: 'pat_create'});
            const created = await this.http_post_json('/auth/personal-access-tokens', {label: `lap${NUL}top`});
            assert.strictEqual(created.personal_access_token.label, 'laptop');
        });

    });

});
