const crypto = require('crypto');
const os = require('os');
const path = require('path');

// A per-run database: the suite must never touch data/db.sqlite3 (the
// developer's working copy) or the database .env names, so it reads no .env.
// An exported AUTHWALL_DB names one of its own, which spin_test_database
// refuses when it holds someone's data (AW-105).
const test_db_file = path.join(os.tmpdir(), `authwall-test-${process.pid}.sqlite3`);
process.env.AUTHWALL_DB ??= `sqlite://${test_db_file}`;
process.env.AUTHWALL_SECRET ??= crypto.randomBytes(32).toString('base64url');
process.env.AUTHWALL_RATE_LIMITING ??= '0';
process.env.AUTHWALL_MAILER = 'fake';
process.env.AUTHWALL_FLOWS = 'username,email,magic_link_and_code';
process.env.AUTHWALL_CONFIRM_EMAIL_REQUIRED = 'false';
process.env.AUTHWALL_BCRYPT_ROUNDS = '4';
