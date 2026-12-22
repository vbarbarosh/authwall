// The check of git's commit-msg hook, run by commit-msg beside it: a
// commit whose title breaks the commit rules is refused, and told what to
// write instead.

const child_process = require('child_process');
const cli = require('@vbarbarosh/node-helpers/src/cli');
const commit_title_from_message = require('../src/helpers/commit_title_from_message');
const fs = require('fs');
const path = require('path');
const problems_from_commit_title = require('../src/helpers/problems_from_commit_title');
const suggestion_from_commit_title = require('../src/helpers/suggestion_from_commit_title');

cli(main);

function main()
{
    const message_file = path.resolve(process.argv[2]);
    const title = commit_title_from_message(fs.readFileSync(message_file, 'utf8'), comment_prefix_read());
    const problems = problems_from_commit_title(title);
    if (problems.length === 0) {
        return;
    }
    const suggestion = suggestion_from_commit_title(title);
    const lines = [
        'The commit title breaks the commit rules; nothing is committed.',
        '',
        ...(title ? [`    ${title}`, ''] : []),
        ...problems.map(v => `- ${v.text} (${v.rule})`),
        '',
        ...((suggestion !== title) ? ['Write it as, for one:', '', `    ${suggestion}`, ''] : []),
        `The message is kept; to edit it and commit: git commit -e -F ${message_file}`,
    ];
    process.stderr.write(`${lines.join('\n')}\n`);
    process.exitCode = 1;
}

// The start of git's comment lines: core.commentString, core.commentChar,
// or "#". With "auto" git picks one as it writes the message, "#" first.
function comment_prefix_read()
{
    for (const name of ['core.commentString', 'core.commentChar']) {
        const value = child_process.spawnSync('git', ['config', '--get', name], {encoding: 'utf8'}).stdout.replace(/\n$/, '');
        if (value && (value !== 'auto')) {
            return value;
        }
    }
    return '#';
}
