const crypto = require('crypto');

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const BASE = ALPHABET.length;
const MAX = Math.floor(256/BASE)*BASE;

function random_slug(len = 16)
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

module.exports = random_slug;
