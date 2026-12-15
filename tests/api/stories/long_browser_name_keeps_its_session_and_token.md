# Long browser name keeps its session and token

Ann's laptop runs a browser whose extensions each add a word to its
User-Agent: it is 3500 characters long. She opens the sign-in page and
signs in. Her backup tool, which names itself as long, uses her personal
access token, behind a proxy that forwards a 110-character address.

## Expected

On every engine Ann gets a session and is signed in, and the tool's
request reaches the app. The session keeps the first 512 characters of the
browser's name; the token's last use keeps the first 45 of the address and
512 of the name, as their columns hold.

## Why

The session and the token's last use kept the client's own words at any
length. On MySQL and PostgreSQL a longer one failed the write: the first
page answered "An error occurred", so that browser could never sign in,
and the token failed once every five minutes, when its last use is
written. An auth event and a session's address were already cut to their
columns; a session's browser and a token's last use now are too.
