const assert = require('assert');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

async function assert_oauth_connected_email(ctx, {provider, subject, mock, expected})
{
    mock();

    await ctx.sign_in({email: 'mocha@authwall.test', password: 'pass123'});
    await ctx.mark_confirmed({reason: 'provider_connect', provider: `oauth_${provider}`, subject});
    await ctx.client.provider_start(`/auth/${provider}/connect`);
    const sess = await ctx.client.get_session();
    await ctx.http_get_json(urlmod(`/auth/${provider}/callback`, {
        state: sess.oauth_state,
        code: 'fake_code',
    }));
    await ctx.wait_for_emails(1);

    assert.deepStrictEqual(ctx.sent_emails.map(v => v.name), [expected]);
}

module.exports = assert_oauth_connected_email;
