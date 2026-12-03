const target_origin_form = require('./target_origin_form');

// The path of a request target exactly as the upstream acts on it. Only the
// scheme and host of an absolute URL are dropped; req.path and new URL() drop
// a fragment, turn "\" into "/" and resolve "..". Null for a non-path target.
function target_path(target)
{
    const path_and_query = target_origin_form(target);
    return (path_and_query === null) ? null : path_and_query.split('?')[0];
}

module.exports = target_path;
