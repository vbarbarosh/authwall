const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const db = require('../../../db');
const queries_refuse = require('../../queries_refuse');

// See magic_sign_up_is_all_or_nothing.md.
describe('Magic sign-up is all or nothing | stories', function () {

    function use_link(ctx, {token}) {
        return ctx.http_post_json(`${config.pages.magic_link_confirm}/open`, {token});
    }

    function use_code(ctx, {code}) {
        return ctx.http_post_json('/auth/magic-link/confirm', {email: 'bea@authwall.test', code});
    }

    for (const [way, use] of [['link', use_link], ['code', use_code]]) {
        it(`leaves no user and the same ${way} usable when the sign-up fails halfway (AW-112)`, async function () {
            await this.http_post_json('/auth/magic-link/request', {email: 'bea@authwall.test'});
            const placeholders = this.sent_emails.find(v => v.name === const_email.magic_link).placeholders;

            // Her address is refused, after her user row is written.
            await queries_refuse(v => /^insert into .user_identities./.test(v.sql), () => use(this, placeholders));
            assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
            assert.deepStrictEqual(await db('users').count({n: '*'}).first().then(v => Number(v.n)), 0);
            assert.strictEqual((await db('magic_links').first()).used_at, null);

            await use(this, placeholders);
            assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
            assert.deepStrictEqual(await db('user_identities').pluck('value_normalized'), ['bea@authwall.test']);
        });
    }

});
