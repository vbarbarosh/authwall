const assert = require('assert');
const problems_from_commit_title = require('./problems_from_commit_title');

describe('problems_from_commit_title', function () {

    const titles_taken = [
        'docs: what a sign-out ends at once, and who a cookie domain reaches',
        'access rules: a deny list names what it takes',
        'sign-in: a mailed link comes back to the app it began on',
        'bin/release: one tag a release',
        'release: v1.17.4',
        'notes: the 2026-12-12 audit’s register',
        `docs: ${'a'.repeat(66)}`,
        'fixup! Docs: Anything At All',
        'squash! docs: a title',
        'amend! docs: a title',
    ];
    for (const title of titles_taken) {
        it(`takes ${JSON.stringify(title)}`, function () {
            assert.deepStrictEqual(problems_from_commit_title(title), []);
        });
    }

    const rules_by_title = {
        '': ['GIT-01'],
        'add notes/audit-2026-12-12.md': ['GIT-01'],
        'confirm, email change: asked again a minute later, it is sent': ['GIT-01'],
        'chore(deps): bump all deps to latest (express 5, hpm 4, mocha 12)': ['GIT-01'],
        'docs:no space': ['GIT-01'],
        'docs: ': ['GIT-01'],
        'security: L-02 is kept as the docs say, usernames too': ['GIT-02'],
        'logs: an app\'s query values stay out of the log and Sentry': ['GIT-02'],
        'Docs: a title': ['GIT-02'],
        'Sign-In: a title': ['GIT-02'],
        'Merge branch \'production\'': ['GIT-01', 'GIT-02'],
        'Merge branch \'master\' into production': ['GIT-01', 'GIT-02'],
        'Revert "docs: a title"': ['GIT-01', 'GIT-02'],
        'Fix Login Page': ['GIT-01', 'GIT-02'],
        [`docs: ${'a'.repeat(67)}`]: ['GIT-03'],
        [`Docs: ${'a'.repeat(67)}`]: ['GIT-02', 'GIT-03'],
    };
    for (const [title, rules] of Object.entries(rules_by_title)) {
        it(`refuses ${JSON.stringify(title)} by ${rules.join(', ')}`, function () {
            assert.deepStrictEqual(problems_from_commit_title(title).map(v => v.rule), rules);
        });
    }

    it('names the words with capitals, the length, and git\'s own title', function () {
        const texts = problems_from_commit_title(`Merge branch 'Production' ${'a'.repeat(50)}`).map(v => v.text);
        assert.match(texts[0], /git's own title for a merge/);
        assert.match(texts[1], /in Merge 'Production':/);
        assert.match(texts[2], /it is 76 characters, 4 too many/);
        assert.match(problems_from_commit_title('Docs: a title')[0].text, /in Docs: a title is all lowercase/);
    });

    it('counts a character, not its bytes', function () {
        assert.deepStrictEqual(problems_from_commit_title(`docs: ${'’'.repeat(66)}`), []);
    });

});
