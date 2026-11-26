const assert = require('assert');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const const_auth_event_status = require('../../../src/helpers/const/const_auth_event_status');
const db = require('../../../db');

// A code page reloaded, or opened in another tab, sends the code with no
// address: the server takes the one this browser asked a code for (AW-36),
// and counts a wrong code there as it counts one sent with it.
describe('a magic code with no address | security', function () {

    it('signs in the browser that asked', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.wait_for_emails(1);
        await this.http_post_json('/auth/magic-link/confirm', {code: this.sent_emails[0].placeholders.code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: null, authenticated: true});
    });

    it('counts a wrong code on the address it was sent to', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.http_post_json('/auth/magic-link/confirm', {code: '000000'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: 'Invalid or expired code', authenticated: false});
        assert.partialDeepStrictEqual(await db('magic_links').where({email_normalized: 'mocha@authwall.test'}), [{attempts: 1}]);
        assert.partialDeepStrictEqual(await db('auth_events').where({event_type: const_auth_event.sign_in}), [{
            event_status: const_auth_event_status.failure,
            identity_value_normalized: 'mocha@authwall.test',
        }]);
    });

    it('tells a browser that asked for none, and counts nothing', async function () {
        await this.http_post_json('/auth/magic-link/request', {email: 'mocha@authwall.test'});
        await this.wait_for_emails(1);
        const {code} = this.sent_emails[0].placeholders;
        this.client.cookies = new Map();
        await this.http_post_json('/auth/magic-link/confirm', {code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {
            error: 'This browser asked for no code. Ask for one here.',
            authenticated: false,
        });
        assert.partialDeepStrictEqual(await db('magic_links').where({email_normalized: 'mocha@authwall.test'}), [{attempts: 0, used_at: null}]);
        assert.deepStrictEqual(await db('auth_events').where({event_type: const_auth_event.sign_in}), []);
    });

});
