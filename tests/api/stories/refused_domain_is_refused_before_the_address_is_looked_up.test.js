const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');

// See refused_domain_is_refused_before_the_address_is_looked_up.md.
describe('A refused domain is refused before the address is looked up | stories', function () {

    beforeEach(function () {
        config.access.allowed_domains = ['authwall.test'];
    });

    async function sign_up(ctx, email) {
        ctx.client.cookies.clear();
        await ctx.http_post_json('/auth/sign-up', {email, password: 'pass1234', password_confirm: 'pass1234'});
        return (await ctx.http_get_json('/auth/status')).error;
    }

    it('Mallory signs up with Ola\'s address and with nobody\'s: both read "Email domain is not allowed"', async function () {
        await this.add_user({email: 'ola@elsewhere.test', password: 'olas-pass-1'});
        const errors = {
            ola: await sign_up(this, 'ola@elsewhere.test'),
            nobody: await sign_up(this, 'nobody@elsewhere.test'),
        };
        assert.deepStrictEqual(errors, {
            ola: 'Email domain is not allowed',
            nobody: 'Email domain is not allowed',
        });
        assert.strictEqual((await db('users')).length, 1);
    });

    it('Ann signs up with an allowed address her account holds: "Email already exists", as before', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'anns-pass-1'});
        assert.strictEqual(await sign_up(this, 'ann@authwall.test'), 'Email already exists');
    });

});
