// The personal access token an Authorization header carries, when it is one
// of Authwall's own: "Bearer awp_…", the form create_personal_access_token_secret
// gives. Any other value, another scheme or a bearer token of another form,
// is the app's: null.
function personal_access_token_from_authorization(authorization)
{
    const match = /^Bearer\s+(.+)$/i.exec(authorization ?? '');
    if (!match) {
        return null;
    }

    const token = match[1].trim();
    if (!token.startsWith('awp_')) {
        return null;
    }

    return token;
}

module.exports = personal_access_token_from_authorization;
