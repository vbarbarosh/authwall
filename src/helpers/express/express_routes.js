function express_routes(app, routes, prepend = [])
{
    for (const route of routes) {
        if (route.routes) {
            express_routes(app, route.routes, prepend.concat(route.prepend || []));
            continue;
        }
        const [method, path] = route.req.split(' ');
        const handlers = prepend.concat(route.prepend || []).concat(Array.isArray(route.fn) ? route.fn : [route.fn]);
        app[method.toLowerCase()](path, ...handlers.map(function (handler) {
            const fn = handler.default || handler; // allow require('./api/api_articles_get')
            // middleware (multer etc.)
            if (fn.length >= 3) {
                return fn;
            }
            // normal handler; Express 5 sends a rejected promise to next()
            return async function (req, res) {
                return fn(req, res);
            };
        }));
    }
    return app;
}

module.exports = express_routes;
