const const_auth_event = require('../const/const_auth_event');

const DAY_MS = 24*60*60*1000;
const HOUR_MS = 60*60*1000;

function activity_summary_from_events(events, options)
{
    const out = {
        label: options.label,
        since: options.since.toISOString(),
        until: options.until.toISOString(),
        bucket: (options.until - options.since <= 2*DAY_MS) ? 'hour' : 'day',
        total: events.length,
        statuses: {},
        event_types: {},
        event_statuses: {},
        identity_types: {},
        events: [],
        actors: {
            users: 0,
            sessions: 0,
            ips: 0,
        },
        highlights: {},
        top_failure_ips: [],
        timeline: [],
    };

    const users = new Set();
    const sessions = new Set();
    const ips = new Set();
    const top_failure_ips = {};
    const timeline = {};

    for (const event of events) {
        counts_increment(out.statuses, event.event_status || 'unknown');
        counts_increment(out.event_types, event.event_type || 'unknown');
        counts_increment_event_status(out.event_statuses, event.event_type || 'unknown', event.event_status || 'unknown');
        out.events.push(format_event(event));

        if (event.identity_type) {
            counts_increment(out.identity_types, event.identity_type);
        }
        if (event.user_id) {
            users.add(event.user_id);
        }
        if (event.session_uid) {
            sessions.add(event.session_uid);
        }
        if (event.ip) {
            ips.add(event.ip);
        }
        if ((event.event_status === 'failure') && event.ip) {
            counts_increment(top_failure_ips, event.ip);
        }
        const bucket = format_bucket(date_from_value(event.created_at), out.bucket);
        timeline[bucket] ??= {bucket, total: 0, success: 0, failure: 0, noop: 0};
        ++timeline[bucket].total;
        if (event.event_status && Object.hasOwn(timeline[bucket], event.event_status)) {
            ++timeline[bucket][event.event_status];
        }
    }

    out.actors.users = users.size;
    out.actors.sessions = sessions.size;
    out.actors.ips = ips.size;
    out.highlights = make_highlights(out);
    summary_add_failed_sign_ins(out, events);
    out.top_failure_ips = top_entries_of(top_failure_ips, 5);
    out.timeline = Object.values(timeline);

    return out;
}

function make_highlights(summary)
{
    return {
        sign_ups: count_from_value(summary.event_types[const_auth_event.sign_up]),
        sign_ins: count_from_value(summary.event_types[const_auth_event.sign_in]),
        failed_sign_ins: 0,
        sign_outs: count_from_value(summary.event_types[const_auth_event.sign_out]),
        profile_updates: count_from_value(summary.event_types[const_auth_event.profile_updated]) + count_from_value(summary.event_types[const_auth_event.avatar_updated]),
        identity_added: count_from_value(summary.event_types[const_auth_event.identity_added]),
        identity_removed: count_from_value(summary.event_types[const_auth_event.identity_removed]),
        email_changes: count_from_value(summary.event_types[const_auth_event.email_changed]) + count_from_value(summary.event_types[const_auth_event.email_change_requested]),
        password_changes: count_from_value(summary.event_types[const_auth_event.password_changed]),
        account_removals: count_from_value(summary.event_types[const_auth_event.account_removed]),
        password_reset_requests: count_from_value(summary.event_types[const_auth_event.password_reset_requested]),
        password_reset_completed: count_from_value(summary.event_types[const_auth_event.password_reset_completed]),
        email_verification_requests: count_from_value(summary.event_types[const_auth_event.email_verification_requested]),
        email_verified: count_from_value(summary.event_types[const_auth_event.email_verified]),
    };
}

function summary_add_failed_sign_ins(summary, events)
{
    summary.highlights.failed_sign_ins = events.filter(v => (v.event_type === const_auth_event.sign_in) && (v.event_status === 'failure')).length;
}

function format_event(event)
{
    return {
        at: date_from_value(event.created_at).toISOString(),
        event_type: event.event_type || '',
        event_status: event.event_status || '',
        user_id: event.user_id ?? null,
        user_email: event.user_email ?? null,
        identity_type: event.identity_type ?? null,
        identity_value: event.identity_value ?? null,
        identity_value_normalized: event.identity_value_normalized ?? null,
        ip: event.ip ?? null,
    };
}

function date_from_value(value)
{
    if (value instanceof Date) {
        return value;
    }
    return new Date(value);
}

function format_bucket(date, bucket)
{
    const time = (bucket === 'hour')
        ? Math.floor(date.getTime()/HOUR_MS)*HOUR_MS
        : Math.floor(date.getTime()/DAY_MS)*DAY_MS;
    const iso = new Date(time).toISOString();
    return (bucket === 'hour') ? `${iso.slice(0, 13)}:00Z` : iso.slice(0, 10);
}

function counts_increment(obj, key)
{
    obj[key] = count_from_value(obj[key]) + 1;
}

function counts_increment_event_status(obj, event_type, event_status)
{
    obj[event_type] ??= {};
    counts_increment(obj[event_type], event_status);
}

function count_from_value(value)
{
    return value || 0;
}

function top_entries_of(obj, limit)
{
    const entries = Object.entries(obj).sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    return entries.slice(0, limit).map(v => ({name: v[0], value: v[1]}));
}

module.exports = activity_summary_from_events;
