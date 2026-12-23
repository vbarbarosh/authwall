const assert = require('assert');
const format_table = require('./format_table');

describe('format_table', function () {

    it('makes each column as wide as its longest cell or its header', function () {
        assert.deepStrictEqual(format_table(['IP', 'Status', 'Path'], [['198.51.100.7', '200', '/'], ['::1', '404', '/a']]), [
            'IP            Status  Path',
            '------------  ------  ----',
            '198.51.100.7  200     /',
            '::1           404     /a',
        ]);
    });

    it('writes the headers alone over no rows', function () {
        assert.deepStrictEqual(format_table(['IP', 'Status'], []), ['IP  Status', '--  ------']);
    });

    it('takes 200,000 rows, the last cell the longest', function () {
        const rows = Array.from({length: 200000}, (_, i) => [String(i + 1)]);
        const lines = format_table(['N'], rows);
        assert.strictEqual(lines.length, 200002);
        assert.deepStrictEqual(lines.slice(0, 3), ['N', '------', '1']);
        assert.strictEqual(lines.at(-1), '200000');
    });

});
