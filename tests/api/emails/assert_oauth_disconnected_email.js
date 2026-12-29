const assert = require('assert');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');

async function assert_oauth_disconnected_email(ctx, {provider, provider_user_id, expected})
{
    const {user_id} = await ctx.sign_in({email: 'mocha@authwall.test', password: 'pass123'});

    const now = new Date();
    await db('user_identities').insert({
        uid: random_uid_user_identity(),
        user_id,
        type: const_user_identity[`oauth_${provider}`],
        value: provider_user_id,
        value_normalized: provider_user_id,
        created_at: now,
        updated_at: now,
        verified_at: now,
    });

    await ctx.mark_confirmed({reason: 'provider_disconnect', disconnect: `oauth_${provider}`});
    await ctx.http_post_json(`/auth/${provider}/disconnect`);
    await ctx.wait_for_emails(1);

    assert.deepStrictEqual(ctx.sent_emails.map(v => v.name), [expected]);
}

module.exports = assert_oauth_disconnected_email;
