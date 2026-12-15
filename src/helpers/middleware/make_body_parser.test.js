const HttpError = require('../errors/classes/HttpError');
const assert = require('assert');
const express = require('express');
const make_body_parser = require('./make_body_parser');
const {Readable} = require('stream');

describe('make_body_parser', function () {

    // A request of `headers` with `body`, through `parser`: what it hands on
    // to the next middleware, and the request
    async function parse(parser, headers, body) {
        const chunk = Buffer.from(body);
        const req = new Readable({
            read() {
                this.push(chunk);
                this.push(null);
            },
        });
        req.headers = {'content-length': String(chunk.length), ...headers};
        const error = await new Promise(v => make_body_parser(parser)(req, {}, v));
        return {error, req};
    }

    const FORM = {'content-type': 'application/x-www-form-urlencoded'};

    it('hands a body it reads on, with no error', async function () {
        const {error, req} = await parse(express.urlencoded({extended: false}), FORM, 'display_name=Ann');
        assert.strictEqual(error, undefined);
        assert.deepStrictEqual({...req.body}, {display_name: 'Ann'});
    });

    it('refuses a body too large in words, with 413 and the parser\'s error as its cause', async function () {
        const {error} = await parse(express.urlencoded({extended: false, limit: 100}), FORM, `display_name=${'x'.repeat(200)}`);
        assert.ok(error instanceof HttpError);
        assert.deepStrictEqual([error.status, error.message, error.cause.type], [413, 'The form is too large to send: shorten what you typed', 'entity.too.large']);
    });

    it('refuses too many fields in words, with 413', async function () {
        const {error} = await parse(express.urlencoded({extended: false, parameterLimit: 2}), FORM, 'a=1&b=2&c=3');
        assert.ok(error instanceof HttpError);
        assert.deepStrictEqual([error.status, error.message], [413, 'The form has too many fields']);
    });

    it('refuses JSON it cannot read in words, with 400', async function () {
        const {error} = await parse(express.json(), {'content-type': 'application/json'}, '{');
        assert.ok(error instanceof HttpError);
        assert.deepStrictEqual([error.status, error.message], [400, 'The form could not be read: send it again']);
    });

    it('refuses a charset or an encoding it does not read in words, with 415', async function () {
        const charset = await parse(express.urlencoded({extended: false}), {'content-type': 'application/x-www-form-urlencoded; charset=koi8-r'}, 'a=1');
        assert.ok(charset.error instanceof HttpError);
        assert.deepStrictEqual([charset.error.status, charset.error.message], [415, 'The form is sent in a charset Authwall does not read: send it in UTF-8']);

        const encoding = await parse(express.urlencoded({extended: false}), {...FORM, 'content-encoding': 'compress'}, 'a=1');
        assert.ok(encoding.error instanceof HttpError);
        assert.deepStrictEqual([encoding.error.status, encoding.error.message], [415, 'The form is sent in an encoding Authwall does not read']);
    });

    it('hands any other error on as it is', async function () {
        const failure = Object.assign(new Error('stream is not readable'), {status: 500, expose: false, type: 'stream.not.readable'});
        const {error} = await parse((req, res, next) => next(failure), FORM, 'a=1');
        assert.strictEqual(error, failure);
    });

});
