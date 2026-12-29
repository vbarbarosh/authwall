const assert = require('assert');
const config = require('../../../config');
const http = require('http');

// See partitioned_session_cookie_copy_never_loops_the_page.md.
describe('Partitioned session cookie copy never loops the page | stories', function () {

    // Chromium's own words about itself, sent on https and localhost: only
    // Chromium keeps a partitioned cookie apart from the person's own.
    const chromium = '"Chromium";v="159", "Not/A)Brand";v="8"';

    // Mallory's session, and then Ann's own, each as "authwall.sid=…".
    async function two_sessions(_this) {
        await _this.sign_in({username: 'mallory', password: 'pass1234'});
        const planted = _this.client.cookies.get('authwall.sid');
        _this.client.cookies.clear();
        await _this.sign_in({username: 'ann', password: 'pass1234'});
        const ann = (await _this.http_get_json('/auth/status')).user_uid;
        const own = _this.client.cookies.get('authwall.sid');
        return {ann, planted, own};
    }

    it('erases a partitioned copy in Chromium, at Authwall\'s own path too, and opens the page again', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {'Cookie': `${planted}; ${own}`, 'Sec-CH-UA': chromium}, redirect: 'manual'});
        const erasers = response.headers.getSetCookie();
        assert.strictEqual(response.status, 302);
        assert.strictEqual(response.headers.get('location'), '/private/notes');
        assert.ok(erasers.includes('authwall.sid=; Path=/; Max-Age=0; Secure; Partitioned'), erasers.join('\n'));
        assert.ok(erasers.includes('authwall.sid=; Path=/private; Max-Age=0; Secure; Partitioned'), erasers.join('\n'));
        assert.ok(!erasers.includes('authwall.sid=; Path=/; Max-Age=0; HttpOnly'), erasers.join('\n'));
    });

    it('sends Firefox and Safari no eraser that says Partitioned: there it erases the person\'s own cookie', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {Cookie: `${planted}; ${own}`}, redirect: 'manual'});
        const erasers = response.headers.getSetCookie();
        assert.strictEqual(response.status, 302);
        assert.ok(erasers.includes('authwall.sid=; Path=/private; Max-Age=0; HttpOnly'), erasers.join('\n'));
        assert.ok(!erasers.some(v => v.includes('Partitioned')), erasers.join('\n'));
    });

    it('keeps every answer under nginx\'s 4 KB, erasing the rest in the next ones, and refuses a copy left with the way out', async function () {
        let round = '';

        const host = 'notes.eu.team.example-company.com';
        const answers = [];

        for (let i = 0; i < 20; i++) {
            const answer = await get_raw('/private/notes/2026/december', {'Host': host, 'Sec-CH-UA': chromium, 'Cookie': `authwall.sid=s%3Aa.x; authwall.sid=s%3Ab.y${round}`});
            answers.push(answer);
            const next = answer.set_cookies.find(v => v.startsWith('authwall.erase=') && !v.startsWith('authwall.erase=;'));
            if ((answer.status !== 302) || !next) {
                break;
            }
            round = `; ${next.split(';')[0]}`;
        }
        const erasers = new Set(answers.flatMap(v => v.set_cookies).filter(v => v.startsWith('authwall.sid=')));
        const last = answers.at(-1);
        assert.ok(answers.every(v => v.header_bytes < 4096), answers.map(v => v.header_bytes).join(', '));
        assert.ok(answers.length > 2, `${answers.length} answers`);
        assert.strictEqual(erasers.size, (5*9*2) - 1);
        assert.strictEqual(last.status, 400);
        assert.match(last.body, /clear this site's cookies/);
    });

    it('counts no round written by anyone but Authwall', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {'Cookie': `${planted}; ${own}; authwall.erase=9.forged`, 'Sec-CH-UA': chromium}, redirect: 'manual'});
        const erasers = response.headers.getSetCookie();
        assert.strictEqual(response.status, 302);
        assert.ok(erasers.includes('authwall.sid=; Path=/; Max-Age=0; Secure; Partitioned'), erasers.join('\n'));
    });

    it('forgets the round once the cookie is sent once, and never hands it to the app', async function () {
        const {ann, planted, own} = await two_sessions(this);
        const first = await fetch(`${config.public_url}/private/notes`, {headers: {'Cookie': `${planted}; ${own}`, 'Sec-CH-UA': chromium}, redirect: 'manual'});
        const round = first.headers.getSetCookie().find(v => v.startsWith('authwall.erase=')).split(';')[0];
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {'Cookie': `${own}; ${round}`, 'Sec-CH-UA': chromium}, redirect: 'manual'});
        const body = await response.json();
        assert.strictEqual(body.headers['x-auth-user'], ann);
        assert.ok(!String(body.headers.cookie ?? '').includes('authwall.erase'), body.headers.cookie);
        assert.ok(response.headers.getSetCookie().includes('authwall.erase=; Path=/; Max-Age=0; HttpOnly'), response.headers.getSetCookie().join('\n'));
    });

});

// A GET as a gateway sends it, Host included, read as it arrives: its status,
// its Set-Cookie lines, its body and the bytes of its headers, as nginx
// counts them against its 4 KB.
function get_raw(path, headers)
{
    return new Promise(function (resolve, reject) {
        const url = new URL(config.public_url);
        const req = http.get({host: url.hostname, port: url.port, path, headers}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', function () {
                let header_bytes = `HTTP/1.1 ${res.statusCode} ${res.statusMessage}\r\n\r\n`.length;
                for (let i = 0; i < res.rawHeaders.length; i += 2) {
                    header_bytes += res.rawHeaders[i].length + res.rawHeaders[i + 1].length + 4;
                }
                resolve({status: res.statusCode, set_cookies: res.headers['set-cookie'] ?? [], body: Buffer.concat(chunks).toString(), header_bytes});
            });
        });
        req.on('error', reject);
    });
}
