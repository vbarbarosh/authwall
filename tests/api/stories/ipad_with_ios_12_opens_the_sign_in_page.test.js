const assert = require('assert');
const assert_opens_in_oldest_browsers = require('../../assert_opens_in_oldest_browsers');
const axios = require('axios');
const config = require('../../../config');

// See ipad_with_ios_12_opens_the_sign_in_page.md.
describe('iPad with iOS 12 opens the sign-in page | stories', function () {

    it('has nothing newer than the browsers of .browserslistrc', async function () {
        const {data} = await axios.get('/auth/sign-in', {baseURL: config.public_url});
        assert.ok(data.includes('<script>') && data.includes('<style>'));
        assert_opens_in_oldest_browsers(data);
    });

});
