const is_origin_form = require('./is_origin_form');

// A request target as it was asked, path and query, still percent-encoded:
// only the scheme and host of an absolute URL are dropped. Null for a target
// that is not a path.
function target_origin_form(target)
{
    const path_and_query = (typeof target === 'string') ? target.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, '') : null;
    return is_origin_form(path_and_query) ? path_and_query : null;
}

module.exports = target_origin_form;
