const assert = require('assert');
const fs = require('fs');
const make_config = require('../../../config/make_config');
const path = require('path');

const SETTINGS_FILE = path.join(__dirname, '../../../config/settings.yaml');
const ENV = {
    AUTHWALL_SECRET: '12345678901234567890123456789012',
    AUTHWALL_PUBLIC_URL: 'https://notes.myapp.test',
    AUTHWALL_UPSTREAM_URL: 'http://127.0.0.1:8080',
};

// See setting_that_would_mislead_stops_the_start.md. The configuration is
// what the start reads first: what it refuses stops the start, its message
// the line the start prints.
describe('A setting that would mislead stops the start | stories', function () {

    it('a cookie domain with a port, a scheme or a path stops the start, naming the variable', function () {
        for (const value of ['example.com:3000', 'https://myapp.test', 'myapp.test/app', 'my app.test']) {
            assert.throws(() => load({AUTHWALL_COOKIE_DOMAIN: value}), {message: `AUTHWALL_COOKIE_DOMAIN must be a domain name, as myapp.test or .myapp.test, with no scheme, port or path, got ${JSON.stringify(value)}`});
        }
    });

    it('a cookie domain that is a domain name starts, as does none', function () {
        assert.strictEqual(load({AUTHWALL_COOKIE_DOMAIN: 'myapp.test'}).cookie.domain, 'myapp.test');
        assert.strictEqual(load({AUTHWALL_COOKIE_DOMAIN: ' .myapp.test '}).cookie.domain, '.myapp.test');
        assert.strictEqual(load({AUTHWALL_COOKIE_DOMAIN: ''}).cookie.domain, undefined);
        assert.strictEqual(load({AUTHWALL_COOKIE_DOMAIN: ' '}).cookie.domain, undefined);
        assert.strictEqual(load({}).cookie.domain, undefined);
    });

    it('a cookie domain that does not hold the public URL\'s host stops the start, naming both', function () {
        for (const [domain, public_url, host] of [['other.test', 'https://notes.myapp.test', 'notes.myapp.test'], ['.app.myapp.test', 'https://notes.myapp.test', 'notes.myapp.test'], ['notes.myapp.test', 'https://myapp.test', 'myapp.test'], ['0.0.5', 'http://10.0.0.5:3000', '10.0.0.5']]) {
            assert.throws(() => load({AUTHWALL_COOKIE_DOMAIN: domain, AUTHWALL_PUBLIC_URL: public_url}), {message: `AUTHWALL_COOKIE_DOMAIN=${domain} does not hold ${host}, AUTHWALL_PUBLIC_URL's host: browsers keep no cookie of that domain from ${public_url}, and nobody could sign in; write ${host} or a domain above it, or leave it unset`});
        }
    });

    it('a cookie domain that holds the public URL\'s host starts, and so does any with the public URL unset', function () {
        for (const [domain, public_url] of [['myapp.test', 'https://notes.myapp.test'], ['.MyApp.Test', 'https://notes.myapp.test'], ['notes.myapp.test', 'https://notes.myapp.test'], ['10.0.0.5', 'http://10.0.0.5:3000']]) {
            assert.strictEqual(load({AUTHWALL_COOKIE_DOMAIN: domain, AUTHWALL_PUBLIC_URL: public_url}).cookie.domain, domain);
        }
        const public_url_unset = Object.fromEntries(Object.entries(ENV).filter(v => v[0] !== 'AUTHWALL_PUBLIC_URL'));
        assert.strictEqual(make_config({...public_url_unset, AUTHWALL_COOKIE_DOMAIN: 'other.test'}).cookie.domain, 'other.test');
    });

    it('a Sentry DSN the Sentry SDK would turn down stops the start, naming the variable and not its value', function () {
        for (const value of ['notadsn', 'https://o1.ingest.sentry.io/1', 'ftp://key@o1.ingest.sentry.io/1', 'https://key@o1.ingest.sentry.io/project', ' ']) {
            assert.throws(() => load({AUTHWALL_SENTRY_DSN: value}), function (error) {
                assert.strictEqual(error.message, 'AUTHWALL_SENTRY_DSN must be a Sentry DSN, as https://<key>@o1.ingest.sentry.io/<project number>, copied whole from the project\'s Client Keys (DSN) in Sentry, or unset to send Sentry nothing: the value set is not one, and Sentry would get nothing from it');
                return true;
            });
        }
    });

    it('a Sentry DSN starts Sentry, and none leaves it off', function () {
        assert.deepStrictEqual(sentry_of(load({AUTHWALL_SENTRY_DSN: 'https://key@o1.ingest.sentry.io/1'})), {enabled: true, dsn: 'https://key@o1.ingest.sentry.io/1'});
        assert.deepStrictEqual(sentry_of(load({AUTHWALL_SENTRY_DSN: ' http://key:pass@127.0.0.1:9000/path/42 '})), {enabled: true, dsn: 'http://key:pass@127.0.0.1:9000/path/42'});
        assert.deepStrictEqual(sentry_of(load({AUTHWALL_SENTRY_DSN: ''})), {enabled: false, dsn: null});
        assert.deepStrictEqual(sentry_of(load({})), {enabled: false, dsn: null});
    });

    it('a retention period that is not a whole number of days stops the start, naming the setting', function () {
        for (const value of ['0.5', 'abc', '-1', '"30 days"', '" "']) {
            const text = settings_text_read().replace('history_days: 365', `history_days: ${value}`);
            assert.throws(() => load({}, text), {message: new RegExp(`^retention\\.history_days of config/settings\\.yaml must be a whole number of days, 0 to keep them forever, got `)});
        }
        const text = settings_text_read().replace('ended_days: 1', 'ended_days: 0.5');
        assert.throws(() => load({}, text), {message: 'retention.ended_days of config/settings.yaml must be a whole number of days, 0 to keep them forever, got 0.5'});
    });

    it('a retention period of whole days starts, 0 keeping its records forever', function () {
        assert.deepStrictEqual(load({}).retention, {ended_days: 1, history_days: 365});
        const text = settings_text_read().replace('ended_days: 1', 'ended_days: 0').replace('history_days: 365', 'history_days: "30"');
        assert.deepStrictEqual(load({}, text).retention, {ended_days: 0, history_days: 30});
        const longest = settings_text_read().replace('history_days: 365', 'history_days: 1000000000');
        assert.strictEqual(load({}, longest).retention.history_days, 1000000000);
    });

    it('rate limiting written off as a word, or as anything but 0 or a word for on, stops the start, saying what to write', function () {
        for (const value of ['off', 'false', 'no', 'n', 'OFF', ' 0', 'disabled', '2']) {
            assert.throws(() => load({AUTHWALL_RATE_LIMITING: value}), {message: `AUTHWALL_RATE_LIMITING: write 0 to turn rate limiting off, or leave it unset; got ${JSON.stringify(value)}`});
        }
    });

    it('rate limiting is off with 0 alone, and on unset or with a word for on, as before', function () {
        assert.strictEqual(load({AUTHWALL_RATE_LIMITING: '0'}).rate_limiting.enabled, false);
        assert.strictEqual(load({}).rate_limiting.enabled, true);
        for (const value of ['', '1', 'on', 'true', 'yes', 'y', ' ON ']) {
            assert.strictEqual(load({AUTHWALL_RATE_LIMITING: value}).rate_limiting.enabled, true, JSON.stringify(value));
        }
    });

});

function settings_text_read()
{
    return fs.readFileSync(SETTINGS_FILE, 'utf8');
}

function sentry_of(config)
{
    return {enabled: config.sentry.enabled, dsn: config.sentry.dsn};
}

// The configuration these variables give, the settings file holding the
// text given, or its own
function load(vars, text = null)
{
    const read = fs.readFileSync;
    fs.readFileSync = function (file, ...rest) {
        return ((file === SETTINGS_FILE) && (text !== null)) ? text : read.call(fs, file, ...rest);
    };
    try {
        return make_config({...ENV, ...vars});
    }
    finally {
        fs.readFileSync = read;
    }
}
