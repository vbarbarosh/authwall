const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See limited_client_behind_nginx_gets_authwalls_429.md. nginx cannot run in
// this suite: each answer of /auth/sidecar goes through every auth_request
// location of the configs as nginx decides it, to the answer the client gets.
describe('Limited client behind nginx gets Authwall\'s 429 | stories', function () {

    for (const file of ['docs/examples/authwall-sidecar-nginx/nginx.conf', 'docs/recipes.md']) {
        it(`${file}: the limit's 429 keeps its Retry-After, 400 and 431 pass, a failure stays 500`, function () {
            const locations = nginx_auth_locations_from_text(fs.readFileSync(path.join(ROOT, file), 'utf8'));
            assert.ok(locations.length, 'no auth_request location');
            for (const location of locations) {
                assert.deepStrictEqual(client_answer_from_check(location, {status: 429, headers: {'retry-after': '900'}}), {status: 429, target: '', retry_after: '900'});
                for (const [status, target] of [[401, '/auth/sign-in?return=%2Fx'], [403, '/auth/email-verify?return=%2Fx']]) {
                    assert.deepStrictEqual(client_answer_from_check(location, {status, headers: {'x-auth-redirect': target}}), {status: 302, target, retry_after: undefined});
                }
                for (const status of [400, 431, 302, 500, 502, 504]) {
                    const expected = [400, 431].includes(status) ? status : 500;
                    assert.strictEqual(client_answer_from_check(location, {status, headers: {}}).status, expected, `check answered ${status}`);
                }
            }
        });
    }

});

// Every location of an nginx config that asks Authwall (auth_request): the
// variables its auth_request_set lines take from the check's answer, and the
// body of the named location each error_page sends a status to.
function nginx_auth_locations_from_text(text)
{
    const out = [];
    const locations = Array.from(text.matchAll(/location (?:= )?(\S+) \{((?:[^{}]|\{[^{}]*\})*)\}/g));
    for (const [, , body] of locations) {
        if (!/^\s*auth_request \//m.test(body)) {
            continue;
        }
        const source_by_variable = Object.fromEntries(Array.from(body.matchAll(/auth_request_set \$(\w+) \$(\w+);/g)).map(v => [v[1], v[2]]));
        const page_by_status = {};
        for (const [, statuses, name] of body.matchAll(/error_page ([\d ]+) = (@\w+);/g)) {
            for (const status of statuses.trim().split(/ +/)) {
                page_by_status[status] = locations.find(v => v[1] === name)?.[2];
            }
        }
        out.push({source_by_variable, page_by_status});
    }
    return out;
}

// What nginx answers the client when the check did not answer 2xx:
// auth_request hands 401 and 403 to their error_page, and turns anything
// else into its own 500, which goes to an error_page 500 when there is one.
function client_answer_from_check(location, answer)
{
    const status = [401, 403].includes(answer.status) ? answer.status : 500;
    const page = location.page_by_status[status];
    if (!page) {
        return {status, target: '', retry_after: undefined};
    }
    const value_by_variable = {};
    for (const [variable, source] of Object.entries(location.source_by_variable)) {
        value_by_variable[variable] = (source === 'upstream_status') ? String(answer.status) : answer.headers[source.replace('upstream_http_', '').replaceAll('_', '-')];
    }
    return location_answer_from_body(page, value_by_variable);
}

// The answer of a named location: the return of its first `if ($v = value)`
// that holds, else its own. Only a Retry-After added `always` counts: nginx
// adds a header without it to a 2xx or 3xx answer alone.
function location_answer_from_body(body, value_by_variable)
{
    let block = body.replace(/if \([^)]*\) \{[^}]*\}/g, '');
    for (const [, variable, value, inner] of body.matchAll(/if \(\$(\w+) = (\S+)\) \{([^}]*)\}/g)) {
        if (value_by_variable[variable] === value) {
            block = inner;
            break;
        }
    }
    const [, status, target = ''] = /return (\d+)(?: (\S+))?;/.exec(block);
    const retry_after = /add_header Retry-After \$(\w+) always;/.exec(block);
    const variable = /^\$(\w+)$/.exec(target);
    return {status: Number(status), target: variable ? (value_by_variable[variable[1]] ?? '') : target, retry_after: retry_after ? value_by_variable[retry_after[1]] : undefined};
}
