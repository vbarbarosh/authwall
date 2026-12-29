const assert_oauth_disconnected_email = require('./assert_oauth_disconnected_email');
const const_email = require('../../../src/helpers/const/const_email');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • microsoft_disconnected', function () {

    beforeEach(function () {
        oauth_provider_configure('microsoft');
    });

    it('should be sent after disconnecting a Microsoft account', async function () {
        await assert_oauth_disconnected_email(this, {
            provider: 'microsoft',
            provider_user_id: 'microsoft-user-123',
            expected: const_email.microsoft_disconnected,
        });
    });

});
