// A person's text as it is stored: without control characters (0x00-0x1f
// and 0x7f), as a display name is kept. PostgreSQL text holds no NUL, and a
// write with one failed, the person answered "An error occurred".
function normalize_text(text)
{
    return text.replace(/[\u0000-\u001f\u007f]/g, '');
}

module.exports = normalize_text;
