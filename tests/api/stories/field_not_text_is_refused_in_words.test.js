const assert = require('assert');
const db = require('../../../db');

const REFUSED = 'Every field must be text';

// See field_not_text_is_refused_in_words.md.
describe('Field not text is refused in words | stories', function () {

    it('refuses a sign-in whose username is a number', async function () {
        await this.add_user({username: 'mocha', password: 'pass1234'});
        await this.http_post_json('/auth/sign-in', {username: 12345678, password: 'pass1234'});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, REFUSED);
        assert.strictEqual(status.authenticated, false);
    });

    it('refuses a sign-in whose password is true', async function () {
        await this.add_user({username: 'mocha', password: 'pass1234'});
        await this.http_post_json('/auth/sign-in', {username: 'mocha', password: true});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, REFUSED);
        assert.strictEqual(status.authenticated, false);
    });

    it('refuses a password change whose current password is a number', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        await this.http_post_json('/auth/change-password', {current_password: 12345678, password: 'pass5678', password_confirm: 'pass5678'});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, REFUSED);
        assert.strictEqual(status.authenticated, true);
    });

    it('refuses a session revoke whose uid is a list', async function () {
        await this.sign_in({username: 'mocha', password: 'pass1234'});
        const session = await this.client.get_session();
        await this.http_post_json('/auth/sessions/revoke', {uid: [session.uid]});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, REFUSED);
        assert.strictEqual(status.authenticated, true);
    });

    it('refuses a display name that is an object, and keeps the one there', async function () {
        const {user_id} = await this.sign_in({username: 'mocha', password: 'pass1234'});
        const before = await db('users').where({id: user_id}).first('display_name');
        await this.http_post_json('/auth/profile', {display_name: {first: 'Mallory'}});
        const status = await this.http_get_json('/auth/status');
        const after = await db('users').where({id: user_id}).first('display_name');
        assert.strictEqual(status.error, REFUSED);
        assert.strictEqual(after.display_name, before.display_name);
    });

    it('answers a wrong password in words, as before', async function () {
        await this.add_user({username: 'mocha', password: 'pass1234'});
        await this.http_post_json('/auth/sign-in', {username: 'mocha', password: 'wrong-pass-0000'});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.error, 'Invalid username or password');
    });

    it('signs in with text, as before', async function () {
        await this.add_user({username: 'mocha', password: 'pass1234'});
        await this.http_post_json('/auth/sign-in', {username: 'mocha', password: 'pass1234'});
        const status = await this.http_get_json('/auth/status');
        assert.strictEqual(status.authenticated, true);
    });

});
