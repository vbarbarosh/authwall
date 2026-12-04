// Authwall's session cookie by default (AUTHWALL_COOKIE_NAME names another,
// config.cookie.name the one in use), and its name before 1.17 (AW-19): the
// old name is no session of Authwall's any more, only something not to
// forward. The round count of a doubled session cookie's erasers lives a
// minute. Every cookie named from `family` is Authwall's, its own or another
// Authwall's on the same host name, and never reaches the app.
const const_cookie = {
    session: 'authwall.sid',
    family: 'authwall.',
    legacy_session: 'connect.sid',
    erase_round: 'authwall.erase',
};

module.exports = const_cookie;
