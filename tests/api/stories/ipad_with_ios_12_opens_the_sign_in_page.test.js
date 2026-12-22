const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See ipad_with_ios_12_opens_the_sign_in_page.md.
describe('iPad with iOS 12 opens the sign-in page | stories', function () {

    it('has a script Safari 12 can read', async function () {
        await assert_page_lacks([
            /\?\.\D/, // a?.b
            /\?\?/, // a ?? b
            /(\|\||&&)=/, // a ||= b
            /\.#\w/, // this.#a
            /\b\d+_\d/, // 1_000
            /\b\d+n\b/, // 1n
            /\(\?<[=!]/, // a lookbehind
        ]);
    });

    it('has a script that calls nothing Safari 12 lacks', async function () {
        await assert_page_lacks([
            /\.(at|findLast|matchAll|replaceAll|replaceChildren|requestSubmit|toSorted)\(/,
            /\bObject\.(fromEntries|groupBy|hasOwn)\b/,
            /\bPromise\.(allSettled|any)\b/,
            /\b(globalThis|queueMicrotask|ResizeObserver|structuredClone)\b/,
        ]);
    });

    it('sets its gaps in grids', async function () {
        const page = await get_page();
        const blocks = page.match(/\{[^{}]*\}|style="[^"]*"/g);
        const gaps = blocks.filter(v => /[\s;"{]((row|column)-)?gap:/.test(v));
        assert.ok(gaps.length > 0);
        assert.deepStrictEqual(gaps.filter(v => !/display: ?(inline-)?grid/.test(v)), []);
    });

    it('has no other style Safari 12 passes over', async function () {
        await assert_page_lacks([
            /[\s;"{](aspect-ratio|inset):/,
            /\banywhere\b/,
            /\b(clamp|color-mix)\(/,
            /:(has|is|where)\(/,
            /\d[dls]v[hw]\b/,
        ]);
    });

});

async function get_page()
{
    const {data} = await axios.get('/auth/sign-in', {baseURL: config.public_url});
    assert.ok(data.includes('<script>') && data.includes('<style>'));
    return data;
}

async function assert_page_lacks(patterns)
{
    const lines = (await get_page()).split('\n');
    const newer = lines.filter(v => patterns.some(vv => vv.test(v)));
    assert.deepStrictEqual(newer, []);
}
