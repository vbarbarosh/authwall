const fs = require('fs');
const path = require('path');
const {test, expect} = require('@playwright/test');

// No docs page scrolls sideways on a phone or a tablet: a heading or a
// paragraph with a word longer than the column, a setting's name or a URL in
// code, breaks it inside the column. A table keeps its words whole and
// scrolls on its own (UI-21).
const DOCS = 'http://127.0.0.1:3100';
const DOCS_ROOT = path.resolve(__dirname, '../../build/docs');
// What a crowd is measured by: the sidebar's entries, group titles and
// chevrons; and what it must come to.
const SIDEBAR_ITEMS = '.sidebar .nav-link, .sidebar .nav-group-title > span, .sidebar .icon-chevron';
const CLEAR = {sideways: false, outside: [], overlaps: []};
// The top bar's parts: the menu button, the brand, the search, the section
// links, the mode link and the icons; those of the width shown. The menu
// button stands in the bar's padding, its icon in line with the text below,
// so they are measured against the bar's edges.
const HEADER_ITEMS = '.menu-toggle, .brand-group, .search, .top-nav-link, .mode-link, .header-actions > *';

test.describe('the docs on a narrow screen', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const width of [375, 761]) {
        test(`${width}px: no page is wider than the window`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            const names = fs.readdirSync(DOCS_ROOT).filter(v => v.endsWith('.html'));
            expect(names).toContain('config.html');
            for (const name of names) {
                await page.goto(`${DOCS}/${name}`);
                const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
                expect(sizes[0], name).toBeLessThanOrEqual(sizes[1]);
            }
        });
    }

    // The table scrolls in the box it stands in, which Tab reaches.
    test('375px: a table keeps its words whole and scrolls on its own', async function ({page}) {
        await page.setViewportSize({width: 375, height: 700});
        await page.goto(`${DOCS}/config.html`);
        const table = await page.evaluate(function () {
            const el = document.querySelector('.content .table-scroll');
            // A code with no space and no hyphen, where a line may break, is one
            // word: broken mid-word, it would take two lines.
            const words = Array.from(el.querySelectorAll('td code')).filter(v => !/[\s-]/.test(v.textContent));
            return {scrolls: el.scrollWidth > el.clientWidth, words: words.length > 0, broken: words.filter(v => v.getClientRects().length > 1).map(v => v.textContent)};
        });
        expect(table).toEqual({scrolls: true, words: true, broken: []});
    });

});

// The crowded states: a long sidebar entry, a long setting's name in "On
// this page", a callout with a word that never breaks, the drawer open on a
// 320px phone, the Reference menu open. Each stays inside its own box,
// overlaps nothing beside it, and never widens the page.
test.describe('the docs crowded', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const width of [1280, 320]) {
        test(`${width}px: a long sidebar entry wraps inside the sidebar`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            await page.goto(`${DOCS}/config.html`);
            if (width < 1024) {
                await drawer_open(page);
            }
            await page.evaluate(sidebar_crowd);
            await animations_done(page);
            expect(await page.evaluate(layout_of, {items: SIDEBAR_ITEMS, frame: '.sidebar'})).toEqual(CLEAR);
            expect(await page.evaluate(layout_of, {items: '.sidebar', frame: 'html'})).toEqual(CLEAR);
        });
    }

    test('320px: the open drawer holds every group inside the window', async function ({page}) {
        await page.setViewportSize({width: 320, height: 640});
        await page.goto(`${DOCS}/config.html`);
        await drawer_open(page);
        await page.evaluate(sidebar_open_all);
        await animations_done(page);
        expect(await page.evaluate(layout_of, {items: SIDEBAR_ITEMS, frame: '.sidebar'})).toEqual(CLEAR);
        expect(await page.evaluate(layout_of, {items: '.sidebar', frame: 'html'})).toEqual(CLEAR);
    });

    test('1280px: a long setting\'s name in "On this page" wraps inside its column', async function ({page}) {
        await page.setViewportSize({width: 1280, height: 700});
        await page.goto(`${DOCS}/config.html`);
        expect(await page.evaluate(layout_of, {items: '.toc .toc-link', frame: '.toc', apart: '.content'})).toEqual(CLEAR);
        await page.evaluate(toc_crowd);
        expect(await page.evaluate(layout_of, {items: '.toc .toc-link', frame: '.toc', apart: '.content'})).toEqual(CLEAR);
    });

    for (const width of [1280, 375]) {
        test(`${width}px: a callout with a word that never breaks stays in the column`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            await page.goto(`${DOCS}/config.html`);
            await page.evaluate(callout_crowd);
            expect(await page.evaluate(layout_of, {items: '.alert', frame: '.doc-content'})).toEqual(CLEAR);
            expect(await page.evaluate(layout_of, {items: '.alert > *', frame: '.alert'})).toEqual(CLEAR);
        });
    }

    for (const width of [320, 768, 960, 980, 1000, 1023, 1024, 1100, 1280]) {
        test(`${width}px: the top bar's parts stand apart inside it`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            await page.goto(`${DOCS}/config.html`);
            await page.evaluate(() => document.fonts.ready);
            expect(await page.evaluate(layout_of, {items: HEADER_ITEMS, frame: '.site-header', edge: 'border'})).toEqual(CLEAR);
        });
    }

    for (const width of [1024, 1280]) {
        test(`${width}px: the open Reference menu stays in the window`, async function ({page}) {
            await page.setViewportSize({width, height: 700});
            await page.goto(`${DOCS}/config.html`);
            await page.getByRole('button', {name: 'Reference'}).click();
            await expect(page.locator('.top-nav-flyout')).toBeVisible();
            expect(await page.evaluate(layout_of, {items: '.top-nav-item', frame: '.top-nav-flyout'})).toEqual(CLEAR);
            expect(await page.evaluate(layout_of, {items: '.top-nav-flyout', frame: 'html'})).toEqual(CLEAR);
        });
    }
});

// The groups opened turn their chevrons; a crowd is measured once they
// stand still.
async function animations_done(page)
{
    await page.evaluate(() => Promise.all(document.getAnimations().map(v => v.finished)));
}

// The drawer opened by its button, once it has slid in.
async function drawer_open(page)
{
    await page.click('.menu-toggle');
    await expect.poll(() => page.evaluate(() => document.querySelector('.sidebar').getBoundingClientRect().left)).toBe(0);
}

// Every group of the sidebar open.
function sidebar_open_all()
{
    for (const details of document.querySelectorAll('.sidebar details')) {
        details.open = true;
    }
}

// Every group open, and two entries named at length, one beside the
// chevron of its pages: words, then a setting's name that never breaks.
function sidebar_crowd()
{
    for (const details of document.querySelectorAll('.sidebar details')) {
        details.open = true;
    }
    const title = 'Deployment examples behind nginx, Caddy and Traefik, AUTHWALL_PERSONAL_ACCESS_TOKENS_FOR_EVERY_CLIENT_OF_THE_API';
    document.querySelector('.sidebar a[href="examples/index.html"]').textContent = title;
    document.querySelector('.sidebar a[href="errors.html"]').textContent = title;
}

// A setting's name longer than the column, one word, first in the list.
function toc_crowd()
{
    document.querySelector('.toc .toc-link').textContent = 'AUTHWALL_PERSONAL_ACCESS_TOKENS_FOR_EVERY_CLIENT_OF_THE_API_AND_ITS_SCRIPTS';
}

// The first callout gains a word of 300 letters.
function callout_crowd()
{
    const paragraph = document.createElement('p');
    paragraph.textContent = `See ${'X'.repeat(300)} first.`;
    document.querySelector('.alert').appendChild(paragraph);
}

// Where a crowd stands: whether the page scrolls sideways, which items
// stand outside the frame's content box (its border box with edge
// 'border'), which overlap another item or one of the boxes they must stay
// apart from.
function layout_of({items, frame, apart, edge = 'content'})
{
    const frame_element = document.querySelector(frame);
    const style = getComputedStyle(frame_element);
    const box = frame_element.getBoundingClientRect();
    const inset_left = (edge === 'content') ? parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) : 0;
    const inset_right = (edge === 'content') ? parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight) : 0;
    const left = box.left + inset_left;
    const right = box.right - inset_right;
    const elements = Array.from(document.querySelectorAll(items)).filter(v => v.checkVisibility());
    const others = apart ? Array.from(document.querySelectorAll(apart)) : [];
    const outside = [];
    const overlaps = [];
    for (let i = 0, ii = elements.length; i < ii; ++i) {
        const rect = elements[i].getBoundingClientRect();
        if ((rect.left < left - 1) || (rect.right > right + 1)) {
            outside.push(elements[i].textContent.slice(0, 40));
        }
        for (let j = i + 1, jj = elements.length; j < jj; ++j) {
            if (is_overlap(rect, elements[j].getBoundingClientRect())) {
                overlaps.push([elements[i].textContent.slice(0, 40), elements[j].textContent.slice(0, 40)]);
            }
        }
        for (const other of others) {
            if (is_overlap(rect, other.getBoundingClientRect())) {
                overlaps.push([elements[i].textContent.slice(0, 40), apart]);
            }
        }
    }
    return {sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth, outside, overlaps};

    function is_overlap(a, b) {
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return (x > 1) && (y > 1);
    }
}
