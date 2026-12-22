const config = require('../../config');
const fs = require('fs/promises');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');

// The uploads folder of an account removed, its photo with it; nothing when
// no account was. Called once the transaction that removed the account has
// committed: one rolled back brings the account back, its photo with it.
async function user_uploads_remove(user)
{
    if (!user) {
        return;
    }
    await fs.rm(fs_path_resolve(config.uploads_dir, user.slug), {recursive: true, force: true});
}

module.exports = user_uploads_remove;
