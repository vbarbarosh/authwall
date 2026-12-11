const {test, expect} = require('@playwright/test');

// The docs are set in Inter, shipped with them: every reader sees the same
// letters, whatever fonts the machine has, and no font is fetched from
// anywhere but the docs' own address, so a reader's address goes to no
// third party. The text shows in a fallback until the font arrives.
const DOCS = 'http://127.0.0.1:3100';

test.describe('the docs font', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    test('the text is set in Inter, upright and italic, from the docs\' own files', async function ({page}) {
        const fonts = [];
        page.on('request', function (request) {
            if (request.resourceType() === 'font') {
                fonts.push(request.url());
            }
        });
        await page.goto(`${DOCS}/config.html`);
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter"?,/);
        expect(await page.evaluate(inter_faces)).toEqual([
            {style: 'normal', status: 'loaded', display: 'swap'},
            {style: 'italic', status: 'loaded', display: 'swap'},
        ]);
        expect(fonts.sort()).toEqual([
            `${DOCS}/static/fonts/InterVariable-Italic.woff2`,
            `${DOCS}/static/fonts/InterVariable.woff2`,
        ]);
    });

    test('the font\'s licence ships beside it', async function ({request}) {
        const response = await request.get(`${DOCS}/static/fonts/OFL.txt`);
        expect(response.status()).toBe(200);
        expect(await response.text()).toContain('SIL Open Font License, Version 1.1');
    });
});

// The page's Inter faces: their style, whether they loaded, and how the
// text shows while they load.
function inter_faces()
{
    const faces = Array.from(document.fonts).filter(v => v.family.replace(/"/g, '') === 'Inter');
    return faces.map(v => ({style: v.style, status: v.status, display: v.display}));
}
