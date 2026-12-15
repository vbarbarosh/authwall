const als = require('../../../src/helpers/als');
const assert = require('assert');
const config = require('../../../config');
const make_mailer_mailjet = require('../../../src/services/mailer/make_mailer_mailjet');
const make_mailer_resend = require('../../../src/services/mailer/make_mailer_resend');
const make_mailer_ses = require('../../../src/services/mailer/make_mailer_ses');
const nock = require('nock').default;
const {mock} = require('node:test');

const ANN_NAME = 'Ann <3';
const MALLORY_NAME = 'a\\" <mallory@evil.test>, \\"b';

// See name_with_a_bracket_or_a_quote_stays_a_name.md. Each mail service is
// handed the code's mail as it is in production, and nock reads what it got.
describe('Name with a bracket or a quote stays a name | stories', function () {

    beforeEach(function () {
        config.mailer.ses.region = 'us-east-1';
        config.mailer.ses.key = 'AKIDEXAMPLE';
        config.mailer.ses.secret = 'ses-secret';
        config.mailer.ses.from = 'Authwall <authwall@example.test>';
        config.mailer.resend.key = 're_key';
        config.mailer.resend.from = 'Authwall <authwall@example.test>';
        config.mailer.mailjet.key = 'mailjet-key';
        config.mailer.mailjet.secret = 'mailjet-secret';
        config.mailer.mailjet.from = 'Authwall <authwall@example.test>';
    });

    afterEach(function () {
        mock.restoreAll();
        nock.cleanAll();
    });

    it('sends Ann\'s code to her address alone on Amazon SES, her name "Ann <3"', async function () {
        const body = await mail_code_through(this, make_mailer_ses(), ANN_NAME);
        assert.deepStrictEqual(body.Destination.ToAddresses, ['ann@corp.test']);
    });

    it('sends it to her address alone on Amazon SES, the name Mallory gave her in a borrowed session', async function () {
        const body = await mail_code_through(this, make_mailer_ses(), MALLORY_NAME);
        assert.deepStrictEqual(body.Destination.ToAddresses, ['ann@corp.test']);
    });

    it('hands Resend one mailbox, Ann\'s, her name as she wrote it', async function () {
        const body = await mail_code_through(this, make_mailer_resend(), ANN_NAME);
        assert.deepStrictEqual(mailbox_from_header(body.to), {name: ANN_NAME, address: 'ann@corp.test', rest: ''});
    });

    it('hands Resend one mailbox, Ann\'s, Mallory\'s name read as a name and no address of its own', async function () {
        const body = await mail_code_through(this, make_mailer_resend(), MALLORY_NAME);
        assert.deepStrictEqual(mailbox_from_header(body.to), {name: MALLORY_NAME, address: 'ann@corp.test', rest: ''});
    });

    it('hands Mailjet Ann\'s address and Mallory\'s name as two fields', async function () {
        const body = await mail_code_through(this, make_mailer_mailjet(), MALLORY_NAME);
        assert.deepStrictEqual(body.Messages[0].To, [{Email: 'ann@corp.test', Name: MALLORY_NAME}]);
    });

});

// Ann, signed in, named `name`, asks for the code that confirms it is her;
// the mail goes through `mailer`. What its service was handed.
async function mail_code_through(ctx, mailer, name)
{
    const {user_id} = await ctx.sign_in({email: 'ann@corp.test', password: 'anns-pass-123'});
    await ctx.http_post_json('/auth/profile', {display_name: name});
    assert.strictEqual((await ctx.http_get_json('/auth/status')).display_name, name);

    const bodies = [];
    nock('https://email.us-east-1.amazonaws.com').post('/v2/email/outbound-emails', v => bodies.push(v)).reply(200, {MessageId: 'ses-message-id'});
    nock('https://api.resend.com').post('/emails', v => bodies.push(v)).reply(200, {id: 'resend-id'});
    nock('https://api.mailjet.com').post('/v3.1/send', v => bodies.push(v)).reply(200, {Messages: [{Status: 'success'}]});
    mock.method(als.mailer, 'send', mailer.send);

    await ctx.http_post_json('/auth/confirm/request');
    assert.strictEqual(bodies.length, 1, `user ${user_id}: no mail reached the service`);
    return bodies[0];
}

// The first mailbox RFC 5322 reads in a value that opens with a quoted name:
// the name with its backslash escapes undone, the address in the angle
// brackets after it, and whatever follows them.
function mailbox_from_header(value)
{
    const match = value.match(/^"((?:[^"\\]|\\.)*)" <([^<>]*)>/);
    if (!match) {
        return null;
    }
    return {name: match[1].replace(/\\(.)/g, '$1'), address: match[2], rest: value.slice(match[0].length)};
}
