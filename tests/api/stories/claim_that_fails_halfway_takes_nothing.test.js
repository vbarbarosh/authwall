const assert = require('assert');
const config = require('../../../config');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const fs_exists = require('@vbarbarosh/node-helpers/src/fs_exists');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const nock = require('nock').default;
const random_uid_user_identity = require('../../../src/helpers/random/random_uid_user_identity');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const HOME = {email: 'ann@home.test', primary: true, verified: true, visibility: 'private'};
const WORK = {email: 'ann@work.test', primary: false, verified: true, visibility: null};

// See claim_that_fails_halfway_takes_nothing.md.
describe('A claim that fails halfway takes nothing | stories', function () {

    beforeEach(function () {
        // A trigger made inside the test's transaction: MySQL would commit it.
        if (config.knexvars.custom.name === 'mysql') {
            this.skip();
        }
        config.flows.password.min_password_length = 4;
        config.flows.github.enabled = true;
        config.flows.github.client_id = 'mocha_github_client_id';
        config.flows.github.redirect_url = 'mocha_github_redirect_url';
    });

    afterEach(function () {
        nock.cleanAll();
    });

    it('Vera\'s code is refused halfway on her "Start a new account": Sid\'s account stays, his photo with it, and the same code then takes it', async function () {
        const sid = await sid_signs_up_with_a_photo(this, 'vera@corp.test');
        this.client.cookies.clear();
        await this.http_post_json('/auth/magic-link/request', {email: 'vera@corp.test'});
        await this.wait_for_emails(1);
        const {code} = this.sent_emails[0].placeholders;

        await refuse('INSERT');
        await this.http_post_json('/auth/magic-link/confirm', {email: 'vera@corp.test', code, not_mine: '1'});
        await refuse_no_more();
        const refused = await this.http_get_json('/auth/status');
        assert.strictEqual(refused.authenticated, false);
        assert.match(refused.error, /^An error occurred/);
        assert.ok(await db('users').where({id: sid.id}).first());
        assert.strictEqual(await fs_exists(sid.photo), true);

        await this.http_post_json('/auth/magic-link/confirm', {email: 'vera@corp.test', code, not_mine: '1'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
        assert.strictEqual(await db('users').where({id: sid.id}).first(), undefined);
        assert.strictEqual(await fs_exists(sid.photo), false);
    });

    it('Ann\'s "Change anyway" is refused halfway: Sid\'s account stays, and the same link then takes the address', async function () {
        config.confirm_email.required = true;
        const sid = await sign_up_and_wait(this, {email: 'ann@corp.test', password: 'sids-pass'});
        this.client.cookies.clear();
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/email-change/request', {email: 'ann@corp.test'});
        await this.approve_email_change();
        const {token} = this.sent_emails.find(v => v.to === 'ann@corp.test').placeholders;

        await refuse('INSERT');
        await this.http_post_json(`${config.pages.email_change_confirm}/open`, {token, not_mine: '1'});
        await refuse_no_more();
        assert.match((await this.http_get_json('/auth/status')).error, /^An error occurred/);
        assert.ok(await db('users').where({id: sid.id}).first());
        assert.strictEqual(await holder_of('ann@corp.test'), sid.id);

        await this.http_post_json(`${config.pages.email_change_confirm}/open`, {token, not_mine: '1'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.strictEqual(await db('users').where({id: sid.id}).first(), undefined);
        assert.deepStrictEqual(await account_emails(), ['ann@corp.test']);
    });

    it('Ann\'s "Change anyway" on a link a recovery ended a moment before is refused: Sid\'s account stays', async function () {
        config.confirm_email.required = true;
        const sid = await sign_up_and_wait(this, {email: 'ann@corp.test', password: 'sids-pass'});
        this.client.cookies.clear();
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/email-change/request', {email: 'ann@corp.test'});
        await this.approve_email_change();
        const {token} = this.sent_emails.find(v => v.to === 'ann@corp.test').placeholders;

        await end_changes_at_the_spend();
        await this.http_post_json(`${config.pages.email_change_confirm}/open`, {token, not_mine: '1'});
        await end_changes_no_more();
        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Invalid or expired email change link');
        assert.ok(await db('users').where({id: sid.id}).first());
        assert.strictEqual(await holder_of('ann@corp.test'), sid.id);
    });

    it('Bea\'s add of an address Pat never confirmed is refused halfway: Pat keeps it, and the same add then takes it', async function () {
        config.confirm_email.required = true;
        const pat = await sign_up_and_wait(this, {email: 'pat@corp.test', password: 'pats-pass'});
        this.client.cookies.clear();
        await this.sign_in({username: 'bea', password: 'beas-pass'});

        await refuse('INSERT');
        await this.http_post_json('/auth/email/add', {email: 'pat@corp.test'});
        await refuse_no_more();
        assert.match((await this.http_get_json('/auth/status')).error, /^An error occurred/);
        assert.strictEqual(await holder_of('pat@corp.test'), pat.id);

        await this.http_post_json('/auth/email/add', {email: 'pat@corp.test'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.notStrictEqual(await holder_of('pat@corp.test'), pat.id);
    });

    it('Ann\'s first sign-in with GitHub is refused halfway: Pat keeps the address he never confirmed, and the same sign-in then takes it', async function () {
        const pat = await sign_up_and_wait(this, {username: 'pat', email: 'ann@home.test', password: 'pats-pass'});
        this.client.cookies.clear();

        await refuse('INSERT');
        mock_github([HOME]);
        await github_callback(this, '/auth/github');
        await refuse_no_more();
        const refused = await this.http_get_json('/auth/status');
        assert.strictEqual(refused.authenticated, false);
        assert.match(refused.error, /^An error occurred/);
        assert.strictEqual(await holder_of('ann@home.test'), pat.id);

        mock_github([HOME]);
        await github_callback(this, '/auth/github');
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
        assert.notStrictEqual(await holder_of('ann@home.test'), pat.id);
    });

    it('Ann\'s connect of GitHub is refused halfway: nothing of it stays, and the same connect then adds GitHub and its addresses', async function () {
        await this.sign_in({email: 'ann@home.test', password: 'anns-pass'});

        await refuse('INSERT', 'NEW.type = \'email\'');
        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github?connect=1');
        await refuse_no_more();
        const refused = await this.http_get_json('/auth/status');
        assert.match(refused.error, /^An error occurred/);
        assert.deepStrictEqual(provider_types(refused), ['email']);

        mock_github([HOME, WORK]);
        await github_callback(this, '/auth/github?connect=1');
        const status = await this.http_get_json('/auth/status');
        assert.deepStrictEqual(provider_types(status), ['email', 'email', 'oauth_github']);
        assert.deepStrictEqual(await account_emails(), ['ann@home.test', 'ann@work.test']);
    });

    it('Vera\'s "Not my account" on Sid\'s verification link is refused halfway: the link stays, and the same link then frees the address', async function () {
        const {user_id} = await this.sign_in({username: 'sid', password: 'sids-pass'});
        const now = new Date();
        await db('user_identities').insert({uid: random_uid_user_identity(), user_id, type: const_user_identity.oauth_github, value: '666', value_normalized: '666', created_at: now, updated_at: now, verified_at: now});
        await this.mark_confirmed({reason: 'email_add', email: 'vera@corp.test'});
        await this.http_post_json('/auth/email/add', {email: 'vera@corp.test'});
        await this.wait_for_emails(1);
        const token = new URL(this.sent_emails.find(v => v.placeholders?.link).placeholders.link).searchParams.get('token');
        this.client.cookies.clear();

        await refuse('DELETE');
        await this.http_post_json(`${config.pages.email_verify_confirm}/open`, {token, not_mine: '1'});
        await refuse_no_more();
        assert.match((await this.http_get_json('/auth/status')).error, /^An error occurred/);
        assert.strictEqual(await holder_of('vera@corp.test'), user_id);

        await this.http_post_json(`${config.pages.email_verify_confirm}/open`, {token, not_mine: '1'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);
        assert.strictEqual(await holder_of('vera@corp.test'), null);
    });

});

// The database refuses the step given of the claim, on user_identities, for
// every row the condition holds for: the claim fails halfway.
async function refuse(event, condition = 'TRUE')
{
    if (config.knexvars.custom.name === 'sqlite') {
        await db.raw(`CREATE TRIGGER aw125_refuse BEFORE ${event} ON user_identities FOR EACH ROW WHEN ${condition} BEGIN SELECT RAISE(ABORT, 'AW-125: refused'); END`);
        return;
    }
    await db.raw(`CREATE FUNCTION aw125_refuse() RETURNS TRIGGER AS $$ BEGIN IF ${condition} THEN RAISE EXCEPTION 'AW-125: refused'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await db.raw(`CREATE TRIGGER aw125_refuse BEFORE ${event} ON user_identities FOR EACH ROW EXECUTE FUNCTION aw125_refuse()`);
}

async function refuse_no_more()
{
    if (config.knexvars.custom.name === 'sqlite') {
        await db.raw('DROP TRIGGER aw125_refuse');
        return;
    }
    await db.raw('DROP TRIGGER aw125_refuse ON user_identities');
    await db.raw('DROP FUNCTION aw125_refuse()');
}

// From now on a link of an email change is found ended where the click
// spends it, as it is when a recovery lands between the click and the
// change: the spend takes no row.
async function end_changes_at_the_spend()
{
    if (config.knexvars.custom.name === 'sqlite') {
        await db.raw('CREATE TRIGGER aw125_end BEFORE UPDATE ON email_change_tokens WHEN OLD.used_at IS NULL AND NEW.used_at IS NOT NULL BEGIN SELECT RAISE(IGNORE); END');
        return;
    }
    await db.raw('CREATE FUNCTION aw125_end() RETURNS TRIGGER AS $$ BEGIN IF OLD.used_at IS NULL AND NEW.used_at IS NOT NULL THEN RETURN NULL; END IF; RETURN NEW; END $$ LANGUAGE plpgsql');
    await db.raw('CREATE TRIGGER aw125_end BEFORE UPDATE ON email_change_tokens FOR EACH ROW EXECUTE FUNCTION aw125_end()');
}

async function end_changes_no_more()
{
    if (config.knexvars.custom.name === 'sqlite') {
        await db.raw('DROP TRIGGER aw125_end');
        return;
    }
    await db.raw('DROP TRIGGER aw125_end ON email_change_tokens');
    await db.raw('DROP FUNCTION aw125_end()');
}

// Signs up with the fields given and lets the confirmation window pass with
// the address not confirmed. The browser stays signed in.
async function sign_up_and_wait(ctx, fields)
{
    await ctx.http_post_json('/auth/sign-up', {...fields, password_confirm: fields.password});
    const then = new Date(Date.now() - (config.confirm_email.expires_minutes + 1)*60*1000);
    await db('user_identities').where({value_normalized: fields.email}).update({created_at: then});
    await db('email_verify_tokens').where({email_normalized: fields.email}).update({created_at: then, expires_at: then});
    // The sign-up's mail leaves after its answer: waited for, or it lands
    // after the clear and is read as the next one.
    await ctx.wait_for_emails(1);
    ctx.sent_emails.splice(0);
    return db('users').orderBy('id', 'desc').first();
}

// Sid signs up with an address he never confirms, where nobody is asked to,
// and puts up a photo; the confirmation window passes.
async function sid_signs_up_with_a_photo(ctx, email)
{
    const sid = await sign_up_and_wait(ctx, {email, password: 'sids-pass'});
    const {csrf_token} = await ctx.http_get_json('/auth/status');
    await ctx.client.post_multipart('/auth/profile', {
        _csrf: csrf_token,
        avatar: {path: `${__dirname}/../../../img/logo.png`, filename: 'avatar.png', contentType: 'image/png'},
    });
    const photo = fs_path_resolve(config.uploads_dir, sid.slug, 'avatar.webp');
    assert.strictEqual(await fs_exists(photo), true);
    return {...sid, photo};
}

function account_emails()
{
    return db('user_identities').where({type: const_user_identity.email}).orderBy('value_normalized').pluck('value_normalized');
}

async function holder_of(email_normalized)
{
    const ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: email_normalized}).first();
    return ident?.user_id ?? null;
}

function provider_types(status)
{
    return status.providers.map(v => v.type).sort();
}

// GitHub as its API answers: a token, Ann's user, and the addresses given.
function mock_github(user_emails)
{
    nock.cleanAll();
    nock('https://github.com').post('/login/oauth/access_token').reply(200, {access_token: 'fake-token', token_type: 'bearer', scope: 'user:email'});
    nock('https://api.github.com').get('/user').reply(200, {id: 4242, name: 'Ann', avatar_url: null});
    nock('https://api.github.com').get('/user/emails').reply(200, user_emails);
}

// "Sign in with GitHub" from the page given, and GitHub's way back.
async function github_callback(t, start)
{
    await t.client.get_json_no_redirects(start);
    await t.http_get_json(urlmod('/auth/github/callback', {code: 'fake_code', state: await t.client.get_session().then(v => v.oauth_state)}));
}
