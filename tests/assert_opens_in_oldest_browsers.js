const assert = require('assert');
const fs = require('fs');
const path = require('path');

// The first version of each browser that knows the feature, by MDN's
// browser-compat-data.
const FEATURES = [
    {name: 'a?.b', pattern: /\?\.\D/g, chrome: 80, edge: 80, firefox: 74, ios_saf: 13.4, safari: 13.1},
    {name: 'a ?? b', pattern: /\?\?/g, chrome: 80, edge: 80, firefox: 72, ios_saf: 13.4, safari: 13.1},
    {name: 'a ||= b', pattern: /(\|\||&&)=/g, chrome: 85, edge: 85, firefox: 79, ios_saf: 14, safari: 14},
    {name: 'a.#b', pattern: /\.#\w/g, chrome: 74, edge: 79, firefox: 90, ios_saf: 14.5, safari: 14.1},
    {name: '1_000', pattern: /\b\d+_\d/g, chrome: 75, edge: 79, firefox: 70, ios_saf: 13, safari: 13},
    {name: '1n', pattern: /\b\d+n\b/g, chrome: 67, edge: 79, firefox: 68, ios_saf: 14, safari: 14},
    {name: '(?<=a)', pattern: /\(\?<[=!]/g, chrome: 62, edge: 79, firefox: 78, ios_saf: 16.4, safari: 16.4},
    {name: 'at()', pattern: /\.at\(/g, chrome: 92, edge: 92, firefox: 90, ios_saf: 15.4, safari: 15.4},
    {name: 'findLast()', pattern: /\.findLast\(/g, chrome: 97, edge: 97, firefox: 104, ios_saf: 15.4, safari: 15.4},
    {name: 'matchAll()', pattern: /\.matchAll\(/g, chrome: 73, edge: 79, firefox: 67, ios_saf: 13, safari: 13},
    {name: 'replaceAll()', pattern: /\.replaceAll\(/g, chrome: 85, edge: 85, firefox: 77, ios_saf: 13.4, safari: 13.1},
    {name: 'replaceChildren()', pattern: /\.replaceChildren\(/g, chrome: 86, edge: 86, firefox: 78, ios_saf: 14, safari: 14},
    {name: 'requestSubmit()', pattern: /\.requestSubmit\(/g, chrome: 76, edge: 79, firefox: 75, ios_saf: 16, safari: 16},
    {name: 'toSorted()', pattern: /\.toSorted\(/g, chrome: 110, edge: 110, firefox: 115, ios_saf: 16, safari: 16},
    {name: 'Object.fromEntries()', pattern: /\bObject\.fromEntries\b/g, chrome: 73, edge: 79, firefox: 63, ios_saf: 12.2, safari: 12.1},
    {name: 'Object.groupBy()', pattern: /\bObject\.groupBy\b/g, chrome: 117, edge: 117, firefox: 119, ios_saf: 17.4, safari: 17.4},
    {name: 'Object.hasOwn()', pattern: /\bObject\.hasOwn\b/g, chrome: 93, edge: 93, firefox: 92, ios_saf: 15.4, safari: 15.4},
    {name: 'Promise.allSettled()', pattern: /\bPromise\.allSettled\b/g, chrome: 76, edge: 79, firefox: 71, ios_saf: 13, safari: 13},
    {name: 'Promise.any()', pattern: /\bPromise\.any\b/g, chrome: 85, edge: 85, firefox: 79, ios_saf: 14, safari: 14},
    {name: 'ResizeObserver', pattern: /\bResizeObserver\b/g, chrome: 64, edge: 79, firefox: 69, ios_saf: 13.4, safari: 13.1},
    {name: 'globalThis', pattern: /\bglobalThis\b/g, chrome: 71, edge: 79, firefox: 65, ios_saf: 12.2, safari: 12.1},
    {name: 'queueMicrotask()', pattern: /\bqueueMicrotask\b/g, chrome: 71, edge: 79, firefox: 69, ios_saf: 12.2, safari: 12.1},
    {name: 'structuredClone()', pattern: /\bstructuredClone\b/g, chrome: 98, edge: 98, firefox: 94, ios_saf: 15.4, safari: 15.4},
    {name: 'gap out of a grid', pattern: /\{(?![^{}]*display: ?(inline-)?grid)[^{}]*[\s;{]((row|column)-)?gap:/g, chrome: 84, edge: 84, firefox: 63, ios_saf: 14.5, safari: 14.1},
    {name: 'gap out of a grid', pattern: /style="(?![^"]*display: ?(inline-)?grid)[^"]*[\s;"]((row|column)-)?gap:/g, chrome: 84, edge: 84, firefox: 63, ios_saf: 14.5, safari: 14.1},
    {name: 'aspect-ratio', pattern: /[\s;"{]aspect-ratio:/g, chrome: 88, edge: 88, firefox: 89, ios_saf: 15, safari: 15},
    {name: 'inset', pattern: /[\s;"{]inset:/g, chrome: 87, edge: 87, firefox: 66, ios_saf: 14.5, safari: 14.1},
    {name: 'overflow-wrap: anywhere', pattern: /\banywhere\b/g, chrome: 80, edge: 80, firefox: 65, ios_saf: 15.4, safari: 15.4},
    {name: 'clamp()', pattern: /\bclamp\(/g, chrome: 79, edge: 79, firefox: 75, ios_saf: 13.4, safari: 13.1},
    {name: 'color-mix()', pattern: /\bcolor-mix\(/g, chrome: 111, edge: 111, firefox: 113, ios_saf: 16.2, safari: 16.2},
    {name: ':has()', pattern: /:has\(/g, chrome: 105, edge: 105, firefox: 121, ios_saf: 15.4, safari: 15.4},
    {name: ':is(), :where()', pattern: /:(is|where)\(/g, chrome: 88, edge: 88, firefox: 78, ios_saf: 14, safari: 14},
    {name: '1dvh', pattern: /\d[dls]v[hw]\b/g, chrome: 108, edge: 108, firefox: 101, ios_saf: 15.4, safari: 15.4},
];

// Nothing in `text`, a page, a script or a style, is newer than the browsers
// of .browserslistrc. No browser of the browser suite is as old, so the text
// itself is searched for the features one of them lacks.
function assert_opens_in_oldest_browsers(text)
{
    const oldest_versions = read_oldest_versions();
    const newer = [];
    for (const feature of FEATURES) {
        const browsers = Object.keys(oldest_versions).filter(v => oldest_versions[v] < feature[v]);
        if (browsers.length) {
            for (const {index} of text.matchAll(feature.pattern)) {
                const line = text.slice(0, index).split('\n').length;
                newer.push(`line ${line}: ${feature.name} is newer than the oldest ${browsers.join(', ')}`);
            }
        }
    }
    assert.deepStrictEqual(newer, []);
}

// {chrome: 69, …}: each browser of FEATURES has its line, `chrome >= 69`, and
// no other line stands there, for it would hold nothing.
function read_oldest_versions()
{
    const out = {};
    const content = fs.readFileSync(path.join(__dirname, '../.browserslistrc'), 'utf8');
    for (const line of content.split('\n').filter(v => v && !v.startsWith('#'))) {
        assert.match(line, /^(chrome|edge|firefox|ios_saf|safari) >= \d+(\.\d+)?$/);
        const [browser, version] = line.split(' >= ');
        out[browser] = Number(version);
    }
    assert.deepStrictEqual(Object.keys(out).sort(), ['chrome', 'edge', 'firefox', 'ios_saf', 'safari']);
    return out;
}

module.exports = assert_opens_in_oldest_browsers;
