// Authwall's session cookie, and its name before 1.17 (AW-19): the old name
// is no session of Authwall's any more, only something not to forward. The
// round count of a doubled session cookie's erasers lives a minute.
const const_cookie = {
    session: 'authwall.sid',
    legacy_session: 'connect.sid',
    erase_round: 'authwall.erase',
};

module.exports = const_cookie;
