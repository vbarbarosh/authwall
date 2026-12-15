const client_limit_key = require('../client_limit_key');
const config = require('../../../config');

// The most clients a counter holds at once. Whoever holds many addresses can
// send each request from a new one, and each was held for its whole window:
// 300,000 of them took 39 MiB of one counter (AW-43). Past this many the
// client counted least recently is forgotten, its count started again, so a
// flood of addresses cannot fill the memory and refuses nobody. 10,000 take
// under 2 MiB a counter, more clients than one window of a limit sees short
// of a flood; and a flood of 10,000 addresses already guesses with each of
// them as much as the limit allows.
const CLIENTS_MAX = 10000;

// How many times each client did a thing within a window, in memory: a client
// is blocked once it did it `max` times, until the window begun by its first
// ends. Off, it counts nothing and blocks no one.
function make_client_counter(max, window_ms, enabled = config.rate_limiting.enabled)
{
    if (!enabled) {
        return {
            is_blocked: () => false,
            retry_after_seconds: () => 0,
            record: () => {},
        };
    }

    const counts = new Map();
    const timer = setInterval(tick, window_ms);
    timer.unref();

    return {is_blocked, retry_after_seconds, record};

    // Each key is a client's address: an IPv6 network is one client, a port
    // no part of it (AW-07).
    function is_blocked(ip) {
        const entry = counts.get(client_limit_key(ip));
        return Boolean(entry) && (Date.now() <= entry.reset_at) && (entry.count >= max);
    }

    function retry_after_seconds(ip) {
        const entry = counts.get(client_limit_key(ip));
        if (!entry) {
            return 0;
        }
        return Math.max(0, Math.ceil((entry.reset_at - Date.now())/1000));
    }

    // The map keeps its clients in the order they were last counted: the
    // first is the one forgotten when the map is full.
    function record(ip) {
        const key = client_limit_key(ip);
        const now = Date.now();
        const entry = counts.get(key) ?? {count: 0, reset_at: now + window_ms};
        if (now > entry.reset_at) {
            entry.count = 0;
            entry.reset_at = now + window_ms;
        }
        entry.count++;
        counts.delete(key);
        if (counts.size >= CLIENTS_MAX) {
            counts.delete(counts.keys().next().value);
        }
        counts.set(key, entry);
    }

    function tick() {
        const now = Date.now();
        for (const [key, entry] of counts) {
            if (now > entry.reset_at) {
                counts.delete(key);
            }
        }
    }
}

module.exports = make_client_counter;
