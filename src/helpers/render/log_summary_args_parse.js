const config = require('../../../config');
const path = require('path');

function log_summary_args_parse(argv, now = new Date())
{
    const args = [...argv];
    const out = {
        date: format_date(now),
        file: null,
        logs_dir: config.logs_dir,
        json: false,
        help: false,
        include_query: false,
        groups: [],
    };

    for (let i = 0; i < args.length; ++i) {
        const arg = args[i];

        if ((arg === '--help') || (arg === '-h')) {
            out.help = true;
            continue;
        }

        if (arg === '--json') {
            out.json = true;
            continue;
        }

        if (arg === '--query') {
            out.include_query = true;
            continue;
        }

        if (arg === '--group') {
            out.groups.push(value_require(args[++i], '--group'));
            continue;
        }

        if (arg.startsWith('--group=')) {
            out.groups.push(value_require(arg.slice('--group='.length), '--group'));
            continue;
        }

        if (arg === '--date') {
            out.date = date_parse(args[++i], '--date');
            continue;
        }

        if (arg.startsWith('--date=')) {
            out.date = date_parse(arg.slice('--date='.length), '--date');
            continue;
        }

        if (arg === '--file') {
            out.file = value_require(args[++i], '--file');
            continue;
        }

        if (arg.startsWith('--file=')) {
            out.file = value_require(arg.slice('--file='.length), '--file');
            continue;
        }

        if (arg === '--logs-dir') {
            out.logs_dir = value_require(args[++i], '--logs-dir');
            continue;
        }

        if (arg.startsWith('--logs-dir=')) {
            out.logs_dir = value_require(arg.slice('--logs-dir='.length), '--logs-dir');
            continue;
        }

        if (arg === 'today') {
            out.date = format_date(now);
            continue;
        }

        if (arg === 'yesterday') {
            out.date = format_date(new Date(now.getTime() - 24*60*60*1000));
            continue;
        }

        if (/^\d{4}-\d{2}-\d{2}$/.test(arg)) {
            out.date = date_parse(arg, arg);
            continue;
        }

        if (!arg.startsWith('-') && !out.file) {
            out.file = arg;
            continue;
        }

        throw new Error(`Unknown argument: ${arg}`);
    }

    if (!out.file) {
        out.file = path.join(out.logs_dir, `app-${out.date}.log`);
    }

    return out;
}

function date_parse(value, name)
{
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) {
        throw new Error(`${name} must be YYYY-MM-DD`);
    }
    return value;
}

function format_date(date)
{
    return date.toISOString().slice(0, 10);
}

function value_require(value, name)
{
    if (!value) {
        throw new Error(`${name} requires a value`);
    }
    return value;
}

module.exports = log_summary_args_parse;
