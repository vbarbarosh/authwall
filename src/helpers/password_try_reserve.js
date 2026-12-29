const TooManyRequests = require('./errors/classes/TooManyRequests');
const als = require('./als');
const browser_mark_find = require('./browser_mark_find');
const const_password_try = require('./const/const_password_try');
const db = require('../../db');
const log_value_from_string = require('./log_value_from_string');
const password_try_release = require('./password_try_release');
const random_int = require('@vbarbarosh/node-helpers/src/random_int');
const random_uid_password_try = require('./random/random_uid_password_try');
const timers = require('timers/promises');

const WAIT_MS = 10*1000;
const STUCK_MS = 60*1000;
const POLL_MIN_MS = 20;
const POLL_MAX_MS = 60;

// Whether a password may be compared at sign-in for the name typed: ten
// tries an hour, from whatever addresses they come (AW-07). The name is
// counted as typed, normalized, whether an account holds it or not, so the
// answer and its time tell nobody which names have an account; each name of
// an account counts its own ten. A name an account holds in a Unicode
// spelling of its own (name_normalized_find) counts with the composed one:
// ten wrong passwords would tell that an account holds it so. Counted in the
// database, across processes and restarts, whatever AUTHWALL_RATE_LIMITING
// says. ident is the row of user_identities the name found, if any.
//
// The try is written before the password is compared, and counted with it,
// so a burst is counted whole: no more than ten are ever compared at a time,
// and no more than ten wrong ones an hour. A try that finds ten in the hour
// gives its row back and waits while some of them are still being compared,
// up to WAIT_MS: a right password gives its try back (password_try_release),
// and the next waiting try goes on in its place. Once ten have failed
// (password_try_fail), it is refused uncompared, the right password too, in
// the words of the limit per address, until the first of them is an hour
// old. A try in flight longer than STUCK_MS counts as failed: its request
// died. A browser that signed in to the account before neither waits nor is
// refused, and its tries count with the others (browser_mark_find). Returns
// the try. The tries over an hour old go with the hourly pass of
// records_prune.
async function password_try_reserve(req, name, ident)
{
    let mark;

    const wait_until = Date.now() + WAIT_MS;
    while (true) {
        const uid = random_uid_password_try();
        await db('password_tries').insert({uid, identity_type: name.type, identity_value_normalized: name.value_normalized, created_at: new Date()});
        if (await name_tries_count(name) <= const_password_try.tries_max) {
            return uid;
        }
        if (mark === undefined) {
            mark = await browser_mark_find(req, ident ?? name);
        }
        if (mark) {
            als.logger.write(`[password_try_spared] user_uid=${mark.user_uid} mark_uid=${mark.mark_uid} ip=${log_value_from_string(String(req.ip))}`);
            return uid;
        }
        // Refused uncompared, or waiting: not a wrong password.
        await password_try_release(uid);
        if ((await name_tries_count_failed(name) >= const_password_try.tries_max) || (Date.now() >= wait_until)) {
            break;
        }
        await timers.setTimeout(random_int(POLL_MIN_MS, POLL_MAX_MS));
    }

    const account = await db('users').where({id: ident ? ident.user_id : 0}).first('uid');
    als.logger.write(`[password_try_refused] user_uid=${account ? account.uid : null} ip=${log_value_from_string(String(req.ip))}`);
    throw new TooManyRequests();
}

// The name's tries within the hour: in flight, failed, or spared.
async function name_tries_count(name)
{
    const [{tries}] = await db('password_tries')
        .where({identity_type: name.type, identity_value_normalized: name.value_normalized})
        .where('created_at', '>', new Date(Date.now() - const_password_try.window_ms))
        .count('* AS tries');
    return Number(tries);
}

// The name's tries within the hour known to have failed: no right password
// will give them back.
async function name_tries_count_failed(name)
{
    const now = Date.now();
    const [{tries}] = await db('password_tries')
        .where({identity_type: name.type, identity_value_normalized: name.value_normalized})
        .where('created_at', '>', new Date(now - const_password_try.window_ms))
        .where(function () {
            this.whereNotNull('failed_at').orWhere('created_at', '<=', new Date(now - STUCK_MS));
        })
        .count('* AS tries');
    return Number(tries);
}

module.exports = password_try_reserve;
