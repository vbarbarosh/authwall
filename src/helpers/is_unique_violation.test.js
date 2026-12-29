const Database = require('better-sqlite3');
const assert = require('assert');
const is_unique_violation = require('./is_unique_violation');

// What mysql2 and pg set as error.code: the MySQL error name and the
// PostgreSQL SQLSTATE.
const TESTS = [
    ['MySQL, a duplicate key', {code: 'ER_DUP_ENTRY'}, true],
    ['PostgreSQL, a duplicate key', {code: '23505'}, true],
    ['MySQL, NOT NULL', {code: 'ER_BAD_NULL_ERROR'}, false],
    ['MySQL, a foreign key', {code: 'ER_NO_REFERENCED_ROW_2'}, false],
    ['PostgreSQL, NOT NULL', {code: '23502'}, false],
    ['PostgreSQL, a foreign key', {code: '23503'}, false],
    ['sqlite3, any constraint', {code: 'SQLITE_CONSTRAINT'}, false],
    ['a number, not a SQLSTATE', {code: 23505}, false],
    ['an error with no code', new Error('UNIQUE constraint failed'), false],
    ['null', null, false],
    ['undefined', undefined, false],
];

// What better-sqlite3 throws, one statement per constraint.
const SQLITE_TESTS = [
    ['INSERT INTO items (id, slug, title) VALUES (2, \'a\', \'x\')', true],
    ['INSERT INTO items (id, slug, title) VALUES (1, \'b\', \'x\')', true],
    ['INSERT INTO items (id, slug, title) VALUES (3, \'c\', NULL)', false],
    ['INSERT INTO items (id, slug, title, size) VALUES (4, \'d\', \'x\', 0)', false],
    ['INSERT INTO tags (id, item_id) VALUES (1, 99)', false],
];

describe('is_unique_violation', function () {
    for (const [label, error, expected] of TESTS) {
        it(`${label} → ${expected}`, function () {
            assert.strictEqual(is_unique_violation(error), expected);
        });
    }
    for (const [sql, expected] of SQLITE_TESTS) {
        it(`better-sqlite3: ${sql} → ${expected}`, function () {
            assert.strictEqual(is_unique_violation(sqlite_error_catch(sql)), expected);
        });
    }
});

function sqlite_error_catch(sql)
{
    const sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    sqlite.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, slug TEXT UNIQUE, title TEXT NOT NULL, size INTEGER CHECK (size > 0))');
    sqlite.exec('CREATE TABLE tags (id INTEGER PRIMARY KEY, item_id INTEGER REFERENCES items (id))');
    sqlite.exec('INSERT INTO items (id, slug, title) VALUES (1, \'a\', \'x\')');
    try {
        sqlite.exec(sql);
    }
    catch (error) {
        return error;
    }
    finally {
        sqlite.close();
    }
    throw new Error(`No error from: ${sql}`);
}
