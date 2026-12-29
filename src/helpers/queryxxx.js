const urlxxx = require('./urlxxx');

// A query string without its URL: `code=abc` (v11) or `?code=abc` (v10)
function queryxxx(query)
{
    if (!query) {
        return query;
    }
    if (query.startsWith('?')) {
        return urlxxx(query);
    }
    return urlxxx(`?${query}`).slice(1);
}

module.exports = queryxxx;
