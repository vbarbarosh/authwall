// The table the test suites leave in a database they make
// (tests/spin_test_database.js): the app refuses to start on a database
// that holds it (assert_database_not_for_tests).
const const_test_database = {
    mark_table: 'test_database_mark',
};

module.exports = const_test_database;
