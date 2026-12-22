const assert = require('assert');
const suggestion_from_commit_title = require('./suggestion_from_commit_title');

describe('suggestion_from_commit_title', function () {

    const suggestion_by_title = {
        'security: L-02 is kept as the docs say': 'security: l-02 is kept as the docs say',
        'Docs: A Title': 'docs: a title',
        'add notes/audit-2026-12-12.md': '<scope>: add notes/audit-2026-12-12.md',
        'Merge branch \'production\'': '<scope>: merge branch \'production\'',
        'Revert "docs: a title"': '<scope>: revert "docs: a title"',
        '': '<scope>: <what changes>',
    };
    for (const [title, suggestion] of Object.entries(suggestion_by_title)) {
        it(`offers ${JSON.stringify(suggestion)} for ${JSON.stringify(title)}`, function () {
            assert.strictEqual(suggestion_from_commit_title(title), suggestion);
        });
    }

});
