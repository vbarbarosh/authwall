const fs = require('fs');
const path = require('path');

function log_summary_requests_load(options)
{
    const text = fs.readFileSync(options.file, {encoding: 'utf8'});
    return requests_from_log(text, options, path.dirname(options.file));
}

// The requests that ended in this text, a day's file. One begun before
// midnight has its first line in the file of the day it began, in `logs_dir`.
function requests_from_log(text, options = {}, logs_dir = null)
{
    const requests = {};
    const responses = {};
    const out = [];

    for (const line of text.split(/\r?\n/)) {
        if (!line) {
            continue;
        }

        const parsed = log_line_parse(line);
        if (!parsed) {
            continue;
        }

        if (parsed.tags.includes('req_begin')) {
            requests[parsed.uid] = req_begin_parse(parsed.message, options);
            request_flush(parsed.uid);
            continue;
        }

        if (parsed.tags.includes('res_close')) {
            responses[parsed.uid] = {...res_close_parse(parsed.message), at: parsed.at, tags: parsed.tags};
            request_flush(parsed.uid);
        }
    }

    for (const day of new Set(Object.values(responses).map(v => day_begun_from_response(v)))) {
        for (const line of day_log_read(logs_dir, day).split(/\r?\n/)) {
            const parsed = log_line_parse(line);
            if (parsed && responses[parsed.uid] && parsed.tags.includes('req_begin')) {
                requests[parsed.uid] = req_begin_parse(parsed.message, options);
                request_flush(parsed.uid);
            }
        }
    }

    return out;

    function request_flush(uid) {
        const request = requests[uid];
        const response = responses[uid];
        if (!request || !response) {
            return;
        }
        out.push({
            ip: request.ip,
            ua: request.ua,
            status: response.status,
            method: request.method,
            path: request.path,
            request: `${request.method} ${request.path}`,
        });
        delete requests[uid];
        delete responses[uid];
    }
}

function log_line_parse(line)
{
    let i = 0;

    const tags = [];

    while (line[i] === '[') {
        const j = line.indexOf(']', i);
        if (j === -1) {
            break;
        }
        tags.push(line.slice(i + 1, j));
        i = j + 1;
    }

    if (tags.length < 2) {
        return null;
    }

    return {
        at: tags[0],
        uid: tags[1],
        tags,
        message: line.slice(i).trimStart(),
    };
}

function req_begin_parse(message, options)
{
    const method_match = message.match(/^([A-Z]+)\s+/);
    if (!method_match) {
        throw new Error(`Invalid req_begin line: ${message}`);
    }

    let i = method_match[0].length;
    const url_value = json_string_consume(message, i, 'request URL');
    i = url_value.next;
    const fingerprint_value = json_string_consume(message, i, 'request fingerprint');
    i = fingerprint_value.next;
    const headers = headers_from_json(message.slice(i).trimStart());

    return {
        method: method_match[1],
        path: format_request_path(url_value.value, options),
        ip: client_ip_from_fingerprint(fingerprint_value.value),
        ua: format_user_agent(ua_from_fingerprint(fingerprint_value.value) || headers['user-agent']),
    };
}

function res_close_parse(message)
{
    const match = message.match(/^(\d{3})\b/);
    if (!match) {
        throw new Error(`Invalid res_close line: ${message}`);
    }
    return {status: match[1]};
}

// The text of a day's file, none where there is no such file.
function day_log_read(logs_dir, day)
{
    const file = logs_dir && path.join(logs_dir, `app-${day}.log`);
    return (file && fs.existsSync(file)) ? fs.readFileSync(file, {encoding: 'utf8'}) : '';
}

// The day a request began that is not in its last line's file: that line says
// how long ago, "[+2.0310s]", and the day before at the latest. Null for a
// line with no time.
function day_begun_from_response({at, tags})
{
    const ended_at = Date.parse(at);
    if (Number.isNaN(ended_at)) {
        return null;
    }
    const elapsed_tag = tags.find(v => /^\+[\d.]+s$/.test(v)) ?? '+0s';
    const midnight = Date.parse(at.slice(0, 10));
    return new Date(Math.min(ended_at - parseFloat(elapsed_tag)*1000, midnight - 1)).toISOString().slice(0, 10);
}

function json_string_consume(s, start, label)
{
    let i = start;
    while (s[i] === ' ') {
        i++;
    }
    if (s[i] !== '"') {
        throw new Error(`Invalid ${label}: ${s}`);
    }

    let escaped = false;
    for (let j = i + 1; j < s.length; ++j) {
        if (escaped) {
            escaped = false;
            continue;
        }
        if (s[j] === '\\') {
            escaped = true;
            continue;
        }
        if (s[j] === '"') {
            return {
                value: JSON.parse(s.slice(i, j + 1)),
                next: j + 1,
            };
        }
    }

    throw new Error(`Unterminated ${label}: ${s}`);
}

function ip_from_fingerprint(fingerprint)
{
    const match = fingerprint.match(/\[ip=([^\]]*)]/);
    return (match && match[1]) ? match[1] : 'n/a';
}

// The address Authwall took as the client, as the request's line names it
// first; a client's X-Forwarded-For or X-Real-IP is its own word, and filed
// a request under any address it wrote. A line written before the client
// was named has the address the request came from.
function client_ip_from_fingerprint(fingerprint)
{
    const match = fingerprint.match(/^\[client=([^\]]*)]/);
    if (match && match[1] && (match[1] !== 'n/a')) {
        return match[1];
    }
    return ip_from_fingerprint(fingerprint);
}

function ua_from_fingerprint(fingerprint)
{
    const match = fingerprint.match(/\[ua=([^\]]*)]/);
    if (!match || !match[1] || (match[1] === 'n/a')) {
        return null;
    }
    return match[1];
}

function headers_from_json(s)
{
    if (!s) {
        return {};
    }
    try {
        return JSON.parse(s);
    }
    catch {
        return {};
    }
}

function format_user_agent(ua)
{
    if (!ua || (ua === 'n/a')) {
        return '-';
    }

    const browser = format_user_agent_browser(ua);
    const os = format_user_agent_os(ua);
    return [browser, os].filter(Boolean).join(' / ') || ua;
}

function format_user_agent_browser(ua)
{
    let match = ua.match(/\bEdg\/([0-9.]+)/);
    if (match) {
        return `Edge ${format_major_version(match[1])}`;
    }

    match = ua.match(/\bOPR\/([0-9.]+)/);
    if (match) {
        return `Opera ${format_major_version(match[1])}`;
    }

    match = ua.match(/\bChrome\/([0-9.]+)/);
    if (match) {
        return `Chrome ${format_major_version(match[1])}`;
    }

    match = ua.match(/\bFirefox\/([0-9.]+)/);
    if (match) {
        return `Firefox ${format_major_version(match[1])}`;
    }

    match = ua.match(/\bVersion\/([0-9.]+).*?\bSafari\//);
    if (match) {
        return `Safari ${format_major_minor_version(match[1])}`;
    }

    match = ua.match(/\bSafari\/([0-9.]+)/);
    if (match) {
        return `Safari ${format_major_version(match[1])}`;
    }

    return null;
}

function format_user_agent_os(ua)
{
    let match = ua.match(/\bWindows NT ([0-9.]+)/);
    if (match) {
        return 'Windows';
    }

    match = ua.match(/\bMac OS X ([0-9_]+)/);
    if (match) {
        return `macOS ${match[1].replace(/_/g, '.')}`;
    }

    match = ua.match(/\bAndroid ([0-9.]+)/);
    if (match) {
        return `Android ${format_major_version(match[1])}`;
    }

    match = ua.match(/\bOS ([0-9_]+).* like Mac OS X/);
    if (match) {
        return `iOS ${match[1].replace(/_/g, '.')}`;
    }

    if (ua.includes('Linux')) {
        return 'Linux';
    }

    return null;
}

function format_major_version(version)
{
    return version.split('.')[0];
}

function format_major_minor_version(version)
{
    return version.split('.').slice(0, 2).join('.');
}

function format_request_path(url, options)
{
    if (options.include_query) {
        return url || '/';
    }
    try {
        return new URL(url, 'http://authwall.local').pathname || '/';
    }
    catch {
        return String(url || '/').split('?')[0] || '/';
    }
}

module.exports = log_summary_requests_load;
