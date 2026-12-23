# Themes

A theme is your own look for Authwall's pages: sign-in, sign-up, the profile
and every other screen are one file, `design/public_html/spa.html`. Copy it,
change its styles, logo and words, and mount your copy over the shipped one.
The emails have templates of their own ([Emails](emails.md)).

## Make one

Take the shipped page out of the image:

```sh
mkdir -p theme
docker run --rm vbarbarosh/authwall \
    cat /app/design/public_html/spa.html > theme/spa.html
```

Edit `theme/spa.html`, then mount the folder over the shipped one:

```sh
docker run -d --name authwall -p 3000:3000 \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_TRUST_PROXY=none \
    -v ./theme:/app/design/public_html:ro \
    vbarbarosh/authwall
```

- the page is read on every request: save, reload, and the change is there
- other files in the folder are served under `/auth/`: `theme/logo.svg` is
  `/auth/logo.svg`; a file named as one of Authwall's own addresses
  (`sidecar`, `status`, `sign-in`, `profile` and the rest, with or without
  `.html`) is not: that address always answers as itself
- the folder replaces the shipped one whole, so `spa.html` must be in it:
  without it the start stops, naming the file it looked for
- the image runs as user 1000, which must be able to read `spa.html`: a page
  it cannot read stops the start too, naming the file and the user
- a file of the folder is served only from inside it: a link that leads out
  of the folder answers as a file that is not there, and a `spa.html` that is
  such a link stops the start, naming it; copy the files into the folder

## See every screen: the demo bar

Open the page at <http://localhost:3000> and a row of links runs over it, the
demo bar: one link per screen (Sign In, Sign Up, Reset Request, Magic Link,
Profile, Sessions, Tokens and the rest), and one per sign-up form layout the
configuration allows. A click shows that screen at once, without walking
through its flow, so each one can be styled in turn.

- it shows only at `localhost` and `127.0.0.1`, or with `?demo=1` in the
  address; at any other address the page has no bar
- its links only switch the screen in the browser: nothing reaches the server

## Keep the wiring

Styles, layout and words are yours to change. Keep the forms, their `id` and
`data-testid` attributes, and the script: the page reads `/auth/status` to
know which screens and buttons the configuration allows, and posts its forms
to the `/auth/` routes with those ids.
Keep their `type`, `role` and `aria-` attributes too: they make Enter in a
field send its form, tell a screen reader each error, and name each code box.
Restyle the focus as you like, and keep one on every link, button and field:
the keyboard follows it.
Keep the `<noscript>` line under the logo too, in words of your own:
without JavaScript the page shows nothing else. The empty line after it,
`preloader-word`, stays too: the page says there that Authwall does not
answer yet.
Keep to what Safari 12 knows, the browser of iOS 12, for old phones:
one `?.` or `??` in the script and the page stays at its logo there,
and a `gap` in a flex row is passed over, so set gaps in a grid.
Keep the `<meta name="authwall-version">` line as it came: it names the
release the page is from.

Keep `data-show-view` and `data-action` on the links and buttons that have
them: the script reads there what a click does. Write no `onclick="…"` and no
`style="…"` of your own, in the markup or in what the script draws: listen in
the script, and give the element a class. The browser runs the page's own
scripts and styles alone, whatever else gets into the page
([Response headers](security.md#response-headers)): it leaves the others out,
and names each in its console.

A script or a stylesheet in a file of the folder, `/auth/theme.js` or
`/auth/theme.css`, is let in by its tag in the page. Keep
`data-cfasync="false"` on the page's `<script>`: Cloudflare's Rocket Loader
leaves the script alone by it.

## After an upgrade

A theme is a copy of the page, and stays the release it was made from:
the fixes an upgrade brings to the page never reach it, and its footer
shows the server's release, so nothing looks old. Each upgrade can change
the page. When the theme's page names another release, or none, the start
writes one line and goes on:

```
[theme_page_from_another_release] ⚠️ page=1.17.3 server=1.18.0 make the theme again from this release's spa.html: docs/themes.md
```

Take the new release's page out of the image as above, and make your
changes to it again.
