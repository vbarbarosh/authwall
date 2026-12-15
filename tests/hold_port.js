const child_process = require('child_process');
const path = require('path');
const promisify = require('../src/helpers/promisify');

// A port of 127.0.0.1 for a server a test starts in a process of its own,
// which binds it by number. A port found free and let go is free to anyone
// until that server binds it: another suite's listen(0) may get it, and
// answer in its place. This one is held for a minute (hold_port_cli.js),
// from a process of its own: once a test file has loaded nock, each
// connection this process opens waits until it writes a request, and the
// one that holds the port writes nothing.
async function hold_port()
{
    const stdout = await promisify(v => child_process.execFile(process.execPath, [path.join(__dirname, 'hold_port_cli.js')], v));
    return Number(stdout);
}

module.exports = hold_port;
