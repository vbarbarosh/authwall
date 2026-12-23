function parse_email_template(template, placeholders = {})
{
    if (typeof template !== 'string') {
        throw new Error('Template must be a string');
    }

    const text = template.replace(/\r\n/g, '\n');

    const i = text.indexOf('\n\n');
    if (i === -1) {
        throw new Error('Invalid template: missing blank line after subject');
    }

    const header = text.slice(0, i);
    const body = text.slice(i + 2).trim();

    const match = header.match(/^Subject:\s*(.+)$/m);
    if (!match) {
        throw new Error('Invalid template: missing Subject');
    }

    const subject = match[1].trim();
    return {
        subject: render(subject, placeholders),
        body: render(body, placeholders).replace(/Hi\s*,/, 'Hi,'),
    };
}

// Brackets that hold one placeholder and nothing else go with it when it
// is empty, and one space stays where two words meet: a connected account
// that gave no address read "Your X account () was connected". Judged on
// the template, before the values are in it, so that a "()" of a person's
// name or of the template's own words stays.
function render(str, placeholders)
{
    const text = str.replace(/( ?)\(\{\{(\w+)}}\)( ?)/g, function (match, before, key, after) {
        const is_empty = (key in placeholders) && (String(placeholders[key] ?? '') === '');
        return is_empty ? before && after : match;
    });
    return text.replace(/\{\{(\w+)}}/g, function (_, key) {
        if (!(key in placeholders)) {
            throw new Error(`Missing placeholder: ${key}`);
        }
        return String(placeholders[key] ?? '');
    });
}

module.exports = parse_email_template;
