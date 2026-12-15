// The last mail named `name` among `sent_emails`, once there is one, or
// undefined after `timeout_ms`. The app sends some mails after it has
// answered: a test that looks for one at once looks before it leaves, and a
// test that takes the last mail sent may take one that left after it. It
// never throws: the assertion after it says what is missing.
async function wait_for_email(sent_emails, name, timeout_ms = 500)
{
    const deadline = Date.now() + timeout_ms;
    while (!sent_emails.some(v => v.name === name) && (Date.now() < deadline)) {
        await new Promise(v => setImmediate(v));
    }
    return sent_emails.findLast(v => v.name === name);
}

module.exports = wait_for_email;
