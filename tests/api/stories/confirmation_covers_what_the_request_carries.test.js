const assert = require('assert');
const bcrypt = require('bcrypt');
const config = require('../../../config');
const db = require('../../../db');

// See confirmation_covers_what_the_request_carries.md.
describe('A confirmation covers what the request carries | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
    });

    it('Ann confirms adding her address: another address sent first from a copy of her session is not added, and hers is', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        await this.http_post_json('/auth/email/add', {email: 'Ann@Authwall.test'});
        // Her page names what waits: the address as she typed it.
        assert.partialDeepStrictEqual((await this.http_get_json('/auth/status')).confirmation, {reason: 'email_add', email: 'Ann@Authwall.test'});
        await this.confirm({password: 'anns-pass'});

        await this.post_from_a_copy('/auth/email/add', {email: 'mallory@evil.test'});
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).pluck('value'), []);

        // Typed again in other letters, it is the same address.
        await this.http_post_json('/auth/email/add', {email: 'ann@authwall.test'});
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).pluck('value'), ['ann@authwall.test']);
    });

    it('Ann confirms her first password: another password sent first from a copy is not set, and hers is', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        await this.http_post_json('/auth/magic-link/confirm', {email: 'ann@authwall.test', code: this.sent_emails[0].placeholders.code});
        // The link's mail and the welcome, which leaves after the answer: both
        // waited for, or the welcome lands after the clear.
        await this.wait_for_emails(2);
        this.sent_emails.splice(0);
        await this.http_post_json('/auth/profile', {password: 'anns-first-pass', password_confirm: 'anns-first-pass'});
        // The status answer holds nothing of the password, nor a digest of it.
        const shown = (await this.http_get_json('/auth/status')).confirmation;
        assert.strictEqual(shown.reason, 'first_password');
        assert.deepStrictEqual(Object.keys(shown).sort(), ['asked_at', 'next', 'reason', 'uid']);
        await this.confirm();

        await this.post_from_a_copy('/auth/profile', {password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        assert.strictEqual((await db('users').first()).password_hash, null);

        await this.http_post_json('/auth/profile', {password: 'anns-first-pass', password_confirm: 'anns-first-pass'});
        assert.strictEqual(await bcrypt.compare('anns-first-pass', (await db('users').first()).password_hash), true);
    });

});
