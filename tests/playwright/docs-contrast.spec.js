const {test, expect} = require('@playwright/test');

// Every text of the docs reads at 4.5 to 1 against what is behind it, 3 to 1
// when large; the chevrons and the bullets at 3 to 1 (WCAG 1.4.3, 1.4.11). In
// both themes, on the pages that hold each kind of text: tables, code and
// its words' colours, callouts, numbered lists; and in the search's results,
// the chosen row too.
const DOCS = 'http://127.0.0.1:3100';
const PAGE_FILES = ['config.html', 'overview.html', 'getting-started.html'];

test.describe('the docs read in both themes', function () {

    test.beforeEach(async function ({page}) {
        // Mermaid renders from a CDN after load and re-flows the page.
        await page.route('https://cdn.jsdelivr.net/**', v => v.abort());
    });

    for (const theme of ['light', 'dark']) {
        test(`${theme}: every text of a page reads against its background`, async function ({page}) {
            await page_set_theme(page, theme);
            for (const page_file of PAGE_FILES) {
                await page.goto(`${DOCS}/${page_file}`);
                expect(await page.evaluate(contrast_failures_of, null), page_file).toEqual([]);
            }
        });

        test(`${theme}: the search's results read, the chosen row too`, async function ({page}) {
            await page_set_theme(page, theme);
            await page.goto(`${DOCS}/config.html`);
            await page.click('.search-input');
            await page.keyboard.type('session');
            await expect(page.locator('.search-result.is-active .search-crumb')).toBeVisible();
            expect(await page.evaluate(contrast_failures_of, '.search-results')).toEqual([]);
        });
    }
});

// The theme the page opens in, as a reader's choice kept from a visit before.
async function page_set_theme(page, theme)
{
    await page.addInitScript(v => localStorage.setItem('authwall-docs-theme', v), theme);
}

// The colour pairs under their ratio, of the text and the marks in scope
// (the page by default): which, the two colours, the ratio and the one
// needed. The background is what is behind: the element's and its
// parents', one over another; or, for one placed over others, what the
// page shows under it.
function contrast_failures_of(scope)
{
    let text_node;

    const failures = [];
    const page_background = [document.documentElement, document.body].map(v => rgba_from_css(getComputedStyle(v).backgroundColor)).find(v => v[3] >= 1) ?? [255, 255, 255, 1];
    const scope_element = scope ? document.querySelector(scope) : document.body;
    const text_walker = document.createTreeWalker(scope_element, NodeFilter.SHOW_TEXT);
    const elements_seen = new Set();
    while ((text_node = text_walker.nextNode())) {
        const element = text_node.parentElement;
        if (!text_node.nodeValue.trim() || elements_seen.has(element) || element.closest('svg, script, style')) {
            continue;
        }
        elements_seen.add(element);
        if (!element.checkVisibility({opacityProperty: true, visibilityProperty: true})) {
            continue;
        }
        const style = getComputedStyle(element);
        const background = is_placed(element) ? background_from_elements_under(element) : background_from_parents(element);
        if (background) {
            check_contrast(element, style.color, background, is_large_text(style) ? 3 : 4.5);
        }
    }
    if (scope) {
        return Array.from(new Set(failures));
    }
    for (const list_item of document.querySelectorAll('.content li')) {
        const is_numbered = (list_item.parentElement.tagName === 'OL');
        check_contrast(list_item, getComputedStyle(list_item, '::marker').color, background_from_parents(list_item), is_numbered ? 4.5 : 3);
    }
    for (const chevron of document.querySelectorAll('.sidebar svg.icon-chevron')) {
        if (chevron.checkVisibility({opacityProperty: true, visibilityProperty: true})) {
            check_contrast(chevron, getComputedStyle(chevron).color, background_from_parents(chevron), 3);
        }
    }
    return Array.from(new Set(failures));

    function check_contrast(element, color, background, ratio_needed) {
        const foreground = rgba_blend(rgba_from_css(color), background);
        const ratio = contrast_ratio_of(foreground, background);
        if (ratio < ratio_needed) {
            failures.push(`${element.tagName.toLowerCase()}.${element.className.baseVal ?? element.className} "${element.textContent.trim().slice(0, 20)}" ${format_hex(foreground)} on ${format_hex(background)}: ${ratio.toFixed(2)} < ${ratio_needed}`);
        }
    }
    function background_from_parents(element) {
        const layers = [];
        for (let ancestor = element; ancestor && !(layers.length && (layers[layers.length - 1][3] >= 1)); ancestor = ancestor.parentElement) {
            layers.push(rgba_from_css(getComputedStyle(ancestor).backgroundColor));
        }
        return layers.reverse().reduce((below, layer) => rgba_blend(layer, below), page_background);
    }
    // Under an element placed over others: the elements the page shows at
    // its first letter, the topmost first; null when a panel covers it.
    function background_from_elements_under(element) {
        element.scrollIntoView({block: 'center'});
        const range = document.createRange();
        range.selectNodeContents(element);
        const rect = range.getClientRects()[0];
        const elements_at_point = document.elementsFromPoint(rect.left + Math.min(rect.width/2, 4), rect.top + (rect.height/2));
        const elements_under = elements_at_point.filter(v => !element.contains(v) && v.checkVisibility({opacityProperty: true, visibilityProperty: true}));
        if (elements_under.length && !elements_under[0].contains(element) && elements_under[0].closest('.search-results, .top-nav-flyout')) {
            return null;
        }
        const layers = [rgba_from_css(getComputedStyle(element).backgroundColor)];
        for (const element_under of elements_under) {
            layers.push(rgba_from_css(getComputedStyle(element_under).backgroundColor));
            if (layers[layers.length - 1][3] >= 1) {
                break;
            }
        }
        return layers.reverse().reduce((below, layer) => rgba_blend(layer, below), page_background);
    }
    function is_placed(element) {
        for (let ancestor = element; ancestor !== document.body; ancestor = ancestor.parentElement) {
            const style = getComputedStyle(ancestor);
            if (rgba_from_css(style.backgroundColor)[3] >= 1) {
                return false;
            }
            if ((style.position === 'absolute') || (style.position === 'fixed')) {
                return true;
            }
        }
        return false;
    }
    function is_large_text(style) {
        const font_size = parseFloat(style.fontSize);
        return (font_size >= 24) || ((font_size >= 18.66) && (Number(style.fontWeight) >= 700));
    }
    // [r, g, b, a] of a computed colour: rgb(), rgba() or color(srgb ...).
    function rgba_from_css(color) {
        const match = color.match(/\(([^)]+)\)/);
        const numbers = match ? match[1].replace(/^srgb /, '').split(/[ ,/]+/).filter(Boolean).map(Number) : [0, 0, 0, 0];
        const rgb = color.startsWith('color(') ? numbers.slice(0, 3).map(v => v*255) : numbers.slice(0, 3);
        return rgb.concat([(numbers.length > 3) ? numbers[3] : 1]);
    }
    // The colour seen of top laid over bottom, by top's opacity.
    function rgba_blend(top, bottom) {
        return [0, 1, 2].map(v => (top[v]*top[3]) + (bottom[v]*(1 - top[3]))).concat([1]);
    }
    function contrast_ratio_of(foreground, background) {
        const luminances = [luminance_of(foreground), luminance_of(background)].sort((a, b) => b - a);
        return (luminances[0] + 0.05)/(luminances[1] + 0.05);
    }
    function luminance_of(rgba) {
        const channels = rgba.slice(0, 3).map(v => v/255).map(v => ((v <= 0.04045) ? (v/12.92) : Math.pow((v + 0.055)/1.055, 2.4)));
        return (0.2126*channels[0]) + (0.7152*channels[1]) + (0.0722*channels[2]);
    }
    function format_hex(rgba) {
        return `#${rgba.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    }
}
