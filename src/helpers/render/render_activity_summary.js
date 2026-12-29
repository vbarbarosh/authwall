const format_table = require('../format/format_table');

function render_activity_summary(summary)
{
    const out = [
        'Authwall activity summary',
        `Period: ${summary.label} (${summary.since} to ${summary.until})`,
    ];

    if (!summary.total) {
        out.push('No auth events found.');
        return out;
    }

    // Line by line: push(...lines) passes each as an argument, and the stack
    // holds about 125,000 of them.
    out.push('Auth events:');
    for (const line of format_events(summary.events)) {
        out.push(`  ${line}`);
    }
    out.push(
        'Summary:',
        `  Events: ${summary.total} total, ${summary.statuses.success || 0} success, ${summary.statuses.failure || 0} failure, ${summary.statuses.noop || 0} noop`,
        `  Actors: ${summary.actors.users} users, ${summary.actors.sessions} sessions, ${summary.actors.ips} IPs`,
        'Events by type/status:',
        ...format_event_statuses(summary.event_statuses).map(v => `  ${v}`)
    );

    return out;
}

function format_events(events)
{
    if (!events.length) {
        return ['none'];
    }
    const rows = events.map(function (event) {
        return [
            format_event_marker(event),
            event.at,
            event.event_type,
            event.event_status,
            format_user(event),
            event.identity_type || '-',
            event.identity_value || event.identity_value_normalized || '-',
            event.ip || '-',
        ];
    });
    return format_table(['', 'Time', 'Event', 'Status', 'User', 'Identity Type', 'Identity', 'IP'], rows);
}

function format_user(event)
{
    if (!event.user_id) {
        return '-';
    }
    return `${event.user_id}:${event.user_email || '-'}`;
}

function format_event_marker(event)
{
    if (event.event_status === 'failure') {
        return '🚨';
    }
    if (event.event_status === 'noop') {
        return '➖';
    }
    return '';
}

function format_event_statuses(values)
{
    const entries = Object.entries(values).sort((a, b) => (total_statuses(b[1]) - total_statuses(a[1])) || a[0].localeCompare(b[0]));
    if (!entries.length) {
        return ['none'];
    }
    return entries.map(function ([event_type, statuses]) {
        const parts = ['success', 'failure', 'noop', 'unknown'].filter(v => statuses[v]).map(v => `${v}=${statuses[v]}`);
        return `${event_type}: ${parts.join(' ')}`;
    });
}

function total_statuses(statuses)
{
    return Object.values(statuses).reduce((a, b) => a + b, 0);
}

module.exports = render_activity_summary;
