const SessionStore = require('../../../src/helpers/session/SessionStore');
const assert = require('assert');
const config = require('../../../config');

// See error_page_never_shows_the_stack.md. The suite runs with no
// NODE_ENV, as a checkout does: Express's own handler then prints stacks.
describe('Error page never shows the stack | stories', function () {

    // Saving a session fails, as on a database gone, with SQL in its error;
    // the session's touch still works. Undone when the test ends. A store
    // method, not a trigger: the suite runs on SQLite, MySQL and PostgreSQL.
    function fail_session_saves() {
        const set = SessionStore.prototype.set;
        SessionStore.prototype.set = function (uid, data, callback) {
            callback(new Error('update `sessions` set `custom` = ? where `uid` = ? - sessions are read only'));
        };
        return {[Symbol.dispose]: function () {
            SessionStore.prototype.set = set;
        }};
    }

    function assert_no_word_of_the_error(response) {
        assert.strictEqual(response.status, 500);
        assert.match(response.headers['content-type'], /^text\/plain/);
        assert.match(String(response.data), /^An error occurred( \[req_\w+\])?$/);
    }

    it('the sign-in page throws: a plain 500, the stack in the log only', async function () {
        config.public_url = 'not a url';

        const response = await this.client.get_json_no_redirects('/auth/sign-in').catch(e => e.response);

        assert_no_word_of_the_error(response);
        assert.ok(this.written_logs.some(v => v.includes('[error_handler]') && v.includes('create_app.js')));
    });

    it('the answer to an error fails too: a plain 500 with the uid, no SQL', async function () {
        const {csrf_token} = await this.http_get_json('/auth/status');
        using _ = fail_session_saves();

        const response = await this.client.post_json_no_redirects('/auth/sign-in', {username: 'ann', password: 'wrong-pass', _csrf: csrf_token}).catch(e => e.response);

        assert_no_word_of_the_error(response);
        assert.match(String(response.data), /\[req_\w+\]$/);
        assert.ok(this.written_logs.some(v => v.includes('[error_handler_failed]') && v.includes('sessions are read only')));
    });

});
