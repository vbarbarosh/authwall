const express = require('express');
const is_file_outside_folder = require('../is_file_outside_folder');
const path = require('path');

// express.static of a folder, but a file whose real path lies outside it is
// not served: the request goes on as for a file that is not there.
// express.static follows links, and a link in a theme folder made elsewhere
// published a file of the host's, Authwall's root secret among them. The file
// named in `except` is not served either, by whatever address leads to it,
// in any case: a folder of a Mac tells none apart.
function express_static_inside(folder, {except = '', ...options} = {})
{
    const serve = express.static(folder, options);
    return async function (req, res, next) {
        for (const file of files_of_request(folder, req.path, options.extensions ?? [])) {
            if ((file.toLowerCase() === except.toLowerCase()) || await is_file_outside_folder(file, folder)) {
                next();
                return;
            }
        }
        serve(req, res, next);
    };
}

// The files express.static may answer a path with: the path itself, the
// path with each extension, and the index of a folder.
function files_of_request(folder, url_path, extensions)
{
    let decoded;
    try {
        decoded = decodeURIComponent(url_path);
    }
    catch {
        return [];
    }
    const file = path.join(folder, decoded);
    return [file, ...extensions.map(v => `${file}.${v}`), path.join(file, 'index.html')];
}

module.exports = express_static_inside;
