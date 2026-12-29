function log_summary_from_requests(requests, options = {})
{
    const rows_by_key = {};
    const group_matchers = (options.groups || []).map(v => ({pattern: v, regexp: regexp_from_glob(v)}));

    for (const request of requests) {
        const group_matcher = group_matchers.find(v => v.regexp.test(request.request));
        const row = group_matcher
            ? {ip: '*', ua: '*', status: '*', request: group_matcher.pattern}
            : request;
        const key = [row.ip, row.ua, row.status, row.request].join('\0');
        rows_by_key[key] ??= {
            ip: row.ip,
            ua: row.ua,
            status: row.status,
            request: row.request,
            counter: 0,
        };
        rows_by_key[key].counter++;
    }

    return {
        total: requests.length,
        rows: Object.values(rows_by_key).sort(fcmp_rows),
    };
}

function fcmp_rows(a, b)
{
    return (b.counter - a.counter)
        || a.ip.localeCompare(b.ip)
        || a.ua.localeCompare(b.ua)
        || a.status.localeCompare(b.status)
        || a.request.localeCompare(b.request);
}

function regexp_from_glob(glob)
{
    const parts = glob.split('').map(function (char) {
        if (char === '*') {
            return '.*';
        }
        if (char === '?') {
            return '.';
        }
        return char.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
    });
    return new RegExp(`^${parts.join('')}$`);
}

module.exports = log_summary_from_requests;
