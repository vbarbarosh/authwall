const {expect} = require('@playwright/test');

// An account of its own, signed up from outside the page's browser, so the
// page stays signed out: a name and its password to type at the sign-in
// form. Wrong passwords typed for it spend its own ten tries an hour, never
// the seeded account's that every other test signs in with
// (tests/api/stories/password_guesses_at_one_name_stop_at_ten_an_hour.md).
async function sign_up_apart(request)
{
    const username = `ap${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const password = 'pass1234';
    const {csrf_token} = await (await request.get('/auth/status')).json();
    await request.post('/auth/sign-up', {form: {username, password, password_confirm: password, _csrf: csrf_token}});

    const status = await (await request.get('/auth/status')).json();
    expect(status.authenticated, `sign-up as ${username}: ${status.error}`).toBe(true);
    return {username, password};
}

module.exports = sign_up_apart;
