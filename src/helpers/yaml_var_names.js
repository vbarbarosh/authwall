// The names of the ${NAME} variables the values of a parsed YAML document
// read. A line in a comment reads nothing, so the text is not searched.
// An anchor can make a document hold itself: each part is read once.
function yaml_var_names(input, seen = new Set())
{
    if (typeof input === 'string') {
        return Array.from(input.matchAll(/\$\{([^}]+)}/g), v => v[1]);
    }
    if (input && (typeof input === 'object') && !seen.has(input)) {
        seen.add(input);
        return Object.values(input).flatMap(v => yaml_var_names(v, seen));
    }
    return [];
}

module.exports = yaml_var_names;
