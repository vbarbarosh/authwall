const fs = require('fs');

// Whether the user Authwall runs as can read a file: 'readable', 'missing',
// or 'unreadable' (its owner or mode, or a folder on its way, keeps that user
// out). Any other failure is thrown as it came.
async function file_read_state(file)
{
    try {
        await fs.promises.access(file, fs.constants.R_OK);
        return 'readable';
    }
    catch (error) {
        if ((error.code === 'ENOENT') || (error.code === 'ENOTDIR')) {
            return 'missing';
        }
        if ((error.code === 'EACCES') || (error.code === 'EPERM')) {
            return 'unreadable';
        }
        throw error;
    }
}

module.exports = file_read_state;
