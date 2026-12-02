// bad+anything@corp.test → bad@corp.test: the local part up to its first "+".
function email_without_tag(email_normalized)
{
    const at = email_normalized.lastIndexOf('@');
    return `${email_normalized.slice(0, at).split('+')[0]}${email_normalized.slice(at)}`;
}

module.exports = email_without_tag;
