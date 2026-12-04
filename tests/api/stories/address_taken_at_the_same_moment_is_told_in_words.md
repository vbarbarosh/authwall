# Address taken at the same moment is told in words

Ann adds her address on her profile, on her laptop and on her phone at the
same moment. Another day Ann and Bob add the same address at once, or each
confirms a change of address to the same one. Ann opens her change link in
two browsers at once.

## Expected

The address goes to one, and the other browser is told why, as when it
comes second: Ann's other browser reads "Email already connected";
whichever of Ann and Bob comes second reads "Email already registered", or
"An account already uses this address"; Ann's second browser reads
"Invalid or expired email change link".

## Why

Each looked for the address, found it free, and wrote it. The unique index
on `user_identities` stopped the second write, and that browser read "An
error occurred". The one stopped now asks again and answers from what the
other wrote; a change refused keeps its link unspent. MySQL 5.7 stops one
of two changes to one address with a deadlock instead: that change runs
once more, waits for the other, and is stopped by the index.
