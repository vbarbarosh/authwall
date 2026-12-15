const assert = require('assert');
const config = require('../../../config');
const date_diff_days_float = require('../../../src/helpers/date/date_diff_days_float');

describe('cookies', function () {

    it('config.cookie.secure=false', async function () {
        const r = await this.client.get_json_no_redirects('/auth/status');
        const cookie = r.headers['set-cookie'].find(v => v.startsWith('authwall.sid='));

        // authwall.sid=s%3Aawsess_0123456789abcdefghijklmn.0123456789abcdefghijklmnopqrstuvwxyzABCDEFG; Path=/; Expires=Tue, 12 May 2026 17:50:30 GMT; HttpOnly; SameSite=Lax
        const attributes = cookie.match(/;\s*(.*)$/)[1];
        const expires = cookie.match(/\bExpires=([^;]+)/)[1];

        assert.strictEqual(config.cookie.secure, false);
        assert.strictEqual(attributes, `Path=/; Expires=${expires}; HttpOnly; SameSite=Lax`);
        assert.strictEqual(Math.ceil(date_diff_days_float(expires)), config.cookie.max_age_days);
    });

    it('over http [config.cookie.secure=true]', async function () {
        const r = await this.client.get_json_no_redirects_no_https('/auth/status');
        const cookie = r.headers['set-cookie'].find(v => v.startsWith('authwall.sid='));
        const attributes = cookie.match(/;\s*(.*)$/)[1];
        const expires = cookie.match(/\bExpires=([^;]+)/)[1];

        assert.strictEqual(config.cookie.secure, true);
        assert.strictEqual(attributes, `Path=/; Expires=${expires}; HttpOnly; Secure; SameSite=Lax`);
    });

    it('[config.cookie.secure=true]', async function () {
        const r = await this.client.get_json_no_redirects('/auth/status');
        const cookie = r.headers['set-cookie'].find(v => v.startsWith('authwall.sid='));

        // authwall.sid=s%3Aawsess_0123456789abcdefghijklmn.0123456789abcdefghijklmnopqrstuvwxyzABCDEFG; Path=/; Expires=Tue, 12 May 2026 18:17:32 GMT; HttpOnly; Secure; SameSite=Lax
        const attributes = cookie.match(/;\s*(.*)$/)[1];
        const expires = cookie.match(/\bExpires=([^;]+)/)[1];

        assert.strictEqual(config.cookie.secure, true);
        assert.strictEqual(attributes, `Path=/; Expires=${expires}; HttpOnly; Secure; SameSite=Lax`);
        assert.strictEqual(Math.ceil(date_diff_days_float(expires)), config.cookie.max_age_days);
    });

    it('[config.cookie.domain=.authwall.test]', async function () {
        const r = await this.client.get_json_no_redirects('/auth/status');
        const cookie = r.headers['set-cookie'].find(v => v.startsWith('authwall.sid='));

        // authwall.sid=s%3Aawsess_0123456789abcdefghijklmn.0123456789abcdefghijklmnopqrstuvwxyzABCDEFG; Path=/; Expires=Tue, 12 May 2026 18:17:32 GMT; HttpOnly; Secure; SameSite=Lax
        const attributes = cookie.match(/;\s*(.*)$/)[1];
        const expires = cookie.match(/\bExpires=([^;]+)/)[1];

        assert.strictEqual(config.cookie.secure, false);
        assert.strictEqual(attributes, `Domain=.authwall.test; Path=/; Expires=${expires}; HttpOnly; SameSite=Lax`);
        assert.strictEqual(Math.ceil(date_diff_days_float(expires)), config.cookie.max_age_days);
    });

    it('[config.cookie.domain=.authwall.test][config.cookie.secure=true]', async function () {
        const r = await this.client.get_json_no_redirects('/auth/status');
        const cookie = r.headers['set-cookie'].find(v => v.startsWith('authwall.sid='));

        // authwall.sid=s%3Aawsess_0123456789abcdefghijklmn.0123456789abcdefghijklmnopqrstuvwxyzABCDEFG; Path=/; Expires=Tue, 12 May 2026 18:17:32 GMT; HttpOnly; Secure; SameSite=Lax
        const attributes = cookie.match(/;\s*(.*)$/)[1];
        const expires = cookie.match(/\bExpires=([^;]+)/)[1];

        assert.strictEqual(config.cookie.secure, true);
        assert.strictEqual(attributes, `Domain=.authwall.test; Path=/; Expires=${expires}; HttpOnly; Secure; SameSite=Lax`);
        assert.strictEqual(Math.ceil(date_diff_days_float(expires)), config.cookie.max_age_days);
    });

});
