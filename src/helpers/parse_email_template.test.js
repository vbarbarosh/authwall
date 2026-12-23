const assert = require('assert');
const parse_email_template = require('./parse_email_template');

const tests = [
    {
        label: '#1',
        template: `Subject: Welcome!

Hi {{display_name}},

Your account has been created. You can sign in at:
{{sign_in_link}}

— Authwall
`,
        placeholders: {
            display_name: null,
            sign_in_link: 'https://127.0.0.1:3000/auth/sign-in',
        },
        expected: {
            subject: 'Welcome!',
            body: `Hi,

Your account has been created. You can sign in at:
https://127.0.0.1:3000/auth/sign-in

— Authwall`,
        },
    },
    {
        label: 'brackets that hold an empty placeholder go, with the space before them',
        template: 'Subject: X account ({{email}}) connected\n\nYour X account ({{email}}) was connected to\nyour account ({{date}}).\n',
        placeholders: {email: '', date: null},
        expected: {
            subject: 'X account connected',
            body: 'Your X account was connected to\nyour account.',
        },
    },
    {
        label: 'brackets that hold an empty placeholder leave no space at the start or the end of a line',
        template: 'Subject: ({{email}}) connected\n\nYour X account\n({{email}}) was connected to\nyour account ({{email}})\n({{email}})\non {{date}}.\n',
        placeholders: {email: '', date: 'Nov 28'},
        expected: {
            subject: 'connected',
            body: 'Your X account\nwas connected to\nyour account\n\non Nov 28.',
        },
    },
    {
        label: 'brackets that hold a value stay',
        template: 'Subject: X account ({{email}}) connected\n\nYour X account ({{email}}) was connected.\n',
        placeholders: {email: 'ann@example.com'},
        expected: {
            subject: 'X account (ann@example.com) connected',
            body: 'Your X account (ann@example.com) was connected.',
        },
    },
    {
        label: 'brackets of a value, of the template\'s own words, or with more than the placeholder stay',
        template: 'Subject: Hello\n\nHi {{display_name}},\n\nCall main() or see (address: {{email}}).\n',
        placeholders: {display_name: 'Ann ()', email: ''},
        expected: {
            subject: 'Hello',
            body: 'Hi Ann (),\n\nCall main() or see (address: ).',
        },
    },
];

describe('parse_email_template', function () {
    tests.forEach(function ({label, template, placeholders, expected}) {
        it(label, function () {
            const actual = parse_email_template(template, placeholders);
            assert.deepStrictEqual(actual, expected);
        });
    });

    it('brackets that hold a placeholder nobody gave a value stop the letter, as any does', function () {
        assert.throws(() => parse_email_template('Subject: Hello\n\nYour X account ({{email}}) was connected.\n'), {message: 'Missing placeholder: email'});
    });
});
