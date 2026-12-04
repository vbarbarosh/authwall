const assert = require('assert');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const fs_read_utf8 = require('@vbarbarosh/node-helpers/src/fs_read_utf8');
const pkg = require('../../package.json');
const release_from_page = require('./release_from_page');

describe('release_from_page', function () {

    it('reads the release a page names', function () {
        assert.strictEqual(release_from_page('<head>\n  <meta name="authwall-version" content="1.17.3">\n</head>'), '1.17.3');
    });

    it('answers null for a page that names none', function () {
        assert.strictEqual(release_from_page('<head>\n  <meta charset="utf-8">\n</head>'), null);
    });

    // bin/release writes it with the version it bumps.
    it('reads this release from the shipped page', async function () {
        const html = await fs_read_utf8(fs_path_resolve(__dirname, '../../design/public_html/spa.html'));
        assert.strictEqual(release_from_page(html), pkg.version);
    });

});
