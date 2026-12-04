const assert = require('assert');
const is_deadlock = require('./is_deadlock');

// What mysql2 and pg set as error.code: the MySQL error name and the
// PostgreSQL SQLSTATE.
const tests = [
    ['MySQL, a deadlock', {code: 'ER_LOCK_DEADLOCK'}, true],
    ['PostgreSQL, a deadlock', {code: '40P01'}, true],
    ['MySQL, a lock wait timeout', {code: 'ER_LOCK_WAIT_TIMEOUT'}, false],
    ['MySQL, a duplicate key', {code: 'ER_DUP_ENTRY'}, false],
    ['PostgreSQL, a serialization failure', {code: '40001'}, false],
    ['SQLite, busy', {code: 'SQLITE_BUSY'}, false],
    ['an error with no code', new Error('Deadlock found when trying to get lock'), false],
    ['null', null, false],
    ['undefined', undefined, false],
];

describe('is_deadlock', function () {
    for (const [label, error, expected] of tests) {
        it(`${label} → ${expected}`, function () {
            assert.strictEqual(is_deadlock(error), expected);
        });
    }
});
