// The passwords tried at sign-in for one name (password_try_reserve): ten an
// hour, from whatever addresses they come.
const const_password_try = {
    tries_max: 10,
    window_ms: 60*60*1000,
};

module.exports = const_password_try;
