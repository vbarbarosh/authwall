const assert_oauth_connected_email = require('./assert_oauth_connected_email');
const const_email = require('../../../src/helpers/const/const_email');
const mock_microsoft = require('../../mock_microsoft');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • microsoft_connected', function () {

    beforeEach(function () {
        oauth_provider_configure('microsoft');
    });

    it('should be sent after connecting a Microsoft account from profile', async function () {
        await assert_oauth_connected_email(this, {
            provider: 'microsoft',
            subject: 'microsoft-user-123',
            mock: mock_microsoft,
            expected: const_email.microsoft_connected,
        });
    });

});
