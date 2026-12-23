const WebSocket = require('ws');
const als = require('../src/helpers/als');
const assert = require('assert');
const assign_primary_email = require('../src/helpers/assign_primary_email');
const axios = require('axios');
const bcrypt = require('bcrypt');
const config = require('../config');
const confirmation_digest = require('../src/helpers/confirmation_digest');
const const_email = require('../src/helpers/const/const_email');
const const_user_identity = require('../src/helpers/const/const_user_identity');
const cookie_signature = require('cookie-signature');
const create_app = require('../src/create_app');
const db = require('../db');
const fs = require('fs/promises');
const http = require('http');
const normalize_email = require('../src/helpers/normalize/normalize_email');
const normalize_username = require('../src/helpers/normalize/normalize_username');
const promisify = require('../src/helpers/promisify');
const random_uid_user_identity = require('../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const users_create = require('../src/helpers/models/users_create');

async function spin(ctx, _this, fn)
{
    await als.run(ctx, async function () {

        const echo_server = await create_echo_server();
        await promisify(cb => echo_server.listen(0, '127.0.0.1', cb));
        config.upstream.url = `http://127.0.0.1:${echo_server.address().port}`;

        config.cookie.domain = _this._runnable.title.includes('[config.cookie.domain=.authwall.test]') ? '.authwall.test' : null;
        config.cookie.secure = _this._runnable.title.includes('[config.cookie.secure=true]');

        const app = await create_app();
        const server = http.createServer(app);
        server.keepAliveTimeout = 1;
        // The test's client is at 127.0.0.1 in both; "::" is what the image
        // listens on, and answers an IPv4 client too.
        const host = _this._runnable.title.includes('[listen=::]') ? '::' : '127.0.0.1';
        await promisify(cb => server.listen(0, host, cb));
        config.public_url = `http://127.0.0.1:${server.address().port}`;

        // Wire the WebSocket upgrade handler the same way bin/serve does.
        // Only defined when config.websockets.enabled was true at create_app().
        if (typeof app.setup_server === 'function') {
            app.setup_server(server);
        }

        _this.client = create_client(config.public_url);
        _this.ws_roundtrip = (path, opts) => ws_roundtrip(config.public_url, path, opts);
        _this.add_user = add_user;
        _this.sign_in = sign_in;
        _this.confirm = confirm;
        _this.confirmation_shown = confirmation_shown;
        _this.confirm_link = confirm_link;
        _this.post_from_a_copy = post_from_a_copy;
        _this.post_with_the_session_alone = post_with_the_session_alone;
        _this.approve_email_change = approve_email_change;
        _this.assert_password = assert_password;
        _this.http_get_json = (url) => _this.client.get_json(url);
        // The owner confirmed it is them a moment ago, every way, for the
        // action asked (routes/confirm.js): for a test whose subject is that
        // action, not the gate before it. What the action's request carries
        // is named as the test sends it: the address (email), the first
        // password (password).
        _this.mark_confirmed = function ({email = null, password = null, ...asked}) {
            const request_key = email ? normalize_email(email) : (password ? confirmation_digest(password) : undefined);
            return _this.client.add_to_session({confirmed_at: new Date().toJSON(), confirmed_for: {...asked, request_key}, confirmed_with: ['password', 'code', 'provider']});
        };
        _this.open_link = function (url) {
            return open_link(_this.client, url);
        };
        _this.open_link_no_redirects = function (url) {
            return open_link(_this.client, url, true);
        };
        _this.http_post_json = async function (url, data = {}) {
            if ('_csrf' in data) {
                return _this.client.post_json(url, data);
            }
            // by default attach _csrf to each http_post_json
            const local_data = {...data};
            const sess = await _this.client.get_session();
            local_data._csrf = (sess ?? await _this.client.get_json('/auth/status')).csrf_token;
            return _this.client.post_json(url, local_data);
        };

        try {
            await fn();
        }
        finally {
            await promisify(cb => server.close(cb));
            await new Promise(resolve => echo_server.wss.close(resolve));
            await promisify(cb => echo_server.close(cb));
        }
    });
}

async function create_echo_server()
{
    const server = http.createServer(function (req, res) {
        // An app page that sets the cookies of its cookie parameters.
        if (req.url.startsWith('/sets-a-cookie?')) {
            res.writeHead(200, {'content-type': 'application/json', 'set-cookie': cookies_from_url(req.url)});
            res.end(JSON.stringify({echo_server: 'authwall_testing_echo_server'}));
            return;
        }
        // An upstream that resets mid-answer: its headers and one chunk, then
        // the connection is gone (AW-76).
        if (req.url === '/reset-mid-body') {
            res.writeHead(200, {'content-type': 'text/plain'});
            res.write('partial', () => res.socket.destroy());
            return;
        }
        // An app that refuses an upload before reading it, as nginx does one
        // over its client_max_body_size, and closes its connection.
        if (req.url === '/refuses-uploads') {
            res.writeHead(413, {'content-type': 'text/plain', connection: 'close'});
            res.end('too big');
            return;
        }
        const chunks = [];
        req.on('data', chunk => chunks.push(chunk));
        req.on('end', () => {
            const body = Buffer.concat(chunks).toString();
            res.writeHead(200, {'content-type': 'application/json'});
            res.end(JSON.stringify({echo_server: 'authwall_testing_echo_server', method: req.method, url: req.url, headers: req.headers, body}));
        });
    });

    // WebSocket echo: first announce the headers the upstream received (so tests
    // can assert what Authwall forwarded on the upgrade), then echo each message.
    // The app's cookies ride on its 101 at /sets-a-cookie, and on a 403 that
    // refuses the upgrade at /refuses-with-a-cookie.
    server.wss = new WebSocket.Server({
        server,
        verifyClient: function (info, callback) {
            if (info.req.url.startsWith('/refuses-with-a-cookie?')) {
                callback(false, 403, 'Forbidden', {'set-cookie': cookies_from_url(info.req.url)});
                return;
            }
            callback(true);
        },
    });
    server.wss.on('headers', function (headers, req) {
        if (req.url.startsWith('/sets-a-cookie?')) {
            for (const cookie of cookies_from_url(req.url)) {
                headers.push(`Set-Cookie: ${cookie}`);
            }
        }
    });
    server.wss.on('connection', function (socket, req) {
        socket.send(JSON.stringify({type: 'upstream_open', headers: req.headers}));
        socket.on('message', function (data) {
            socket.send(JSON.stringify({type: 'echo', data: data.toString()}));
        });
    });

    return server;
}

// The Set-Cookie values an app page is asked for: /sets-a-cookie?cookie=a=1&cookie=b=2.
function cookies_from_url(url)
{
    return new URL(url, 'http://upstream').searchParams.getAll('cookie');
}

// Open a WebSocket through Authwall, capture the headers the upstream received,
// send one message, and resolve once it echoes back. On a rejected upgrade it
// resolves with {opened: false, status} instead of throwing. Either answer's
// Set-Cookie headers are in set_cookie.
function ws_roundtrip(public_url, path, {token = null, headers = {}, message = 'ping', timeout_ms = 4000} = {})
{
    return new Promise(function (resolve) {
        const request_headers = {...headers};
        if (token) {
            request_headers.Authorization = `Bearer ${token}`;
        }
        const socket = new WebSocket(public_url.replace(/^http/, 'ws') + path, {headers: request_headers});
        const result = {opened: false, status: null, set_cookie: [], upstream_headers: null, echo: null, error: null};
        const timer = setTimeout(finish, timeout_ms, 'timeout');

        socket.on('upgrade', function (res) {
            result.status = res.statusCode;
            result.set_cookie = res.headers['set-cookie'] ?? [];
        });
        socket.on('open', () => result.opened = true);
        socket.on('unexpected-response', function (req, res) {
            result.status = res.statusCode;
            result.set_cookie = res.headers['set-cookie'] ?? [];
            finish(`non-101 ${res.statusCode}`);
        });
        socket.on('message', function (data) {
            const msg = JSON.parse(data.toString());
            if (msg.type === 'upstream_open') {
                result.upstream_headers = msg.headers;
                socket.send(message);
            }
            else if (msg.type === 'echo') {
                result.echo = msg.data;
                finish();
            }
        });
        socket.on('error', err => finish(err.message));

        function finish(error = null) {
            if (finish.done) {
                return;
            }
            finish.done = true;
            clearTimeout(timer);
            if (error && !result.error) {
                result.error = error;
            }
            try { socket.close(); } catch {}
            resolve(result);
        }
    });
}

function create_client(base_url)
{
    return {
        cookies: new Map(),
        get_json(url) {
            return request(this.cookies, 'get', url);
        },
        get_json_no_redirects(url) {
            return request(this.cookies, 'get', url, null, true);
        },
        get_json_no_redirects_no_https(url) {
            return request(this.cookies, 'get', url, null, true, false);
        },

        // The way to a provider, as the page takes it: a connect is posted
        // with the page's token, any other is a link.
        async provider_start(route) {
            if (!route.endsWith('/connect')) {
                return this.get_json_no_redirects(route);
            }
            const sess = await this.get_session();
            return this.post_json_no_redirects(route, {_csrf: sess?.csrf_token});
        },
        post_json(url, data) {
            return request(this.cookies, 'post', url, data);
        },
        post_json_no_redirects(url, data) {
            return request(this.cookies, 'post', url, data, true);
        },
        async post_multipart(url, data) {
            const form = new FormData();
            for (const [key, value] of Object.entries(data || {})) {
                await append_form_value(form, key, value);
            }
            return request(this.cookies, 'post', url, form);
        },
        get_session() {
            return load_session(this.cookies);
        },
        add_to_session(vars) {
            return add_to_session(this.cookies, vars);
        },
    };

    async function load_session(cookies) {
        const pair = cookies.get(config.cookie.name);
        if (!pair) {
            return null;
        }

        const signed = decodeURIComponent(pair.slice(`${config.cookie.name}=`.length));
        if (!signed.startsWith('s:')) {
            throw new Error('Invalid session cookie');
        }

        const uid = cookie_signature.unsign(signed.slice(2), config.secrets.express_session);
        if (!uid) {
            throw new Error('Invalid session signature');
        }

        const row = await db('sessions').where({uid}).first();
        if (!row) {
            return null;
        }

        return {
            uid: row.uid,
            user_id: row.user_id,
            user_uid: row.user_uid,
            ip: row.ip,
            ua: row.ua,
            ...JSON.parse(row.custom),
        };
    }

    async function add_to_session(cookies, vars) {
        const pair = cookies.get(config.cookie.name);
        if (!pair) {
            throw new Error('Empty session');
        }

        const signed = decodeURIComponent(pair.slice(`${config.cookie.name}=`.length));
        if (!signed.startsWith('s:')) {
            throw new Error('Invalid session cookie');
        }

        const uid = cookie_signature.unsign(signed.slice(2), config.secrets.express_session);
        if (!uid) {
            throw new Error('Invalid session signature');
        }

        const row = await db('sessions').where({uid}).first();
        if (!row) {
            throw new Error('Session not found');
        }

        const custom = JSON.stringify({...JSON.parse(row.custom), ...vars});
        await db('sessions').where({uid}).update({custom, updated_at: new Date()});
    }

    async function request(cookies, method, url, data, no_redirects = false, simulate_https = true) {
        let current_method = method;
        let current_url = url;
        let current_data = data;

        while (true) {
            const headers = {};

            if (cookies.size) {
                headers.Cookie = Array.from(cookies.values()).join('; ');
            }

            if (current_data && !(current_data instanceof FormData)) {
                headers['content-type'] = 'application/json';
            }

            if (config.cookie.secure && simulate_https) {
                // make Express think the request is HTTPS
                headers['X-Forwarded-Proto'] = 'https';
            }

            const res = await axios({
                method: current_method,
                url: current_url,
                baseURL: base_url,
                data: current_data,
                headers,
                maxRedirects: 0,
                validateStatus: v => v < 400,
            });
            const set_cookie = res.headers['set-cookie'];

            if (set_cookie) {
                for (const c of set_cookie) {
                    const [pair] = c.split(';');
                    const [name] = pair.split('=');
                    cookies.set(name, pair);
                }
            }

            if (no_redirects) {
                // axios.AxiosHeaders → plain object, to simplify tests:
                //
                // assert.partialDeepStrictEqual(await this.client.get_json_no_redirects('/auth/health'), {
                //     status: 200,
                //     statusText: 'OK',
                //     data: 'OK',
                //     headers: new axios.AxiosHeaders({
                //         'x-authwall-version': pkg.version,
                //     }),
                // });
                //
                // vvv
                //
                // assert.partialDeepStrictEqual(await this.client.get_json_no_redirects('/auth/health'), {
                //     status: 200,
                //     statusText: 'OK',
                //     data: 'OK',
                //     headers: {
                //         'x-authwall-version': pkg.version,
                //     },
                // });
                res.headers = JSON.parse(JSON.stringify(res.headers));
                return res;
            }

            if (res.status >= 300 && res.status < 400 && res.headers.location) {
                current_method = 'get';
                current_url = res.headers.location;
                current_data = undefined;
                continue;
            }

            return res.data;
        }
    }
}

async function append_form_value(form, key, value)
{
    if (value === undefined) {
        return;
    }

    if (Array.isArray(value)) {
        for (const item of value) {
            await append_form_value(form, key, item);
        }
        return;
    }

    if (value instanceof Blob || value instanceof File) {
        form.append(key, value);
        return;
    }

    if (Buffer.isBuffer(value)) {
        form.append(key, new Blob([value]), 'upload.bin');
        return;
    }

    if (value && typeof value === 'object') {
        const filename = value.filename ?? value.name ?? 'upload.bin';
        const contentType = value.contentType ?? value.type ?? 'application/octet-stream';

        if ('path' in value) {
            const buffer = await fs.readFile(value.path);
            form.append(key, new Blob([buffer], {type: contentType}), filename);
            return;
        }

        const content = value.buffer ?? value.contents ?? value.content ?? value.value;
        if (content !== undefined && (Buffer.isBuffer(content) || typeof content === 'string')) {
            form.append(key, new Blob([content], {type: contentType}), filename);
            return;
        }
    }

    form.append(key, String(value));
}

// Opens a mailed link as a person does: its page first, and the page's question
// whether the link would work, neither of which changes anything; then its
// button, which posts the token to the link's path plus /open (AW-78, AW-11).
async function open_link(client, url, no_redirects = false)
{
    const {pathname, searchParams} = new URL(url, config.public_url);
    await client.get_json(`${pathname}?${searchParams}`);
    await client.get_json(`${pathname}/open?${searchParams}`);
    const sess = await client.get_session();
    const csrf_token = (sess ?? await client.get_json('/auth/status')).csrf_token;
    const data = {token: searchParams.get('token') ?? '', _csrf: csrf_token};
    if (no_redirects) {
        return client.post_json_no_redirects(`${pathname}/open`, data);
    }
    return client.post_json(`${pathname}/open`, data);
}

async function add_user(params = {})
{
    const verified = Boolean(params.verified ?? true);
    const password = params.password ?? null;

    const username = params.username ?? null;
    const username_normalized = normalize_username(username);

    const email = params.email ?? null;
    const email_normalized = normalize_email(email);

    const user = await users_create({password_hash: password ? await bcrypt.hash(password, config.bcrypt_rounds) : null});
    const now = new Date();
    const base = {user_id: user.id, created_at: now, updated_at: now, verified_at: now};
    const rows = [];
    if (username_normalized) {
        rows.push({...base, uid: random_uid_user_identity(), type: const_user_identity.username, value: username, value_normalized: username_normalized});
    }
    if (email_normalized) {
        rows.push({...base, uid: random_uid_user_identity(), type: const_user_identity.email, value: email, value_normalized: email_normalized, verified_at: (verified ? now : null)});
    }
    if (!rows.length) {
        throw new Error(`add_user: neither username ${JSON.stringify(username)} nor email ${JSON.stringify(email)} is a valid identity`);
    }
    await db('user_identities').insert(rows);
    await assign_primary_email(user.id);

    return {user_id: user.id, email, username, password, verified};
}

async function sign_in(params)
{
    const {user_id, username, email, password, verified} = await add_user(params);

    this.sent_emails.splice(0);
    await this.http_post_json('/auth/sign-in', {
        username: username ?? email,
        password,
    });

    const status = await this.http_get_json('/auth/status');
    assert.strictEqual(status.authenticated, true, `sign_in() failed: ${status.error}`);

    // The new-sign-in notice goes to verified addresses only.
    if (email && verified) {
        await this.wait_for_emails(1);
        this.sent_emails.splice(0);
    }

    return {user_id};
}

// Confirms it is the owner (routes/confirm.js): with the password when given,
// otherwise with a code mailed to the primary address. As the page does, it
// names the ask it was shown.
async function confirm({password = null} = {})
{
    const shown = await this.confirmation_shown();
    if (password) {
        await this.http_post_json('/auth/confirm', {...shown, password});
    }
    else {
        // An action that asked has mailed a code already; otherwise ask for one.
        let i = this.sent_emails.findLastIndex(v => v.name === const_email.confirm_code);
        if (i === -1) {
            const before = this.sent_emails.length;
            await this.http_post_json('/auth/confirm/request');
            await this.wait_for_emails(before + 1);
            i = before;
        }
        const {code} = this.sent_emails[i].placeholders;
        this.sent_emails.splice(i, 1);
        await this.http_post_json('/auth/confirm', {...shown, code});
    }

    const status = await this.http_get_json('/auth/status');
    assert.strictEqual(status.confirmed, true, `confirm() failed: ${status.error}`);
}

// What the confirm page posts beside a proof: the ask it shows, by its uid;
// nothing when it shows none.
async function confirmation_shown()
{
    const {confirmation} = await this.http_get_json('/auth/status');
    return confirmation ? {confirmation_uid: confirmation.uid} : {};
}

// The confirm page's "Sign in again" link of a provider: its route, naming
// the ask the page shows.
async function confirm_link(route)
{
    return urlmod(route, {confirm: 1, ...await this.confirmation_shown()});
}

// One request from whoever holds a copy of this session's cookie: what it
// sets in its own jar is not the owner's.
async function post_from_a_copy(url, fields)
{
    const owner = this.client.cookies;
    this.client.cookies = new Map(owner);
    try {
        return await this.http_post_json(url, fields);
    }
    finally {
        this.client.cookies = owner;
    }
}

// One request from whoever holds the session cookie and nothing else of the
// owner's browser: a copy read where that cookie is sent and the browser's
// key is not, as at a sibling host of the cookie's domain.
async function post_with_the_session_alone(url, fields)
{
    const owner = this.client.cookies;
    this.client.cookies = new Map([[config.cookie.name, owner.get(config.cookie.name)]]);
    try {
        return await this.http_post_json(url, fields);
    }
    finally {
        this.client.cookies = owner;
    }
}

// Opens the approval link that a change of the primary address mails to the
// current primary, and presses its button, as its owner would; the new address
// then gets its link.
async function approve_email_change()
{
    const sent = this.sent_emails.findLast(v => v.name === const_email.email_change_approve);
    assert.ok(sent, 'no approval request was mailed');
    const before = this.sent_emails.length;
    await this.open_link(urlmod(config.pages.email_change_approve, {token: sent.placeholders.token}));
    await this.wait_for_emails(before + 1);
}

async function assert_password({username, email, password})
{
    const ident = username
        ? await db('user_identities').where({type: const_user_identity.username, value_normalized: username}).first()
        : await db('user_identities').where({type: const_user_identity.email, value_normalized: email}).first();

    const user = await db('users').where({id: ident.user_id}).first();
    assert.ok(await bcrypt.compare(password, user.password_hash));
}

module.exports = {
    create_echo_server,
    spin,
    ws_roundtrip,
};
