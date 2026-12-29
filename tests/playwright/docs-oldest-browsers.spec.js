const assert_opens_in_oldest_browsers = require('../assert_opens_in_oldest_browsers');
const {test} = require('@playwright/test');

// The documentation opens in the browsers of .browserslistrc, as the sign-in
// pages do. No browser of this suite is as old, so the pages are read as
// text, with their style and their scripts.
const DOCS = 'http://127.0.0.1:3100';

// Newer than the oldest browsers, and no harm where it is missing.
const CHECKED = [
    // iOS had no mouse to point with before 13.4, and colours no selection
    'cursor',
    'cursor: pointer',
    '::selection',
    // the browser's own colours, scrollbars, focus ring, underline and dots
    'color-scheme',
    'color-scheme: dark',
    'color-scheme: light',
    'scrollbar-color',
    'scrollbar-width',
    'scrollbar-width: thin',
    ':focus-visible',
    'text-underline-offset',
    '::marker',
    // the page moves on when a list ends, and jumps where it would glide
    'overscroll-behavior',
    'overscroll-behavior: contain',
    'scroll-behavior',
    'scroll-behavior: auto',
    '@media (prefers-reduced-motion)',
    // the key of the search stays shown on a touch screen
    '@media (hover)',
    // a long line of code ends at its last letter
    'width: fit-content',
    // in a grid it is as old as the grid
    'align-self: start',
    'justify-content: start',
    // -webkit-sticky stands above it, and the header needs none without
    // scroll-margin
    'position: sticky',
    'scroll-margin-top',
    // a click opens the menu too
    'pointerenter event',
    'pointerleave event',
    // the Copy button asks for it first
    'writeText()',
];

for (const page of ['index.html', 'config.html', 'single/index.html']) {
    test(`${page} has nothing newer than the browsers of .browserslistrc`, async function ({request}) {
        assert_opens_in_oldest_browsers(await fetch_text(request, page), {checked: CHECKED});
    });
}

test('the style and the scripts have nothing newer than the browsers of .browserslistrc', async function ({request}) {
    assert_opens_in_oldest_browsers(`<style>${await fetch_text(request, 'static/docs.css')}</style>`, {checked: CHECKED});
    for (const script of ['docs.js', 'filter1_from_spec_fuzzy.js', 'theme.js']) {
        assert_opens_in_oldest_browsers(`<script>${await fetch_text(request, `static/${script}`)}</script>`, {checked: CHECKED});
    }
});

async function fetch_text(request, path)
{
    const response = await request.get(`${DOCS}/${path}`);
    return response.text();
}
