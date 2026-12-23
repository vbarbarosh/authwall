const db = require('../../db');
const resend_wait_rows = require('./resend_wait_rows');

// Whether the letter of the row just written is the one that goes: the row's
// id, or null. Asks made at the same moment each read the wait as over, for
// none had written its row yet, and each was mailed (AW-90). So an ask looks
// once more with its row written: the first row written for `where` holds the
// wait, and an ask that finds one before its own takes its own back, to be
// told to wait as one made a moment later is. `own` names the row. MySQL and
// PostgreSQL show a row once it is committed: two written within that same
// instant can still miss each other, and two letters go, never one an ask.
async function claim_resend_wait(table, own, where, wait_ms)
{
    const {id} = await db(table).where(own).first('id');
    if (!await resend_wait_rows(table, where, wait_ms).where('id', '<', id).first('id')) {
        return id;
    }
    await db(table).where({id}).delete();
    return null;
}

module.exports = claim_resend_wait;
