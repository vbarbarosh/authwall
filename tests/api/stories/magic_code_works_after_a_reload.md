# Magic code works after a reload

Bea asks for a sign-in code on her phone.
While she fetches it from the mail app, the phone reloads the code page;
or she opens the code page in another tab.
Her laptop, which asked for nothing, is open at the same page.

## Expected

The phone, reloaded or in another tab, signs in with the code:
the server takes the address from the code this browser asked for.
The laptop is told "This browser asked for no code. Ask for one here.",
and nothing is counted or spent.

## Why

A code belongs to the browser that asked for it
(`magic_link_code_belongs_to_its_browser.md`),
so that browser's own pending code names the address:
the page need not keep it, and no URL carries it.
