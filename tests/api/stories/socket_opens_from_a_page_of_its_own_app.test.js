const assert = require('assert');
const config = require('../../../config');
const ws_roundtrip = require('../../ws_roundtrip');

// The sockets asked for, each as a page's browser asks: the host it names,
// the page's origin. In one Authwall for apps.mydomain.test, its public
// URL, and the apps beside it.
const SOCKETS_OPENED = [
    {who: 'Ann\'s notes page', headers: {Host: 'notes.mydomain.test', Origin: 'http://notes.mydomain.test'}},
    {who: 'Ann\'s notes page on a port', headers: {Host: 'notes.mydomain.test:8443', Origin: 'http://notes.mydomain.test:8443'}},
    {who: 'a page of the domain itself', headers: {Host: 'mydomain.test', Origin: 'http://mydomain.test'}},
    {who: 'a page of the public URL', headers: {Host: 'apps.mydomain.test', Origin: 'http://apps.mydomain.test'}},
    {who: 'a page of the public URL\'s host on a port', headers: {Host: 'apps.mydomain.test:8443', Origin: 'http://apps.mydomain.test:8443'}},
    {who: 'a page of the public URL, for the notes socket', headers: {Host: 'notes.mydomain.test', Origin: 'http://apps.mydomain.test'}},
    {who: 'Ann\'s notes page, its host named by the proxy in front', headers: {'X-Forwarded-Host': 'notes.mydomain.test', Origin: 'http://notes.mydomain.test'}},
];
const SOCKETS_REFUSED = [
    {who: 'a wiki page, for the notes socket', headers: {Host: 'notes.mydomain.test', Origin: 'http://wiki.mydomain.test'}},
    {who: 'a notes page on a port, for the notes socket on none', headers: {Host: 'notes.mydomain.test', Origin: 'http://notes.mydomain.test:8443'}},
    {who: 'a notes page, for the notes socket on a port', headers: {Host: 'notes.mydomain.test:8443', Origin: 'http://notes.mydomain.test'}},
    {who: 'Mallory\'s page, for the notes socket', headers: {Host: 'notes.mydomain.test', Origin: 'http://evil.test'}},
    {who: 'Mallory\'s page, for a socket of her host', headers: {Host: 'evil.test', Origin: 'http://evil.test'}},
    {who: 'a page of a look-alike host, for its own socket', headers: {Host: 'evilmydomain.test', Origin: 'http://evilmydomain.test'}},
    {who: 'a page of a host the domain only begins, for its own socket', headers: {Host: 'mydomain.test.evil.test', Origin: 'http://mydomain.test.evil.test'}},
    {who: 'a notes page on https, while the sign-in is on http', headers: {Host: 'notes.mydomain.test', Origin: 'https://notes.mydomain.test'}},
    {who: 'an origin with a user, for the notes socket', headers: {Host: 'notes.mydomain.test', Origin: 'http://ann@notes.mydomain.test'}},
    {who: 'an origin with a slash, for the notes socket', headers: {Host: 'notes.mydomain.test', Origin: 'http://notes.mydomain.test/'}},
    {who: 'a notes page, for a host with a user', headers: {Host: 'ann@notes.mydomain.test', Origin: 'http://notes.mydomain.test'}},
];

// See socket_opens_from_a_page_of_its_own_app.md.
describe('A socket opens from a page of its own app | stories', function () {

    beforeEach(function () {
        config.websockets.enabled = true;
    });

    // Ann signs in, then Olga's Authwall stands for apps.mydomain.test, its
    // public URL, and, with a cookie domain, the apps beside it, one sign-in
    // for them all, as the recipe "Several apps, one sign-in" sets it up.
    // Set once the test runs: the test's own server sets the public URL then.
    async function ann_signed_in(ctx, cookie_domain) {
        await ctx.sign_in({username: 'ann', password: 'pass1234'});
        const {user_uid} = await ctx.client.get_session();
        const server_url = config.public_url;
        config.public_url = 'http://apps.mydomain.test';
        config.cookie.domain = cookie_domain;
        return {user_uid, server_url};
    }

    // A page's socket, as Ann's browser asks for it, with her cookie.
    function socket_open(ctx, server_url, headers) {
        return ws_roundtrip(server_url, '/realtime', {headers: {...headers, Cookie: Array.from(ctx.client.cookies.values()).join('; ')}});
    }

    function assert_refused(ctx, socket, reason) {
        assert.strictEqual(socket.opened, false);
        assert.strictEqual(socket.status, 401);
        assert.strictEqual(socket.upstream_headers, null);
        assert(ctx.written_logs.some(v => v.includes(`[ws_upgrade_reject] reason=${reason}`)));
    }

    for (const {who, headers} of SOCKETS_OPENED) {
        it(`${who} opens its socket: ${JSON.stringify(headers)}`, async function () {
            const {user_uid, server_url} = await ann_signed_in(this, 'mydomain.test');
            const socket = await socket_open(this, server_url, headers);
            assert.strictEqual(socket.opened, true, socket.error);
            assert.strictEqual(socket.echo, 'ping');
            assert.strictEqual(socket.upstream_headers['x-auth-user'], user_uid);
        });
    }

    for (const {who, headers} of SOCKETS_REFUSED) {
        it(`${who} is refused: ${JSON.stringify(headers)}`, async function () {
            const {server_url} = await ann_signed_in(this, 'mydomain.test');
            assert_refused(this, await socket_open(this, server_url, headers), 'origin_mismatch');
        });
    }

    it('a sandboxed page, its origin "null", is refused', async function () {
        const {server_url} = await ann_signed_in(this, 'mydomain.test');
        assert_refused(this, await socket_open(this, server_url, {Host: 'notes.mydomain.test', Origin: 'null'}), 'invalid_origin_header');
    });

    it('without a cookie domain Ann\'s notes page is refused, and a page of the public URL opens its socket', async function () {
        const {server_url} = await ann_signed_in(this, null);
        assert_refused(this, await socket_open(this, server_url, {Host: 'notes.mydomain.test', Origin: 'http://notes.mydomain.test'}), 'origin_mismatch');
        const socket = await socket_open(this, server_url, {Host: 'apps.mydomain.test', Origin: 'http://apps.mydomain.test'});
        assert.strictEqual(socket.opened, true, socket.error);
    });

    describe('with no proxy trusted in front', function () {

        beforeEach(function () {
            config.trust_proxy = false;
        });

        it('a host named by the client\'s X-Forwarded-Host is not the host asked', async function () {
            const {server_url} = await ann_signed_in(this, 'mydomain.test');
            assert_refused(this, await socket_open(this, server_url, {'X-Forwarded-Host': 'notes.mydomain.test', Origin: 'http://notes.mydomain.test'}), 'origin_mismatch');
        });

    });

});
