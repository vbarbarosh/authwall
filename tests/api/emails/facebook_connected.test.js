const assert_oauth_connected_email = require('./assert_oauth_connected_email');
const const_email = require('../../../src/helpers/const/const_email');
const mock_facebook = require('../../mock_facebook');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • facebook_connected', function () {

    beforeEach(function () {
        oauth_provider_configure('facebook');
    });

    it('should be sent after connecting a Facebook account from profile', async function () {
        await assert_oauth_connected_email(this, {
            provider: 'facebook',
            subject: 'facebook-user-123',
            mock: mock_facebook,
            expected: const_email.facebook_connected,
        });
    });

});
