const assert = require('assert');
const config = require('../../../config');
const const_auth_event = require('../../../src/helpers/const/const_auth_event');
const db = require('../../../db');
const fs = require('fs');
const os = require('os');
const path = require('path');
const records_prune = require('../../../src/helpers/records_prune');

const DAY_MS = 24*60*60*1000;
// Periods past the first date MySQL takes, the first PostgreSQL takes, and
// the first a date can be, in turn
const DAYS_KEPT = [800000, 2500000, 100030000, 1000000000];

// See long_retention_period_prunes_on_every_database.md. Each runs on the
// database the suite runs on; a period too long for it threw on every
// prune.
describe('A long retention period prunes on every database | stories', function () {

    for (const days_kept of DAYS_KEPT) {
        it(`what ended, kept ${days_kept} days, stays, and the history older than a year goes`, async function () {
            config.retention = {ended_days: days_kept, history_days: 365};
            await using made = await records_make();

            const removed = await records_prune(made.now);

            assert.deepStrictEqual(await records_read(made), {sessions: ['ended-two-days-ago'], auth_events: ['one-day-old'], log_files: [made.new_log]});
            assert.deepStrictEqual({sessions: removed.sessions, auth_events: removed.auth_events, log_files: removed.log_files}, {sessions: 0, auth_events: 1, log_files: 1});
        });

        it(`the history, kept ${days_kept} days, stays, and what ended two days ago goes`, async function () {
            config.retention = {ended_days: 1, history_days: days_kept};
            await using made = await records_make();

            const removed = await records_prune(made.now);

            assert.deepStrictEqual(await records_read(made), {sessions: [], auth_events: ['one-day-old', 'two-years-old'], log_files: [made.new_log, made.old_log].sort()});
            assert.deepStrictEqual({sessions: removed.sessions, auth_events: removed.auth_events, log_files: removed.log_files}, {sessions: 1, auth_events: 0, log_files: 0});
        });
    }

});

// A session ended two days ago, sign-in events a day and two years old, and
// day logs of today and two years ago, in a logs folder of its own
async function records_make()
{
    const now = new Date();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logs-'));
    config.logs_dir = dir;
    const out = {
        dir,
        new_log: day_log_name_from_date(now),
        old_log: day_log_name_from_date(new Date(now.getTime() - 730*DAY_MS)),
        now,
        [Symbol.asyncDispose]: () => fs.promises.rm(dir, {recursive: true, force: true}),
    };
    for (const name of [out.new_log, out.old_log]) {
        fs.writeFileSync(path.join(dir, name), 'a line\n');
    }
    const created_at = new Date(now.getTime() - 40*DAY_MS);
    await db('sessions').insert({uid: 'ended-two-days-ago', user_id: null, ip: '127.0.0.1', ua: 'test', custom: '{}', created_at, updated_at: created_at, last_seen_at: created_at, expires_at: new Date(now.getTime() - 2*DAY_MS)});
    await db('auth_events').insert([
        {uid: 'one-day-old', event_type: const_auth_event.sign_in, event_status: 'success', created_at: new Date(now.getTime() - DAY_MS)},
        {uid: 'two-years-old', event_type: const_auth_event.sign_in, event_status: 'success', created_at: new Date(now.getTime() - 730*DAY_MS)},
    ]);
    return out;
}

// What the prune left of what records_make made
async function records_read(made)
{
    return {
        sessions: await db('sessions').where('uid', 'ended-two-days-ago').pluck('uid'),
        auth_events: (await db('auth_events').whereIn('uid', ['one-day-old', 'two-years-old']).pluck('uid')).sort(),
        log_files: fs.readdirSync(made.dir).sort(),
    };
}

// The name the daily logger gives the file of date's UTC day
function day_log_name_from_date(date)
{
    return `app-${date.toISOString().slice(0, 10)}.log`;
}
