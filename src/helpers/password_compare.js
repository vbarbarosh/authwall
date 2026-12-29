const bcrypt = require('bcrypt');
const config = require('../../config');
const random_base62 = require('./random/random_base62');

// A hash of a random value, made at the cost set now: no password is its,
// and comparing one with it takes the time an account's hash takes.
let stand_in_hash = null;

// The cost a bcrypt hash was made at, as it writes it: $2b$12$….
const BCRYPT_COST = /^\$2[aby]?\$(\d\d)\$/;

// Whether the password is the one the hash was made of, answered in the time
// of a compare at the cost set now (AUTHWALL_BCRYPT_ROUNDS), whatever the
// account: one with no password (password_hash null), or none at all, is
// compared with the stand-in. A hash made at a lower cost, before the
// setting was raised, is compared beside the stand-in, at the same moment,
// and the answer waits for both: alone, it answered a wrong password many
// times faster than a name with no account, and told the two apart (AW-177).
async function password_compare(password, password_hash)
{
    if (!stand_in_hash || (bcrypt.getRounds(stand_in_hash) !== config.bcrypt_rounds)) {
        stand_in_hash = await bcrypt.hash(random_base62(), config.bcrypt_rounds);
    }
    if (!password_hash) {
        await bcrypt.compare(password, stand_in_hash);
        return false;
    }
    const match = BCRYPT_COST.exec(password_hash);
    const cost = match ? Number(match[1]) : config.bcrypt_rounds;
    if (cost >= config.bcrypt_rounds) {
        return bcrypt.compare(password, password_hash);
    }
    const [out] = await Promise.all([bcrypt.compare(password, password_hash), bcrypt.compare(password, stand_in_hash)]);
    return out;
}

module.exports = password_compare;
