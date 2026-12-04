# Sign-in goes on past the last session id

Ann has run Authwall on PostgreSQL or MySQL for years. Each browser that
comes writes a sessions row, and a flood of new browsers writes one each;
the rows are pruned, their ids never come back. Paula signs up today.

## Expected

Paula signs up and stays signed in, however many sessions rows were ever
written.

## Why

`sessions.id` was knex's `increments()`: an integer on PostgreSQL, its last
value 2,147,483,647, and an unsigned one on MySQL, 4,294,967,295. Once the
ids were spent, no sign-in could write its session: nobody could sign in
or sign up again, with a bare 500, while `/auth/health` answered 200 and
those signed in before went on. MySQL handed out its last id again, which
failed while a row held it. The id is a `bigint` now; SQLite's ids are
64-bit already.
