const const_user_identity = require('../const/const_user_identity');
const db = require('../../../db');

async function activity_summary_events_load(options)
{
    const events = await auth_events_of_period(options).orderBy('created_at', 'asc');
    await events_attach_user_emails(events, options);
    return events;
}

function auth_events_of_period(options)
{
    return db('auth_events').where('created_at', '>=', options.since).where('created_at', '<', options.until);
}

// The people are named by the same events, in a subquery, never by a value
// each: a query binds 32,766 values at most on SQLite, 65,535 on PostgreSQL,
// and a busy period has more people.
async function events_attach_user_emails(events, options)
{
    const identities = await db('user_identities')
        .where({type: const_user_identity.email})
        .whereIn('user_id', auth_events_of_period(options).whereNotNull('user_id').select('user_id'))
        .orderByRaw('primary_at IS NULL ASC')
        .orderBy('id', 'asc');
    const emails = {};
    for (const ident of identities) {
        emails[ident.user_id] ??= ident.value;
    }
    for (const event of events) {
        event.user_email = emails[event.user_id] ?? null;
    }
}

module.exports = activity_summary_events_load;
