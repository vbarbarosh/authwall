const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const db = require('../../../db');
const fs_exists = require('@vbarbarosh/node-helpers/src/fs_exists');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');

describe('Profile photo removed, initials come back | stories', function () {

    it('takes the stored photo away: no address, no file, and the event says so', async function () {
        await this.sign_in({username: 'mocha', password: 'pass123'});
        const status = await this.http_get_json('/auth/status');
        await this.client.post_multipart('/auth/profile', {
            _csrf: status.csrf_token,
            avatar: {path: `${__dirname}/../../../img/logo.png`, filename: 'avatar.png', contentType: 'image/png'},
        });
        const stored = fs_path_resolve(config.uploads_dir, status.user_slug, 'avatar.webp');
        assert.strictEqual(await fs_exists(stored), true);

        await this.http_post_json('/auth/profile', {remove_avatar: '1'});

        assert.strictEqual((await this.http_get_json('/auth/status')).avatar_url, null);
        assert.strictEqual(await fs_exists(stored), false);
        const event = await db('auth_events').where({event_type: const_auth_event.avatar_updated}).orderBy('id', 'desc').first();
        assert.partialDeepStrictEqual(JSON.parse(event.custom), {avatar_url: null});
    });

    it('keeps the photo when the same save is refused', async function () {
        await this.sign_in({username: 'mocha', password: 'pass123'});
        const status = await this.http_get_json('/auth/status');
        await this.client.post_multipart('/auth/profile', {
            _csrf: status.csrf_token,
            avatar: {path: `${__dirname}/../../../img/logo.png`, filename: 'avatar.png', contentType: 'image/png'},
        });
        const stored = fs_path_resolve(config.uploads_dir, status.user_slug, 'avatar.webp');

        await this.http_post_json('/auth/profile', {remove_avatar: '1', current_password: 'wrong', password: 'new-pass-123', password_confirm: 'new-pass-123'});

        const after = await this.http_get_json('/auth/status');
        assert.strictEqual(after.error, 'Current password is incorrect');
        assert.strictEqual(after.avatar_url, `${config.public_url}/auth/uploads/${status.user_slug}/avatar.webp`);
        assert.strictEqual(await fs_exists(stored), true);
    });

    it('takes away a provider\'s picture, which has no file', async function () {
        await this.sign_in({username: 'mocha', password: 'pass123'});
        const status = await this.http_get_json('/auth/status');
        await db('users').where({uid: status.user_uid}).update({avatar_url: 'https://avatars.githubusercontent.com/u/4242'});

        await this.http_post_json('/auth/profile', {remove_avatar: '1'});

        const after = await this.http_get_json('/auth/status');
        assert.strictEqual(after.error, null);
        assert.strictEqual(after.avatar_url, null);
    });

});
