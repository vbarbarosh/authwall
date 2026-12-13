const assert = require('assert');
const redact_url = require('./redact_url');

describe('redact_url', function () {

    it('shows a URL with no secret as it is', function () {
        assert.strictEqual(redact_url('http://10.0.0.5:8080/app'), 'http://10.0.0.5:8080/app');
        assert.strictEqual(redact_url('mysql://db:3306/authwall'), 'mysql://db:3306/authwall');
    });

    it('hides a password and keeps its user name', function () {
        assert.strictEqual(redact_url('mysql://root:s3cret@db:3306/authwall'), 'mysql://root:***@db:3306/authwall');
    });

    it('hides a user name that stands alone, the way a token is written', function () {
        assert.strictEqual(redact_url('http://s3cret@10.0.0.5:8080/'), 'http://***@10.0.0.5:8080/');
    });

    it('hides a query and a fragment whole', function () {
        assert.strictEqual(redact_url('postgres://db/authwall?password=s3cret&sslmode=require'), 'postgres://db/authwall?***');
        assert.strictEqual(redact_url('http://app:s3cret@10.0.0.5/hook?key=s3cret#s3cret'), 'http://app:***@10.0.0.5/hook?***#***');
    });

    it('shows no part of a value that is not a URL', function () {
        assert.strictEqual(redact_url('mysql://root:s3cret@db:notaport/authwall'), '(not a URL, not shown)');
        assert.strictEqual(redact_url('s3cret'), '(not a URL, not shown)');
        assert.strictEqual(redact_url(''), '(not a URL, not shown)');
    });

});
