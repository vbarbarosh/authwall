const assert_oauth_disconnected_email = require('./assert_oauth_disconnected_email');
const const_email = require('../../../src/helpers/const/const_email');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • facebook_disconnected', function () {

    beforeEach(function () {
        oauth_provider_configure('facebook');
    });

    it('should be sent after disconnecting a Facebook account', async function () {
        await assert_oauth_disconnected_email(this, {
            provider: 'facebook',
            provider_user_id: 'facebook-user-123',
            expected: const_email.facebook_disconnected,
        });
    });

});
