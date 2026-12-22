const assert = require('assert');
const commit_title_from_message = require('./commit_title_from_message');

describe('commit_title_from_message', function () {

    it('takes the first line', function () {
        assert.strictEqual(commit_title_from_message('docs: a title\n\nA body.\n'), 'docs: a title');
    });

    it('passes over blank lines and comments, and trailing spaces', function () {
        const message = '\n  \n# Please enter the commit message\ndocs: a title  \n# a comment\n';
        assert.strictEqual(commit_title_from_message(message), 'docs: a title');
    });

    it('takes the comment prefix git is told', function () {
        assert.strictEqual(commit_title_from_message('; a comment\n# docs: a title\n', ';'), '# docs: a title');
    });

    it('takes a title written on Windows', function () {
        assert.strictEqual(commit_title_from_message('docs: a title\r\n\r\nA body.\r\n'), 'docs: a title');
    });

    it('gives an empty title for a message of comments alone', function () {
        assert.strictEqual(commit_title_from_message('\n# Please enter the commit message\n#\n'), '');
        assert.strictEqual(commit_title_from_message(''), '');
    });

});
