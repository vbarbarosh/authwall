const als = require('../../src/helpers/als');
const config = require('../../config');
const create_app = require('../../src/create_app');
const crypto = require('crypto');
const db_from_knexvars = require('../../src/helpers/db_from_knexvars');
const http = require('http');
const make_logger_fake = require('../../src/services/logger/make_logger_fake');
const make_mailer_fake = require('../../src/services/mailer/make_mailer_fake');
const oauth_provider_facebook = require('../../src/oauth_providers/oauth_provider_facebook');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const {expect, test} = require('@playwright/test');
const {once} = require('events');

// An app that shows its pages by the part of the address after "#".
const NOTES_APP = `<!DOCTYPE html>
<title>Notes</title>
<h1></h1>
<script>
    const titles = {'': 'All notes', install: 'How to install'};
    const page = location.hash.slice(1);
    document.querySelector('h1').textContent = titles[page] || 'Page not found: ' + page;
</script>`;

// What the address bar holds and what the app makes of it; the story is
// tests/api/stories/facebook_sign_in_leaves_its_fragment_behind.md. The e2e
// server has Facebook off (provider-that-is-off-offers-no-route), so an
// Authwall with it on runs here, on the run's own database, and a stand-in
// for Facebook beside it.
test.describe('a sign-in with Facebook leaves its fragment behind', function () {

    let db;
    let facebook_url;

    const servers = [];

    test.beforeAll(async function () {
        config.upstream.url = await listen(notes_app);
        config.confirm_email.required = false;
        config.flows.facebook.enabled = true;

        facebook_url = await listen(facebook_stand_in);
        oauth_provider_facebook.build_authorization_url = facebook_url_from_state;
        oauth_provider_facebook.exchange_code_for_tokens = facebook_tokens;
        oauth_provider_facebook.fetch_user_info = facebook_user_info;

        db = db_from_knexvars(config.knexvars);
        const services = {db, logger: make_logger_fake(), mailer: make_mailer_fake()};
        config.public_url = await als.run(services, async () => listen(await create_app()));
    });

    test.afterAll(async function () {
        for (const server of servers) {
            server.closeAllConnections();
            server.close();
        }
        await db.destroy();
    });

    test('the app opens the page asked for', async function ({page}) {
        await page.goto(`${config.public_url}/notes`);
        await page.getByTestId('signin-facebook').click();
        await page.getByRole('link', {name: 'Continue as Fay'}).click();
        await expect(page.getByRole('heading')).toHaveText('All notes');
        await expect(page).toHaveURL(`${config.public_url}/notes#`);
    });

    test('a page asked for with a fragment keeps it', async function ({page}) {
        await page.goto(`${config.public_url}/auth/sign-in?return=%2Fnotes%23install`);
        await page.getByTestId('signin-facebook').click();
        await page.getByRole('link', {name: 'Continue as Fay'}).click();
        await expect(page.getByRole('heading')).toHaveText('How to install');
        await expect(page).toHaveURL(`${config.public_url}/notes#install`);
    });

    test('a cancel is told on the sign-in page, whose address has none', async function ({page}) {
        await page.goto(`${config.public_url}/notes`);
        await page.getByTestId('signin-facebook').click();
        await page.getByRole('link', {name: 'Cancel'}).click();
        await expect(page.getByTestId('signin-error')).toHaveText('Missing OAuth code');
        await expect(page).toHaveURL(`${config.public_url}/auth/sign-in`);
    });

    function facebook_url_from_state(state) {
        return urlmod(`${facebook_url}/dialog`, {state});
    }

    async function listen(handler) {
        const server = http.createServer(handler);
        servers.push(server);
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        return `http://localhost:${server.address().port}`;
    }

});

function notes_app(req, res)
{
    res.writeHead(200, {'content-type': 'text/html'});
    res.end(NOTES_APP);
}

// Facebook's page, and its way back to the callback: "#_=_" stands after the
// address, after a cancel too. The code names the person, a new one each time.
function facebook_stand_in(req, res)
{
    const {pathname, searchParams} = new URL(req.url, 'http://facebook');
    if (pathname === '/dialog') {
        const state = searchParams.get('state');
        res.writeHead(200, {'content-type': 'text/html'});
        res.end(`<a href="/back?state=${state}&code=${crypto.randomUUID()}">Continue as Fay</a> <a href="/back?state=${state}&error=access_denied">Cancel</a>`);
        return;
    }
    res.writeHead(302, {location: `${config.public_url}/auth/facebook/callback?${searchParams}#_=_`});
    res.end();
}

async function facebook_tokens(code)
{
    return {access_token: code};
}

async function facebook_user_info(tokens)
{
    return {sub: tokens.access_token, name: 'Fay', verified_emails: [], pending_emails: []};
}
