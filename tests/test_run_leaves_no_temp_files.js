const fs = require('fs');
const os = require('os');
const path = require('path');

// All a run makes in the temporary folder goes into one folder there,
// which os.tmpdir() names from here on, in this process and in those it
// starts, and which goes as the run ends; only a SIGKILL leaves it.
// Removed by a last hook, a run's database stayed when the run never
// reached it: a spec that did not load, a Ctrl+C. Every user enters it,
// as the temporary folder itself: run as root, a suite starts Authwall as
// nobody (unwritable_data_folder_stops_the_start.test.js).
const run_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-tests-'));
fs.chmodSync(run_dir, 0o755);
process.env.TMPDIR = run_dir;
process.on('exit', () => fs.rmSync(run_dir, {recursive: true, force: true}));
process.on('SIGINT', signal_exit);
process.on('SIGTERM', signal_exit);

// Node ends at a signal nobody listens to with no 'exit'. Where another
// listens too, the end is its own: Playwright stops its servers first.
function signal_exit(signal, number)
{
    if (process.listenerCount(signal) === 1) {
        process.exit(128 + number);
    }
}
