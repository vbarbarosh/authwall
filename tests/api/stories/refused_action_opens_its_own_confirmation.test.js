const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

const PASSWORD = 'anns-pass-123';

// Each action that needs the owner: its post and the refusal that asks for a
// confirmation, then the same action refused for a reason of its own, by
// what it sends or by what is left of Ann's account. `prepare` makes of her
// account one that is asked.
const ACTIONS = [
    {
        name: 'a token created',
        url: '/auth/personal-access-tokens',
        fields: {label: 'ci'},
        ask: 'Confirm it is you before creating a token',
        refused_fields: {label: ''},
        refusal: 'Missing token label',
    },
    {
        name: 'a first password set',
        url: '/auth/change-password',
        fields: {password: 'first-pass-123', password_confirm: 'first-pass-123'},
        ask: 'Confirm it is you before setting a password',
        refused_fields: {password: 'first-pass-123', password_confirm: 'other-pass-123'},
        refusal: 'Passwords do not match',
        prepare: () => db('users').update({password_hash: null}),
    },
    {
        name: 'the account removed',
        url: '/auth/account/remove',
        fields: {confirmation: 'DELETE'},
        ask: 'Confirm it is you before removing your account',
        refused_fields: {confirmation: 'delete'},
        refusal: 'Type DELETE to remove account',
    },
    {
        name: 'an address added',
        url: '/auth/email/add',
        fields: {email: 'ann@corp.test'},
        ask: 'Confirm it is you before adding an email',
        refused_fields: {email: 'ann-at-corp'},
        refusal: 'Invalid email',
        prepare: () => db('user_identities').where({type: const_user_identity.email}).delete(),
    },
    {
        name: 'an address removed',
        url: '/auth/email/remove',
        fields: {},
        ask: 'Confirm it is you before removing your email',
        refused_fields: {},
        refusal: 'Cannot remove email: it is your only sign-in method',
        before_refusal: () => leave_one_way_in(const_user_identity.email),
    },
    {
        name: 'an address changed, no primary to approve it',
        url: '/auth/email-change/request',
        fields: {email: 'ann@corp.test'},
        ask: 'Confirm it is you before changing your email',
        refused_fields: {email: 'ann-at-corp'},
        refusal: 'Invalid email',
        prepare: () => db('user_identities').where({type: const_user_identity.email}).update({verified_at: null, primary_at: null}),
    },
    {
        name: 'a provider disconnected',
        url: '/auth/github/disconnect',
        fields: {},
        ask: 'Confirm it is you before disconnecting an account',
        refused_fields: {},
        refusal: 'Cannot disconnect GitHub: it is your only sign-in method',
        before_refusal: () => leave_one_way_in(const_user_identity.oauth_github),
    },
];

// Ann's account with no password and with one identity alone, of this type.
async function leave_one_way_in(type)
{
    await db('users').update({password_hash: null});
    await db('user_identities').whereNot({type}).delete();
}

// See refused_action_opens_its_own_confirmation.md.
describe('A refused action opens its own confirmation | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    // As the page posts: a form's fields, and the header that asks to be
    // told the outcome.
    async function post_as_the_page(ctx, url, fields) {
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        const r = await axios.post(url, new URLSearchParams({...fields, _csrf: csrf_token}), {
            baseURL: config.public_url,
            headers: {'Cookie': Array.from(ctx.client.cookies.values()).join('; '), 'X-Authwall-Landing': 'ask'},
            maxRedirects: 0,
            validateStatus: () => true,
        });
        return [r.status, r.data];
    }

    for (const action of ACTIONS) {
        it(`${action.name}: its answer says it waits for the owner, whatever was confirmed before, and nothing of it when refused for another reason`, async function () {
            const {user_id} = await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: PASSWORD, verified: true});
            const now = new Date();
            await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.oauth_github, value: '777', value_normalized: '777', created_at: now, updated_at: now, verified_at: now});
            await this.mark_confirmed({reason: 'provider_disconnect', disconnect: const_user_identity.oauth_google});
            await action.prepare?.();

            const asked = {error: action.ask, ask_not_mine: null, is_confirmation_asked: true};
            assert.deepStrictEqual(await post_as_the_page(this, action.url, action.fields), [401, asked]);
            await action.before_refusal?.();
            const [, refused] = await post_as_the_page(this, action.url, action.refused_fields);
            assert.deepStrictEqual(refused, {error: action.refusal, ask_not_mine: null, is_confirmation_asked: false});
        });
    }

});
