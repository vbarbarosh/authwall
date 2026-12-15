const als = require('../../../src/helpers/als');
const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {mock} = require('node:test');

// See stranger_asking_each_minute_leaves_the_owner_a_code.md.
describe('A stranger asking each minute leaves the owner a code | stories', function () {

    afterEach(function () {
        mock.restoreAll();
    });

    // Ann's browser, and a stranger's who asks for her address a moment before her.
    async function stranger_then_ann(ctx) {
        await ctx.add_user({email: 'ann@authwall.test', verified: true});
        const stranger = new Map();
        const ann = new Map();
        ctx.client.cookies = stranger;
        await ctx.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        ctx.client.cookies = ann;
        await ctx.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        return {stranger, ann};
    }

    // The code typed on the page the notice led to, which knows the address.
    async function type_code(ctx, cookies, code) {
        ctx.client.cookies = cookies;
        await ctx.http_post_json('/auth/magic-link/confirm', {email: 'ann@authwall.test', code});
        return ctx.http_get_json('/auth/status');
    }

    // Moves every code asked for so far back in time, each by as much.
    async function magic_links_age(ms) {
        for (const magic_link of await db('magic_links')) {
            await db('magic_links').where({id: magic_link.id}).update({created_at: new Date(new Date(magic_link.created_at).getTime() - ms)});
        }
    }

    it('Ann asks a moment after the stranger: one mail, and its code signs her in', async function () {
        config.flows.magic_link.mode = 'code';
        const {ann} = await stranger_then_ann(this);
        assert.strictEqual(this.sent_emails.length, 1);

        const status = await type_code(this, ann, this.sent_emails[0].placeholders.code);
        assert.partialDeepStrictEqual(status, {error: null, authenticated: true});
    });

    it('the stranger\'s five wrong guesses spend none of Ann\'s tries', async function () {
        config.flows.magic_link.mode = 'code';
        const {stranger, ann} = await stranger_then_ann(this);
        for (let i = 0; i < 5; i++) {
            await type_code(this, stranger, '000000');
        }

        const status = await type_code(this, ann, this.sent_emails[0].placeholders.code);
        assert.partialDeepStrictEqual(status, {error: null, authenticated: true});
    });

    it('once the code signs Ann in, it signs in nobody else, nor does the link of its mail', async function () {
        const {stranger, ann} = await stranger_then_ann(this);
        const {code, token} = this.sent_emails[0].placeholders;
        assert.strictEqual((await type_code(this, ann, code)).authenticated, true);

        const status = await type_code(this, stranger, code);
        assert.partialDeepStrictEqual(status, {error: 'Invalid or expired code', authenticated: false});
        this.client.cookies = new Map();
        await this.open_link(urlmod(config.pages.magic_link_confirm, {token}));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {error: 'Invalid or expired magic link', authenticated: false});
    });

    it('a code Ann used is handed to no browser that asks after her', async function () {
        config.flows.magic_link.mode = 'code';
        await this.add_user({email: 'ann@authwall.test', verified: true});
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        const {code} = this.sent_emails[0].placeholders;
        assert.strictEqual((await type_code(this, this.client.cookies, code)).authenticated, true);

        const stranger = new Map();
        this.client.cookies = stranger;
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        const status = await type_code(this, stranger, code);
        assert.partialDeepStrictEqual(status, {error: 'Invalid or expired code', authenticated: false});
    });

    // A browser that asked the very moment Ann typed the code can hold it
    // still unspent: the code is spent all the same.
    it('a code Ann used signs in no browser that holds it unspent', async function () {
        const {stranger, ann} = await stranger_then_ann(this);
        const {code} = this.sent_emails[0].placeholders;
        assert.strictEqual((await type_code(this, ann, code)).authenticated, true);
        this.client.cookies = stranger;
        await db('magic_links').where({id: (await this.client.get_session()).magic_link_id}).update({used_at: null});

        const status = await type_code(this, stranger, code);
        assert.partialDeepStrictEqual(status, {error: 'Invalid or expired code', authenticated: false});
    });

    it('Ann\'s ask waits no longer than the mail\'s minute: a minute after the mail, a new code is mailed', async function () {
        config.flows.magic_link.mode = 'code';
        await this.add_user({email: 'ann@authwall.test', verified: true});
        this.client.cookies = new Map();
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        await magic_links_age(40*1000);
        const ann = new Map();
        this.client.cookies = ann;
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        await magic_links_age(21*1000);

        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        assert.strictEqual(this.sent_emails.length, 2);
        const status = await type_code(this, ann, this.sent_emails[1].placeholders.code);
        assert.strictEqual(status.authenticated, true);
    });

    it('the mail fails while Ann asks: asked again at once, it is sent', async function () {
        config.flows.magic_link.mode = 'code';
        await this.add_user({email: 'ann@authwall.test', verified: true});
        const ann = new Map();
        const stranger = new Map();
        const ctx = this;
        mock.method(als.mailer, 'send', async function () {
            mock.restoreAll();
            ctx.client.cookies = ann;
            await ctx.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
            ctx.client.cookies = stranger;
            throw new Error('Request failed with status code 500');
        });
        this.client.cookies = stranger;
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        assert.strictEqual(this.sent_emails.length, 0);

        this.client.cookies = ann;
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        assert.strictEqual(this.sent_emails.length, 1);
        const status = await type_code(this, ann, this.sent_emails[0].placeholders.code);
        assert.strictEqual(status.authenticated, true);
    });

    it('in link mode there is no code to hand on, and the link still signs Ann in', async function () {
        config.flows.magic_link.mode = 'link';
        await stranger_then_ann(this);
        assert.strictEqual((await db('magic_links')).length, 1);

        this.client.cookies = new Map();
        await this.open_link(urlmod(config.pages.magic_link_confirm, {token: this.sent_emails[0].placeholders.token}));
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

});
