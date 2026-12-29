const config = require('../../../config');

function oauth_provider_configure(provider)
{
    config.flows[provider].enabled = true;
    config.flows[provider].client_id = `mocha_${provider}_client_id`;
    config.flows[provider].client_secret = `mocha_${provider}_client_secret`;
    config.flows[provider].redirect_url = `mocha_${provider}_redirect_url`;
}

module.exports = oauth_provider_configure;
