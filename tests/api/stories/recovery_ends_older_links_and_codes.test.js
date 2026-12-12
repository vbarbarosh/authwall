const assert = require('assert');
const config = require('../../../config');
const const_email = require('../../../src/helpers/const/const_email');
const const_user_identity = require('../../../src/helpers/const/const_user_identity');
const db = require('../../../db');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

// See recovery_ends_older_links_and_codes.md.
describe('A recovery ends the links and codes mailed before it | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    // The path and query of a link as it was mailed.
    function mailed(link) {
        const {pathname, search} = new URL(link);
        return pathname + search;
    }

    it('a magic link mailed before Ann\'s reset no longer signs in', async function () {
        await this.add_user({email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/magic-link/request', {email: 'ann@authwall.test'});
        await this.wait_for_emails(1);
        const magic_link = this.sent_emails.find(v => v.name === const_email.magic_link).placeholders.link;

        await this.http_post_json('/auth/password-reset/request', {email: 'ann@authwall.test'});
        await this.wait_for_emails(2);
        const {token} = this.sent_emails.find(v => v.name === const_email.password_reset).placeholders;
        await this.http_post_json('/auth/password-reset/confirm', {token, password: 'anns-new-pass', password_confirm: 'anns-new-pass'});
        assert.strictEqual((await this.http_get_json('/auth/status')).error, null);

        this.client.cookies.clear();
        await this.open_link(mailed(magic_link));
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: false, error: 'Invalid or expired magic link'});
    });

    it('a code mailed to an address Ann has since removed no longer confirms', async function () {
        // Another browser signed in to Ann's account asks to create a token:
        // the code goes to her address.
        await this.sign_in({username: 'ann', email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json('/auth/personal-access-tokens', {label: 'backup'});
        await this.wait_for_emails(1);
        const {code} = this.sent_emails.find(v => v.name === const_email.confirm_code).placeholders;
        const other = this.client.cookies;

        // Ann, in her own browser, removes the address whose mailbox was read.
        this.client.cookies = new Map();
        await this.http_post_json('/auth/sign-in', {username: 'ann', password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove');
        await this.confirm({password: 'anns-pass'});
        await this.http_post_json('/auth/email/remove');
        assert.deepStrictEqual(await db('user_identities').where({type: const_user_identity.email}).pluck('value'), []);

        this.client.cookies = other;
        await this.http_post_json('/auth/confirm', {...await this.confirmation_shown(), code});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {confirmed: false, error: 'Invalid or expired code'});
        await this.http_post_json('/auth/personal-access-tokens', {label: 'backup'});
        assert.deepStrictEqual(await db('personal_access_tokens').pluck('label'), []);
    });

    it('an older confirmation link, opened elsewhere after Ann confirmed with the newer code, hands nothing over', async function () {
        await this.http_post_json('/auth/sign-up', {email: 'ann@authwall.test', password: 'anns-pass-123', password_confirm: 'anns-pass-123'});
        await this.wait_for_emails(1);
        const first_link = this.sent_emails.find(v => v.placeholders?.link).placeholders.link;
        // A minute later Ann asks for the mail again and types its code.
        await db('email_verify_tokens').update({created_at: new Date(Date.now() - 61*1000)});
        this.sent_emails.splice(0);
        await this.http_post_json('/auth/email-verify/request');
        await this.wait_for_emails(1);
        await this.http_post_json('/auth/email-verify/confirm', {code: this.sent_emails.find(v => v.placeholders?.code).placeholders.code});
        const laptop = this.client.cookies;

        // Her phone, or whoever holds the first mail: not signed in.
        this.client.cookies = new Map();
        const {pathname, searchParams} = new URL(first_link);
        assert.partialDeepStrictEqual(await this.client.get_json(`${pathname}/open?${searchParams}`), {error: 'Sign in to confirm this address', sign_in: true});
        await this.open_link_no_redirects(mailed(first_link));
        assert.notStrictEqual((await db('users').first()).password_hash, null);

        this.client.cookies = laptop;
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

    // From now on the first thing the request writes ends every open email
    // change, as a recovery landing at that moment does.
    async function end_changes_at_the_next_write() {
        if (config.knexvars.custom.name === 'sqlite') {
            await db.raw('CREATE TRIGGER aw71_end AFTER INSERT ON auth_events BEGIN UPDATE email_change_tokens SET used_at = created_at WHERE used_at IS NULL; END');
            return;
        }
        await db.raw('CREATE FUNCTION aw71_end() RETURNS TRIGGER AS $$ BEGIN UPDATE email_change_tokens SET used_at = created_at WHERE used_at IS NULL; RETURN NEW; END $$ LANGUAGE plpgsql');
        await db.raw('CREATE TRIGGER aw71_end AFTER INSERT ON auth_events FOR EACH ROW EXECUTE FUNCTION aw71_end()');
    }

    async function end_changes_no_more() {
        if (config.knexvars.custom.name === 'sqlite') {
            await db.raw('DROP TRIGGER aw71_end');
            return;
        }
        await db.raw('DROP TRIGGER aw71_end ON auth_events');
        await db.raw('DROP FUNCTION aw71_end()');
    }

    it('an email change ended between the click on its link and the change itself changes nothing', async function () {
        // A trigger is created inside the test's transaction; MySQL would commit it.
        if (config.knexvars.custom.name === 'mysql') {
            this.skip();
        }
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass'});
        await this.http_post_json(config.pages.email_change_request, {email: 'ann@new.test'});
        await this.approve_email_change();
        const {token} = this.sent_emails.find(v => v.to === 'ann@new.test').placeholders;
        // Mallory's account holds Ann's new address, never confirmed: Ann's
        // link takes it back, and that is the first thing the click writes.
        const {user_id: mallory_id} = await this.add_user({username: 'mallory', email: 'ann@new.test', password: 'mallorys-pass', verified: false});
        await db('user_identities').where({user_id: mallory_id, type: 'email'}).update({created_at: new Date(0)});

        await end_changes_at_the_next_write();
        await this.open_link(urlmod(config.pages.email_change_confirm, {token}));
        await end_changes_no_more();

        assert.strictEqual((await this.http_get_json('/auth/status')).error, 'Invalid or expired email change link');
        assert.deepStrictEqual(await db('user_identities').where({type: 'email'}).whereNotNull('primary_at').pluck('value'), ['ann@authwall.test']);
    });

});
