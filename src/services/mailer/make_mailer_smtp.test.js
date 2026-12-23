const assert = require('assert');
const config = require('../../../config');
const make_certificate = require('../../../tests/make_certificate');
const make_mailer_smtp = require('./make_mailer_smtp');
const nock = require('nock').default;
const start_smtp_server = require('../../../tests/start_smtp_server');
const tls = require('tls');
const {mock} = require('node:test');

const USER = 'notes@myapp.test';
const PASSWORD = 'pa ss#1/é';
const BOB = {to: 'bob@myapp.test', to_name: 'Bob', subject: 'Hello, Bob', text: 'Hi Bob,\n\nThis is for you.\n'};

describe('make_mailer_smtp', function () {

    const trusted = make_certificate();
    const mailbox = {user: USER, password: PASSWORD};
    const mailer_saved = structuredClone(config.mailer);
    const public_url_saved = config.public_url;
    const ca_saved = tls.getCACertificates('default');

    // Loaded, nock stands between the process and each connection it opens,
    // and a TLS that fails ends in another order there.
    before(function () {
        nock.restore();
        tls.setDefaultCACertificates([...ca_saved, trusted.cert]);
    });

    after(function () {
        tls.setDefaultCACertificates(ca_saved);
        nock.activate();
    });

    beforeEach(function () {
        config.mailer.smtp.from = 'Notes <noreply@myapp.test>';
    });

    afterEach(function () {
        Object.assign(config.mailer, structuredClone(mailer_saved));
        config.public_url = public_url_saved;
        mock.restoreAll();
    });

    describe('send', function () {

        it('signs in over TLS from the first byte and sends the letter', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'at_once'});
            using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

            const {response, message_id} = await mailer.send(BOB);

            assert.strictEqual(response, '250 2.0.0 Ok: queued as 1');
            assert.match(message_id, /^<[^<>@]+@myapp\.test>$/);
            const [letter] = server.letters;
            assert.strictEqual(letter.from, 'noreply@myapp.test');
            assert.deepStrictEqual(letter.to, ['bob@myapp.test']);
            assert.strictEqual(letter.headers.from, 'Notes <noreply@myapp.test>');
            assert.strictEqual(letter.headers.to, 'Bob <bob@myapp.test>');
            assert.strictEqual(letter.headers.subject, 'Hello, Bob');
            assert.strictEqual(letter.text, BOB.text);
        });

        it('begins TLS by STARTTLS before it signs in', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'starttls'});
            using mailer = mailer_at(`smtp://${user_info()}@localhost:${server.port}`);

            await mailer.send(BOB);

            assert.deepStrictEqual(server.lines.map(v => v.split(' ')[0]).slice(0, 4), ['EHLO', 'STARTTLS', 'EHLO', 'AUTH']);
            assert.strictEqual(server.letters.length, 1);
        });

        // Microsoft 365 is one.
        it('signs in to a server that takes AUTH LOGIN and no AUTH PLAIN', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'at_once', reply: v => (v.verb === 'EHLO') ? '250-mail.myapp.test\r\n250 AUTH LOGIN XOAUTH2' : undefined});
            using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

            await mailer.send(BOB);

            assert.ok(server.lines.includes('AUTH LOGIN'), server.lines.join('\n'));
            assert.strictEqual(server.letters.length, 1);
            assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(2000)}), null);
        });

        it('sends with no TLS and no sign-in to a relay with tls=off', async function () {
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await mailer.send(BOB);

            assert.deepStrictEqual(server.lines.map(v => v.split(' ')[0]).filter(v => ['STARTTLS', 'AUTH'].includes(v)), []);
            assert.strictEqual(server.letters.length, 1);
        });

        // The offer may be taken out of the server's answer by somebody
        // between the two.
        it('sends neither the password nor a letter where STARTTLS is not offered', async function () {
            await using server = await start_smtp_server(mailbox);
            using mailer = mailer_at(`smtp://${user_info()}@localhost:${server.port}`);

            await assert.rejects(mailer.send(BOB), {message: 'Email delivery failed: Error upgrading connection with STARTTLS: 502 5.5.1 Command not implemented'});

            assert.deepStrictEqual(server.lines.map(v => v.split(' ')[0]), ['EHLO', 'STARTTLS']);
            assert.deepStrictEqual(server.letters, []);
        });

        // It would go out as nobody's, and end as spam or not arrive at all.
        it('sends no letter without the sign-in where the server offers no sign-in', async function () {
            await using server = await start_smtp_server({certificate: trusted, tls_mode: 'at_once'});
            using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

            await assert.rejects(mailer.send(BOB), {message: 'Email delivery failed: Invalid login: 503 5.5.1 Authentication not enabled'});

            assert.deepStrictEqual(server.letters, []);
        });

        it('sends nothing to a server whose certificate nobody vouches for', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: make_certificate(), tls_mode: 'at_once'});
            using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

            await assert.rejects(mailer.send(BOB), /^Error: Email delivery failed: self-signed certificate/);

            assert.deepStrictEqual(server.lines, []);
        });

        it('checks the certificate with NODE_TLS_REJECT_UNAUTHORIZED=0 too', async function () {
            const saved = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
            await using server = await start_smtp_server({...mailbox, certificate: make_certificate(), tls_mode: 'starttls'});
            using mailer = mailer_at(`smtp://${user_info()}@localhost:${server.port}`);
            try {
                process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
                await assert.rejects(mailer.send(BOB), /^Error: Email delivery failed: self-signed certificate/);
            }
            finally {
                if (saved === undefined) {
                    delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
                }
                else {
                    process.env.NODE_TLS_REJECT_UNAUTHORIZED = saved;
                }
            }

            assert.deepStrictEqual(server.lines.map(v => v.split(' ')[0]), ['EHLO', 'STARTTLS']);
        });

        it('says it is the public host of Authwall', async function () {
            config.public_url = 'https://auth.myapp.test';
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await mailer.send(BOB);

            assert.strictEqual(server.lines[0], 'EHLO auth.myapp.test');
        });

        it('sends text alone, and names no library', async function () {
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await mailer.send(BOB);

            const {headers} = server.letters[0];
            assert.match(headers['content-type'], /^text\/plain; charset=utf-8$/);
            assert.strictEqual(headers['x-mailer'], undefined);
            assert.strictEqual(headers['user-agent'], undefined);
        });

        const texts = [
            {name: 'a dot alone on a line', text: 'Before\n.\nAfter\n..\nEnd\n'},
            {name: 'letters of another script', text: 'Привіт, Зоє — ось код: 123456\n'},
            {name: 'a line longer than a letter may have', text: `${'https://auth.myapp.test/?token='}${'a'.repeat(2000)}\n`},
            {name: 'the path of a file', text: '/etc/passwd'},
        ];
        for (const {name, text} of texts) {
            it(`brings the text whole: ${name}`, async function () {
                await using server = await start_smtp_server();
                using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

                await mailer.send({...BOB, text});

                assert.strictEqual(server.letters.length, 1);
                assert.strictEqual(server.letters[0].text.trimEnd(), text.trimEnd());
                assert.ok(server.letters[0].raw.split('\n').every(v => v.length <= 998));
            });
        }

        const names = [
            {name: null, header: 'bob@myapp.test'},
            {name: 'Smith, Bob', header: '"Smith, Bob" <bob@myapp.test>'},
            {name: 'Bob <eve@evil.test>', header: '"Bob <eve@evil.test>" <bob@myapp.test>'},
            {name: 'Bob\r\nBcc: eve@evil.test', header: '"BobBcc: eve@evil.test" <bob@myapp.test>'},
            {name: 'eve@evil.test, bob', header: '"eve@evil.test, bob" <bob@myapp.test>'},
            {name: '.', header: '"." <bob@myapp.test>'},
        ];
        for (const {name, header} of names) {
            it(`takes the name ${JSON.stringify(name)} for a name`, async function () {
                await using server = await start_smtp_server();
                using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

                await mailer.send({...BOB, to_name: name});

                assert.deepStrictEqual(server.letters[0].to, ['bob@myapp.test']);
                assert.strictEqual(server.letters[0].headers.to, header);
                assert.strictEqual(server.letters[0].headers.bcc, undefined);
            });
        }

        it('takes a subject with a line break for one line', async function () {
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await mailer.send({...BOB, subject: 'Hello\r\nBcc: eve@evil.test'});

            assert.deepStrictEqual(server.letters[0].to, ['bob@myapp.test']);
            assert.strictEqual(server.letters[0].headers.subject, 'Hello Bcc: eve@evil.test');
            assert.strictEqual(server.letters[0].headers.bcc, undefined);
        });

        it('takes no string of two addresses for two recipients', async function () {
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await assert.rejects(mailer.send({...BOB, to: 'bob@myapp.test, eve@evil.test'}), /^Error: Email delivery failed: /);

            assert.deepStrictEqual(server.letters, []);
        });

        it('says what the server said of a letter it does not take', async function () {
            await using server = await start_smtp_server({reply: v => (v.verb === 'RCPT') ? '550-5.1.1 No such user here\r\n550 5.1.1 Ask the postmaster' : undefined});
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await assert.rejects(mailer.send(BOB), {message: "Email delivery failed: Can't send mail - all recipients were rejected: 550-5.1.1 No such user here 550 5.1.1 Ask the postmaster"});
        });
    });

    // What a server may say of what it was sent, each time with the user
    // and the password of the settings.
    describe('secrets in the words of the server', function () {

        const echoes = [
            {name: 'as they are', words: `535 5.7.8 ${USER} with ${PASSWORD} is unknown`},
            {name: 'in other letters', words: `535 5.7.8 ${USER.toUpperCase()} is unknown`},
            {name: 'as AUTH PLAIN sends them', words: `535 5.7.8 Bad: AUTH PLAIN ${base64(`\0${USER}\0${PASSWORD}`)}`},
            {name: 'as AUTH LOGIN sends them', words: `535 5.7.8 Bad: ${base64(USER)}, ${base64(PASSWORD)}`},
            {name: 'as AUTH CRAM-MD5 sends the user', words: `535 5.7.8 Bad: ${base64(`${USER} 0123456789abcdef`)}`},
        ];
        for (const {name, words} of echoes) {
            it(`hides the user and the password, ${name}`, async function () {
                await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'at_once', reply: v => (v.verb === 'AUTH') ? words : undefined});
                using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

                const send_error = await mailer.send(BOB).then(assert.fail, e => e);
                const refusal = await mailer.check_key({signal: AbortSignal.timeout(2000)});

                assert.match(send_error.message, /^Email delivery failed: Invalid login: 535 5\.7\.8 .*\*\*\*/);
                assert.match(refusal, /AUTHWALL_SMTP_URL: 535 5\.7\.8 .*\*\*\*/);
                assert.strictEqual(send_error.cause, undefined);
                for (const text of [send_error.stack, JSON.stringify(send_error), refusal]) {
                    for (const secret of [USER, PASSWORD, encodeURIComponent(PASSWORD), base64(USER), base64(PASSWORD), base64(`\0${USER}\0${PASSWORD}`), base64(USER).slice(0, 20)]) {
                        assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), `${secret} in ${text}`);
                    }
                }
            });
        }

        it('hides them in the answer to a letter that left', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'at_once', reply: v => (v.verb === 'LETTER') ? `250 Ok, ${USER}` : undefined});
            using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

            const {response} = await mailer.send(BOB);

            assert.strictEqual(response, '250 Ok, ***');
        });

        // Whichever of the two is the longer, no end of it is left.
        for (const {user, password, words, left} of [
            {user: 'notes', password: 'notes-2026', words: '535 notes and notes-2026', left: '535 *** and ***'},
            {user: 'notes-2026', password: 'notes', words: '535 notes-2026 and notes', left: '535 *** and ***'},
            {user: 'notes', password: 'two  spaces', words: '535-notes: two  spaces\r\n535 is wrong', left: '535-***: *** 535 is wrong'},
            {user: 'mail', password: '$1.*', words: '535 mail server: mailbox mail, $1.*', left: '535 *** server: mailbox ***, ***'},
        ]) {
            it(`hides ${user} with the password ${password}`, async function () {
                await using server = await start_smtp_server({user, password, reply: v => (v.verb === 'AUTH') ? words : undefined});
                using mailer = mailer_at(`smtp://${user}:${encodeURIComponent(password)}@127.0.0.1:${server.port}?tls=off`);

                await assert.rejects(mailer.send(BOB), {message: `Email delivery failed: Invalid login: ${left}`});
            });
        }
    });

    describe('connections', function () {

        it('sends many letters over three connections, and uses them again', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'at_once'});
            using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

            await Promise.all(Array.from({length: 30}, (_, i) => mailer.send({...BOB, to: `bob${i}@myapp.test`})));
            await mailer.send(BOB);

            assert.strictEqual(new Set(server.letters.map(v => v.to.join())).size, 31);
            assert.strictEqual(server.connections_total, 3);
        });

        it('sends over a new connection when the server closed the one before', async function () {
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await mailer.send(BOB);
            server.disconnect_all();
            await mailer.send(BOB);

            assert.strictEqual(server.letters.length, 2);
            assert.strictEqual(server.connections_total, 2);
        });

        // Whether it went out nobody knows: sent again, Bob might have two.
        it('does not send a letter again when the connection breaks at its end', async function () {
            await using server = await start_smtp_server({reply: v => (v.verb === 'LETTER') ? null : undefined});
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await assert.rejects(mailer.send(BOB), {message: 'Email delivery failed: Connection closed unexpectedly'});

            assert.strictEqual(server.lines.filter(v => v === 'DATA').length, 1);
        });

        it('gives a letter up at its deadline, and closes its connection', async function () {
            const giving_up = new AbortController();
            const timeout = mock.method(AbortSignal, 'timeout', () => giving_up.signal);
            await using server = await start_smtp_server({reply: v => (v.verb === 'LETTER') ? new Promise(() => giving_up.abort()) : undefined});
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            await assert.rejects(mailer.send(BOB), {message: 'Email delivery failed: no answer in 30000ms'});

            assert.deepStrictEqual(timeout.mock.calls.map(v => v.arguments), [[30000]]);
            await until(() => server.connections_open() === 0);
        });

        it('leaves no connection behind at a stop', async function () {
            await using server = await start_smtp_server();
            {
                using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);
                await mailer.send(BOB);
                assert.strictEqual(server.connections_open(), 1);
            }

            await until(() => server.connections_open() === 0);
        });

        it('sends at a stop the letters on their way, the ones that wait too', async function () {
            const {promise: is_let, resolve: let_go} = Promise.withResolvers();
            await using server = await start_smtp_server({reply: async function ({verb}) {
                if (verb === 'LETTER') {
                    await is_let;
                }
            }});
            let letters;
            {
                using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);
                letters = Array.from({length: 7}, () => mailer.send(BOB));
                await until(() => server.lines.filter(v => v === 'DATA').length === 3);
            }
            let_go();
            await Promise.all(letters);

            assert.strictEqual(server.letters.length, 7);
            await until(() => server.connections_open() === 0);
        });
    });

    describe('check_key', function () {

        const answers = [
            {name: 'takes a server that lets it in', server: {...mailbox, certificate: trusted, tls_mode: 'at_once'}, scheme: 'smtps', refusal: null},
            {name: 'takes a server with STARTTLS', server: {...mailbox, certificate: trusted, tls_mode: 'starttls'}, scheme: 'smtp', refusal: null},
            {name: 'refuses a password the server refuses', server: {...mailbox, password: 'another', certificate: trusted, tls_mode: 'at_once'}, scheme: 'smtps', refusal: 'the mail server refuses the user and the password in AUTHWALL_SMTP_URL: 535 5.7.8 Authentication credentials invalid'},
            {name: 'refuses a user where nobody signs in', server: {certificate: trusted, tls_mode: 'at_once'}, scheme: 'smtps', refusal: 'the mail server refuses the user and the password in AUTHWALL_SMTP_URL: 503 5.5.1 Authentication not enabled'},
            {name: 'refuses a server with no STARTTLS', server: mailbox, scheme: 'smtp', refusal: 'the mail server in AUTHWALL_SMTP_URL offers no STARTTLS, and nothing is sent to it without: 502 5.5.1 Command not implemented'},
            {name: 'refuses a certificate nobody vouches for', server: {...mailbox, certificate: make_certificate(), tls_mode: 'at_once'}, scheme: 'smtps', refusal: 'the mail server in AUTHWALL_SMTP_URL shows a certificate that does not hold: self-signed certificate; an authority of your own is trusted once NODE_EXTRA_CA_CERTS names the file of its certificate'},
            {name: 'refuses such a certificate after STARTTLS', server: {...mailbox, certificate: make_certificate(), tls_mode: 'starttls'}, scheme: 'smtp', refusal: 'the mail server in AUTHWALL_SMTP_URL shows a certificate that does not hold: self-signed certificate; an authority of your own is trusted once NODE_EXTRA_CA_CERTS names the file of its certificate'},
            {name: 'refuses smtps:// to a server that speaks no TLS at once', server: {...mailbox, certificate: trusted, tls_mode: 'starttls'}, scheme: 'smtps', refusal: 'the mail server in AUTHWALL_SMTP_URL does not speak TLS from the first byte, as smtps:// has it: the port of a server with STARTTLS is written with smtp://'},
        ];
        for (const {name, server: options, scheme, refusal} of answers) {
            it(name, async function () {
                await using server = await start_smtp_server(options);
                using mailer = mailer_at(`${scheme}://${user_info()}@localhost:${server.port}`);

                const told = await mailer.check_key({signal: AbortSignal.timeout(2000)});

                assert.strictEqual(told, refusal);
                await until(() => server.connections_open() === 0);
                assert.deepStrictEqual(server.letters, []);
            });
        }

        for (const {name, certificate, words} of [
            {name: 'another host', certificate: make_certificate({host: 'other.myapp.test'}), words: "Hostname/IP does not match certificate's altnames"},
            {name: 'a day gone by', certificate: make_certificate({days: -1}), words: 'certificate has expired'},
        ]) {
            it(`refuses a certificate its authority vouches for, of ${name}`, async function () {
                tls.setDefaultCACertificates([...ca_saved, trusted.cert, certificate.cert]);
                await using server = await start_smtp_server({...mailbox, certificate, tls_mode: 'at_once'});
                using mailer = mailer_at(`smtps://${user_info()}@localhost:${server.port}`);

                const told = await mailer.check_key({signal: AbortSignal.timeout(2000)});

                assert.ok(told.startsWith(`the mail server in AUTHWALL_SMTP_URL shows a certificate that does not hold: ${words}`), told);
            });
        }

        it('signs in, says goodbye and sends no letter', async function () {
            await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'starttls'});
            using mailer = mailer_at(`smtp://${user_info()}@localhost:${server.port}`);

            assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(2000)}), null);

            await until(() => server.connections_open() === 0);
            assert.deepStrictEqual(server.lines.map(v => v.split(' ')[0]), ['EHLO', 'STARTTLS', 'EHLO', 'AUTH', 'QUIT']);
        });

        it('signs in nowhere when the address has no user', async function () {
            await using server = await start_smtp_server();
            using mailer = mailer_at(`smtp://127.0.0.1:${server.port}?tls=off`);

            assert.strictEqual(await mailer.check_key({signal: AbortSignal.timeout(2000)}), null);

            await until(() => server.connections_open() === 0);
            assert.deepStrictEqual(server.lines.map(v => v.split(' ')[0]), ['EHLO', 'QUIT']);
        });

        it('says nothing of the setup when the server is not there', async function () {
            const server = await start_smtp_server();
            await server[Symbol.asyncDispose]();
            using mailer = mailer_at(`smtps://${user_info()}@127.0.0.1:${server.port}`);

            await assert.rejects(mailer.check_key({signal: AbortSignal.timeout(2000)}), {message: `connect ECONNREFUSED 127.0.0.1:${server.port}`});
        });

        // A label no name may have, so no name server is asked for it.
        it('says nothing of the setup when the name of the server is not found', async function () {
            const host = `${'a'.repeat(64)}.test`;
            using mailer = mailer_at(`smtps://${user_info()}@${host}`);

            await assert.rejects(mailer.check_key({signal: AbortSignal.timeout(2000)}), {message: `getaddrinfo ENOTFOUND ${host}`});
        });

        for (const {name, verb, words} of [
            {name: 'the sign-in', verb: 'AUTH', words: '454 4.7.0 Temporary authentication failure'},
            {name: 'the TLS', verb: 'STARTTLS', words: '454 4.7.0 TLS not available due to temporary reason'},
            {name: 'everybody', verb: 'GREETING', words: '421 4.3.2 Shutting down'},
        ]) {
            it(`says nothing of the setup when the server puts ${name} off`, async function () {
                await using server = await start_smtp_server({...mailbox, certificate: trusted, tls_mode: 'starttls', reply: v => (v.verb === verb) ? words : undefined});
                using mailer = mailer_at(`smtp://${user_info()}@localhost:${server.port}`);

                await assert.rejects(mailer.check_key({signal: AbortSignal.timeout(2000)}), v => v.message.endsWith(words));

                await until(() => server.connections_open() === 0);
            });
        }

        for (const verb of ['GREETING', 'EHLO', 'AUTH']) {
            it(`closes the connection when it is given up before the answer to ${verb}`, async function () {
                const giving_up = new AbortController();
                await using server = await start_smtp_server({...mailbox, reply: v => (v.verb === verb) ? new Promise(() => giving_up.abort()) : undefined});
                using mailer = mailer_at(`smtp://${user_info()}@127.0.0.1:${server.port}?tls=off`);

                await assert.rejects(mailer.check_key({signal: giving_up.signal}), {message: 'This operation was aborted'});

                await until(() => server.connections_open() === 0);
            });
        }
    });

    function mailer_at(url) {
        config.mailer.smtp.url = url;
        return make_mailer_smtp();
    }

    function base64(text) {
        return Buffer.from(text).toString('base64');
    }

    function user_info() {
        return `${encodeURIComponent(USER)}:${encodeURIComponent(PASSWORD)}`;
    }
});

// The other side of a connection hears of its end a moment later.
async function until(is_true)
{
    const deadline = Date.now() + 2000;
    while (!is_true()) {
        assert.ok(Date.now() < deadline, `never: ${is_true}`);
        await new Promise(v => setTimeout(v, 5));
    }
}
