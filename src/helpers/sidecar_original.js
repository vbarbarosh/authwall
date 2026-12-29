// What the gateway's path headers name, each read by `read`: null when
// they name nothing readable, or two that disagree. Each copy of a
// header is one: Node joins copies with ", ", and a gateway that adds
// its own to the client's (Apache's RequestHeader add, HAProxy's
// add-header) had the two read as one path, which a client's public one
// began (AW-95).
function sidecar_original(req, read)
{
    const raws = ['x-original-uri', 'x-forwarded-uri'].flatMap(v => req.headersDistinct[v] ?? []);
    const values = raws.map(v => read(String(v)));
    if (!values.length || values.some(v => (v === null) || (v !== values[0]))) {
        return null;
    }
    return values[0];
}

module.exports = sidecar_original;
