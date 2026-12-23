const als = require('../als');

// How long a request in flight has to end at a stop: well within the ten
// seconds docker stop waits before it kills the process.
const STOP_GRACE_MS = 5000;

// How long a connection stays open with nothing asked on it: longer than a
// proxy in front keeps its own, a minute and a half in Traefik, ten minutes
// in Google Cloud's load balancer, fifteen in Cloudflare. Node's five seconds
// closed it first, and a request the proxy sent just then was lost: the
// person got the proxy's 502.
const KEEP_ALIVE_MS = 920*1000;

function express_run(app, port = 3000, host = 'localhost', ready = _ready)
{
    // Taken here, in the caller's context. A stop with a request in flight
    // on a keep-alive connection closes the server from that connection's
    // close, outside every context: reading it there threw "No ALS context",
    // and the stop exited 1.
    const logger = als.logger;
    return new Promise(function (resolve, reject) {
        // Express 5 also calls its listen callback on error. Only the listening
        // event means address() is available and the app can announce readiness.
        // "::", every address of IPv6 and IPv4, is given to Node as no host:
        // it opens the same "::", and 0.0.0.0 on a machine whose kernel has
        // IPv6 off (ipv6.disable=1), where "::" by name is an EAFNOSUPPORT.
        const server = (host === '::') ? app.listen(port) : app.listen(port, host);
        server.keepAliveTimeout = KEEP_ALIVE_MS;
        server.once('error', fail);
        server.once('listening', on_listening);
        server.once('close', function () {
            logger.write('[express_run] closed');
            cleanup();
            resolve();
        });

        process.on('SIGTERM', sigterm);
        process.on('SIGINT', sigint);

        try {
            if (typeof app.setup_server === 'function') {
                app.setup_server(server);
            }
        }
        catch (error) {
            fail(error);
        }

        function on_listening() {
            try {
                ready(server);
            }
            catch (error) {
                fail(error);
            }
        }

        function fail(error) {
            cleanup();
            server.close();
            reject(error);
        }

        function cleanup() {
            server.off('listening', on_listening);
            process.off('SIGTERM', sigterm);
            process.off('SIGINT', sigint);
        }

        function sigterm() {
            logger.write('[express_run] SIGTERM');
            stop();
        }

        function sigint() {
            logger.write('[express_run] SIGINT');
            stop();
        }

        // New connections are refused, and a request in flight has the
        // grace to end; then every connection closes, an answer that never
        // ends too, and so does the server: the promise settles, and the
        // process ends with its work done, exit code 0. The app's upgraded
        // sockets, which the server's close waits for and
        // closeAllConnections never reaches, close at once
        // (app.teardown_server). The exit 1 stays for a close that never
        // comes.
        function stop() {
            server.close();
            if (typeof app.teardown_server === 'function') {
                app.teardown_server();
            }
            setTimeout(() => server.closeAllConnections(), STOP_GRACE_MS).unref();
            setTimeout(() => process.exit(1), 10000).unref();
        }
    });
}

function _ready(inst)
{
    const {address, port} = inst.address();
    als.logger.write(`[express_run] Listening to ${address}:${port}`);
}

module.exports = express_run;
