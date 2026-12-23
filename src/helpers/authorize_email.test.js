const assert = require('assert');
const authorize_email = require('./authorize_email');
const config = require('../../config');

describe('authorize_email', function () {

    beforeEach(function () {
        config.access.denied_emails = [];
        config.access.allowed_emails = [];
        config.access.denied_domains = [];
        config.access.allowed_domains = [];
    });

    it('allows email when no allowlists or denylists apply', async function () {
        await assert.doesNotReject(() => authorize_email('person@example.com'));
    });

    it('rejects explicitly denied email', async function () {
        config.access.denied_emails = ['person@example.com'];
        await assert.rejects(
            () => authorize_email('person@example.com'),
            /Email is not allowed/
        );
    });

    // An account from before may hold it so (name_normalized_find).
    it('reads an email with its accents typed apart as the one a rule names', async function () {
        config.access.denied_emails = ['zo\u00eb@example.com'];
        await assert.rejects(() => authorize_email('zoe\u0308@example.com'), /Email is not allowed/);
        config.access.denied_emails = [];
        config.access.allowed_emails = ['zo\u00eb@example.com'];
        await assert.doesNotReject(() => authorize_email('zoe\u0308@example.com'));
    });

    it('rejects a +tag of a denied email, at any domain', async function () {
        config.access.denied_emails = ['person@example.com'];
        for (const email of ['person+1@example.com', 'person+a+b@example.com', 'person+@example.com']) {
            await assert.rejects(() => authorize_email(email), /Email is not allowed/, email);
        }
    });

    it('allows a +tag of an email that is not denied', async function () {
        config.access.denied_emails = ['person@example.com'];
        for (const email of ['other+1@example.com', 'person1@example.com', 'person+1@example.org']) {
            await assert.doesNotReject(() => authorize_email(email), email);
        }
    });

    it('rejects the whole mailbox of a denied email written with a +tag', async function () {
        config.access.denied_emails = ['person+work@example.com'];
        for (const email of ['person+work@example.com', 'person@example.com', 'person+home@example.com', 'person@example.com.']) {
            await assert.rejects(() => authorize_email(email), /Email is not allowed/, email);
        }
        for (const email of ['work@example.com', 'person1@example.com', 'person@example.org']) {
            await assert.doesNotReject(() => authorize_email(email), email);
        }
    });

    it('takes a + an email begins with for its name, not for a tag', async function () {
        config.access.denied_emails = ['+15551234567@example.com'];
        for (const email of ['+15551234567@example.com', '+15551234567+1@example.com']) {
            await assert.rejects(() => authorize_email(email), /Email is not allowed/, email);
        }
        await assert.doesNotReject(() => authorize_email('+15557654321@example.com'));
    });

    it('rejects a +tag of a denied email even when the tagged address is allowed', async function () {
        config.access.denied_emails = ['person@example.com'];
        config.access.allowed_emails = ['person+1@example.com'];
        await assert.rejects(() => authorize_email('person+1@example.com'), /Email is not allowed/);
    });

    it('keeps an allowed email exact: its +tag outside gmail stays refused', async function () {
        config.access.allowed_emails = ['person@example.com'];
        await assert.rejects(() => authorize_email('person+1@example.com'), /Email is not allowed/);
    });

    it('allows explicitly allowed email', async function () {
        config.access.allowed_emails = ['person@example.com'];
        await assert.doesNotReject(() => authorize_email('person@example.com'));
    });

    it('rejects denied email even when also explicitly allowed', async function () {
        config.access.denied_emails = ['person@example.com'];
        config.access.allowed_emails = ['person@example.com'];
        await assert.rejects(
            () => authorize_email('person@example.com'),
            /Email is not allowed/
        );
    });

    it('rejects denied domain', async function () {
        config.access.denied_domains = ['blocked.test'];
        await assert.rejects(
            () => authorize_email('person@blocked.test'),
            /Email domain is not allowed/
        );
    });

    it('allows allowed domain', async function () {
        config.access.allowed_domains = ['authwall.test'];
        await assert.doesNotReject(() => authorize_email('person@authwall.test'));
    });

    it('rejects email outside allowed domains when domain allowlist is configured', async function () {
        config.access.allowed_domains = ['authwall.test'];
        await assert.rejects(
            () => authorize_email('person@example.com'),
            /Email domain is not allowed/
        );
    });

    it('rejects email outside allowed emails when email allowlist is configured', async function () {
        config.access.allowed_emails = ['jonny@gmail.com'];
        await assert.rejects(
            () => authorize_email('bobby@gmail.com'),
            /Email is not allowed/
        );
    });

    it('marks a refusal outside the allow lists as that, and a denial as none', async function () {
        config.access.allowed_emails = ['jonny@gmail.com'];
        config.access.allowed_domains = ['authwall.test'];
        config.access.denied_emails = ['denied@authwall.test'];
        config.access.denied_domains = ['blocked.test'];
        const cases = [['bobby@gmail.com', true], ['person@example.com', true], ['denied@authwall.test', false], ['person@blocked.test', false]];
        for (const [email, outside_allow_list] of cases) {
            await assert.rejects(() => authorize_email(email), v => v.outside_allow_list === outside_allow_list, email);
        }
    });

    it('allows explicitly allowed email even when its domain is not in allowed domains', async function () {
        config.access.allowed_emails = ['jonny@gmail.com'];
        config.access.allowed_domains = ['authwall.test'];
        await assert.doesNotReject(() => authorize_email('jonny@gmail.com'));
    });

    it('rejects a subdomain of a denied domain, at any depth', async function () {
        config.access.denied_domains = ['blocked.test'];
        for (const email of ['person@mail.blocked.test', 'person@a.b.blocked.test']) {
            await assert.rejects(() => authorize_email(email), /Email domain is not allowed/, email);
        }
    });

    it('allows a domain that only ends or starts like a denied one', async function () {
        config.access.denied_domains = ['blocked.test'];
        for (const email of ['person@notblocked.test', 'person@blocked.test.example', 'person@blocked.testing']) {
            await assert.doesNotReject(() => authorize_email(email), email);
        }
    });

    it('rejects a denied gmail.com address at googlemail.com, and the other way', async function () {
        config.access.denied_emails = ['person@gmail.com'];
        await assert.rejects(() => authorize_email('person@googlemail.com'), /Email is not allowed/);
        config.access.denied_emails = ['person@googlemail.com'];
        await assert.rejects(() => authorize_email('person@gmail.com'), /Email is not allowed/);
    });

    it('rejects every address at googlemail.com where gmail.com is denied, and the other way', async function () {
        config.access.denied_domains = ['gmail.com'];
        await assert.rejects(() => authorize_email('person@googlemail.com'), /Email domain is not allowed/);
        config.access.denied_domains = ['googlemail.com'];
        await assert.rejects(() => authorize_email('person@gmail.com'), /Email domain is not allowed/);
    });

    it('rejects a denied address or domain written with a trailing dot', async function () {
        config.access.denied_emails = ['person@example.com'];
        config.access.denied_domains = ['blocked.test'];
        for (const email of ['person@example.com.', 'person+1@example.com.']) {
            await assert.rejects(() => authorize_email(email), /Email is not allowed/, email);
        }
        for (const email of ['person@blocked.test.', 'person@mail.blocked.test.']) {
            await assert.rejects(() => authorize_email(email), /Email domain is not allowed/, email);
        }
    });

    it('rejects a denied gmail address however its dots, tag and domain are spelled', async function () {
        config.access.denied_emails = ['person@gmail.com'];
        for (const email of ['p.e.r.s.o.n@gmail.com.', 'per.son+1@googlemail.com.', 'p.erson@gmail。com']) {
            await assert.rejects(() => authorize_email(email), /Email is not allowed/, email);
        }
        await assert.doesNotReject(() => authorize_email('person1@googlemail.com'));
    });

    it('rejects a denied domain in Unicode, in punycode and with an ideographic dot', async function () {
        config.access.denied_domains = ['bücher.test'];
        await assert.rejects(() => authorize_email('person@xn--bcher-kva.test'), /Email domain is not allowed/);
        config.access.denied_domains = ['xn--bcher-kva.test'];
        await assert.rejects(() => authorize_email('person@bücher.test'), /Email domain is not allowed/);
        config.access.denied_domains = ['blocked.test'];
        await assert.rejects(() => authorize_email('person@blocked。test'), /Email domain is not allowed/);
    });

    it('keeps the allow lists exact: no subdomain, googlemail.com or trailing dot gets in', async function () {
        config.access.allowed_emails = ['person@gmail.com'];
        config.access.allowed_domains = ['authwall.test'];
        for (const email of ['person@googlemail.com', 'person@gmail.com.', 'person@mail.authwall.test', 'person@authwall.test.']) {
            await assert.rejects(() => authorize_email(email), /not allowed/, email);
        }
    });

    it('lets an allowed address at a denied domain\'s subdomain in, as at the domain itself', async function () {
        config.access.allowed_emails = ['person@mail.blocked.test'];
        config.access.denied_domains = ['blocked.test'];
        await assert.doesNotReject(() => authorize_email('person@mail.blocked.test'));
        await assert.rejects(() => authorize_email('other@mail.blocked.test'), /Email domain is not allowed/);
    });
});
