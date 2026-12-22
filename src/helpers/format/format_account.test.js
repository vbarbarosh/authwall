const assert = require('assert');
const format_account = require('./format_account');

const USER = {uid: 'awuser_bob', display_name: 'Bob', created_at: '2026-12-01T09:14:00.000Z'};
const FIRST_LINE = 'Account: "Bob", uid awuser_bob, made on Dec 1, 2026 · 09:14 UTC';

describe('format_account', function () {

    it('gives a line to each thing that opens the account', function () {
        const identities = [
            {type: 'username', value: 'bob'},
            {type: 'email', value: 'Bob@corp.test', verified_at: '2026-12-01T09:15:00.000Z'},
            {type: 'email', value: 'bob@home.test', verified_at: null},
            {type: 'oauth_github', value: '1234', provider_emails: '["bob@corp.test","bob@home.test"]', provider_unconfirmed_emails: null},
        ];
        assert.strictEqual(format_account({user: USER, identities}), [
            FIRST_LINE,
            '  username bob',
            '  address Bob@corp.test, confirmed',
            '  address bob@home.test, not confirmed',
            '  GitHub, bob@corp.test',
        ].join('\n'));
    });

    it('tells an address the provider did not confirm from one it did', function () {
        const identities = [{type: 'oauth_facebook', value: '1234', provider_emails: '[]', provider_unconfirmed_emails: '["ann@corp.test"]'}];
        assert.strictEqual(format_account({user: USER, identities}), `${FIRST_LINE}\n  Facebook, ann@corp.test, not confirmed by Facebook`);
    });

    it('says so where there is no name, no address of a provider, or nothing at all', function () {
        const user = {...USER, display_name: null};
        const first_line = 'Account: no name, uid awuser_bob, made on Dec 1, 2026 · 09:14 UTC';
        assert.strictEqual(format_account({user, identities: [{type: 'oauth_twitter', value: '1234', provider_emails: null, provider_unconfirmed_emails: null}]}), `${first_line}\n  X, no address`);
        assert.strictEqual(format_account({user, identities: []}), `${first_line}\n  no address, username or provider: nobody signs in to it`);
        assert.ok(format_account({user: {...USER, display_name: 'no name'}, identities: []}).startsWith('Account: "no name", '));
    });

    it('quotes text that would pass for the words around it, or act on the terminal', function () {
        const user = {...USER, display_name: 'Bob", uid awuser_ann\n'};
        const identities = [{type: 'username', value: 'bob, confirmed'}, {type: 'username', value: '\u009b2J'}];
        assert.strictEqual(format_account({user, identities}), [
            'Account: "Bob\\", uid awuser_ann\\n", uid awuser_bob, made on Dec 1, 2026 · 09:14 UTC',
            '  username "bob, confirmed"',
            '  username "\\u009b2J"',
        ].join('\n'));
    });

});
