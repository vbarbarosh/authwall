require('./tests/test_run_refused_in_production');
require('./tests/test_run_leaves_no_temp_files');

// A per-run database: the suite must never touch data/db.sqlite3 (the
// developer's working copy) or the database .env names, so it reads no .env.
// An exported AUTHWALL_DB names one of its own, which spin_test_database
// refuses when it holds someone's data (AW-105).
const test_db_file = require('path').join(require('os').tmpdir(), `authwall-test-${process.pid}.sqlite3`);
process.env.AUTHWALL_DB ??= `sqlite://${test_db_file}`;
process.env.AUTHWALL_SECRET ??= require('crypto').randomBytes(32).toString('base64url');
process.env.AUTHWALL_RATE_LIMITING ??= '0';
process.env.AUTHWALL_MAILER = 'fake';
process.env.AUTHWALL_FLOWS = 'username,email,magic_link_and_code';
process.env.AUTHWALL_CONFIRM_EMAIL_REQUIRED = 'false';
process.env.AUTHWALL_BCRYPT_ROUNDS = '4';

const als = require('./src/helpers/als');
const bootstrap_database = require('./src/helpers/bootstrap_database');
const config = require('./config');
const db_from_knexvars = require('./src/helpers/db_from_knexvars');
const fs = require('fs');
const knexvars_disk_not_awaited = require('./tests/knexvars_disk_not_awaited');
const make_logger_fake = require('./src/services/logger/make_logger_fake');
const make_logger_stdout = require('./src/services/logger/make_logger_stdout');
const make_mailer_fake = require('./src/services/mailer/make_mailer_fake');
const os = require('os');
const path = require('path');
const setup_servers = require('./tests/setup_servers');
const spin_test_database = require('./tests/spin_test_database');
const {Runnable} = require('mocha/lib/runnable');

const data_dir = path.join(__dirname, 'data');
const db = db_from_knexvars(knexvars_disk_not_awaited(config.knexvars));
const original_run = Runnable.prototype.run;
const test_files_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-test-files-'));

// The run's own folders for the files the app writes, gone with the run:
// the configuration names data/'s, where each photo a test saved stayed,
// and where records_prune deleted the day logs older than a year. Set
// before the tests load a route: routes/profile.js gives multer its folder
// once, when it is first required.
config.logs_dir = path.join(test_files_dir, 'logs');
config.uploads_dir = path.join(test_files_dir, 'uploads');
config.temp_uploads_dir = path.join(test_files_dir, 'temp-uploads');
for (const dir of [config.logs_dir, config.uploads_dir, config.temp_uploads_dir]) {
    fs.mkdirSync(dir);
}

const saved_config = structuredClone(config);

// What data/ holds as the run begins, with the folders loading the
// configuration makes (config/make_config.js).
const data_entries_before = fs.readdirSync(data_dir, {recursive: true});

// data/ is the developer's: the app's database, its secret, its photos and
// logs. A run that leaves anything new there fails, naming each entry. What
// goes from it is not watched: an app a test starts from the checkout
// prunes data/logs by its own retention as it starts, as bin/run does.
function assert_nothing_new_in_data_dir(entries_before)
{
    const entries_added = fs.readdirSync(data_dir, {recursive: true}).filter(v => !entries_before.includes(v));
    if (entries_added.length) {
        throw new Error(`The run left new entries in ${data_dir}, where tests write nothing: ${entries_added.join(', ')}`);
    }
}

// A line written after a request's answer, a mail's failure say, is waited
// for as a mail is: the request's own answer is out before it.
async function wait_for_log(written_logs, pattern, timeout_ms = 500)
{
    const deadline = Date.now() + timeout_ms;
    while (!written_logs.some(v => pattern.test(v))) {
        if (Date.now() >= deadline) {
            throw new Error(`Timed out waiting for a log line matching ${pattern}`);
        }
        await new Promise(v => setImmediate(v));
    }
}

async function wait_for_emails(sent_emails, count, timeout_ms = 500)
{
    const deadline = Date.now() + timeout_ms;
    while (sent_emails.length < count) {
        if (Date.now() >= deadline) {
            throw new Error(`Timed out waiting for ${count} email(s) (got ${sent_emails.length})`);
        }
        await new Promise(resolve => setImmediate(resolve));
    }
}

// Children before parents: every other table references users.
const tables_in_delete_order = [
    'auth_events',
    'password_tries',
    'browser_marks',
    'sessions',
    'confirm_codes',
    'personal_access_tokens',
    'password_reset_tokens',
    'email_verify_tokens',
    'email_change_tokens',
    'magic_links',
    'spent_confirmations',
    'user_identities',
    'users',
    'accepted_keys',
];

async function truncate_all()
{
    for (const table of tables_in_delete_order) {
        await db(table).del();
    }
}

// A test's requests share its one connection, and the letters written after
// their answers do too: each query waits there for the one before it. pg
// keeps them in a line of its own, warns, and refuses them from version 9.
// On the pool, where a [concurrent] test runs, no two requests share one.
function queries_in_turn(connection)
{
    if (saved_config.knexvars.client !== 'pg') {
        return {[Symbol.dispose]: () => null};
    }
    const query = connection.query.bind(connection);
    let last = Promise.resolve();
    connection.query = async function (sql, callback) {
        const {promise, resolve} = Promise.withResolvers();
        const before = last;
        last = promise;
        await before;
        query(sql, function (...args) {
            resolve();
            callback(...args);
        });
    };
    return {[Symbol.dispose]: () => Reflect.deleteProperty(connection, 'query')};
}

// A test's rows are gone before the next test begins. knex waits five
// seconds for its own ROLLBACK, then gives the connection back, the server
// still at it: MySQL on a slow machine took longer for the million rows of a
// flood, and the tests after it waited for the rest and timed out. A
// statement sent as any other is waited for to its end. The BEGIN is for
// knex's ROLLBACK: SQLite refuses one where no transaction is open.
async function transaction_undo(trx)
{
    await trx.raw('ROLLBACK');
    await trx.raw('BEGIN');
    await trx.rollback();
}

Runnable.prototype.run = function (fn) {
    if (this.type === 'test' && !this.fn.__wrapped__) {
        const original_fn = this.fn;
        this.fn = async function (...args) {
            this.written_logs = [];
            this.sent_emails = [];
            this.wait_for_emails = count => wait_for_emails(this.sent_emails, count);
            this.wait_for_log = wait_for_log.bind(null, this.written_logs);
            await using logger = make_logger_fake(this.written_logs);
            await using mailer = make_mailer_fake(this.sent_emails);
            if (this._runnable.title.includes('[concurrent]')) {
                // A test that fires simultaneous requests needs each request's
                // transaction on its own pooled connection, as in production.
                // Inside the per-test transaction below they would all share
                // one connection, the app's transactions would become savepoints
                // on it, and one request's ROLLBACK TO SAVEPOINT would erase
                // what another request had already written in between. Such a
                // test runs against the pool and is cleaned up by truncation.
                // So does one that starts another program on this database: on
                // SQLite that transaction holds the file for writing.
                await using _ = {[Symbol.asyncDispose]: () => als.run({db}, truncate_all)};
                await setup_servers.spin({db, logger, mailer}, this, () => original_fn.apply(this, args));
                return;
            }
            const trx = await db.transaction();
            using _turns = queries_in_turn(await trx.client.acquireConnection());
            await using _ = {[Symbol.asyncDispose]: () => transaction_undo(trx)};
            await setup_servers.spin({db: trx, logger, mailer}, this, () => original_fn.apply(this, args));
        };
        this.fn.__wrapped__ = true;
    }
    return original_run.call(this, fn);
};

module.exports = {
    spec: 'tests/api/**/*.test.js',
    timeout: 10000,
    reporter: require('./tests/mocha_reporter'),
    require: [__filename],
    mochaHooks: {
        beforeAll: async function () {
            this.timeout(30000);
            await spin_test_database(db);
            // The suites' own database, marked just now: the app refuses it
            // to every start but the harnesses' (bootstrap_database).
            config.test_database_allowed = true;
            await using logger = make_logger_stdout();
            await als.run({db, logger}, () => bootstrap_database());
            process.stdout.write('\n');
        },
        afterAll: async function () {
            await db.destroy();
            assert_nothing_new_in_data_dir(data_entries_before);
        },
        beforeEach: function () {
            for (const key of Object.keys(config)) {
                delete config[key];
            }
            Object.assign(config, structuredClone(saved_config));
        },
    },
};
