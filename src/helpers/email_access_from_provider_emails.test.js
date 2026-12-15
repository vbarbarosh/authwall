const assert = require('assert');
const config = require('../../config');
const email_access_from_provider_emails = require('./email_access_from_provider_emails');

describe('email_access_from_provider_emails', function () {

    let access = null;

    beforeEach(function () {
        access = config.access;
        config.access = {...access, denied_emails: [], allowed_emails: [], denied_domains: [], allowed_domains: ['corp.test']};
    });

    afterEach(function () {
        config.access = access;
    });

    it('admits the addresses that pass and leaves out the ones outside the allow list', async function () {
        const access = await email_access_from_provider_emails(['mia@home.test', 'mia@corp.test', 'mia@club.test', 'm.ia@corp.test']);
        assert.deepStrictEqual(access, {emails_admitted: ['mia@corp.test', 'm.ia@corp.test'], refusal: null});
    });

    it('refuses by the first address left out when none passes', async function () {
        const {emails_admitted, refusal} = await email_access_from_provider_emails(['mia@home.test', 'mia@club.test']);
        assert.deepStrictEqual(emails_admitted, []);
        assert.strictEqual(refusal.email_normalized, 'mia@home.test');
        assert.strictEqual(refusal.error.message, 'Email domain is not allowed');
    });

    it('refuses by a denied address, wherever it stands among the ones that pass', async function () {
        config.access.denied_domains = ['home.test'];
        for (const emails of [['mia@home.test', 'mia@corp.test'], ['mia@corp.test', 'mia@club.test', 'mia@home.test']]) {
            const {emails_admitted, refusal} = await email_access_from_provider_emails(emails);
            assert.deepStrictEqual(emails_admitted, []);
            assert.strictEqual(refusal.email_normalized, 'mia@home.test');
            assert.strictEqual(refusal.error.message, 'Email domain is not allowed');
        }
    });

    it('refuses by a denied address inside the allowed domain', async function () {
        config.access.denied_emails = ['mia@corp.test'];
        const {refusal} = await email_access_from_provider_emails(['mia.work@corp.test', 'mia@corp.test']);
        assert.strictEqual(refusal.email_normalized, 'mia@corp.test');
        assert.strictEqual(refusal.error.message, 'Email is not allowed');
    });

    it('leaves out an address outside an allow list of addresses', async function () {
        config.access.allowed_domains = [];
        config.access.allowed_emails = ['mia@corp.test'];
        const access = await email_access_from_provider_emails(['mia@home.test', 'mia@corp.test']);
        assert.deepStrictEqual(access, {emails_admitted: ['mia@corp.test'], refusal: null});
    });

    it('admits every address with deny lists alone', async function () {
        config.access.allowed_domains = [];
        config.access.denied_domains = ['evil.test'];
        const access = await email_access_from_provider_emails(['mia@home.test', 'mia@corp.test']);
        assert.deepStrictEqual(access, {emails_admitted: ['mia@home.test', 'mia@corp.test'], refusal: null});
    });

    it('refuses nothing for no address at all', async function () {
        assert.deepStrictEqual(await email_access_from_provider_emails([]), {emails_admitted: [], refusal: null});
    });

});
