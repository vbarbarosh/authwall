const assert = require('assert');
const config = require('../../../config');
const make_mailer_ses = require('./make_mailer_ses');
const nock = require('nock').default;

describe('make_mailer_ses', function () {

    beforeEach(function () {
        nock.cleanAll();
        config.mailer.ses.region = 'us-east-1';
        config.mailer.ses.key = 'AKIDEXAMPLE';
        config.mailer.ses.secret = 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY';
        config.mailer.ses.session_token = 'session-token';
        config.mailer.ses.from = 'Authwall <authwall@example.com>';
    });

    it('sends expected payload and signs request', async function () {
        nock('https://email.us-east-1.amazonaws.com', {
            reqheaders: {
                accept: 'application/json',
                authorization: 'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20240102/us-east-1/ses/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token, Signature=4d57f54931634e267175f54e210348f11bba2640988f780703b515e2c84b50c4',
                'content-type': 'application/json',
                'x-amz-content-sha256': '3f49a9a5447420a022865a97effe88cc397012950f5ab20204be5c6b1ec0f088',
                'x-amz-date': '20240102T030405Z',
                'x-amz-security-token': 'session-token',
            },
        })
            .post('/v2/email/outbound-emails', {
                FromEmailAddress: 'Authwall <authwall@example.com>',
                Destination: {
                    ToAddresses: ['jane@example.com'],
                },
                Content: {
                    Simple: {
                        Subject: {
                            Charset: 'UTF-8',
                            Data: 'Subject',
                        },
                        Body: {
                            Text: {
                                Charset: 'UTF-8',
                                Data: 'Hello',
                            },
                        },
                    },
                },
            })
            .reply(200, {MessageId: 'ses-message-id'});

        using mailer = make_mailer_ses({now: () => new Date('2024-01-02T03:04:05Z')});
        const out = await mailer.send({
            to: 'jane@example.com',
            to_name: 'Jane, Jr.',
            subject: 'Subject',
            text: 'Hello',
        });

        assert.deepStrictEqual(out, {MessageId: 'ses-message-id'});
        assert.equal(nock.isDone(), true);
    });

    it('throws a helpful error when SES rejects the request', async function () {
        nock('https://email.us-east-1.amazonaws.com')
            .post('/v2/email/outbound-emails')
            .reply(400, {message: 'Email address is not verified', __type: 'MessageRejected'});

        using mailer = make_mailer_ses({now: () => new Date('2024-01-02T03:04:05Z')});

        await assert.rejects(
            () => mailer.send({to: 'bad@example.com', subject: 'Subject', text: 'Hello'}),
            function (error) {
                assert.match(error.message, /Email delivery failed: MessageRejected: Email address is not verified/);
                return true;
            }
        );
    });

    it('check_key: SES takes a key that may read the account, its question signed', async function () {
        nock('https://email.us-east-1.amazonaws.com', {
            reqheaders: {
                authorization: 'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20240102/us-east-1/ses/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token, Signature=eff045a984cbb1ca7d3379dac6c8d271a93dce18bf6b40d1d19c7f38f530d7fc',
                'content-type': 'application/json',
                'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
                'x-amz-date': '20240102T030405Z',
                'x-amz-security-token': 'session-token',
            },
        }).get('/v2/email/account').reply(200, {SendingEnabled: true});

        using mailer = make_mailer_ses({now: () => new Date('2024-01-02T03:04:05Z')});

        assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(1000)}), null);
    });

    // What SES answers with status 403:
    // https://docs.aws.amazon.com/ses/latest/APIReference-V2/CommonErrors.html
    const key_answers = [
        {name: 'takes a key that may send alone', type: 'AccessDeniedException', message: 'User: arn:aws:iam::1:user/authwall is not authorized to perform: ses:GetAccount', refusal: null},
        {name: 'refuses a deleted key', type: 'UnrecognizedClientException', message: 'The security token included in the request is invalid.', refusal: 'Amazon SES refuses the key in AUTHWALL_SES_KEY and AUTHWALL_SES_SECRET: UnrecognizedClientException: The security token included in the request is invalid.'},
        {name: 'refuses a session token past its time', type: 'ExpiredTokenException:http://internal.amazon.com/coral/', message: 'The security token included in the request is expired', refusal: 'Amazon SES refuses the key in AUTHWALL_SES_KEY and AUTHWALL_SES_SECRET: ExpiredTokenException: The security token included in the request is expired'},
        {name: 'refuses a wrong secret, the request it repeats left out', type: 'InvalidSignatureException', message: 'The request signature we calculated does not match the signature you provided.\n\nThe Canonical String for this request should have been\nx-amz-security-token:session-token', refusal: 'Amazon SES refuses the key in AUTHWALL_SES_KEY and AUTHWALL_SES_SECRET: InvalidSignatureException: The request signature we calculated does not match the signature you provided.'},
    ];

    for (const {name, type, message, refusal} of key_answers) {
        it(`check_key: SES ${name}`, async function () {
            nock('https://email.us-east-1.amazonaws.com').get('/v2/email/account').reply(403, {message}, {'x-amzn-ErrorType': type});

            using mailer = make_mailer_ses();

            assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(1000)}), refusal);
        });
    }

    for (const status of [400, 404, 500]) {
        it(`check_key throws on ${status}, which says nothing of the key`, async function () {
            nock('https://email.us-east-1.amazonaws.com').get('/v2/email/account').reply(status, {message: 'try later'});

            using mailer = make_mailer_ses();

            await assert.rejects(() => mailer.check_key({signal: AbortSignal.timeout(1000)}), {message: `Request failed with status code ${status}`});
        });
    }

    it('check_key throws on a firewall\'s 403, which says nothing of the key', async function () {
        nock('https://email.us-east-1.amazonaws.com').get('/v2/email/account').reply(403, '<h1>Blocked by the office firewall</h1>', {'content-type': 'text/html'});

        using mailer = make_mailer_ses();

        await assert.rejects(() => mailer.check_key({signal: AbortSignal.timeout(1000)}), {message: 'Request failed with status code 403'});
    });

});
