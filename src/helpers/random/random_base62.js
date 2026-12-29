const crypto = require('crypto');

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BASE = ALPHABET.length;
const MAX = Math.floor(256/BASE)*BASE;

function random_base62(len = 24)
{
    let out = '';
    while (out.length < len) {
        for (const byte of crypto.randomBytes(len - out.length)) {
            if (byte < MAX) {
                out += ALPHABET[byte % BASE];
                if (out.length === len) {
                    return out;
                }
            }
        }
    }
    return out;
}

module.exports = random_base62;
