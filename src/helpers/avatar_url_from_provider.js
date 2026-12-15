// The size of users.avatar_url.
const AVATAR_URL_LENGTH = 500;

// A provider's photo address as an account keeps it: none when it is longer
// than the column, where the sign-up failed on MySQL and PostgreSQL; a cut
// address would show no photo either.
function avatar_url_from_provider(url)
{
    if ((typeof url !== 'string') || !url || (Array.from(url).length > AVATAR_URL_LENGTH)) {
        return null;
    }
    return url;
}

module.exports = avatar_url_from_provider;
