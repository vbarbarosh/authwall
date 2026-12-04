const assert = require('assert');
const config = require('../../../config');
const make_config = require('../../../config/make_config');

// See second_authwall_on_the_host_name_keeps_its_own_sign_in.md.
describe('Second Authwall on the host name keeps its own sign-in | stories', function () {

    // Reports' session, as Ann's browser sends it to Tasks as well.
    const REPORTS = 'authwall.sid=s%3Aawsess_reports.signature';

    beforeEach(function () {
        config.cookie.name = 'authwall.tasks.sid';
        config.websockets.enabled = true;
    });

    it('signs Ann in with its own cookie and leaves Reports\' as it is', async function () {
        this.client.cookies.set('authwall.sid', REPORTS);
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        assert.match(this.client.cookies.get('authwall.tasks.sid'), /^authwall\.tasks\.sid=s%3A/);
        assert.strictEqual(this.client.cookies.get('authwall.sid'), REPORTS);

        this.client.cookies.delete('authwall.tasks.sid');
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, false);
    });

    it('keeps every authwall. cookie from its app', async function () {
        this.client.cookies.set('authwall.sid', REPORTS);
        await this.sign_in({username: 'ann', password: 'anns-pass-123'});
        this.client.cookies.set('theme', 'theme=dark');
        const page = await this.http_get_json('/reports/q4');
        assert.strictEqual(page.headers.cookie, 'theme=dark');

        await this.http_get_json('/sets-a-cookie?cookie=authwall.sid%3Dfrom-the-app&cookie=theme%3Dlight');
        assert.strictEqual(this.client.cookies.get('authwall.sid'), REPORTS);
        assert.strictEqual(this.client.cookies.get('theme'), 'theme=light');

        const socket = await this.ws_roundtrip('/realtime', {headers: {Cookie: Array.from(this.client.cookies.values()).join('; '), Origin: config.public_url}});
        assert.strictEqual(socket.opened, true, socket.error);
        assert.strictEqual(socket.upstream_headers.cookie, 'theme=light');
    });

    it('stops the start on a name outside Authwall\'s family', function () {
        for (const name of ['tasks.sid', 'authwall.', 'authwall.erase', 'authwall.tasks;x=1']) {
            assert.throws(() => make_config({...process.env, AUTHWALL_COOKIE_NAME: name}), /AUTHWALL_COOKIE_NAME must be a cookie name starting with "authwall\."/, name);
        }
        assert.strictEqual(make_config({...process.env, AUTHWALL_COOKIE_NAME: 'authwall.tasks.sid'}).cookie.name, 'authwall.tasks.sid');
        assert.strictEqual(make_config({...process.env, AUTHWALL_COOKIE_NAME: ''}).cookie.name, 'authwall.sid');
    });

});
