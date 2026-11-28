const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See password_change_ends_sign_ins_in_flight.md. Ann's password leaked;
// Mallory signs in with it again and again, from 60 browsers, and Ann changes
// her password, or resets it by mail, to shut her out. A sign-in that checked
// the old password just before the change committed saved its session just
// after the change ended the others, and lived on. [concurrent]: each request
// on a pooled connection of its own, as in production (mocha.api.js).
describe('Password change ends sign-ins in flight | stories', function () {

    it('leaves no session signed in with the old password after a change [concurrent]', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const mallorys = await make_visitors(60);
        const signing_in = sign_in_one_by_one(mallorys, 'ann', 'anns-pass-123');
        await new Promise(v => setTimeout(v, 40));
        await this.http_post_json('/auth/change-password', {current_password: 'anns-pass-123', password: 'anns-new-pass-456', password_confirm: 'anns-new-pass-456'});
        await Promise.all(signing_in);
        assert.strictEqual(await count_signed_in(mallorys), 0);
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    it('leaves no session signed in with the old password after a reset by mail [concurrent]', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'anns-pass-123'});
        await this.http_post_json('/auth/password-reset/request', {email: 'ann@authwall.test'});
        await this.wait_for_emails(1);
        const {token} = this.sent_emails[0].placeholders;
        const mallorys = await make_visitors(60);
        const signing_in = sign_in_one_by_one(mallorys, 'ann@authwall.test', 'anns-pass-123');
        await new Promise(v => setTimeout(v, 40));
        await this.http_post_json('/auth/password-reset/confirm', {token, password: 'anns-new-pass-456', password_confirm: 'anns-new-pass-456'});
        await Promise.all(signing_in);
        assert.strictEqual(await count_signed_in(mallorys), 0);
    });

    it('ends every session signed in before the change [concurrent]', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        const mallorys = await make_visitors(60);
        await Promise.all(sign_in_one_by_one(mallorys, 'ann', 'anns-pass-123'));
        assert.strictEqual(await count_signed_in(mallorys), 60);
        await this.http_post_json('/auth/change-password', {current_password: 'anns-pass-123', password: 'anns-new-pass-456', password_confirm: 'anns-new-pass-456'});
        assert.strictEqual(await count_signed_in(mallorys), 0);
    });

});

// Browsers of their own, each with its cookies and the sign-in form's token.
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

// Each visitor's sign-in, 2 ms after the one before: a promise of each.
function sign_in_one_by_one(visitors, username, password)
{
    return visitors.map(async function (visitor, i) {
        await new Promise(v => setTimeout(v, i*2));
        return visitor.request('post', '/auth/sign-in', {username, password, _csrf: visitor.csrf_token});
    });
}

async function count_signed_in(visitors)
{
    const answers = await Promise.all(visitors.map(v => v.request('get', '/auth/status')));
    return answers.filter(v => v.data.authenticated).length;
}
