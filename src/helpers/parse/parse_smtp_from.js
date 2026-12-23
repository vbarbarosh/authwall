// AUTHWALL_SMTP_FROM, read into the name and the address the letters come
// from, `Notes <noreply@myapp.test>` or the address alone. The two go to the
// mail server apart, so a value with no address in it, or with two, is told
// at the start, not by the first letter that does not leave. Quotes around
// it all are left out: `docker run --env-file` keeps those of a value written
// for a shell, as .env.example has it.
function parse_smtp_from(value)
{
    const match = unquoted(value.trim()).match(/^(?:(?<name>.*)<(?<bracketed>[^\s<>@,]+@[^\s<>@,]+)>|(?<bare>[^\s<>@,]+@[^\s<>@,]+))$/);
    if (!match) {
        throw new Error(`AUTHWALL_SMTP_FROM must be one address, alone or after a name, as in Notes <noreply@example.com>, got ${JSON.stringify(value)}`);
    }
    const {name = '', bracketed, bare} = match.groups;
    return {name: unquoted(name.trim()), address: bracketed ?? bare};
}

// "Notes, Inc." is the name Notes, Inc., its quotes and the backslashes
// inside them only the way it is written.
function unquoted(name)
{
    const quoted = name.match(/^"(.*)"$/);
    return quoted ? quoted[1].replace(/\\(.)/g, '$1') : name;
}

module.exports = parse_smtp_from;
