const {test, expect} = require('@playwright/test');

// The docs header as the rulebook draws it: the search over the content
// column (UI-06); the links on the right and the theme switch last, the
// icons one size with no frame (UI-08); the switch shows the current theme
// (UI-02), set before the page shows (UI-04); and the page works when the
// browser blocks site data.
const DOCS = 'http://127.0.0.1:3100';

test.describe('the docs header', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const width of [375, 900, 960, 980, 1023, 1024, 1280, 1920]) {
        test(`${width}px: the switch last at the right, the icons alike, the search over the content`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            await page.goto(`${DOCS}/config.html`);
            const boxes = await page.evaluate(header_boxes);
            expect(boxes.last_class).toBe('theme-toggle');
            expect(boxes.theme.right).toBeGreaterThan(boxes.github.right);
            expect(Math.abs(boxes.theme.right - boxes.header_inner_right)).toBeLessThanOrEqual(1);
            expect([boxes.theme.width, boxes.theme.height]).toEqual([boxes.github.width, boxes.github.height]);
            expect(boxes.borders).toEqual(['0px', '0px']);
            expect(boxes.search_x).toBe(boxes.content_x);
        });
    }

    test('the switch shows the current theme and names it', async function ({page}) {
        await page.emulateMedia({colorScheme: 'light'});
        await page.goto(`${DOCS}/config.html`);
        const button = page.locator('.theme-toggle');
        await expect(button.locator('.theme-sun')).toBeVisible();
        await expect(button.locator('.theme-moon')).toBeHidden();
        await expect(button).toHaveAttribute('aria-label', 'Light theme. Switch to dark theme.');

        await button.click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        await expect(button.locator('.theme-moon')).toBeVisible();
        await expect(button.locator('.theme-sun')).toBeHidden();
        await expect(button).toHaveAttribute('aria-label', 'Dark theme. Switch to light theme.');

        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    });

    test('the theme is set before the body is parsed', async function ({page}) {
        await page.emulateMedia({colorScheme: 'dark'});
        await page.addInitScript(function () {
            new MutationObserver(function (records, observer) {
                window.theme_set_before_body = (document.body === null);
                observer.disconnect();
            }).observe(document, {attributes: true, subtree: true, attributeFilter: ['data-theme']});
        });
        await page.goto(`${DOCS}/config.html`);
        expect(await page.evaluate(() => window.theme_set_before_body)).toBe(true);
    });

    test('with site data blocked, the switch, Copy and the search still work', async function ({page}) {
        const errors = [];
        page.on('pageerror', v => errors.push(v.message));
        await page.addInitScript(function () {
            Object.defineProperty(window, 'localStorage', {get() {
                throw new DOMException('The operation is insecure.', 'SecurityError');
            }});
        });
        await page.goto(`${DOCS}/config.html`);

        await expect(page.locator('.code-copy').first()).toBeVisible();
        const theme = await page.locator('html').getAttribute('data-theme');
        await page.click('.theme-toggle');
        await expect(page.locator('html')).not.toHaveAttribute('data-theme', String(theme));
        await page.click('.search-input');
        await page.keyboard.type('sess');
        await expect(page.locator('.search-result').first()).toBeVisible();
        expect(errors).toEqual([]);
    });

});

// Where the header's parts stand, as the reader sees them.
function header_boxes()
{
    const header = document.querySelector('.site-header');
    const github = box('.github-link');
    const theme = box('.theme-toggle');
    return {
        last_class: document.querySelector('.header-actions').lastElementChild.className,
        github: {right: github.right, width: github.width, height: github.height},
        theme: {right: theme.right, width: theme.width, height: theme.height},
        header_inner_right: header.getBoundingClientRect().right - parseFloat(getComputedStyle(header).paddingRight),
        borders: ['.github-link', '.theme-toggle'].map(v => getComputedStyle(document.querySelector(v)).borderTopWidth),
        search_x: Math.round(box('.search').x),
        content_x: Math.round(box('.content').x),
    };

    function box(selector) {
        return document.querySelector(selector).getBoundingClientRect();
    }
}
