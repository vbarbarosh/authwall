const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const events = require('events');
const {Worker} = require('worker_threads');

// The program beside Authwall. On a thread of its own: SQLite holds the
// thread that waits for its turn.
const OTHER_PROGRAM = `
    const {parentPort, workerData} = require('worker_threads');
    const Database = require(workerData.driver);
    const db = new Database(workerData.file);
    db.exec('BEGIN IMMEDIATE');
    parentPort.postMessage('writing');
    setTimeout(function () {
        db.exec('COMMIT');
        db.close();
    }, 300);
`;

// See removal_waits_while_another_program_writes.md. [concurrent]: inside a
// test's transaction Authwall would hold the file already.
describe('Removal waits while another program writes | stories', function () {

    // Settles once the other program has begun to write.
    async function other_program_writes() {
        const worker = new Worker(OTHER_PROGRAM, {eval: true, workerData: {driver: require.resolve('better-sqlite3'), file: config.knexvars.connection.filename}});
        await events.once(worker, 'message');
    }

    it('removes Ann\'s address once the other program has written [concurrent]', async function () {
        if (config.knexvars.custom.name !== 'sqlite') {
            this.skip();
        }
        await this.sign_in({username: 'ann', email: 'ann@corp.test', password: 'anns-pass', verified: false});
        await other_program_writes();
        await this.http_post_json('/auth/email/remove');
        const {error, providers} = await this.http_get_json('/auth/status');
        assert.deepStrictEqual({error, types: providers.map(v => v.type)}, {error: null, types: [const_user_identity.username]});
    });

});
