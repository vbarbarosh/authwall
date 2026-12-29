// bad+anything@corp.test → bad@corp.test: the local part up to its first "+".
// A "+" it begins with is the name's own, as in +15551234567@corp.test.
function email_without_tag(email_normalized)
{
    const at = email_normalized.lastIndexOf('@');
    const local = email_normalized.slice(0, at);
    const plus = local.indexOf('+', 1);
    return (plus === -1) ? email_normalized : `${local.slice(0, plus)}${email_normalized.slice(at)}`;
}

module.exports = email_without_tag;
