const problems_from_commit_title = require('./problems_from_commit_title');

// A title to offer for one the commit rules refuse: the same words in
// lowercase, after a scope to fill in where they have none.
function suggestion_from_commit_title(title)
{
    const lowercase = title.toLowerCase();
    if (lowercase === '') {
        return '<scope>: <what changes>';
    }
    if (problems_from_commit_title(lowercase).some(v => v.rule === 'GIT-01')) {
        return `<scope>: ${lowercase}`;
    }
    return lowercase;
}

module.exports = suggestion_from_commit_title;
