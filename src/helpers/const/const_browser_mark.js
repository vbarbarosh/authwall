// A browser's marks (browser_mark_give): a mark lasts 400 days from the last
// sign-in that renewed it, the most a browser keeps a cookie; a browser
// carries the marks of 10 accounts at most, and an account keeps its 20
// most recently used, so a client that signs in without keeping cookies
// leaves no more.
const const_browser_mark = {
    days: 400,
    browser_max: 10,
    account_max: 20,
};

module.exports = const_browser_mark;
