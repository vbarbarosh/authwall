const assert = require('assert');
const axios = require('axios');
const child_process = require('child_process');
const config = require('../../../config');
const fs = require('fs/promises');
const net = require('net');
const os = require('os');
const path = require('path');
const promisify = require('../../../src/helpers/promisify');

const ROOT = path.resolve(__dirname, '../../..');
const SECRET = 'R275-OUTSIDE-SECRET';

// See theme_link_out_of_the_folder_answers_as_missing.md. A theme folder or a
// folder of templates made elsewhere holds a link that leads out of it, to a
// file of the host's: Authwall's root secret, here a file of its own words.
describe('Theme link out of the folder answers as missing | stories', function () {

    this.timeout(30000);

    let outside;
    beforeEach(async function () {
        outside = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-outside-'));
        await fs.writeFile(path.join(outside, 'secret.txt'), `Subject: ${SECRET}\n\n${SECRET}\n`);
    });
    afterEach(async function () {
        await fs.rm(outside, {recursive: true, force: true});
    });

    it('answers a page that links out of the folder as a missing one, and serves a link inside it', async function () {
        await using app = await make_app_copy();
        await fs.symlink(path.join(outside, 'secret.txt'), path.join(app.path, 'design/public_html/leak.txt'));
        await fs.writeFile(path.join(app.path, 'design/public_html/inside.txt'), 'INSIDE');
        await fs.symlink('inside.txt', path.join(app.path, 'design/public_html/alias.txt'));
        await using authwall = await start(app.path, {});
        const leak = await get(authwall.port, '/auth/leak.txt');
        const missing = await get(authwall.port, '/auth/no-such-file.txt');
        assert.ok(!leak.body.includes(SECRET), `the outside file was served: ${leak.status}`);
        assert.strictEqual(leak.status, missing.status);
        assert.strictEqual(leak.location, '/auth/sign-in?return=%2Fauth%2Fleak.txt');
        assert.deepStrictEqual(await get(authwall.port, '/auth/alias.txt'), {status: 200, body: 'INSIDE', location: undefined});
    });

    it('stops the start when spa.html links out of the folder, naming it', async function () {
        await using app = await make_app_copy();
        await fs.rm(path.join(app.path, 'design/public_html/spa.html'));
        await fs.symlink(path.join(outside, 'secret.txt'), path.join(app.path, 'design/public_html/spa.html'));
        const run = await start_until_exit(app.path, {});
        assert.ok(run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The page folder's spa.html is a link that leads out of the folder: ${path.join(app.path, 'design/public_html/spa.html')} (copy the file into the folder: docs/themes.md)`), run.output.slice(-600));
    });

    it('stops the start when a template links out of its folder, naming it', async function () {
        await using app = await make_app_copy();
        await fs.rm(path.join(app.path, 'design/emails/welcome.txt'));
        await fs.symlink(path.join(outside, 'secret.txt'), path.join(app.path, 'design/emails/welcome.txt'));
        const run = await start_until_exit(app.path, {AUTHWALL_MAILER: 'fake'});
        assert.ok(run.code !== 0, run.output.slice(-600));
        assert.ok(run.output.includes(`The email folder has links that lead out of it: welcome.txt: ${path.join(app.path, 'design/emails')} (copy the files into the folder: docs/emails.md)`), run.output.slice(-600));
    });

    it('mails no template that leads out of its folder once started', async function () {
        const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-emails-'));
        await using _ = {[Symbol.asyncDispose]: () => fs.rm(folder, {recursive: true, force: true})};
        await fs.symlink(path.join(outside, 'secret.txt'), path.join(folder, 'welcome-and-confirm-email.txt'));
        config.emails.welcome_and_confirm_email = path.join(folder, 'welcome-and-confirm-email.txt');
        await this.http_post_json('/auth/sign-up', {username: 'bea', email: 'bea@authwall.test', password: 'pass1234', password_confirm: 'pass1234'});
        await new Promise(v => setTimeout(v, 200));
        assert.ok(!JSON.stringify(this.sent_emails).includes(SECRET), JSON.stringify(this.sent_emails).slice(0, 300));
        assert.ok(this.written_logs.join('\n').includes('is a link that leads out of its folder'), this.written_logs.slice(-5).join('\n'));
    });

    describe('with uploads in a folder of their own', function () {

        let uploads;
        beforeEach(async function () {
            uploads = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-uploads-'));
            await fs.symlink(path.join(outside, 'secret.txt'), path.join(uploads, 'leak.png'));
            await fs.writeFile(path.join(uploads, 'avatar.png'), 'AVATAR');
            config.uploads_dir = uploads;
        });
        afterEach(async function () {
            await fs.rm(uploads, {recursive: true, force: true});
        });

        it('answers an upload that links out of the folder as a missing one', async function () {
            const answer = await axios({url: '/auth/uploads/leak.png', baseURL: config.public_url, validateStatus: () => true, maxRedirects: 0, responseType: 'text'});
            assert.ok(!answer.data.includes(SECRET), `the outside file was served: ${answer.status}`);
            assert.strictEqual(answer.headers.location, '/auth/sign-in?return=%2Fauth%2Fuploads%2Fleak.png');
            const avatar = await axios({url: '/auth/uploads/avatar.png', baseURL: config.public_url, validateStatus: () => true, maxRedirects: 0, responseType: 'text'});
            assert.strictEqual(avatar.data, 'AVATAR');
        });

    });

});

// The app copied as the Docker recipe runs it, its pages and templates in
// place: the folders' places are fixed, so each test changes its own copy.
async function make_app_copy()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-theme-'));
    for (const name of ['src', 'config', 'db', 'design/public_html', 'design/emails', 'package.json', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    return {
        path: dir,
        [Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true}),
    };
}

// Authwall started from the copy with none of this run's AUTHWALL_ settings
// but the given ones, once its health check answers.
async function start(cwd, vars)
{
    const port = await find_free_port();
    const child = spawn_authwall(cwd, port, vars);
    const ended = new Promise(v => child.on('close', v));
    for (let i = 0; i < 300; i++) {
        const response = await fetch(`http://127.0.0.1:${port}/auth/health`).catch(() => null);
        if (response?.status === 200) {
            break;
        }
        await new Promise(v => setTimeout(v, 100));
    }
    return {
        port,
        [Symbol.asyncDispose]: async function () {
            child.kill('SIGKILL');
            await ended;
        },
    };
}

// Authwall started from the copy, waited for until it exits, or for 10 s:
// its exit code and what it printed.
async function start_until_exit(cwd, vars)
{
    const child = spawn_authwall(cwd, await find_free_port(), vars);
    const chunks = [];
    child.stdout.on('data', v => chunks.push(v));
    child.stderr.on('data', v => chunks.push(v));
    const code = await Promise.race([new Promise(v => child.on('close', v)), new Promise(v => setTimeout(() => v('still running'), 10000))]);
    child.kill('SIGKILL');
    return {code, output: Buffer.concat(chunks).toString()};
}

function spawn_authwall(cwd, port, vars)
{
    const env = {AUTHWALL_DB: `sqlite://${path.join(cwd, 'db.sqlite3')}`, AUTHWALL_LOGGER: 'stdout', AUTHWALL_SECRET: 'a'.repeat(32), LISTEN: '127.0.0.1', PORT: String(port), ...vars};
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return child_process.spawn(process.execPath, ['src/index.js'], {cwd, env: {...clean_env, ...env}});
}

// An anonymous GET: its status, body and where it redirects.
async function get(port, url_path)
{
    const answer = await axios({url: url_path, baseURL: `http://127.0.0.1:${port}`, validateStatus: () => true, maxRedirects: 0, responseType: 'text'});
    return {status: answer.status, body: answer.data, location: answer.headers.location};
}

async function find_free_port()
{
    const server = net.createServer();
    await promisify(v => server.listen(0, '127.0.0.1', v));
    const {port} = server.address();
    await promisify(v => server.close(v));
    return port;
}
