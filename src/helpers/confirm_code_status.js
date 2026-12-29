const clamp = require('@vbarbarosh/node-helpers/src/clamp');
const confirm_code_find = require('./confirm_code_find');
const const_confirm_code = require('./const/const_confirm_code');
const db = require('../../db');
const is_code_mailed_for_action = require('./is_code_mailed_for_action');

const SECOND = 1000;
const MINUTE = 60*SECOND;

// What the confirm page is told of a mailed code: how long the one sent for
// the action that waits still works in this browser, 0 with none to type,
// and how long till another one can be sent, 0 for now. In seconds, not as
// times: on a computer whose clock is wrong a code that works would read as
// past its time.
async function confirm_code_status(session)
{
    const now = new Date();
    const record = is_code_mailed_for_action(session) ? await confirm_code_find(session, now) : undefined;
    const newest = await db('confirm_codes').where({user_id: session.user_id}).orderBy('id', 'desc').first();
    const expires_ms = record ? (new Date(record.expires_at).getTime() - now.getTime()) : 0;
    const resend_ms = newest ? (new Date(newest.created_at).getTime() + const_confirm_code.resend_wait_ms - now.getTime()) : 0;
    return {
        expires_in_seconds: seconds_from_ms(expires_ms, const_confirm_code.minutes*MINUTE),
        resend_in_seconds: seconds_from_ms(resend_ms, const_confirm_code.resend_wait_ms),
    };
}

// Never more than the whole time: MySQL keeps a time to the second, rounded,
// so a row just written can be ahead of the clock.
function seconds_from_ms(ms, max_ms)
{
    return Math.ceil(clamp(0, max_ms, ms)/SECOND);
}

module.exports = confirm_code_status;
