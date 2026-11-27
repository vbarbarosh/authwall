const assert = require('assert');
const fs = require('fs');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const sharp = require('sharp');

const temp_uploads_dir = fs_path_resolve(__dirname, '../../../data/temp-uploads');

// See photo_over_the_limit_is_refused_naming_the_limit.md. A refusal reaches
// /auth/status in its own words only as a UserFriendlyError (answer_error in
// create_app.js), and Sentry is sent none of those (sentry_before_send,
// sentry.test.js): the words prove both. The first two tests are the
// tester's, the photo over the limit and its control, a photo under it.
describe('Photo over the limit is refused, naming the limit | stories', function () {

    function temp_upload_count() {
        return fs.existsSync(temp_uploads_dir) ? fs.readdirSync(temp_uploads_dir).length : 0;
    }

    async function profile_save(ctx, fields) {
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        await ctx.client.post_multipart('/auth/profile', {_csrf: csrf_token, ...fields});
        return ctx.http_get_json('/auth/status');
    }

    it('Ann saves her name with a 6 MB photo from her phone, and is told it is too large and what fits', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        const before = temp_upload_count();

        const status = await profile_save(this, {
            display_name: 'Ann Lee',
            avatar: new File([Buffer.alloc(6*1024*1024, 1)], 'photo.jpg', {type: 'image/jpeg'}),
        });

        assert.strictEqual(status.error, 'This photo is too large: up to 5\u00a0MB');
        assert.strictEqual(status.display_name, null);
        assert.strictEqual(status.avatar_url, null);
        assert.strictEqual(temp_upload_count(), before);
        assert.strictEqual(this.written_logs.some(v => v.includes('MulterError')), false);
    });

    it('a photo under the limit then saves, with her name', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});
        const jpeg = await sharp({create: {width: 64, height: 64, channels: 3, background: '#5577aa'}}).jpeg().toBuffer();

        const status = await profile_save(this, {
            display_name: 'Ann Lee',
            avatar: new File([jpeg], 'small.jpg', {type: 'image/jpeg'}),
        });

        assert.strictEqual(status.error, null);
        assert.strictEqual(status.display_name, 'Ann Lee');
        assert.match(status.avatar_url, /\/auth\/uploads\/[^/]+\/avatar\.webp$/);
    });

    it('a file in another field, which the page never sends, is told too, not counted as a failure', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass'});

        const status = await profile_save(this, {
            display_name: 'Ann Lee',
            picture: new File([Buffer.from('x')], 'x.jpg', {type: 'image/jpeg'}),
        });

        assert.strictEqual(status.error, 'This upload could not be read');
        assert.strictEqual(status.display_name, null);
        assert.strictEqual(this.written_logs.some(v => v.includes('MulterError')), false);
    });

});
