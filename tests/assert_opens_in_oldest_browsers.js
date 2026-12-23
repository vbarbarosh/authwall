const assert = require('assert');
const fs = require('fs');
const mdn = require('@mdn/browser-compat-data');
const path = require('path');

const {api, css, html, javascript} = mdn;

// Newer syntax has no name to look up: how it looks in a script or a style,
// and where MDN's table has it.
const SCRIPT_SYNTAX = [
    {name: 'a?.b', pattern: /\?\.\D/g, entry: javascript.operators.optional_chaining},
    {name: 'a ?? b', pattern: /\?\?(?!=)/g, entry: javascript.operators.nullish_coalescing},
    {name: 'a ||= b', pattern: /(\|\||&&|\?\?)=/g, entry: javascript.operators.logical_or_assignment},
    {name: 'import()', pattern: /\bimport\(/g, entry: javascript.operators.import},
    {name: '1_000', pattern: /\b\d+_\d/g, entry: javascript.grammar.numeric_separators},
    {name: '1n', pattern: /\b\d+n\b/g, entry: javascript.builtins.BigInt},
    {name: 'class A { b = 1 }', pattern: /\bclass( \w+)?( extends [\w.]+)?\s*\{\s*(static )?[\w$#]+\s*[=;]/g, entry: javascript.classes.public_class_fields},
    {name: 'a.#b', pattern: /\.#\w/g, entry: javascript.classes.private_class_fields},
    {name: '/(?<=a)/', pattern: /\(\?<[=!]/g, entry: javascript.regular_expressions.lookbehind_assertion},
    {name: '/(?<a>b)/', pattern: /\(\?<\w/g, entry: javascript.regular_expressions.named_capturing_group},
    {name: '/\\p{L}/', pattern: /\\p\{/gi, entry: javascript.regular_expressions.unicode_character_class_escape},
    {name: '/a/s', pattern: /\/[gimuy]*s[gimuy]*(?=[\s,;.)\]])/g, entry: javascript.builtins.RegExp.dotAll},
    // An object says true to a browser that knows none here: the row goes to
    // the top, and the page with it.
    {name: "scrollIntoView({block: 'nearest'})", pattern: /\.scrollIntoView\(\{[^}]*block: '(?!start')/g, entry: api.Element.scrollIntoView.options_parameter},
];
const STYLE_SYNTAX = [
    {name: 'gap out of a grid', pattern: /\{(?![^{}]*display: ?(inline-)?grid)[^{}]*[\s;{]((row|column)-)?gap:/g, entry: css.properties.gap.flex_context},
    {name: 'gap out of a grid', pattern: /style="(?![^"]*display: ?(inline-)?grid)[^"]*[\s;"]((row|column)-)?gap:/g, entry: css.properties.gap.flex_context},
    {name: '1dvh', pattern: /\d[dls]v([bhiw]|min|max)\b/g, entry: css.types.length.viewport_percentage_units_dynamic},
    {name: 'rgb(0 0 0)', pattern: /\b(rgb|hsl)a?\([^,()]+\)/g, entry: css.types.color.rgb.space_separated_parameters},
    {name: ':not(a, b)', pattern: /:not\([^()]*,/g, entry: css.selectors.not.selector_list},
    {name: 'a { &:hover {} }', pattern: /&/g, entry: css.selectors.nesting},
    {name: '@media (width < 600px)', pattern: /@media[^{]*[<>]/g, entry: css['at-rules'].media.range_syntax},
    // Safari 15.6 keeps it on the first of several like elements alone, 16.5
    // on each; word-wrap, its older name, holds on each in both.
    {name: 'overflow-wrap on a second element', pattern: /(?<![\w-])overflow-wrap:/g, entry: entry_with_safari(css.properties['overflow-wrap'], '16.5')},
];

// text.matchAll( does not say whose method it is, so all of that name count;
// the language's own go first: a browser's Cache has a matchAll() too.
const entries_by_method = new Map([...entries_by_method_from_types({...api, ...javascript.builtins.Intl}), ...entries_by_method_from_types(javascript.builtins)]);
const entry_by_css_function = entry_by_css_function_from_types(css.types);

// Nothing in the page is newer than the browsers of .browserslistrc, by the
// table MDN keeps of what each browser knows since when. No browser of the
// browser suite is as old, so the page is read as text. `checked` names what
// may be newer there: harmless where it is missing, or behind a check.
function assert_opens_in_oldest_browsers(page, {checked = [], oldest_versions = read_oldest_versions()} = {})
{
    const newer = [];
    for (const {index, name, entries} of features_from_page(page)) {
        const browsers = Object.keys(oldest_versions).filter(v => !entries.some(vv => is_known(vv, v, oldest_versions[v])));
        if (browsers.length && !checked.includes(name)) {
            const line = page.slice(0, index).split('\n').length;
            newer.push(`line ${line}: ${name} is newer than the oldest ${browsers.join(', ')}`);
        }
    }
    assert.deepStrictEqual(newer, []);
}

// {chrome: 69, …}: each browser of the check has its line, `chrome >= 69`,
// and no other line stands there, for it would hold nothing.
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

// That version of the browser has the feature, whole or in part, under its
// own name and with nothing to turn on.
function is_known(entry, browser, version)
{
    const {support} = entry.__compat;
    const spans = [].concat((browser === 'ios_saf') ? support.safari_ios : support[browser]).filter(v => !v.flags && !v.prefix && !v.alternative_name);
    return spans.some(v => (version_from_mdn(v.version_added) <= version) && !(version_from_mdn(v.version_removed) <= version));
}

// MDN's entry, its Safari put right by trial.
function entry_with_safari(entry, version_added)
{
    const {support} = entry.__compat;
    return {__compat: {support: {...support, safari: {version_added}, safari_ios: {version_added}}}};
}

// '13.1', '≤79', false where there is none: NaN, which is before nothing.
function version_from_mdn(value)
{
    return Number.parseFloat(String(value).replace('≤', ''));
}

// What the page uses and the table has, in the page's order.
function features_from_page(page)
{
    const script = blank_except(page, /(?<=<script\b[^>]*>)[\s\S]*?(?=<\/script>)/g).replace(/\/\*[\s\S]*?\*\/|(?<![:'"\\])\/\/.*/g, blank);
    const style = blank_except(page, /(?<=<style\b[^>]*>)[\s\S]*?(?=<\/style>)|style="[^"]*"/g).replace(/\/\*[\s\S]*?\*\//g, blank);
    const out = [];

    function add(index, name, entries) {
        const entries_known = entries.filter(v => v && v.__compat);
        if (entries_known.length) {
            out.push({index, name, entries: entries_known});
        }
    }

    function add_declaration(index, property, value) {
        const words = css.properties[property] || {};
        add(index, property, [words]);
        for (const [word] of value.matchAll(/(?<![\w(#.-])[a-z][a-z-]*(?![\w(-])/g)) {
            add(index, `${property}: ${word}`, [words[word]]);
        }
    }

    // <dialog>, <input inputmode
    for (const {index, 1: tag, 2: rest} of page.matchAll(/<([a-z]\w*)((?:\s+[a-z-]+(?:="[^"]*")?)*)/g)) {
        const attributes = html.elements[tag] || {};
        add(index, `<${tag}>`, [attributes]);
        for (const name of rest.replace(/="[^"]*"/g, '').split(/\s+/)) {
            add(index, `<${tag} ${name}>`, [attributes[name] || html.global_attributes[name]]);
        }
    }

    for (const {name, pattern, entry} of SCRIPT_SYNTAX) {
        for (const {index} of script.matchAll(pattern)) {
            out.push({index, name, entries: [entry]});
        }
    }
    // text.matchAll(, Object.fromEntries(
    for (const {index, 1: type, 2: method} of script.matchAll(/(?:\b([A-Z]\w*))?\.(\w+)(?=\()/g)) {
        const methods = javascript.builtins[type] || api[type] || {};
        const entry = methods[method] || methods[`${method}_static`];
        if (entry) {
            add(index, `${type}.${method}()`, [entry]);
        }
        else {
            add(index, `${method}()`, entries_by_method.get(method) || []);
        }
    }
    // structuredClone(, new ResizeObserver(, globalThis
    for (const {index, 0: name} of script.matchAll(/(?<![\w$.'"-])(\w+(?=\()|globalThis\b|[A-Z]\w*(?=\.\w))/g)) {
        add(index, name, [javascript.builtins[name] || api[name] || api.Window[name]]);
    }
    // addEventListener('pointerdown'
    for (const {index, 1: name} of script.matchAll(/addEventListener\('(\w+)'/g)) {
        add(index, `${name} event`, entries_by_method.get(`${name}_event`) || []);
    }
    // element.style.overflowWrap = 'anywhere'
    for (const {index, 1: key, 2: value} of script.matchAll(/\.style\.(\w+) = '([^']*)'/g)) {
        add_declaration(index, key.replace(/[A-Z]/g, v => `-${v.toLowerCase()}`), value);
    }

    for (const {name, pattern, entry} of STYLE_SYNTAX) {
        for (const {index} of style.matchAll(pattern)) {
            out.push({index, name, entries: [entry]});
        }
    }
    // position: sticky
    for (const {index, 1: property, 2: value} of style.matchAll(/([\w-]+)\s*:\s*([^;{}"']+)(?=[;}"'])/g)) {
        add_declaration(index, property, value);
    }
    // max(, 1lh, @container, (prefers-reduced-motion, :focus-visible
    for (const {index, 1: name} of style.matchAll(/(?<![\w-])([a-z][a-z-]*)\(/g)) {
        add(index, `${name}()`, [entry_by_css_function.get(name)]);
    }
    for (const {index, 1: name} of style.matchAll(/\d([a-z]+)\b/g)) {
        add(index, `1${name}`, [css.types.length[name]]);
    }
    for (const {index, 1: name} of style.matchAll(/@([a-z-]+)/g)) {
        add(index, `@${name}`, [css['at-rules'][name]]);
    }
    for (const {index, 1: name} of style.matchAll(/\(([a-z-]+)(?=[:)])/g)) {
        add(index, `@media (${name})`, [css['at-rules'].media[name]]);
    }
    for (const {index, 0: selector, 1: name} of style.replace(/style="[^"]*"/g, blank).matchAll(/::?([a-z][a-z-]*)(?=[^{};]*\{)/g)) {
        add(index, selector, [css.selectors[name]]);
    }

    out.sort((a, b) => a.index - b.index);
    return out;
}

// The parts the pattern finds, the rest blanked: a place in the text stays a
// place in the page.
function blank_except(page, pattern)
{
    let end = 0;

    const parts = [];
    for (const {index, 0: part} of page.matchAll(pattern)) {
        parts.push(blank(page.slice(end, index)), part);
        end = index + part.length;
    }
    parts.push(blank(page.slice(end)));
    return parts.join('');
}

function blank(text)
{
    return text.replace(/\S/g, ' ');
}

function entries_by_method_from_types(types)
{
    const out = new Map();
    for (const methods of Object.values(types)) {
        for (const [method, entry] of Object.entries(methods)) {
            out.set(method, [...(out.get(method) || []), entry]);
        }
    }
    return out;
}

// A function stands at any depth of the table: color.color-mix, clamp.
function entry_by_css_function_from_types(types)
{
    const out = new Map();
    for (const [name, entry] of Object.entries(types)) {
        if (name !== '__compat') {
            for (const [name2, entry2] of [[name, entry], ...entry_by_css_function_from_types(entry)]) {
                out.set(name2, out.get(name2) || entry2);
            }
        }
    }
    return out;
}

module.exports = assert_opens_in_oldest_browsers;
