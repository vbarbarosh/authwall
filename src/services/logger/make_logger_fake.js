const make_logger = require('./make_logger');

function make_logger_fake(written_logs = {push: () => null})
{
    return make_logger({append: v => written_logs.push(v)});
}

module.exports = make_logger_fake;
