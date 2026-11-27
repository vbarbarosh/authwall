const fs_exists = require('@vbarbarosh/node-helpers/src/fs_exists');
const path = require('path');

// A folder mounted over design/emails replaces it whole (docs/emails.md):
// one without a template starts healthy, and the first mail that needs it
// fails, the person shown "An error occurred" and nothing sent. Throws,
// naming each file missing and their folder.
async function assert_email_templates_exist(files)
{
    const missing = [];
    for (const file of files) {
        if (!await fs_exists(file)) {
            missing.push(file);
        }
    }

    if (missing.length) {
        const names = missing.map(v => path.basename(v)).sort().join(', ');
        throw new Error(`The email folder has no ${names}: ${path.dirname(missing[0])} (a folder mounted over design/emails replaces it whole: docs/emails.md)`);
    }
}

module.exports = assert_email_templates_exist;
