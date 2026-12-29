const redact_url = require('../redact_url');

// The database a knex configuration opens, as an operator names it: its
// label, then the file or the URL with its secrets hidden.
function format_database(knexvars)
{
    const {label: custom_label, name} = knexvars.custom ?? {};
    const label = custom_label || name || knexvars.client;
    const connection = knexvars.connection;
    if (typeof connection === 'string') {
        return `${label} ${redact_url(connection)}`;
    }
    if (connection?.uri) {
        return `${label} ${redact_url(connection.uri)}`;
    }
    if (connection?.filename) {
        return `${label} ${connection.filename}`;
    }
    return label;
}

module.exports = format_database;
