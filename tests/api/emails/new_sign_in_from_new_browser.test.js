const assert = require('assert');
const browser_mark_cookie_name = require('../../../src/helpers/browser_mark_cookie_name');
const const_email = require('../../../src/helpers/const/const_email');

describe('emails • new_sign_in_from_new_browser', function () {

    it('should be sent after a sign-in from a browser new to the account', async function () {
        await this.add_user({username: 'mocha', email: 'mocha@authwall.test', password: 'pass123'});

        await this.http_post_json('/auth/sign-in', {username: 'mocha', password: 'pass123'});
        await this.wait_for_emails(1);
        this.client.cookies.delete(browser_mark_cookie_name());
        await this.http_post_json('/auth/sign-in', {username: 'mocha', password: 'pass123'});
        await this.wait_for_emails(2);

        const actual = this.sent_emails.map(v => v.name);
        const expected = [const_email.new_sign_in, const_email.new_sign_in_from_new_browser];
        assert.deepStrictEqual(actual, expected);
    });

});
