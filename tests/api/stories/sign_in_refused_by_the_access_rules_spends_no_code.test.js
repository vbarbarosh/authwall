const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See sign_in_refused_by_the_access_rules_spends_no_code.md.
describe('A sign-in the access rules refuse spends no code | stories', function () {

    beforeEach(function () {
        config.access.allowed_domains = ['corp.test'];
        config.access.denied_emails = ['bad@corp.test'];
    });

    // Bad's account holds bad@corp.test, which the operator denies, and
    // good@corp.test; he asks for a sign-in mail to the second.
    async function mail_to_the_allowed_address(_this) {
        const {user_id} = await _this.add_user({email: 'bad@corp.test', password: 'pass1234'});
        const now = new Date();
        await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.email, value: 'good@corp.test', value_normalized: 'good@corp.test', created_at: now, updated_at: now, verified_at: now});
        await _this.http_post_json('/auth/magic-link/request', {email: 'good@corp.test'});
        await _this.wait_for_emails(1);
        return _this.sent_emails[0].placeholders;
    }

    it('answers a code refused twice in the same words, and takes it once the operator lifts the rule', async function () {
        const {code} = await mail_to_the_allowed_address(this);

        await this.http_post_json('/auth/magic-link/confirm', {email: 'good@corp.test', code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
        await this.http_post_json('/auth/magic-link/confirm', {email: 'good@corp.test', code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});

        config.access.denied_emails = [];
        await this.http_post_json('/auth/magic-link/confirm', {email: 'good@corp.test', code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
    });

    it('answers a link refused twice in the same words, and takes it once the operator lifts the rule', async function () {
        const {token} = await mail_to_the_allowed_address(this);

        await this.open_link(urlmod('/auth/magic-link/confirm', {token}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});
        await this.open_link(urlmod('/auth/magic-link/confirm', {token}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Email is not allowed'});

        config.access.denied_emails = [];
        await this.open_link(urlmod('/auth/magic-link/confirm', {token}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
    });

});
