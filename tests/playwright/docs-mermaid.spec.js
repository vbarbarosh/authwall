const {test, expect} = require('@playwright/test');

// The diagrams are drawn by one version of Mermaid, the one they were
// checked with, never whatever the CDN holds under a tag that day: its
// classic build, fetched by a script element that names the file's hash, so
// the browser runs those bytes or none. And under Mermaid's strict security,
// so a diagram's labels stay text and its clicks run no script. A stand-in
// for Mermaid takes the CDN's place and keeps what the page asked of it.
const DOCS = 'http://127.0.0.1:3100';
const MERMAID_STAND_IN = `
window.mermaid_configs = [];
window.mermaid = {
    initialize(config) {
        window.mermaid_configs.push(config);
    },
    render(id, source) {
        return Promise.resolve({svg: '<svg class="stand-in"></svg>'});
    },
};
`;

test.describe('the docs diagrams', function () {

    test('Mermaid is fetched at one version by its hash, and a file not the one hashed is refused', async function ({page}) {
        const urls = [];
        await page.addInitScript(function () {
            window.scripts_refused = [];
            document.addEventListener('error', scripts_refused_push, true);
            function scripts_refused_push(event) {
                if (event.target.tagName === 'SCRIPT') {
                    window.scripts_refused.push(event.target.src);
                }
            }
        });
        await page.route('https://cdn.jsdelivr.net/**', function (route) {
            urls.push(route.request().url());
            return route.fulfill({contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin': '*'}, body: MERMAID_STAND_IN});
        });
        await page.goto(`${DOCS}/architecture.html`);
        await expect.poll(() => page.evaluate(() => window.scripts_refused)).toHaveLength(1);
        expect(urls).toHaveLength(1);
        expect(urls[0]).toMatch(/\/npm\/mermaid@\d+\.\d+\.\d+\/dist\/mermaid\.min\.js$/);
        const script = page.locator('head script[src*="/npm/mermaid@"]');
        await expect(script).toHaveAttribute('integrity', /^sha384-[A-Za-z0-9+/]{64}$/);
        await expect(script).toHaveAttribute('crossorigin', 'anonymous');
        expect(await page.evaluate(() => window.mermaid_configs)).toBeUndefined();
        await expect(page.locator('pre.mermaid.mermaid-rendered')).toHaveCount(0);
        await expect(page.locator('pre.mermaid').first()).toContainText('flowchart LR');
    });

    test('Mermaid draws under its strict security', async function ({page}) {
        // The browser's check of the hash is left out here, so the stand-in
        // runs and keeps what the page asked of Mermaid.
        await page.addInitScript(function () {
            Object.defineProperty(HTMLScriptElement.prototype, 'integrity', {configurable: true, set: function () {}});
        });
        await page.route('https://cdn.jsdelivr.net/**', v => v.fulfill({contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin': '*'}, body: MERMAID_STAND_IN}));
        await page.goto(`${DOCS}/architecture.html`);
        await expect(page.locator('pre.mermaid.mermaid-rendered svg.stand-in')).toHaveCount(1);
        const mermaid_configs = await page.evaluate(() => window.mermaid_configs);
        expect(mermaid_configs.map(v => v.securityLevel)).toEqual(['strict']);
    });
});
