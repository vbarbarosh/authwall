const assert_oauth_disconnected_email = require('./assert_oauth_disconnected_email');
const const_email = require('../../../src/helpers/const/const_email');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • discord_disconnected', function () {

    beforeEach(function () {
        oauth_provider_configure('discord');
    });

    it('should be sent after disconnecting a Discord account', async function () {
        await assert_oauth_disconnected_email(this, {
            provider: 'discord',
            provider_user_id: '123456789123456789',
            expected: const_email.discord_disconnected,
        });
    });

});
