const fs = require('fs');
const path = require('path');

// Whether a file is there and its real path, every link on its way followed,
// lies outside the folder's real path. False for a file inside the folder,
// the folder itself, and a file that is not there.
async function is_file_outside_folder(file, folder)
{
    let real_file;
    try {
        real_file = await fs.promises.realpath(file);
    }
    catch (error) {
        if ((error.code === 'ENOENT') || (error.code === 'ENOTDIR')) {
            return false;
        }
        throw error;
    }
    const real_folder = await fs.promises.realpath(folder);
    return (real_file !== real_folder) && !real_file.startsWith(`${real_folder}${path.sep}`);
}

module.exports = is_file_outside_folder;
