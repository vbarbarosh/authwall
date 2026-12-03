# Password reset ends changes in flight

Ann's password leaked. She resets it by mail to shut Mallory out. At that
moment Mallory, signed in with the leaked password in twenty browsers,
changes it from each of them, on the change-password page and on the
profile form. Each change is still comparing the old password and hashing
the new one, about half a second at the shipped cost, when the reset
commits.

Another day Ann changes her password on her laptop and on her phone at the
same moment, each proven with the password she has.

## Expected

Ann signs in with the password she reset to, and every browser of Mallory's
is signed out. A change that proved a password no longer there writes
nothing, and its browser is signed out with "The password changed
meanwhile: sign in again". Of Ann's two changes one goes through, and the
other device reads that sentence.

## Why

A change wrote its password over whatever was there when it committed. One
that proved the leaked password just before the reset wrote just after it:
the reset was undone, the password was Mallory's, and the browser that made
the change stayed signed in. Of two changes the one written second won, and
the first device read "Password updated." for a password no longer there.
A change now writes only over the password it proved; a refused one starts
its session over, so the sentence is not lost with the session the other
change ended.
