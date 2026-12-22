const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const db = require('../../../db');
const fs = require('fs');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const sharp = require('sharp');

const CHANGED_MEANWHILE = 'The password changed meanwhile: sign in again';

// See refused_profile_save_leaves_the_photo_as_it_was.md. The profile form
// posted whole, as a script or a theme's page may: a photo and a password
// change in one save.
describe('A refused profile save leaves the photo as it was | stories', function () {

    // A photo of one colour, as a phone's JPEG.
    function photo_make(background) {
        return sharp({create: {width: 64, height: 64, channels: 3, background}}).jpeg().toBuffer();
    }

    async function profile_save(ctx, fields) {
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        await ctx.client.post_multipart('/auth/profile', {_csrf: csrf_token, ...fields});
        return ctx.http_get_json('/auth/status');
    }

    // Ann signed in, her blue photo saved: its file and its address.
    async function account_with_a_photo_make(ctx, params) {
        const {user_id} = await ctx.sign_in({username: 'ann', password: 'anns-pass-123', ...params});
        const status = await profile_save(ctx, {avatar: new File([await photo_make('#0000ff')], 'blue.jpg', {type: 'image/jpeg'})});
        assert.strictEqual(status.error, null);
        const path = fs_path_resolve(config.uploads_dir, status.user_slug, 'avatar.webp');
        return {user_id, path, avatar_url: status.avatar_url, webp: fs.readFileSync(path)};
    }

    // Ann's laptop and phone, each a browser signed in, her blue photo saved
    // from the laptop. The shipped bcrypt cost, as her account would have.
    async function browsers_with_a_photo_make(ctx) {
        config.bcrypt_rounds = 12;
        const {user_id} = await ctx.add_user({username: 'ann', password: 'anns-pass-123'});
        const laptop = await visitor_make();
        const phone = await visitor_make();
        assert.ok(await visitor_sign_in(laptop, 'ann', 'anns-pass-123'));
        assert.ok(await visitor_sign_in(phone, 'ann', 'anns-pass-123'));
        await laptop.request('post', '/auth/profile', form_from_fields({_csrf: laptop.csrf_token, avatar: new File([await photo_make('#0000ff')], 'blue.jpg', {type: 'image/jpeg'})}));
        const status = await status_of(laptop);
        assert.strictEqual(status.error, null);
        const path = fs_path_resolve(config.uploads_dir, status.user_slug, 'avatar.webp');
        return {user_id, laptop, phone, path, avatar_url: status.avatar_url, webp: fs.readFileSync(path)};
    }

    // Her password changed on her phone's change-password page.
    function phone_password_change(phone) {
        return phone.request('post', '/auth/change-password', {_csrf: phone.csrf_token, current_password: 'anns-pass-123', password: 'anns-pass-phone', password_confirm: 'anns-pass-phone'});
    }

    async function avatar_events_count(user_id) {
        return (await db('auth_events').where({user_id, event_type: const_auth_event.avatar_updated})).length;
    }

    function temp_uploads_count() {
        return fs.readdirSync(config.temp_uploads_dir).length;
    }

    const refusals = [
        {
            name: 'her current password typed wrong',
            error: 'Current password is incorrect',
            fields: {current_password: 'wrong', password: 'anns-new-pass', password_confirm: 'anns-new-pass'},
        },
        {
            name: 'no current password, as one who holds her session alone sends it',
            error: 'Missing fields',
            fields: {password: 'anns-new-pass', password_confirm: 'anns-new-pass'},
        },
        {
            name: 'no confirmed address to set a password with',
            error: 'Cannot set or change password without a verified email or username',
            params: {username: null, email: 'ann@authwall.test', verified: false},
            fields: {current_password: 'anns-pass-123', password: 'anns-new-pass', password_confirm: 'anns-new-pass'},
        },
        {
            name: 'a first password, before she confirmed it is her',
            error: 'Confirm it is you before setting a password',
            first_password: true,
            fields: {password: 'anns-new-pass', password_confirm: 'anns-new-pass'},
        },
    ];

    for (const refusal of refusals) {
        it(`Ann saves a new photo with ${refusal.name}: refused, her photo stays as it was`, async function () {
            const ann = await account_with_a_photo_make(this, refusal.params);
            if (refusal.first_password) {
                await db('users').where({id: ann.user_id}).update({password_hash: null});
            }

            const status = await profile_save(this, {...refusal.fields, avatar: new File([await photo_make('#ff0000')], 'red.jpg', {type: 'image/jpeg'})});

            assert.strictEqual(status.error, refusal.error);
            assert.strictEqual((await db('users').where({id: ann.user_id}).first()).avatar_url, ann.avatar_url);
            assert.ok(fs.readFileSync(ann.path).equals(ann.webp), 'the stored photo was replaced');
            assert.strictEqual(await avatar_events_count(ann.user_id), 1);
        });
    }

    // Two of Ann's browsers at once, each on a pooled connection of its own
    // as in production [concurrent], at the shipped bcrypt cost, which keeps
    // both changes in flight together: one goes through, the other is told.
    // The phone's change starts first, so the laptop's save is the one told
    // as a rule; either way, the photo is what the save that went through
    // left.
    it('Ann saves a new photo and a password on her laptop as her phone changes the password: the photo is what the save that went through left [concurrent]', async function () {
        this.timeout(60000);
        const ann = await browsers_with_a_photo_make(this);
        const avatar = new File([await photo_make('#ff0000')], 'red.jpg', {type: 'image/jpeg'});

        const changing = phone_password_change(ann.phone);
        await new Promise(v => setTimeout(v, 5));
        await ann.laptop.request('post', '/auth/profile', form_from_fields({_csrf: ann.laptop.csrf_token, current_password: 'anns-pass-123', password: 'anns-pass-laptop', password_confirm: 'anns-pass-laptop', avatar}));
        await changing;

        const errors = [(await status_of(ann.laptop)).error, (await status_of(ann.phone)).error];
        assert.ok(errors.includes(CHANGED_MEANWHILE), JSON.stringify(errors));
        if (errors[0] === CHANGED_MEANWHILE) {
            assert.ok(fs.readFileSync(ann.path).equals(ann.webp), 'the stored photo was replaced');
            assert.strictEqual(await avatar_events_count(ann.user_id), 1);
        }
        else {
            const {dominant} = await sharp(ann.path).stats();
            assert.ok((dominant.r > 200) && (dominant.b < 50), JSON.stringify(dominant));
            assert.strictEqual(await avatar_events_count(ann.user_id), 2);
        }
    });

    it('Ann removes her photo and saves a password on her laptop as her phone changes the password: the photo is what the save that went through left [concurrent]', async function () {
        this.timeout(60000);
        const ann = await browsers_with_a_photo_make(this);

        const changing = phone_password_change(ann.phone);
        await new Promise(v => setTimeout(v, 5));
        await ann.laptop.request('post', '/auth/profile', {_csrf: ann.laptop.csrf_token, remove_avatar: '1', current_password: 'anns-pass-123', password: 'anns-pass-laptop', password_confirm: 'anns-pass-laptop'});
        await changing;

        const errors = [(await status_of(ann.laptop)).error, (await status_of(ann.phone)).error];
        assert.ok(errors.includes(CHANGED_MEANWHILE), JSON.stringify(errors));
        const {avatar_url} = await db('users').where({id: ann.user_id}).first();
        if (errors[0] === CHANGED_MEANWHILE) {
            assert.strictEqual(avatar_url, ann.avatar_url);
            assert.ok(fs.readFileSync(ann.path).equals(ann.webp), 'the stored photo was removed');
        }
        else {
            assert.strictEqual(avatar_url, null);
            assert.strictEqual(fs.existsSync(fs_path_resolve(ann.path, '..')), false);
        }
    });

    it('Ann saves a file that is no image with her name: refused, her photo and name stay as they were', async function () {
        const ann = await account_with_a_photo_make(this);

        const status = await profile_save(this, {display_name: 'Ann Lee', avatar: new File([Buffer.from('not-a-real-png')], 'photo.png', {type: 'image/png'})});

        assert.strictEqual(status.error, 'Invalid image');
        assert.strictEqual(status.display_name, null);
        assert.ok(fs.readFileSync(ann.path).equals(ann.webp), 'the stored photo was replaced');
        assert.strictEqual(await avatar_events_count(ann.user_id), 1);
    });

    it('Ann saves a new photo with her password changed as it should: both are saved', async function () {
        const ann = await account_with_a_photo_make(this);

        const status = await profile_save(this, {current_password: 'anns-pass-123', password: 'anns-new-pass', password_confirm: 'anns-new-pass', avatar: new File([await photo_make('#ff0000')], 'red.jpg', {type: 'image/jpeg'})});

        assert.strictEqual(status.error, null);
        const {dominant} = await sharp(ann.path).stats();
        assert.ok((dominant.r > 200) && (dominant.b < 50), JSON.stringify(dominant));
        assert.strictEqual(await avatar_events_count(ann.user_id), 2);
        await this.assert_password({username: 'ann', password: 'anns-new-pass'});
    });

    it('Ann removes her photo: neither its file nor its folder is left', async function () {
        const ann = await account_with_a_photo_make(this);

        const status = await profile_save(this, {remove_avatar: '1'});

        assert.strictEqual(status.error, null);
        assert.strictEqual(status.avatar_url, null);
        assert.strictEqual(fs.existsSync(fs_path_resolve(ann.path, '..')), false);
    });

    it('Bea, with no photo, has a save with a new photo refused: no photo and no folder are kept for her', async function () {
        await this.sign_in({username: 'bea', password: 'beas-pass-123'});
        const before = temp_uploads_count();

        const status = await profile_save(this, {current_password: 'wrong', password: 'beas-new-pass', password_confirm: 'beas-new-pass', avatar: new File([await photo_make('#ff0000')], 'red.jpg', {type: 'image/jpeg'})});

        assert.strictEqual(status.error, 'Current password is incorrect');
        assert.strictEqual(status.avatar_url, null);
        assert.strictEqual(fs.existsSync(fs_path_resolve(config.uploads_dir, status.user_slug)), false);
        assert.strictEqual(temp_uploads_count(), before);
    });

    it('Bea saves her first photo and her name, and the photo cannot be written: the server\'s failure is told, not a bad photo, and nothing is saved', async function () {
        await this.sign_in({username: 'bea', password: 'beas-pass-123'});
        const {user_slug} = await this.http_get_json('/auth/status');
        // A folder where the file goes stops root too, as a full disk does.
        fs.mkdirSync(fs_path_resolve(config.uploads_dir, user_slug, 'avatar.webp'), {recursive: true});

        const status = await profile_save(this, {display_name: 'Bea', avatar: new File([await photo_make('#ff0000')], 'red.jpg', {type: 'image/jpeg'})});

        assert.match(status.error, /^An error occurred \[req_/);
        assert.strictEqual(status.display_name, null);
        assert.strictEqual(status.avatar_url, null);
    });

    const photo_refusals = [
        {name: 'a file that is no image', error: 'Invalid image', avatar: new File([Buffer.from('not-a-real-png')], 'photo.png', {type: 'image/png'})},
        {name: 'a photo over the limit', error: 'This photo is too large: up to 5 MB', avatar: new File([Buffer.alloc(6*1024*1024, 1)], 'photo.jpg', {type: 'image/jpeg'})},
        {name: 'a text file', error: 'Invalid file type', avatar: new File([Buffer.from('hello')], 'notes.txt', {type: 'text/plain'})},
        {name: 'a form token of another page', error: 'Invalid CSRF Token', csrf_token: 'wrong-token', avatar: new File([Buffer.from('not-a-real-png')], 'photo.png', {type: 'image/png'})},
    ];

    for (const refusal of photo_refusals) {
        it(`Bea, with no photo, saves ${refusal.name}: refused, no folder and no temporary file are left`, async function () {
            await this.sign_in({username: 'bea', password: 'beas-pass-123'});
            const before = temp_uploads_count();
            const {csrf_token, user_slug} = await this.http_get_json('/auth/status');

            await this.client.post_multipart('/auth/profile', {_csrf: refusal.csrf_token ?? csrf_token, display_name: 'Bea', avatar: refusal.avatar});

            const status = await this.http_get_json('/auth/status');
            assert.strictEqual(status.error, refusal.error);
            assert.strictEqual(status.avatar_url, null);
            assert.strictEqual(fs.existsSync(fs_path_resolve(config.uploads_dir, user_slug)), false);
            assert.strictEqual(temp_uploads_count(), before);
        });
    }

});

// A browser of its own: its cookies, and the form's token of its session.
async function visitor_make()
{
    const cookie_by_name = new Map();
    const out = {
        csrf_token: null,
        request: async function (method, url, data) {
            const headers = {Cookie: Array.from(cookie_by_name.values()).join('; ')};
            const answer = await axios({method, url, data, baseURL: config.public_url, maxRedirects: 0, validateStatus: () => true, headers});
            for (const set_cookie of answer.headers['set-cookie'] ?? []) {
                const pair = set_cookie.split(';')[0];
                cookie_by_name.set(pair.split('=')[0], pair);
            }
            return answer;
        },
    };
    out.csrf_token = (await out.request('get', '/auth/status')).data.csrf_token;
    return out;
}

async function visitor_sign_in(visitor, username, password)
{
    await visitor.request('post', '/auth/sign-in', {username, password, _csrf: visitor.csrf_token});
    const status = await status_of(visitor);
    visitor.csrf_token = status.csrf_token;
    return status.authenticated;
}

async function status_of(visitor)
{
    return (await visitor.request('get', '/auth/status')).data;
}

// The profile form as a browser posts it with a file: multipart.
function form_from_fields(fields)
{
    const out = new FormData();
    for (const [name, value] of Object.entries(fields)) {
        out.append(name, value);
    }
    return out;
}
