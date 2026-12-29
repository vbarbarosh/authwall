const assert = require('assert');
const config = require('../../../config');
const fs = require('fs');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const sharp = require('sharp');

// A phone stores a portrait photo as a landscape picture and an EXIF
// Orientation tag saying how to turn it; the phone, the browser and the file
// picker all show it turned. The picture below is red on top and blue at the
// bottom as seen; its pixels are stored turned the other way, with the tag.
describe('Phone photo stands upright on the profile | stories', function () {

    const width = 240;
    const height = 320;

    function picture_as_seen() {
        const px = Buffer.alloc(width*height*3);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = (y*width + x)*3;
                px.set((y < height/2) ? [220, 20, 20] : [20, 20, 220], i);
            }
        }
        return sharp(px, {raw: {width, height, channels: 3}}).png().toBuffer();
    }

    async function profile_photo(ctx, jpeg) {
        await ctx.sign_in({username: 'ann', password: 'anns-pass'});
        const {csrf_token} = await ctx.http_get_json('/auth/status');
        await ctx.client.post_multipart('/auth/profile', {_csrf: csrf_token, avatar: new File([jpeg], 'photo.jpg', {type: 'image/jpeg'})});
        const status = await ctx.http_get_json('/auth/status');
        const stored = fs_path_resolve(config.uploads_dir, status.user_slug, 'avatar.webp');
        const {data, info} = await sharp(fs.readFileSync(stored)).removeAlpha().raw().toBuffer({resolveWithObject: true});
        return {top: colour_of_band(data, info, 0, 0.2), bottom: colour_of_band(data, info, 0.8, 1)};
    }

    // A phone held upright, upside down, or turned either way: its pixels
    // stored turned back, and the tag that says how to turn them.
    for (const [orientation, stored_turn] of [[6, 270], [8, 90], [3, 180]]) {
        it(`Ann saves a photo her phone tagged Orientation ${orientation}, and her profile shows it standing, red on top`, async function () {
            const jpeg = await sharp(await picture_as_seen()).rotate(stored_turn).withMetadata({orientation}).jpeg().toBuffer();
            assert.deepStrictEqual(await profile_photo(this, jpeg), {top: 'red', bottom: 'blue'});
        });
    }

    it('the same picture already upright, with no tag, is shown as it is', async function () {
        const jpeg = await sharp(await picture_as_seen()).jpeg().toBuffer();
        assert.deepStrictEqual(await profile_photo(this, jpeg), {top: 'red', bottom: 'blue'});
    });

});

// The colour of a band of rows, `from` and `to` as shares of the height: one
// colour when nine pixels in ten are; a picture on its side has red and blue
// side by side in it.
function colour_of_band(data, info, from, to)
{
    let red = 0;
    let blue = 0;
    for (let y = Math.floor(info.height*from); y < Math.floor(info.height*to); y++) {
        for (let x = 0; x < info.width; x++) {
            const i = (y*info.width + x)*3;
            if (data[i] > data[i + 2]) {
                red++;
            }
            else {
                blue++;
            }
        }
    }
    if (red > 9*blue) {
        return 'red';
    }
    if (blue > 9*red) {
        return 'blue';
    }
    return 'red and blue';
}
