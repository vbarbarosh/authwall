function render_activity_summary_usage()
{
    return [
        'Usage: bin/activity-summary [day|several-days|week|<days>d] [options]',
        '',
        'Default: the last 24 hours, ending now. Timestamps are shown in UTC.',
        '',
        'Options:',
        '  --days N       Summarize the last N days',
        '  --since DATE   Start date/time, inclusive',
        '  --until DATE   End date/time, exclusive; defaults to now',
        '  --json         Print the summary as JSON',
        '  -h, --help     Show this help',
        '',
        'Examples:',
        '  bin/activity-summary day',
        '  bin/activity-summary several-days',
        '  bin/activity-summary week',
        '  bin/activity-summary --since 2026-05-01 --until 2026-05-08',
    ];
}

module.exports = render_activity_summary_usage;
