const assert = require('assert');
const config = require('../../../config');

// See sign_in_link_goes_to_the_address_the_account_holds.md. Ann's account
// holds mocha@authwall.test; she types her address as MOCHA@AUTHWALL.TEST.
describe('Sign-in link goes to the address the account holds | stories', function () {

    it('mails the spelling the account holds when another is typed', async function () {
        await this.add_user({email: 'mocha@authwall.test', password: 'pass123'});
        await this.http_post_json('/auth/magic-link/request', {email: 'MOCHA@AUTHWALL.TEST'});
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['mocha@authwall.test']);
    });

    it('mails the address typed as the account holds it', async function () {
        await this.add_user({email: 'mocha@authwall.test', password: 'pass123'});
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['mocha@authwall.test']);
    });

    it('mails an address no account holds as it was typed', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: ' New.Person@authwall.test '});
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['New.Person@authwall.test']);
    });

    it('mails the spelling the account holds when another is typed, with sign-up closed', async function () {
        await this.add_user({email: 'mocha@authwall.test', password: 'pass123'});
        config.sign_up.enabled = false;
        await this.http_post_json('/auth/magic-link/request', {email: 'MOCHA@AUTHWALL.TEST'});
        await this.wait_for_emails(1);
        assert.deepStrictEqual(this.sent_emails.map(v => v.to), ['mocha@authwall.test']);
    });

});
