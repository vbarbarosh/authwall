const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See token_status_tells_who_not_where.md.
describe('Token status tells who, not where | stories', function () {

    beforeEach(function () {
        config.personal_access_tokens.enabled = true;
    });

    // Ann signs in on her laptop and on her phone; on the laptop she makes
    // the token `ci` for her build script, then `deploy`. Returns the first.
    async function ann_signs_in_twice_and_makes_two_tokens(ctx) {
        await ctx.sign_in({username: 'ann', password: 'pass1234'});
        const laptop = ctx.client.cookies;
        ctx.client.cookies = new Map();
        await ctx.http_post_json('/auth/sign-in', {username: 'ann', password: 'pass1234'});
        ctx.client.cookies = laptop;
        await ctx.mark_confirmed({reason: 'pat_create'});
        const {token} = await ctx.http_post_json('/auth/personal-access-tokens', {label: 'ci'});
        await ctx.mark_confirmed({reason: 'pat_create'});
        await ctx.http_post_json('/auth/personal-access-tokens', {label: 'deploy'});
        return token;
    }

    it('the build script\'s token is told it is Ann, and neither her browsers nor her tokens', async function () {
        const token = await ann_signs_in_twice_and_makes_two_tokens(this);
        const {user_uid} = await this.http_get_json('/auth/status');

        const {data: status} = await axios.get('/auth/status', {baseURL: config.public_url, headers: {Authorization: `Bearer ${token}`}});

        assert.strictEqual(status.authenticated, true);
        assert.strictEqual(status.user_uid, user_uid);
        assert.deepStrictEqual(status.providers.map(v => v.value), ['ann']);
        assert.deepStrictEqual(status.sessions, []);
        assert.strictEqual(status.sessions_unlisted_count, 0);
        assert.deepStrictEqual(status.personal_access_tokens, []);
        assert.strictEqual(status.current_session_uid, null);
        assert.strictEqual(status.csrf_token, null);
    });

    it('Ann\'s laptop still lists both browsers and both tokens', async function () {
        await ann_signs_in_twice_and_makes_two_tokens(this);

        const status = await this.http_get_json('/auth/status');

        assert.strictEqual(status.sessions.length, 2);
        assert.ok(status.sessions.some(v => v.uid === status.current_session_uid));
        assert.deepStrictEqual(status.personal_access_tokens.map(v => v.label), ['deploy', 'ci']);
    });

});
