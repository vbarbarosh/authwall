// What bcrypt reads of a password: its first 72 bytes, and the rest is
// dropped without a word.
const const_bcrypt = {
    max_password_bytes: 72,
};

module.exports = const_bcrypt;
