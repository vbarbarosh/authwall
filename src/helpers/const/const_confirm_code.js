// A code mailed to confirm it is you (send_confirm_code): it works for ten
// minutes and takes five tries, and the next one is mailed a minute later at
// the earliest.
const const_confirm_code = {
    minutes: 10,
    tries_max: 5,
    resend_wait_ms: 60*1000,
};

module.exports = const_confirm_code;
