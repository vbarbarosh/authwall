// The release a page names in <meta name="authwall-version" content="…">, or
// null: a page made before pages named their release names none.
function release_from_page(html)
{
    const match = html.match(/<meta name="authwall-version" content="([^"]*)">/);
    return match ? match[1] : null;
}

module.exports = release_from_page;
