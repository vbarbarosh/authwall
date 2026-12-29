const config = require('../../config');
const oauth_provider_discord = require('../oauth_providers/oauth_provider_discord');
const oauth_provider_facebook = require('../oauth_providers/oauth_provider_facebook');
const oauth_provider_github = require('../oauth_providers/oauth_provider_github');
const oauth_provider_google = require('../oauth_providers/oauth_provider_google');
const oauth_provider_microsoft = require('../oauth_providers/oauth_provider_microsoft');
const oauth_provider_twitter = require('../oauth_providers/oauth_provider_twitter');

const OAUTH_PROVIDER_BY_FLOW = {
    github: oauth_provider_github,
    google: oauth_provider_google,
    microsoft: oauth_provider_microsoft,
    facebook: oauth_provider_facebook,
    twitter: oauth_provider_twitter,
    discord: oauth_provider_discord,
};

function oauth_providers_enabled()
{
    return Object.keys(OAUTH_PROVIDER_BY_FLOW).filter(v => config.flows[v].enabled).map(v => OAUTH_PROVIDER_BY_FLOW[v]);
}

module.exports = oauth_providers_enabled;
