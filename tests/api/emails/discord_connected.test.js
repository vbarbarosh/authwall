const assert = require('assert');
const const_email = require('../../../src/helpers/const/const_email');
const mock_discord = require('../../mock_discord');
const {assert_oauth_connected_email, configure_oauth_provider} = require('./_oauth_email_test_helpers');

describe('emails • discord_connected', function () {

    beforeEach(function () {
        configure_oauth_provider('discord');
    });

    it('should be sent after connecting a Discord account from profile', async function () {
        await assert_oauth_connected_email(this, {
            provider: 'discord',
            subject: '123456789123456789',
            mock: mock_discord,
            expected: const_email.discord_connected,
        });
        assert.match(this.sent_emails[0].text, /^Your Discord account \(test@example\.com\) was connected to your account on$/m);
    });

    it('should read whole when the Discord account gives no address', async function () {
        await assert_oauth_connected_email(this, {
            provider: 'discord',
            subject: '123456789123456789',
            mock: () => mock_discord({email: null, verified: false}),
            expected: const_email.discord_connected,
        });
        assert.match(this.sent_emails[0].text, /^Your Discord account was connected to your account on$/m);
    });

});
