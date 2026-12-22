const config = require('../../config');
const const_auth_event = require('../helpers/const/const_auth_event');
const destroy_session = require('../helpers/session/destroy_session');
const insert_auth_event = require('../helpers/insert_auth_event');
const redirect = require('../helpers/redirect');

async function complete_sign_out(req, res)
{
    await insert_auth_event({req, event_type: const_auth_event.sign_out});
    await destroy_session(req);
    // The browser drops its copies of the site's pages: Back shows none of them.
    res.set('Clear-Site-Data', '"cache"');
    redirect(req, res, config.pages.sign_in);
}

module.exports = complete_sign_out;
