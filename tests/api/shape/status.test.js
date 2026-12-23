const assert_shape = require('../../../src/helpers/assert/assert_shape');
const config = require('../../../config');
const pkg = require('../../../package.json');

describe('shape • status', function () {

    beforeEach(function () {
        config.flows.google.enabled = true;
        config.flows.github.enabled = true;
        config.flows.microsoft.enabled = true;
        config.flows.facebook.enabled = true;
        config.flows.twitter.enabled = true;
        config.flows.discord.enabled = true;
        config.personal_access_tokens.enabled = true;
    });

    it('anonymous', async function () {
        const actual = await this.http_get_json('/auth/status');
        const expected = {
            error: null,
            ask_not_mine: null,
            authenticated: false,
            csrf_token: String, // '3X2rJ8H6ZsSyDc0vxCrpYDKe',
            flows: {
                password: {
                    allow_username: true,
                    allow_email: true,
                    allow_username_sign_up: true,
                    min_password_length: 8,
                },
                magic_link: {
                    mode: 'link_and_code',
                },
                confirm_email: {
                    mode: 'link_and_code',
                    code_length: 6,
                },
                google: {},
                github: {},
                microsoft: {},
                facebook: {},
                twitter: {},
                discord: {},
            },
            actions: {
                can_sign_up: true,
                can_change_email: true,
                can_manage_personal_access_tokens: false,
            },
            version: pkg.version,
        };
        assert_shape(actual, expected);
    });

    it('authenticated', async function () {
        await this.sign_in({username: 'mocha', email: 'mocha@authwall.test', password: 'pass123'});
        const actual = await this.http_get_json('/auth/status');
        const expected = {
            error: null,
            ask_not_mine: null,
            authenticated: true,
            flows: {
                password: {
                    allow_username: true,
                    allow_email: true,
                    allow_username_sign_up: true,
                    min_password_length: 8,
                },
                magic_link: {
                    mode: 'link_and_code',
                },
                confirm_email: {
                    mode: 'link_and_code',
                    code_length: 6,
                },
                google: {},
                github: {},
                microsoft: {},
                facebook: {},
                twitter: {},
                discord: {},
            },
            actions: {
                can_sign_up: true,
                can_change_email: true,
                can_change_password: true,
                can_manage_personal_access_tokens: true,
            },
            user_uid: String, // 'awuser_yhyxthy3ykkz048q5s4j5sdb',
            user_slug: String, // 'swbwnpmv7h516n8u',
            csrf_token: String, // '3X2rJ8H6ZsSyDc0vxCrpYDKe',
            display_name: null,
            has_password: true,
            avatar_url: null,
            providers: [
                {
                    uid: String, // 'awident_kc77julc7v2u631t2mg2hjbt',
                    type: String, // 'username',
                    value: String, // 'mocha',
                    value_normalized: String, // 'mocha',
                    provider_email: null,
                    created_at: String, // '2026-04-17T23:37:00.732Z',
                    updated_at: String, // '2026-04-17T23:37:00.732Z',
                    verified_at: String, // '2026-04-17T23:37:00.732Z'
                    primary_at: null,
                },
                {
                    uid: String, // 'awident_ciqvly2ik3js277xpb3y6gf0',
                    type: String, // 'email',
                    value: String, // 'mocha@authwall.test',
                    value_normalized: String, // 'mocha@authwall.test',
                    provider_email: null,
                    created_at: String, // '2026-04-17T23:37:00.732Z',
                    updated_at: String, // '2026-04-17T23:37:00.732Z',
                    verified_at: String, // '2026-04-17T23:37:00.732Z'
                    primary_at: String, // '2026-04-17T23:37:00.732Z'
                }
            ],
            current_session_uid: String, // 'awsess_nb8t0n2uu8glaxrfnhcj1jed',
            sessions: [
                {
                    uid: String, // 'awsess_nb8t0n2uu8glaxrfnhcj1jed',
                    ip: String, // '127.0.0.1',
                    ua: String, // 'axios/1.14.0',
                    created_at: String, // '2026-04-17T23:37:01.149Z',
                    expires_at: String, // '2026-05-17T23:37:01.160Z',
                    last_seen_at: String, // '2026-04-17T23:37:01.160Z'
                }
            ],
            sessions_unlisted_count: Number, // 0
            confirmation: null,
            confirmed: false,
            confirmed_with: [],
            confirm_code: {
                expires_in_seconds: Number, // 0
                resend_in_seconds: Number, // 0
            },
            personal_access_tokens: [],
            version: pkg.version,
        };
        assert_shape(actual, expected);
    });

});
