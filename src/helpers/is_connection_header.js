// The headers that frame a request, carry its connection or make a
// WebSocket's handshake: Authwall and Node set them for each request, and
// one set or taken away for every request cannot be true of each. A static
// Content-Length cut each body short at the app, and the rest of it reached
// the app as a request of its own, with any X-Auth-User it carried.
const NAMES = new Set(['content-length', 'transfer-encoding', 'connection', 'keep-alive', 'upgrade', 'te', 'trailer', 'proxy-connection']);

// Whether a header name is one of them, in any case and in the underscore
// spelling a header setting reads as its dash one.
function is_connection_header(name)
{
    const dashed = name.toLowerCase().replaceAll('_', '-');
    return NAMES.has(dashed) || dashed.startsWith('sec-websocket-');
}

module.exports = is_connection_header;
