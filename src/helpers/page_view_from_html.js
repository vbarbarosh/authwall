// A script or a style, whole, a link, and a comment, whole too: a tag named
// inside one of them is a word there.
const COMMENT_OR_CODE = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|<link\b/gi;

// One view of a page: this view's nonce on each script, style and link the
// page has. Its policy lets in what carries the nonce and nothing else, so
// markup that gets into the page runs nothing (AW-166). 'self' would let in
// what the app behind serves too, for it shares the origin. A hash in place
// of the nonce would name the script byte for byte: one byte changed on the
// way, by a proxy, and the page is dead.
function page_view_from_html(html, nonce)
{
    return html.replace(COMMENT_OR_CODE, v => v.startsWith('<!--') ? v : v.replace(/^<[a-z]+/i, `$& nonce="${nonce}"`));
}

module.exports = page_view_from_html;
