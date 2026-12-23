const assert = require('assert');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const fs_read_utf8 = require('@vbarbarosh/node-helpers/src/fs_read_utf8');
const page_view_from_html = require('./page_view_from_html');

// Code in the markup itself: a handler (onclick="…"), a style="…", a
// javascript: address. A row the script draws from a string is markup too.
const CODE_IN_MARKUP = /\s(on[a-z]+|style)\s*=\s*\\?["'`]|["'`]javascript:|setAttribute\(["'`](on|style)/i;

describe('page_view_from_html', function () {

    it('puts the nonce on each script, style and link, a tag named inside one or in a comment left alone', function () {
        const html = [
            '<!-- a <script> here -->',
            '<link rel="stylesheet" href="/auth/theme.css">',
            '<style>/* not in <script> */</style>',
            '<p>Hi</p>',
            '<SCRIPT src="/auth/theme.js"></SCRIPT>',
            '<script data-cfasync="false">html = "<style>"; // <!-- </script>',
        ].join('\n');
        assert.deepStrictEqual(page_view_from_html(html, 'n1').split('\n'), [
            '<!-- a <script> here -->',
            '<link nonce="n1" rel="stylesheet" href="/auth/theme.css">',
            '<style nonce="n1">/* not in <script> */</style>',
            '<p>Hi</p>',
            '<SCRIPT nonce="n1" src="/auth/theme.js"></SCRIPT>',
            '<script nonce="n1" data-cfasync="false">html = "<style>"; // <!-- </script>',
        ]);
    });

    // The browser leaves each out without a word to the person: a dead
    // button. The script listens instead, and a style is a class.
    it('finds no handler, no style and no javascript: address in the page\'s markup', async function () {
        const html = await fs_read_utf8(fs_path_resolve(__dirname, '../../design/public_html/spa.html'));
        const lines = html.split('\n').map((v, i) => `spa.html:${i + 1} ${v.trim()}`);
        assert.deepStrictEqual(lines.filter(v => CODE_IN_MARKUP.test(v)), []);
    });

});
