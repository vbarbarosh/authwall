#!/usr/bin/env node

// ⚠️ Sentry must initialize before `require('express')`
const config = require('../config');
const sentry = require('./services/sentry');
const sessions_anonymous_trim = require('./helpers/session/sessions_anonymous_trim');
sentry.init_sentry(config);

const als = require('./helpers/als');
const bootstrap_database = require('./helpers/bootstrap_database');
const bootstrap_users = require('./helpers/bootstrap_users');
const cli = require('@vbarbarosh/node-helpers/src/cli');
const create_app = require('./create_app');
const db_from_knexvars = require('./helpers/db_from_knexvars');
const express_run = require('./helpers/express/express_run');
const is_key_accepted_before = require('./helpers/is_key_accepted_before');
const make_logger_daily = require('./services/logger/make_logger_daily');
const make_logger_stdout = require('./services/logger/make_logger_stdout');
const make_mailer_fake = require('./services/mailer/make_mailer_fake');
const make_mailer_mailjet = require('./services/mailer/make_mailer_mailjet');
const make_mailer_resend = require('./services/mailer/make_mailer_resend');
const make_mailer_ses = require('./services/mailer/make_mailer_ses');
const make_mailer_smtp = require('./services/mailer/make_mailer_smtp');
const pkg = require('../package.json');
const records_prune = require('./helpers/records_prune');
const render_config_summary = require('./helpers/render/render_config_summary');
const report_error = require('./helpers/errors/report_error');
const service_keys = require('./helpers/service_keys');
const service_keys_refusals = require('./helpers/service_keys_refusals');

const KEYS_CHECK_EVERY_MS = 24*60*60*1000;
const PRUNE_EVERY_MS = 60*60*1000;
const TRIM_EVERY_MS = 60*1000;

cli(main);

async function main()
{
    // Closed last: what ends before it may still report to it
    await using _sentry = {[Symbol.asyncDispose]: sentry.close_sentry};

    // A database that allows fewer connections than the pool's max turns
    // the next one away: the request then waits for a connection the pool
    // holds, which a request ends in milliseconds, and is not failed. The
    // scripts of bin/ keep knex's answer, the refusal at once.
    const db = db_from_knexvars({...config.knexvars, pool: {...config.knexvars.pool, propagateCreateError: false}});
    await using _ = {[Symbol.asyncDispose]: () => db.destroy()};

    await using logger = make_logger();

    logger.write(`[authwall_started] v${pkg.version}`);
    for (const line of render_config_summary(config)) {
        logger.write(line);
    }

    await using mailer = make_mailer(logger);

    await als.run({db, logger, mailer}, async function () {
        await bootstrap_database();
        await bootstrap_users();
        if (config.service_keys_checked) {
            await keys_check_start();
            setInterval(keys_check_tick, KEYS_CHECK_EVERY_MS).unref();
        }
        // Beside startup, not before it: a long backlog must not hold up
        // listening.
        records_prune_tick();
        setInterval(records_prune_tick, PRUNE_EVERY_MS).unref();
        sessions_anonymous_trim_tick();
        setInterval(sessions_anonymous_trim_tick, TRIM_EVERY_MS).unref();
        const app = await create_app();
        await express_run(app, config.port, config.listen, function (inst) {
            const {address, port} = inst.address();
            als.logger.write(`[authwall_ready] Listening to ${address}:${port}`);
        });
    });
}

// What has outlived config.retention goes at start and every hour after
// (M-10). It never throws: a failed pass is logged, and the next one tries
// again.
async function records_prune_tick()
{
    try {
        const removed = await records_prune(new Date());
        if (Object.values(removed).some(v => v > 0)) {
            als.logger.write(`[records_pruned] removed=${JSON.stringify(removed)}`);
        }
    }
    catch (error) {
        report_error(error);
    }
}

// The strangers' sessions past their cap go at start and every minute
// after, so a flood of them stands at most a minute above it. It never
// throws, as records_prune_tick.
async function sessions_anonymous_trim_tick()
{
    try {
        const removed = await sessions_anonymous_trim();
        if (removed > 0) {
            als.logger.write(`[sessions_anonymous_trimmed] removed=${removed}`);
        }
    }
    catch (error) {
        report_error(error);
    }
}

// A key of another service that never worked is a wrong setting: the mail
// service and the sign-in providers are asked before the start goes on, and
// a refusal stops it. A key that worked once is asked about beside the
// start: deleted since, it must not close the app at a restart to those who
// sign in another way.
async function keys_check_start()
{
    const known = [];
    const unknown = [];
    for (const service_key of service_keys()) {
        const is_known = await is_key_accepted_before(service_key);
        (is_known ? known : unknown).push(service_key);
    }
    keys_check(known);
    const refusals = await service_keys_refusals(unknown);
    if (refusals.length > 0) {
        throw new Error(refusals.map(v => v.message).join('\n'));
    }
}

async function keys_check_tick()
{
    await keys_check(service_keys());
}

// A refused key is reported and stops nothing. It never throws, as
// records_prune_tick.
async function keys_check(keys)
{
    for (const error of await service_keys_refusals(keys)) {
        report_error(error);
    }
}

function make_logger()
{
    if (config.logger === 'stdout') {
        return make_logger_stdout();
    }
    return make_logger_daily();
}

function make_mailer(logger)
{
    if (!config.mailer.enabled) {
        logger.write('🚫 Mailer is disabled: email verification, email change, password reset, and magic-link sign-in are unavailable');
        return make_mailer_fake();
    }

    switch (config.mailer.provider) {
    case 'resend':
        logger.write('📭 Settings Resend as mailer');
        return make_mailer_resend();
    case 'mailjet':
        logger.write('📭 Settings Mailjet as mailer');
        return make_mailer_mailjet();
    case 'ses':
        logger.write('📭 Settings SES as mailer');
        return make_mailer_ses();
    case 'smtp':
        logger.write('📭 Settings SMTP as mailer');
        return make_mailer_smtp();
    default:
        logger.write('⚠️ Using fake mailer');
        return make_mailer_fake();
    }
}
