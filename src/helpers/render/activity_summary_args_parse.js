const DAY_MS = 24*60*60*1000;

function activity_summary_args_parse(argv, now = new Date())
{
    const args = [...argv];
    const out = {
        days: 1,
        label: 'last day',
        json: false,
        help: false,
        until: now,
        since: null,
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

        if (arg === '--days') {
            out.days = days_parse(args[++i], '--days');
            out.label = `last ${format_days_label(out.days)}`;
            continue;
        }

        if (arg.startsWith('--days=')) {
            out.days = days_parse(arg.slice('--days='.length), '--days');
            out.label = `last ${format_days_label(out.days)}`;
            continue;
        }

        if (arg === '--since') {
            out.since = date_parse(args[++i], '--since');
            continue;
        }

        if (arg.startsWith('--since=')) {
            out.since = date_parse(arg.slice('--since='.length), '--since');
            continue;
        }

        if (arg === '--until') {
            out.until = date_parse(args[++i], '--until');
            continue;
        }

        if (arg.startsWith('--until=')) {
            out.until = date_parse(arg.slice('--until='.length), '--until');
            continue;
        }

        if (arg === 'day') {
            out.days = 1;
            out.label = 'last day';
            continue;
        }

        if ((arg === 'several') && (args[i + 1] === 'days')) {
            ++i;
            out.days = 3;
            out.label = 'last several days';
            continue;
        }

        if ((arg === 'several') || (arg === 'several-days') || (arg === 'several_days')) {
            out.days = 3;
            out.label = 'last several days';
            continue;
        }

        if (arg === 'week') {
            out.days = 7;
            out.label = 'last week';
            continue;
        }

        if (/^\d+d$/.test(arg)) {
            out.days = days_parse(arg.slice(0, -1), arg);
            out.label = `last ${format_days_label(out.days)}`;
            continue;
        }

        if (/^\d+$/.test(arg)) {
            out.days = days_parse(arg, arg);
            out.label = `last ${format_days_label(out.days)}`;
            continue;
        }

        throw new Error(`Unknown argument: ${arg}`);
    }

    // A start or an end given makes the period one of its own, whatever stands
    // after it: "last day" was said of a week.
    if (out.since || (out.until !== now)) {
        out.label = 'custom period';
    }
    if (!out.since) {
        out.since = new Date(out.until.getTime() - out.days*DAY_MS);
    }

    if (out.since >= out.until) {
        throw new Error('--since must be earlier than --until');
    }

    return out;
}

function days_parse(value, name)
{
    const out = Number(value);
    if (!Number.isInteger(out) || (out < 1) || (out > 366)) {
        throw new Error(`${name} must be an integer from 1 to 366`);
    }
    return out;
}

function date_parse(value, name)
{
    if (!value) {
        throw new Error(`${name} requires a date`);
    }
    const out = new Date(value);
    if (Number.isNaN(out.getTime())) {
        throw new Error(`${name} contains an invalid date: ${value}`);
    }
    return out;
}

function format_days_label(days)
{
    return (days === 1) ? 'day' : `${days} days`;
}

module.exports = activity_summary_args_parse;
