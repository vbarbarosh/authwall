const assert = require('assert');
const fs = require('fs');
const knexfile = require('../../../knexfile');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// A small managed MySQL or PostgreSQL grants a user few connections. The
// operator sizes the database by what AUTHWALL_DB's documentation says one
// copy may open: a new size in knexfile.js fails this until the docs follow.
describe('AUTHWALL_DB documentation', function () {
    it('says how many connections a copy may open', function () {
        const text = fs.readFileSync(path.join(ROOT, 'docs/config.md'), 'utf8');
        // Its lines joined: the docs wrap wherever a sentence falls.
        const section = text.split('\n## AUTHWALL_DB\n')[1].split('\n## ')[0].replace(/\s+/g, ' ');
        for (const name of ['mysql', 'postgres']) {
            assert.ok(section.includes(`up to ${knexfile[name].pool.max} connections`), name);
        }
    });
});
