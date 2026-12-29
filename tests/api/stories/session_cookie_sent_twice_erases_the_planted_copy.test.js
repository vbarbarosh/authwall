const assert = require('assert');
const config = require('../../../config');

// See session_cookie_sent_twice_erases_the_planted_copy.md.
describe('Session cookie sent twice erases the planted copy | stories', function () {

    beforeEach(function () {
        config.websockets.enabled = true;
    });

    // Mallory's session, and then Ann's own, each as "authwall.sid=…".
    async function two_sessions(_this) {
        await _this.sign_in({username: 'mallory', password: 'pass1234'});
        const mallory = (await _this.http_get_json('/auth/status')).user_uid;
        const planted = _this.client.cookies.get('authwall.sid');
        _this.client.cookies.clear();
        await _this.sign_in({username: 'ann', password: 'pass1234'});
        const ann = (await _this.http_get_json('/auth/status')).user_uid;
        const own = _this.client.cookies.get('authwall.sid');
        return {mallory, ann, planted, own};
    }

    it('erases every copy but Authwall\'s own and opens the page again, the app never reached', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes?tab=1`, {headers: {Cookie: `${planted}; ${own}`}, redirect: 'manual'});
        const erasers = response.headers.getSetCookie();
        assert.strictEqual(response.status, 302);
        assert.strictEqual(response.headers.get('location'), '/private/notes?tab=1');
        assert.ok(erasers.includes('authwall.sid=; Path=/private; Max-Age=0; HttpOnly'), erasers.join('\n'));
        assert.ok(erasers.includes('authwall.sid=; Path=/private/; Max-Age=0; HttpOnly'), erasers.join('\n'));
        assert.ok(erasers.every(v => (v.startsWith('authwall.sid=; ') && v.includes('; Max-Age=0')) || v.startsWith('authwall.erase=')), erasers.join('\n'));
        assert.ok(!erasers.some(v => v.startsWith('authwall.sid=; Path=/;') && !v.includes('Domain=')), erasers.join('\n'));
    });

    it('hands the page opened again to the app as Ann, with her own cookie left', async function () {
        const {ann, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {Cookie: own}, redirect: 'manual'});
        const body = await response.json();
        assert.strictEqual(body.headers['x-auth-user'], ann);
    });

    it('refuses a form posted with it twice, and erases the stray copies', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {method: 'POST', headers: {Cookie: `${planted}; ${own}`}, redirect: 'manual'});
        assert.strictEqual(response.status, 400);
        assert.ok(response.headers.getSetCookie().includes('authwall.sid=; Path=/private; Max-Age=0; HttpOnly'));
    });

    it('refuses a page deeper than four parts, and erases the stray copies', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/a/b/c/d/e`, {headers: {Cookie: `${planted}; ${own}`}, redirect: 'manual'});
        assert.strictEqual(response.status, 400);
        assert.ok(response.headers.getSetCookie().includes('authwall.sid=; Path=/a/b/c/d/e; Max-Age=0; HttpOnly'));
    });

    it('refuses a WebSocket upgrade carrying it twice', async function () {
        const {planted, own} = await two_sessions(this);
        const r = await this.ws_roundtrip('/realtime', {headers: {Cookie: `${planted}; ${own}`, Origin: config.public_url}});
        assert.strictEqual(r.opened, false);
        assert.strictEqual(r.status, 401);
        assert.ok(this.written_logs.some(v => v.includes('[ws_upgrade_reject] reason=session_cookie_twice')));
    });

    it('keeps the gateway\'s own answer, 401', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/auth/sidecar`, {headers: {Cookie: `${planted}; ${own}`}, redirect: 'manual'});
        assert.strictEqual(response.status, 401);
    });

    // The tester's test, as it came: the app never gets the planted account.
    it('never hands the request to the app as the first session\'s user', async function () {
        const {mallory, planted, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {Cookie: `${planted}; ${own}`}, redirect: 'manual'});
        const body = (response.status === 200) ? await response.json() : null;
        const {headers = {}} = body ?? {};
        assert.notStrictEqual(headers['x-auth-user'], mallory);
    });

    // The tester's control: one cookie reaches the app as its user.
    it('hands a request carrying it once to the app as its user', async function () {
        const {ann, own} = await two_sessions(this);
        const response = await fetch(`${config.public_url}/private/notes`, {headers: {Cookie: own}, redirect: 'manual'});
        const body = await response.json();
        assert.strictEqual(body.headers['x-auth-user'], ann);
    });

});
