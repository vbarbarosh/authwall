const NotFound = require('./NotFound');

// A WebSocket asked of Authwall's own pages, /auth and under it: they take
// none; 404.
class WebSocketNotFound extends NotFound
{
    constructor() {
        super('Authwall\'s own pages take no WebSocket');
    }
}

module.exports = WebSocketNotFound;
