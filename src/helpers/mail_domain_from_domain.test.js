const assert = require('assert');
const mail_domain_from_domain = require('./mail_domain_from_domain');

describe('mail_domain_from_domain', function () {

    it('keeps a domain in its one spelling as it is', function () {
        for (const domain of ['corp.test', 'mail.corp.test', 'gmail.com', 'xn--bcher-kva.test', 'localhost']) {
            assert.strictEqual(mail_domain_from_domain(domain), domain);
        }
    });

    it('drops a final dot', function () {
        assert.strictEqual(mail_domain_from_domain('corp.test.'), 'corp.test');
        assert.strictEqual(mail_domain_from_domain('corp.test..'), 'corp.test');
    });

    it('writes a Unicode domain in punycode, and an ideographic dot as a dot', function () {
        assert.strictEqual(mail_domain_from_domain('bücher.test'), 'xn--bcher-kva.test');
        assert.strictEqual(mail_domain_from_domain('corp。test'), 'corp.test');
    });

    it('reads googlemail.com, and the domains under it, as gmail.com', function () {
        assert.strictEqual(mail_domain_from_domain('googlemail.com'), 'gmail.com');
        assert.strictEqual(mail_domain_from_domain('googlemail.com.'), 'gmail.com');
        assert.strictEqual(mail_domain_from_domain('mail.googlemail.com'), 'mail.gmail.com');
        assert.strictEqual(mail_domain_from_domain('notgooglemail.com'), 'notgooglemail.com');
    });

    it('keeps a domain the URL parser refuses as it is', function () {
        assert.strictEqual(mail_domain_from_domain('corp|test'), 'corp|test');
    });

});
