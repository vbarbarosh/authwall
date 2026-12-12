const assert = require('assert');
const yaml = require('yaml');
const yaml_var_names = require('./yaml_var_names');

describe('yaml_var_names', function () {
    it('finds the variables of values at any depth, in lists too', function () {
        const doc = yaml.parse('a: ${ONE}\nb:\n  c: "${TWO}:${THREE}"\n  d:\n    - ${FOUR}\n    - plain\n');
        assert.deepStrictEqual(yaml_var_names(doc), ['ONE', 'TWO', 'THREE', 'FOUR']);
    });
    it('reads nothing from a comment', function () {
        const doc = yaml.parse('a:\n  # b: ${ONE}\n  b: true\n');
        assert.deepStrictEqual(yaml_var_names(doc), []);
    });
    it('reads a document that holds itself once', function () {
        const doc = yaml.parse('a: &x\n  b: *x\n  c: ${ONE}\n');
        assert.deepStrictEqual(yaml_var_names(doc), ['ONE']);
    });
    it('reads nothing from an empty document, a number or a null', function () {
        assert.deepStrictEqual(yaml_var_names(yaml.parse('')), []);
        assert.deepStrictEqual(yaml_var_names(yaml.parse('a: 1\nb:\n')), []);
    });
});
