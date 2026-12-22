const log_value_from_string = require('../log_value_from_string');

// Every character that shows nothing, or acts on what shows it: the control
// characters, C1's too (U+009B opens an escape sequence as ESC [ does), the
// ones that turn the direction of a line, the zero-width ones, and every
// space but the plain one.
const HIDDEN = /(?! )[\p{C}\p{Z}]/gu;

// Text somebody typed into their account, for a line at a terminal: each
// hidden character is written out, as \u009b, so a name neither moves the
// cursor nor passes for another name. A plain word stands bare, as in a log
// line, unless `quoted`; any other text stands in quotes, so it cannot pass
// for the words around it.
function format_stored_text(text, {quoted = false} = {})
{
    const line = quoted ? JSON.stringify(text) : log_value_from_string(text);
    return line.replace(HIDDEN, format_hidden_character);
}

// \u009b, or the two halves of a character past U+FFFF: as JSON writes them.
function format_hidden_character(character)
{
    return character.split('').map(v => `\\u${v.charCodeAt(0).toString(16).padStart(4, '0')}`).join('');
}

module.exports = format_stored_text;
