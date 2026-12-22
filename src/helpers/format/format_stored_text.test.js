const assert = require('assert');
const format_stored_text = require('./format_stored_text');

describe('format_stored_text', function () {

    it('leaves a plain word bare, and quotes it when asked', function () {
        assert.strictEqual(format_stored_text('bob@authwall.test'), 'bob@authwall.test');
        assert.strictEqual(format_stored_text('bob', {quoted: true}), '"bob"');
    });

    it('quotes what is no plain word, its letters as they are', function () {
        assert.strictEqual(format_stored_text('bob, confirmed'), '"bob, confirmed"');
        assert.strictEqual(format_stored_text('say "hi"'), '"say \\"hi\\""');
        assert.strictEqual(format_stored_text('Зоя 😀'), '"Зоя 😀"');
        assert.strictEqual(format_stored_text(''), '""');
    });

    it('writes out what a terminal acts on: the controls, DEL and the C1 range', function () {
        assert.strictEqual(format_stored_text('\u001b[2J'), '"\\u001b[2J"');
        assert.strictEqual(format_stored_text('a\r\nb'), '"a\\r\\nb"');
        assert.strictEqual(format_stored_text('\u007f\u0080\u009b2J\u009f'), '"\\u007f\\u0080\\u009b2J\\u009f"');
    });

    it('writes out what turns a line around, or shows nothing', function () {
        assert.strictEqual(format_stored_text('ann\u202etset'), '"ann\\u202etset"');
        assert.strictEqual(format_stored_text('bob\u200b'), '"bob\\u200b"');
        assert.strictEqual(format_stored_text('bob\u00a0b\u2028'), '"bob\\u00a0b\\u2028"');
        assert.strictEqual(format_stored_text('bob\u{e0041}'), '"bob\\udb40\\udc41"');
    });

});
