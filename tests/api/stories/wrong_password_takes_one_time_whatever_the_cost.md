# A wrong password takes one time, whatever the cost of the hash

Ann signed up last year, when the operator ran Authwall with
`AUTHWALL_BCRYPT_ROUNDS=8`. Since then the operator raised it to 12, as
the hardening checklist asks, and Bob signed up after that. Ann has not
signed in since. Mallory types a wrong password for Ann, for Bob and for
a name nobody has, and times each answer.

## Expected

The three answers read the same, "Invalid username or password", and
take the same time: the time of one compare at today's cost. Ann's right
password still signs her in.

## Why

A name with no account is compared against a stand-in hash made at
today's cost, so it takes as long as Bob's. Ann's hash keeps the cost it
was made at, so her wrong password was answered sixteen times faster,
and Mallory read from the time alone which names have an account from
before the change, one request a name. Such a hash is now compared beside
the stand-in, at the same moment: the answer waits for the longer of the
two, which is today's cost.
