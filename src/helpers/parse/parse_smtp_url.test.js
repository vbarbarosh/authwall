const assert = require('assert');
const parse_smtp_url = require('./parse_smtp_url');

describe('parse_smtp_url', function () {

    const servers = [
        ['smtps://mail.myapp.test', {host: 'mail.myapp.test', port: 465, tls: 'at_once', user: null, password: null}],
        ['smtps://user:password@mail.myapp.test', {host: 'mail.myapp.test', port: 465, tls: 'at_once', user: 'user', password: 'password'}],
        ['smtps://user:password@mail.myapp.test:4650/', {host: 'mail.myapp.test', port: 4650, tls: 'at_once', user: 'user', password: 'password'}],
        ['smtp://user:password@mail.myapp.test', {host: 'mail.myapp.test', port: 587, tls: 'starttls', user: 'user', password: 'password'}],
        ['SMTP://user:password@mail.myapp.test:2525', {host: 'mail.myapp.test', port: 2525, tls: 'starttls', user: 'user', password: 'password'}],
        ['smtp://mail:25?tls=off', {host: 'mail', port: 25, tls: 'off', user: null, password: null}],
        ['smtp://mail?tls=off', {host: 'mail', port: 587, tls: 'off', user: null, password: null}],
        ['smtp://notes%40myapp.test:%23%3F%2F%25%40%3A%20%C3%A9@mail.myapp.test', {host: 'mail.myapp.test', port: 587, tls: 'starttls', user: 'notes@myapp.test', password: '#?/%@: é'}],
        ['smtp://notes@myapp.test:pass@word@mail.myapp.test', {host: 'mail.myapp.test', port: 587, tls: 'starttls', user: 'notes@myapp.test', password: 'pass@word'}],
        ['smtp://10.0.0.5:25?tls=off', {host: '10.0.0.5', port: 25, tls: 'off', user: null, password: null}],
        ['smtp://[fd00::5]:25?tls=off', {host: 'fd00::5', port: 25, tls: 'off', user: null, password: null}],
        ['smtp://mail_relay:25?tls=off', {host: 'mail_relay', port: 25, tls: 'off', user: null, password: null}],
        ['smtps://пошта.test', {host: 'xn--80a1acn3a.test', port: 465, tls: 'at_once', user: null, password: null}],
    ];
    for (const [url, server] of servers) {
        it(`reads ${url}`, function () {
            assert.deepStrictEqual(parse_smtp_url(url), server);
        });
    }

    // The user is "Olga" and the password "hunter2", with what breaks an
    // address around it: neither may be in what the operator is told.
    const refusals = [
        ['mail.myapp.test:587', /must be an smtps:\/\/ or smtp:\/\/ address/],
        ['Olga:hunter2@mail.myapp.test', /must be an smtps:\/\/ or smtp:\/\/ address/],
        ['https://Olga:hunter2@mail.myapp.test', /must be an smtps:\/\/ or smtp:\/\/ address/],
        ['smtp:mail.myapp.test', /must be an smtps:\/\/ or smtp:\/\/ address/],
        ['smtps://', /names no host/],
        ['smtps://?tls=off', /names no host/],
        ['smtps://Olga:hunter2@', /is not an address Authwall can read/],
        ['smtps://Olga:hunter2@:465', /is not an address Authwall can read/],
        ['smtps://Olga:hunter2@mail.myapp.test:abc', /is not an address Authwall can read/],
        ['smtps://Olga:hunter2@mail.myapp.test:99999', /is not an address Authwall can read/],
        ['smtps://Olga:hunter2@mail.myapp.test:0', /is not an address Authwall can read/],
        ['smtps://Olga:hunter2@mail myapp.test', /is not an address Authwall can read/],
        ['smtps://Olga:#hunter2@mail.myapp.test', /write a #, \?, \/ or % of the user or the password as %23, %3F, %2F or %25/],
        ['smtps://Olga:12#hunter2@mail.myapp.test', /write a #, \?, \/ or % of the user or the password as %23, %3F, %2F or %25/],
        ['smtps://Olga:12?hunter2@mail.myapp.test', /write a #, \?, \/ or % of the user or the password as %23, %3F, %2F or %25/],
        ['smtps://Olga:12/hunter2@mail.myapp.test', /write a #, \?, \/ or % of the user or the password as %23, %3F, %2F or %25/],
        ['smtps://Olga:hunter2%@mail.myapp.test', /write a #, \?, \/ or % of the user or the password as %23, %3F, %2F or %25/],
        ['smtps://Olga:hunter2%FF@mail.myapp.test', /write a #, \?, \/ or % of the user or the password as %23, %3F, %2F or %25/],
        ['smtps://Olga@mail.myapp.test', /holds a user with no password, or a password with no user/],
        ['smtps://Olga:@mail.myapp.test', /holds a user with no password, or a password with no user/],
        ['smtps://:hunter2@mail.myapp.test', /holds a user with no password, or a password with no user/],
        ['smtps://Olga:hunter2@mail.myapp.test/inbox', /takes no path and no fragment/],
        ['smtps://Olga:hunter2@mail.myapp.test#inbox', /takes no path and no fragment/],
        ['smtp://Olga:hunter2@mail.myapp.test?tls=on', /has tls="on": the one value it takes is off/],
        ['smtp://Olga:hunter2@mail.myapp.test?tls=', /has tls="": the one value it takes is off/],
        ['smtps://Olga:hunter2@mail.myapp.test?tls=off', /asks for TLS with smtps:\/\/ and for none with tls=off/],
        ['smtp://mail:25?tls=off&pool=1', /has a parameter Authwall does not know, "pool"/],
        ['smtps://mail.myapp.test?rejectUnauthorized=false', /has a parameter Authwall does not know, "rejectUnauthorized"/],
        ['smtp://mail:25?TLS=off', /has a parameter Authwall does not know, "TLS"/],
    ];
    for (const [url, message] of refusals) {
        it(`refuses ${url}`, function () {
            assert.throws(() => parse_smtp_url(url), function (error) {
                assert.match(error.message, /^AUTHWALL_SMTP_URL /);
                assert.match(error.message, message);
                assert.doesNotMatch(error.stack, /Olga|hunter2/i);
                return true;
            });
        });
    }
});
