const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See refused_claim_takes_no_address.md.
describe('A claim that is refused takes no address | stories', function () {

    beforeEach(function () {
        config.flows.password.min_password_length = 4;
    });

    // Ann signed up with her address and a password, and did not confirm it
    // within the confirmation window: it may go to the next claim.
    async function ann_signs_up_and_waits(ctx) {
        await ctx.http_post_json('/auth/sign-up', {email: 'ann@corp.test', password: 'anns-pass', password_confirm: 'anns-pass'});
        const then = new Date(Date.now() - (config.confirm_email.expires_minutes + 1)*60*1000);
        await db('user_identities').where({value_normalized: 'ann@corp.test'}).update({created_at: then});
        await db('email_verify_tokens').where({email_normalized: 'ann@corp.test'}).update({created_at: then, expires_at: then});
        await db('auth_events').update({created_at: then});
        const {user_id} = await anns_address();
        ctx.client.cookies.clear();
        ctx.sent_emails.splice(0);
        return user_id;
    }

    function anns_address() {
        return db('user_identities').where({type: const_user_identity.email, value_normalized: 'ann@corp.test'}).first();
    }

    // Ann signs in with her address and her password, as she did before.
    async function ann_signs_in(ctx) {
        ctx.client.cookies.clear();
        await ctx.http_post_json('/auth/sign-in', {username: 'ann@corp.test', password: 'anns-pass'});
        return ctx.http_get_json('/auth/status');
    }

    // Bea has a GitHub way in and no address.
    async function bea_signs_in(ctx) {
        const {user_id} = await ctx.sign_in({username: 'bea', password: 'beas-pass'});
        const now = new Date();
        await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.oauth_github, value: '777', value_normalized: '777', created_at: now, updated_at: now, verified_at: now});
        return user_id;
    }

    it('a sign-up with Ann\'s address and a username somebody has is refused, and her address stays hers', async function () {
        const ann_id = await ann_signs_up_and_waits(this);
        await this.sign_in({username: 'bob', password: 'bobs-pass'});
        this.client.cookies.clear();

        await this.http_post_json('/auth/sign-up', {username: 'bob', email: 'ann@corp.test', password: 'mallorys-pass', password_confirm: 'mallorys-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Username already exists');
        assert.strictEqual((await anns_address())?.user_id, ann_id);
        assert.strictEqual((await ann_signs_in(this)).authenticated, true);
    });

    it('Bea adds Ann\'s address: while Bea is asked to confirm it is her, the address stays Ann\'s; once she has, it moves', async function () {
        const ann_id = await ann_signs_up_and_waits(this);
        const bea_id = await bea_signs_in(this);

        await this.http_post_json('/auth/email/add', {email: 'ann@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Confirm it is you before adding an email');
        assert.strictEqual((await anns_address())?.user_id, ann_id);

        await this.confirm({password: 'beas-pass'});
        await this.http_post_json('/auth/email/add', {email: 'ann@corp.test'});
        assert.strictEqual((await anns_address())?.user_id, bea_id);
    });

    it('Bea asks to change her address to Ann\'s: the request moves nothing, the link mailed to the address moves it', async function () {
        const ann_id = await ann_signs_up_and_waits(this);
        const {user_id: bea_id} = await this.sign_in({username: 'bea', email: 'bea@corp.test', password: 'beas-pass'});

        await this.http_post_json(config.pages.email_change_request, {email: 'ann@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.strictEqual((await anns_address())?.user_id, ann_id);

        await this.approve_email_change();
        assert.strictEqual((await anns_address())?.user_id, ann_id);
        const {token} = this.sent_emails.find(v => v.to === 'ann@corp.test').placeholders;
        await this.open_link(urlmod(config.pages.email_change_confirm, {token}));
        assert.strictEqual((await anns_address())?.user_id, bea_id);
    });

});
