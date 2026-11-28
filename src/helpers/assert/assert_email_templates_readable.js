const file_read_state = require('../file_read_state');
const path = require('path');

// A folder mounted over design/emails replaces it whole (docs/emails.md):
// one without a template, or with one the user Authwall runs as cannot read,
// starts healthy, and the first mail that needs it fails, the person shown
// "An error occurred" and nothing sent. Throws, naming each such file and
// their folder.
async function assert_email_templates_readable(files)
{
    const missing = [];
    const unreadable = [];
    for (const file of files) {
        const state = await file_read_state(file);
        if (state === 'missing') {
            missing.push(file);
        }
        if (state === 'unreadable') {
            unreadable.push(file);
        }
    }

    const parts = [];
    const hints = [];
    if (missing.length) {
        parts.push(`has no ${names_of(missing)}`);
        hints.push('a folder mounted over design/emails replaces it whole');
    }
    if (unreadable.length) {
        parts.push(`has files user ${process.getuid()}, which Authwall runs as, cannot read: ${names_of(unreadable)}`);
        hints.push('give them to that user, or make them readable to it');
    }
    if (parts.length) {
        const folder = path.dirname([...missing, ...unreadable][0]);
        throw new Error(`The email folder ${parts.join(', and ')}: ${folder} (${hints.join('; ')}: docs/emails.md)`);
    }
}

// The files' names, sorted, as one list.
function names_of(files)
{
    return files.map(v => path.basename(v)).sort().join(', ');
}

module.exports = assert_email_templates_readable;
