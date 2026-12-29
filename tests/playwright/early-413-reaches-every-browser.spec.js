const sign_in_as_seeded_user = require('./sign_in_as_seeded_user');
const {test, expect} = require('@playwright/test');

const UPLOAD_SIZE = 5*1024*1024;

// See tests/api/stories/safari_gets_the_apps_413_to_an_upload.md.
test.describe('an app refusing an upload at once', function () {

    test('each upload, one at a time, gets the app\'s 413', async function ({page}) {
        await sign_in_as_seeded_user(page);
        const answers = await uploads(page, 10, 1);
        expect(answers).toEqual(Array(10).fill('413 too big'));
    });

    test('ten uploads at once each get the app\'s 413', async function ({page}) {
        await sign_in_as_seeded_user(page);
        const answers = await uploads(page, 1, 10);
        expect(answers).toEqual(Array(10).fill('413 too big'));
    });

});

// Rounds of uploads to the app's /refuses-uploads, so many at once in each:
// what each got, its status and body, or the browser's error.
async function uploads(page, rounds, at_once)
{
    return page.evaluate(uploads_send, {rounds, at_once, size: UPLOAD_SIZE});

    async function uploads_send({rounds, at_once, size}) {
        const body = new Uint8Array(size);
        const out = [];
        for (let i = 0; i < rounds; i++) {
            const answers = await Promise.all(Array.from({length: at_once}, upload));
            out.push(...answers);
        }
        return out;
        async function upload() {
            try {
                const response = await fetch('/refuses-uploads', {method: 'POST', body});
                return `${response.status} ${await response.text()}`;
            }
            catch (error) {
                return `error ${error.message}`;
            }
        }
    }
}
