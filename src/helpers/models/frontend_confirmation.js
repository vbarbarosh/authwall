// The waiting confirmation as the page gets it: all of it but the form of
// what its request carries that the server compares (confirmation_key), a
// first password's digest for one.
function frontend_confirmation(confirmation)
{
    if (confirmation === null) {
        return null;
    }
    const out = {...confirmation};
    delete out.request_key;
    return out;
}

module.exports = frontend_confirmation;
