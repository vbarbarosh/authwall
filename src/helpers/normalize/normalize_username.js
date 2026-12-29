// A username is rendered in the SPA and in e-mail bodies and is compared
// case-sensitively after trimming. Markup characters, quotes, control
// characters and "@" (which sign-in reads as an e-mail address) are refused.
const FORBIDDEN = /[<>"'&@]/;
const MAX_LENGTH = 64;

// The size of user_identities.value, which keeps the name as typed, the
// spaces around it too.
const MAX_LENGTH_TYPED = 255;

// "José" is one name, its é typed in one character or as an e and its
// accent: the name is the composed one (Unicode's NFC), whichever is typed.
// The refused characters are looked for in both, for composing hides one:
// "<" and the stroke U+0338 become the one character "≮". Its length is the
// shorter of the two: a few letters, the Bengali "য়" is one, are two
// characters composed.
function normalize_username(username)
{
    const typed = String(username || '');
    const trimmed = typed.trim();
    const s = trimmed.normalize('NFC');
    const length = Math.min(trimmed.length, s.length);
    if (!s || (length > MAX_LENGTH) || (typed.length > MAX_LENGTH_TYPED) || FORBIDDEN.test(typed) || FORBIDDEN.test(s) || has_control_chars(s)) {
        return null;
    }
    return s;
}

function has_control_chars(s)
{
    for (let i = 0; i < s.length; ++i) {
        const c = s.charCodeAt(i);
        if ((c < 32) || (c === 127)) {
            return true;
        }
    }
    return false;
}

module.exports = normalize_username;
