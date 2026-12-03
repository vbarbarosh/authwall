const assert = require('assert');
const target_origin_form = require('./target_origin_form');

describe('target_origin_form', function () {

    it('keeps the path and the query as asked', function () {
        assert.strictEqual(target_origin_form('/files/Tom&Jerry.pdf'), '/files/Tom&Jerry.pdf');
        assert.strictEqual(target_origin_form('/search?q=books&page=2'), '/search?q=books&page=2');
        assert.strictEqual(target_origin_form('/notes/a%23b'), '/notes/a%23b');
    });

    it('drops the scheme and host of an absolute URL', function () {
        assert.strictEqual(target_origin_form('http://apps.test/tags/c++?x=1'), '/tags/c++?x=1');
        assert.strictEqual(target_origin_form('https://apps.test'), null);
    });

    it('is null for a target that is not a path', function () {
        for (const v of [undefined, null, '', '*', 'apps.test:443', '/a#b']) {
            assert.strictEqual(target_origin_form(v), null, String(v));
        }
    });

});
