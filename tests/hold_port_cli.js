const cli = require('@vbarbarosh/node-helpers/src/cli');
const net = require('net');
const promisify = require('../src/helpers/promisify');
const {once} = require('events');

cli(main);

// Writes a port of 127.0.0.1 that it leaves in TIME_WAIT, by a connection
// whose accepting side closes first: for a minute the kernel gives that
// port to no listen(0) and no outgoing connection, while a server binding
// it by number, as Node's do with SO_REUSEADDR, still can. Run by
// hold_port.js.
async function main()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    const accepted = once(server, 'connection');
    const client = net.connect(port, '127.0.0.1');
    const [socket] = await accepted;
    const closed = Promise.all([once(client, 'close'), once(socket, 'close')]);
    socket.end();
    await closed;
    await promisify(v => server.close(v));
    process.stdout.write(`${port}\n`);
}
