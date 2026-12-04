const assert = require('assert');
const config = require('../../../config');

// See sign_in_link_opened_signed_in_goes_to_its_return.md.
describe('Sign-in link opened signed in goes to its return | stories', function () {

    for (const {page, query, landing} of [
        {page: 'sign_in', query: '?return=%2Fapp%2Fnotes', landing: '/app/notes'},
        {page: 'sign_up', query: '?return=%2Fapp%2Fnotes', landing: '/app/notes'},
        {page: 'sign_in', query: '', landing: config.pages.profile},
        {page: 'sign_in', query: '?return=%2F%2Fevil.test%2Fnotes', landing: config.pages.profile},
        {page: 'sign_in', query: '?return=https%3A%2F%2Fevil.test%2Fnotes', landing: config.pages.profile},
    ]) {
        it(`sends Nina, signed in, from ${config.pages[page]}${query} to ${landing}`, async function () {
            await this.sign_in({username: 'nina', password: 'ninas-pass'});
            const res = await this.client.get_json_no_redirects(`${config.pages[page]}${query}`);
            assert.strictEqual(res.status, 302);
            assert.strictEqual(res.headers.location, landing);
        });
    }

});
