// The lines of a table: its headers, a rule under them, and its rows, each
// column as wide as its longest cell. A day of password guessing gives it a
// row for each guess, so the widths are found in a loop: Math.max(...lengths)
// takes an argument for each row, and the stack holds about 125,000 of them.
function format_table(headers, rows)
{
    const widths = headers.map(v => v.length);
    for (const row of rows) {
        for (let i = 0, end = row.length; i < end; ++i) {
            widths[i] = Math.max(widths[i], row[i].length);
        }
    }
    return [headers, widths.map(v => '-'.repeat(v)), ...rows].map(format_row);

    function format_row(row) {
        return row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd();
    }
}

module.exports = format_table;
