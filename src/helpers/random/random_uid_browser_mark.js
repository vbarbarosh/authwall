const random_uid = require('./random_uid');

function random_uid_browser_mark()
{
    return random_uid('awmark_');
}

module.exports = random_uid_browser_mark;
