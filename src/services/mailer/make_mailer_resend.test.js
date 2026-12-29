const assert = require('assert');
const config = require('../../../config');
const make_mailer_resend = require('./make_mailer_resend');
const nock = require('nock').default;
const pkg = require('../../../package.json');

describe('make_mailer_resend', function () {

    beforeEach(function () {
        nock.cleanAll();
        config.mailer.resend.key = 'resend-key';
        config.mailer.resend.from = 'Authwall <authwall@example.com>';
    });

    it('sends expected payload', async function () {
        nock('https://api.resend.com', {
            reqheaders: {
                accept: 'application/json',
                authorization: 'Bearer resend-key',
                'user-agent': `vbarbarosh/authwall:${pkg.version}`,
            },
        })
            .post('/emails', {
                from: 'Authwall <authwall@example.com>',
                to: 'Jane Doe <jane@example.com>',
                subject: 'Subject',
                text: 'Hello',
            })
            .reply(200, {id: 'resend-message-id'});

        using mailer = make_mailer_resend();

        const answer = await mailer.send({
            to: 'jane@example.com',
            to_name: 'Jane Doe',
            subject: 'Subject',
            text: 'Hello',
        });

        assert.deepStrictEqual(answer, {id: 'resend-message-id'});
        assert.equal(nock.isDone(), true);
    });

    it('throws a helpful error when provider rejects the request', async function () {

        nock('https://api.resend.com').post('/emails').reply(422, {message: 'Invalid `to` field'});

        using mailer = make_mailer_resend();

        await assert.rejects(
            () => mailer.send({to: 'bad@example.com', subject: 'Subject', text: 'Hello'}),
            function (error) {
                assert.match(error.message, /Email delivery failed: Invalid `to` field/);
                return true;
            }
        );
    });

    // What Resend answers a question with each kind of key, as its docs
    // say:
    // https://resend.com/docs/api-reference/errors
    const key_answers = [
        {name: 'takes a key with every right', status: 200, body: {data: []}, refusal: null},
        {name: 'takes a key made to send alone', status: 401, body: {name: 'restricted_api_key', message: 'This API key is restricted to only send emails.'}, refusal: null},
        {name: 'refuses a deleted key', status: 400, body: {name: 'validation_error', message: 'API key is invalid'}, refusal: 'Resend refuses the key in AUTHWALL_RESEND_KEY: API key is invalid'},
        {name: 'refuses a key switched off', status: 403, body: {name: 'restricted_api_key', message: 'API key is not active'}, refusal: 'Resend refuses the key in AUTHWALL_RESEND_KEY: API key is not active'},
        {name: 'refuses a suspended key', status: 403, body: {name: 'suspended_api_key', message: 'This API key is suspended'}, refusal: 'Resend refuses the key in AUTHWALL_RESEND_KEY: This API key is suspended'},
    ];

    for (const {name, status, body, refusal} of key_answers) {
        it(`check_key: Resend ${name}`, async function () {
            nock('https://api.resend.com', {reqheaders: {authorization: 'Bearer resend-key'}}).get('/domains').reply(status, body);

            using mailer = make_mailer_resend();

            assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(1000)}), refusal);
        });
    }

    for (const status of [429, 500]) {
        it(`check_key throws on ${status}, which says nothing of the key`, async function () {
            nock('https://api.resend.com').get('/domains').reply(status, {message: 'try later'});

            using mailer = make_mailer_resend();

            await assert.rejects(() => mailer.check_key({signal: AbortSignal.timeout(1000)}), {message: `Request failed with status code ${status}`});
        });
    }

    it('check_key throws on a firewall\'s 403, which says nothing of the key', async function () {
        nock('https://api.resend.com').get('/domains').reply(403, '<h1>Blocked by the office firewall</h1>', {'content-type': 'text/html'});

        using mailer = make_mailer_resend();

        await assert.rejects(() => mailer.check_key({signal: AbortSignal.timeout(1000)}), {message: 'Request failed with status code 403'});
    });

});
