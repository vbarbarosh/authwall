const assert = require('assert');
const assert_oauth_connected_email = require('./assert_oauth_connected_email');
const const_email = require('../../../src/helpers/const/const_email');
const mock_twitter = require('../../mock_twitter');
const oauth_provider_configure = require('./oauth_provider_configure');

describe('emails • twitter_connected', function () {

    beforeEach(function () {
        oauth_provider_configure('twitter');
    });

    it('should be sent after connecting an X account from profile', async function () {
        await assert_oauth_connected_email(this, {
            provider: 'twitter',
            subject: '123456789',
            mock: mock_twitter,
            expected: const_email.twitter_connected,
        });
        assert.match(this.sent_emails[0].text, /^Your X account \(test@example\.com\) was connected to your account on$/m);
    });

    it('should read whole when the X account gives no address', async function () {
        await assert_oauth_connected_email(this, {
            provider: 'twitter',
            subject: '123456789',
            mock: () => mock_twitter({email: null}),
            expected: const_email.twitter_connected,
        });
        assert.match(this.sent_emails[0].text, /^Your X account was connected to your account on$/m);
    });

});
