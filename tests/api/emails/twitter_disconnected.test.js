const assert_oauth_disconnected_email = require('./assert_oauth_disconnected_email');
const const_email = require('../../../src/helpers/const/const_email');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • twitter_disconnected', function () {

    beforeEach(function () {
        oauth_provider_configure('twitter');
    });

    it('should be sent after disconnecting an X account', async function () {
        await assert_oauth_disconnected_email(this, {
            provider: 'twitter',
            provider_user_id: '123456789',
            expected: const_email.twitter_disconnected,
        });
    });

});
