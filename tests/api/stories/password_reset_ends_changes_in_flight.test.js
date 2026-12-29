const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');

// See password_reset_ends_changes_in_flight.md. [concurrent]: each request
// on a pooled connection of its own, as in production (mocha.api.js); the
// shipped bcrypt cost keeps the changes in flight while the reset commits.
describe('Password reset ends changes in flight | stories', function () {

    beforeEach(function () {
        config.bcrypt_rounds = 12;
    });

    it('Ann signs in with the password she reset to, and Mallory is signed out everywhere [concurrent]', async function () {
        this.timeout(60000);
        await this.add_user({email: 'ann@authwall.test', password: 'anns-pass-123'});
        await this.http_post_json('/auth/password-reset/request', {email: 'ann@authwall.test'});
        await this.wait_for_emails(1);
        const {token} = this.sent_emails[0].placeholders;
        const mallorys = await make_visitors(20);
        for (const mallory of mallorys) {
            assert.ok(await sign_in(mallory, 'ann@authwall.test', 'anns-pass-123'));
        }

        const resetting = this.http_post_json('/auth/password-reset/confirm', {token, password: 'anns-new-pass-456', password_confirm: 'anns-new-pass-456'});

        // The reset is ahead once its link is read: it has one password to
        // hash, each change one to compare and one to hash. A change written
        // before it would end the link, as every change of a password does.
        await table_answer_wait('password_reset_tokens');
        const changing = change_from_each(mallorys, 'anns-pass-123', 'mallorys-pass');
        await Promise.all([resetting, ...changing]);

        const [ann] = await make_visitors(1);
        assert.strictEqual(await sign_in(ann, 'ann@authwall.test', 'anns-new-pass-456'), true);
        for (const mallory of mallorys) {
            assert.strictEqual((await status_of(mallory)).authenticated, false);
        }
    });

    it('Ann changes her password on two devices at once: one goes through, the other is told [concurrent]', async function () {
        this.timeout(60000);
        await this.add_user({email: 'ann@authwall.test', password: 'anns-pass-123'});
        const [laptop, phone] = await make_visitors(2);
        assert.ok(await sign_in(laptop, 'ann@authwall.test', 'anns-pass-123'));
        assert.ok(await sign_in(phone, 'ann@authwall.test', 'anns-pass-123'));

        await Promise.all(change_from_each([laptop, phone], 'anns-pass-123', 'anns-pass-from'));

        const errors = [(await status_of(laptop)).error, (await status_of(phone)).error];
        const told = errors.indexOf('The password changed meanwhile: sign in again');
        assert.notStrictEqual(told, -1, JSON.stringify(errors));
        const [ann] = await make_visitors(1);
        assert.strictEqual(await sign_in(ann, 'ann@authwall.test', `anns-pass-from-${1 - told}`), true);
    });

});

// Waits for the database to answer the next query on this table.
function table_answer_wait(table)
{
    return new Promise(function (resolve) {
        db.on('query-response', answer_hear);

        function answer_hear(rows, {sql}) {
            if (sql.includes(table)) {
                db.removeListener('query-response', answer_hear);
                resolve();
            }
        }
    });
}

// Browsers of their own, each with its cookies and the form's token.
async function make_visitors(count)
{
    const out = [];
    for (let i = 0; i < count; i++) {
        const visitor = make_visitor();
        visitor.csrf_token = (await visitor.request('get', '/auth/status')).data.csrf_token;
        out.push(visitor);
    }
    return out;
}

function make_visitor()
{
    const cookie_by_name = new Map();
    return {
        csrf_token: null,
        request: async function (method, url, data) {
            const headers = {Cookie: Array.from(cookie_by_name.values()).join('; ')};
            const answer = await axios({method, url, data, baseURL: config.public_url, maxRedirects: 0, validateStatus: () => true, headers});
            for (const set_cookie of answer.headers['set-cookie'] ?? []) {
                const pair = set_cookie.split(';')[0];
                cookie_by_name.set(pair.split('=')[0], pair);
            }
            return answer;
        },
    };
}

async function sign_in(visitor, username, password)
{
    await visitor.request('post', '/auth/sign-in', {username, password, _csrf: visitor.csrf_token});
    const status = (await visitor.request('get', '/auth/status')).data;
    visitor.csrf_token = status.csrf_token;
    return status.authenticated;
}

// Each visitor changes the password it signed in with to `prefix` and its
// number, half of them on the change-password page and half on the profile
// form.
function change_from_each(visitors, current_password, prefix)
{
    return visitors.map(function (visitor, i) {
        const password = `${prefix}-${i}`;
        const url = (i % 2) ? '/auth/profile' : '/auth/change-password';
        return visitor.request('post', url, {current_password, password, password_confirm: password, _csrf: visitor.csrf_token});
    });
}

async function status_of(visitor)
{
    return (await visitor.request('get', '/auth/status')).data;
}
