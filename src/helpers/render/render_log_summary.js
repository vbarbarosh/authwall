const format_table = require('../format/format_table');

function render_log_summary(summary, options)
{
    const out = [
        'Authwall log summary',
        `Log file: ${options.file}`,
    ];

    if (!summary.total) {
        out.push('No completed requests found.');
        return out;
    }

    out.push(`Requests: ${summary.total}`);

    const has_ua = summary.rows.some(v => v.ua && (v.ua !== '-') && (v.ua !== '*'));
    const headers = has_ua ? ['IP', 'Status', 'METHOD path', 'Counter', 'UA'] : ['IP', 'Status', 'METHOD path', 'Counter'];
    const rows = summary.rows.map(function (row) {
        const cells = [row.ip, row.status, row.request, String(row.counter)];
        return has_ua ? [...cells, row.ua || '-'] : cells;
    });
    for (const line of format_table(headers, rows)) {
        out.push(line);
    }

    return out;
}

module.exports = render_log_summary;
