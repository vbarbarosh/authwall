const assert = require('assert');
const assert_opens_in_oldest_browsers = require('../../assert_opens_in_oldest_browsers');
const axios = require('axios');
const config = require('../../../config');

// Newer than the oldest browsers, and no harm where it is missing.
const CHECKED = [
    // the keyboard of letters comes up, which has digits too
    '<input inputmode>',
    // iOS had no mouse to point with before 13.4
    'cursor',
    'cursor: not-allowed',
    'cursor: pointer',
    // the browser draws its own ring round the focus, and moves what moves
    ':focus-visible',
    '@media (prefers-reduced-motion)',
    // first_letter() asks for it first
    'Intl.Segmenter()',
    'segment()',
    // pat_copy_text() says that the copy failed
    'writeText()',
    // MDN counts it from the release that hides its value from the page's
    // scripts: Safari runs what carries it since 10
    '<style nonce>',
    '<script nonce>',
];

// See ipad_with_ios_12_opens_the_sign_in_page.md.
describe('iPad with iOS 12 opens the sign-in page | stories', function () {

    it('has nothing newer than the browsers of .browserslistrc', async function () {
        const {data} = await axios.get('/auth/sign-in', {baseURL: config.public_url});
        assert.match(data, /<script\b[\s\S]*<\/script>/);
        assert.match(data, /<style\b[\s\S]*<\/style>/);
        assert_opens_in_oldest_browsers(data, {checked: CHECKED});
    });

    it('names what is newer, and its line', function () {
        const page = [
            '<style>',
            '.row { display: flex; gap: 8px; width: max(50%, 100px); }',
            '.row:has(a) { display: grid; gap: 8px; overflow-wrap: anywhere; }',
            '</style>',
            '<script>',
            'const uid = user?.uid; // text.matchAll() is no call here',
            "const cleaned = text.replaceAll(' ', '');",
            "row.scrollIntoView({block: 'nearest'}); page.scrollIntoView({block: 'start'});",
            '</script>',
            '<dialog open>Saved</dialog>',
        ].join('\n');
        const oldest_versions = {chrome: 69, edge: 79, firefox: 62, ios_saf: 12, safari: 12};
        const newer = [
            'line 2: gap out of a grid is newer than the oldest chrome, edge, firefox, ios_saf, safari',
            'line 2: max() is newer than the oldest chrome, firefox',
            'line 3: :has is newer than the oldest chrome, edge, firefox, ios_saf, safari',
            'line 3: overflow-wrap on a second element is newer than the oldest ios_saf, safari',
            'line 3: overflow-wrap: anywhere is newer than the oldest chrome, edge, firefox, ios_saf, safari',
            'line 6: a?.b is newer than the oldest chrome, edge, firefox, ios_saf, safari',
            'line 7: replaceAll() is newer than the oldest chrome, edge, firefox, ios_saf, safari',
            "line 8: scrollIntoView({block: 'nearest'}) is newer than the oldest ios_saf, safari",
            'line 10: <dialog> is newer than the oldest firefox, ios_saf, safari',
            'line 10: <dialog open> is newer than the oldest firefox, ios_saf, safari',
        ];
        assert.throws(() => assert_opens_in_oldest_browsers(page, {oldest_versions}), {actual: newer});
    });

});
