const assert = require('assert');
const config = require('../../../config');
const make_mailer_mailjet = require('./make_mailer_mailjet');
const nock = require('nock').default;

describe('make_mailer_mailjet', function () {

    beforeEach(function () {
        nock.cleanAll();
        config.mailer.mailjet.key = 'mailjet-key';
        config.mailer.mailjet.secret = 'mailjet-secret';
        config.mailer.mailjet.from = 'Authwall <authwall@example.com>';
    });

    it('sends expected payload', async function () {

        nock('https://api.mailjet.com', {reqheaders: {accept: 'application/json'}})
            .post('/v3.1/send', {
                Messages: [
                    {
                        From: {Email: 'authwall@example.com', Name: 'Authwall'},
                        To: [{Email: 'jane@example.com', Name: 'Jane Doe'}],
                        Subject: 'Subject',
                        TextPart: 'Hello',
                    },
                ],
            })
            .basicAuth({user: 'mailjet-key', pass: 'mailjet-secret'})
            .reply(200, {Messages: [{Status: 'success', To: [{MessageID: 123}]}]});

        using mailer = make_mailer_mailjet();
        const answer = await mailer.send({
            to: 'jane@example.com',
            to_name: 'Jane Doe',
            subject: 'Subject',
            text: 'Hello',
        });

        assert.deepStrictEqual(answer, {
            Messages: [{Status: 'success', To: [{MessageID: 123}]}],
        });

        assert.equal(nock.isDone(), true);
    });

    it('throws a helpful error when provider rejects the request', async function () {

        nock('https://api.mailjet.com')
            .post('/v3.1/send')
            .basicAuth({user: 'mailjet-key', pass: 'mailjet-secret'})
            .reply(400, {ErrorMessage: 'Invalid email'});

        using mailer = make_mailer_mailjet();

        await assert.rejects(() => mailer.send({to: 'bad@example.com', subject: 'Subject', text: 'Hello'}),
            function (error) {
                assert.match(error.message, /Email delivery failed: Invalid email/);
                return true;
            }
        );
    });

    it('check_key: Mailjet takes a key that works', async function () {
        nock('https://api.mailjet.com').get('/v3/REST/sender?countOnly=1').basicAuth({user: config.mailer.mailjet.key, pass: config.mailer.mailjet.secret}).reply(200, {Count: 0, Data: [], Total: 0});

        using mailer = make_mailer_mailjet();

        assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(1000)}), null);
    });

    it('check_key: Mailjet refuses a deleted key', async function () {
        nock('https://api.mailjet.com').get('/v3/REST/sender?countOnly=1').reply(401, '');

        using mailer = make_mailer_mailjet();

        assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(1000)}), 'Mailjet refuses the key in AUTHWALL_MAILJET_KEY and AUTHWALL_MAILJET_SECRET: it answers 401');
    });

    for (const status of [403, 429, 500]) {
        it(`check_key throws on ${status}, which says nothing of the key`, async function () {
            nock('https://api.mailjet.com').get('/v3/REST/sender?countOnly=1').reply(status, '');

            using mailer = make_mailer_mailjet();

            await assert.rejects(() => mailer.check_key({signal: AbortSignal.timeout(1000)}), {message: `Request failed with status code ${status}`});
        });
    }

});
