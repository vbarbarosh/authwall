const DOTLESS_DOMAINS = new Set(['gmail.com', 'googlemail.com']);

// One local part, one "@", one domain, nothing that could be read as a second
// recipient, a header, or markup. Stricter than RFC 5322 on purpose: the value
// is stored, rendered, and handed to three mail providers with different
// parsers, and none of those should ever see a comma, a bracket, or a quote.
const SHAPE = /^[^\s@,;:<>"'()[\]\\\/]{1,64}@[^\s@,;:<>"'()[\]\\\/]{1,255}$/;

// The characters SHAPE refuses that composing hides in another one: "<" and
// the stroke U+0338 become "≮".
const HIDDEN_BY_COMPOSING = /[<>]/;

// The size of user_identities.value, which keeps the address as typed, the
// spaces around it too.
const MAX_LENGTH_TYPED = 255;

// "zoë@corp.test" is one address, its ë typed in one character or as an e
// and its mark: the address is the composed one (Unicode's NFC), as mail
// itself asks for (RFC 6532), whichever is typed.
function normalize_email(email)
{
    const typed = String(email || '');
    const s = typed.trim().toLowerCase().normalize('NFC');
    if (!s || (s.length > 254) || (typed.length > MAX_LENGTH_TYPED) || HIDDEN_BY_COMPOSING.test(typed) || !SHAPE.test(s) || has_control_chars(s)) {
        return null;
    }
    const at = s.lastIndexOf('@');
    const local = s.slice(0, at);
    const domain = s.slice(at + 1);
    if (DOTLESS_DOMAINS.has(domain)) {
        // Google delivers to one mailbox regardless of dots or a "+tag" suffix,
        // so both must be dropped for the address to canonicalize to that
        // mailbox — otherwise "bad+x@gmail.com" slips a denylist that names
        // "bad@gmail.com", and an allowlist rejects the owner's own "+tag".
        const base = local.split('+')[0].replace(/\./g, '');
        if (!base) {
            return null;
        }
        return `${base}@${domain}`;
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

module.exports = normalize_email;
