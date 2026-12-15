const BadRequest = require('../errors/classes/BadRequest');
const const_bcrypt = require('../const/const_bcrypt');

// Throws unless a new password fits in what bcrypt reads, so that all of it
// counts (AW-114): an 80-letter password was kept as its first 72 letters,
// and any password that began with them signed in. A letter outside plain
// English takes two to four bytes; the sentence says so in a person's
// words. Sign-in takes any length: a password set before stays valid.
function assert_password_fits_bcrypt(password)
{
    if (Buffer.byteLength(password) > const_bcrypt.max_password_bytes) {
        throw new BadRequest('Password must be at most 72 characters, fewer with accented letters, other alphabets or emoji');
    }
}

module.exports = assert_password_fits_bcrypt;
