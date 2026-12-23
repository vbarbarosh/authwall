const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const net = require('net');
const tls = require('tls');

// A mail server for a test, on a free port of 127.0.0.1, or on `port`. It
// keeps every letter it takes, and every line it was told.
//
//   certificate    from make_certificate, for a server that speaks TLS
//   tls_mode       'at_once', 'starttls' or 'off', as parse_smtp_url says it
//   user, password the one mailbox that signs in; without them no sign-in is
//                  offered, and any letter is taken
//   reply          ({verb, line}) => what the server says in place of its
//                  own answer, unless it is undefined. The verb is the first
//                  word of the line in capitals, GREETING for a connection
//                  that opens, LETTER for a letter received whole. A promise
//                  that never settles is a server that says nothing, and
//                  null one that breaks the connection off.
async function start_smtp_server({port = 0, certificate = null, tls_mode = 'off', user = null, password = null, reply = ignore} = {})
{
    const sockets = new Set();
    const out = {
        letters: [],
        lines: [],
        connections_total: 0,
        connections_open: () => sockets.size,
        disconnect_all,
        [Symbol.asyncDispose]: async function () {
            const closed = new Promise(v => listener.close(v));
            disconnect_all();
            await closed;
        },
    };
    const is_encrypted = tls_mode === 'at_once';
    const listener = is_encrypted ? tls.createServer(certificate) : net.createServer();
    listener.on('connection', function (socket) {
        sockets.add(socket);
        out.connections_total++;
        socket.on('close', () => sockets.delete(socket));
    });
    listener.on(is_encrypted ? 'secureConnection' : 'connection', function (socket) {
        talk(socket, {server: out, certificate, tls_mode, user, password, reply, is_encrypted, is_greeted: false});
    });
    await new Promise(v => listener.listen(port, '127.0.0.1', v));
    out.port = listener.address().port;
    return out;

    function disconnect_all() {
        for (const socket of sockets) {
            socket.destroy();
        }
    }
}

// One connection, from its greeting on, or from the STARTTLS that began its
// TLS. A line is answered once the one before it was.
function talk(socket, session)
{
    const {server, certificate, tls_mode, user, password, is_encrypted} = session;
    let unread = '';
    let turn = Promise.resolve();
    let is_signed_in = user === null;
    let envelope = {from: null, to: []};

    // Set while the lines that come are a letter's, or a sign-in's.
    let letter_lines = null;
    let sign_in_step = null;

    // A client that turns the certificate away breaks the connection off.
    socket.on('error', () => socket.destroy());
    socket.on('end', () => socket.end());
    socket.on('data', on_data);
    if (!session.is_greeted) {
        turn = answer('GREETING', '', () => '220 mail.myapp.test ESMTP');
    }

    function on_data(chunk) {
        const lines = (unread + chunk.toString('latin1')).split('\r\n');
        unread = lines.pop();
        for (const line of lines) {
            turn = turn.then(() => line_take(line));
        }
    }

    async function line_take(line) {
        if (letter_lines) {
            await letter_line_take(line);
            return;
        }
        server.lines.push(line);
        if (sign_in_step) {
            await answer('AUTH', line, () => sign_in_step(line));
            return;
        }
        const verb = line.split(' ')[0].toUpperCase();
        await answer(verb, line, () => own_answer(verb, line));
    }

    // A line that begins with a dot comes with one dot more, and a dot alone
    // ends the letter.
    async function letter_line_take(line) {
        if (line !== '.') {
            letter_lines.push(line.replace(/^\./, ''));
            return;
        }
        const letter = {...envelope, ...letter_from_lines(letter_lines)};
        letter_lines = null;
        envelope = {from: null, to: []};
        await answer('LETTER', '', function () {
            server.letters.push(letter);
            return `250 2.0.0 Ok: queued as ${server.letters.length}`;
        });
    }

    async function answer(verb, line, own) {
        const said = await session.reply({verb, line});
        const words = (said === undefined) ? own() : said;
        if (words === null) {
            socket.destroy();
            return;
        }
        if (socket.writable) {
            socket.write(`${words}\r\n`);
        }
        if (verb === 'QUIT') {
            socket.end();
        }
        if ((verb === 'STARTTLS') && words.startsWith('220')) {
            socket.off('data', on_data);
            talk(new tls.TLSSocket(socket, {isServer: true, ...certificate}), {...session, is_encrypted: true, is_greeted: true});
        }
    }

    function own_answer(verb, line) {
        switch (verb) {
        case 'EHLO':
            return ehlo_answer();
        case 'STARTTLS':
            return ((tls_mode === 'starttls') && !is_encrypted) ? '220 2.0.0 Ready to start TLS' : '502 5.5.1 Command not implemented';
        case 'AUTH':
            return sign_in_begin(line);
        case 'MAIL':
            if (!is_signed_in) {
                return '530 5.7.0 Authentication required';
            }
            envelope.from = line.match(/<(.*?)>/)[1];
            return '250 2.1.0 Ok';
        case 'RCPT':
            envelope.to.push(line.match(/<(.*?)>/)[1]);
            return '250 2.1.5 Ok';
        case 'DATA':
            letter_lines = [];
            return '354 End data with <CR><LF>.<CR><LF>';
        case 'RSET':
            envelope = {from: null, to: []};
            return '250 2.0.0 Ok';
        case 'QUIT':
            return '221 2.0.0 Bye';
        default:
            return '500 5.5.2 Command not recognized';
        }
    }

    function ehlo_answer() {
        const words = ['mail.myapp.test'];
        if ((tls_mode === 'starttls') && !is_encrypted) {
            words.push('STARTTLS');
        }
        if (user !== null) {
            words.push('AUTH PLAIN LOGIN');
        }
        return `250-${words.join('\r\n250-')}\r\n250 8BITMIME`;
    }

    // AUTH PLAIN brings the user and the password on its own line; LOGIN is
    // asked for each.
    function sign_in_begin(line) {
        const [, method, first] = line.split(' ');
        if (user === null) {
            return '503 5.5.1 Authentication not enabled';
        }
        if (method === 'PLAIN') {
            return sign_in_end(from_base64(first) === `\0${user}\0${password}`);
        }
        sign_in_step = function (user_line) {
            sign_in_step = function (password_line) {
                return sign_in_end((from_base64(user_line) === user) && (from_base64(password_line) === password));
            };
            return '334 UGFzc3dvcmQ6';
        };
        return '334 VXNlcm5hbWU6';
    }

    function sign_in_end(is_right) {
        sign_in_step = null;
        is_signed_in = is_right;
        return is_right ? '235 2.7.0 Authentication successful' : '535 5.7.8 Authentication credentials invalid';
    }
}

// The headers by their names in small letters, each on one line and as
// written, and the text read back.
function letter_from_lines(lines)
{
    const raw = lines.map(v => `${v}\n`).join('');
    const at = raw.indexOf('\n\n');
    const headers = {};
    for (const line of raw.slice(0, at).replace(/\n[ \t]+/g, ' ').split('\n')) {
        const colon = line.indexOf(':');
        headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim();
    }
    return {raw, headers, text: text_from_body(raw.slice(at + 2), headers['content-transfer-encoding'])};
}

function text_from_body(body, encoding)
{
    if (encoding === 'base64') {
        return from_base64(body);
    }
    if (encoding === 'quoted-printable') {
        const bytes = body.replace(/=\n/g, '').replace(/=[0-9A-F]{2}/g, v => String.fromCharCode(parseInt(v.slice(1), 16)));
        return Buffer.from(bytes, 'latin1').toString('utf8');
    }
    return Buffer.from(body, 'latin1').toString('utf8');
}

function from_base64(text)
{
    return Buffer.from(text, 'base64').toString('utf8');
}

module.exports = start_smtp_server;
