// The titles git writes for a merge, a revert and the revert of a revert.
const GIT_TITLE_PATTERN = /^(Merge|Revert|Reapply) (?:branch|branches|remote-tracking branch|tag|commit|pull request|")/;

// A scope is one or two words, letters and digits joined by . _ / or -:
// "docs", "sign-in", "access rules".
const SCOPE_PATTERN = /^[\p{L}\p{N}]+(?:[._/-][\p{L}\p{N}]+)*(?: [\p{L}\p{N}]+(?:[._/-][\p{L}\p{N}]+)*)?$/u;

// What a commit title breaks of the commit rules, each with what to write
// instead: GIT-01, a scope of one or two words, a colon and a description;
// GIT-02, all lowercase, names included; GIT-03, 72 characters at most.
// None for a title git writes for a commit a rebase folds into another,
// fixup!, squash! or amend!: it never stays a title.
function problems_from_commit_title(title)
{
    if (title === '') {
        return [{rule: 'GIT-01', text: 'there is no title: write one, "scope: what changes"'}];
    }
    if (/^(fixup|squash|amend)! /.test(title)) {
        return [];
    }

    const out = [];
    const colon = title.indexOf(': ');
    const scope = (colon === -1) ? null : title.slice(0, colon);
    const git_title = GIT_TITLE_PATTERN.exec(title);
    if (git_title) {
        out.push({rule: 'GIT-01', text: `it is git's own title for a ${git_title[1].toLowerCase()}: write one of yours, "scope: what changes"`});
    }
    else if (scope === null) {
        out.push({rule: 'GIT-01', text: 'it has no scope: a title is "scope: what changes", the scope one or two words, the part of the project it changes, as "docs" or "sign-in"'});
    }
    else if (!SCOPE_PATTERN.test(scope)) {
        out.push({rule: 'GIT-01', text: `its scope, "${scope}", is not one or two words: name the one part of the project it changes, as "docs" or "sign-in"`});
    }
    else if (title.slice(colon + 2).trim() === '') {
        out.push({rule: 'GIT-01', text: 'it has no description after its scope: say what changes'});
    }

    const words_with_capitals = title.split(/\s+/).filter(v => v !== v.toLowerCase()).map(v => v.replace(/[:,;.!?]+$/, ''));
    if (words_with_capitals.length) {
        out.push({rule: 'GIT-02', text: `it has capitals, in ${words_with_capitals.join(' ')}: a title is all lowercase, names included`});
    }

    const length = Array.from(title).length;
    if (length > 72) {
        out.push({rule: 'GIT-03', text: `it is ${length} characters, ${length - 72} too many: a title is 72 at most, and what does not fit goes in the body, after a blank line`});
    }

    return out;
}

module.exports = problems_from_commit_title;
