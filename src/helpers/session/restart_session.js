const promisify = require('../promisify');
const random_base62 = require('../random/random_base62');

// The session starts over, signed out, on the same device: its ip and ua
// kept, a new form token. A refusal thrown after it reaches the sign-in
// page, where the session it was written to, ended meanwhile by a change
// on another device, would have dropped it.
async function restart_session(req)
{
    const {ip, ua} = req.session;
    await promisify(v => req.session.regenerate(v));
    req.session.ip = ip;
    req.session.ua = ua;
    req.session.csrf_token = random_base62();
}

module.exports = restart_session;
