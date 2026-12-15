// True once the Authwall started as `child`, its stdout piped, says on it
// that it listens; false once it has exited without. An answer on its port
// says less: another process may hold that port and answer in its place.
function wait_for_authwall_ready(child)
{
    return new Promise(function (resolve) {
        let output = '';
        child.stdout.on('data', on_data);
        child.once('close', on_close);
        function on_data(chunk) {
            output += chunk;
            if (output.includes('[authwall_ready]')) {
                finish(true);
            }
        }
        function on_close() {
            finish(false);
        }
        function finish(ready) {
            child.stdout.off('data', on_data);
            child.off('close', on_close);
            resolve(ready);
        }
    });
}

module.exports = wait_for_authwall_ready;
