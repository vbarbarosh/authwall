const child_process = require('child_process');
const config = require('../config');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PRELOAD = path.join(__dirname, 'bin_run_preload.js');

// A script of bin/ as the administrator runs it, in a process of its own on
// this run's database, which this process's environment names, and on this
// run's folder of photos, not data/'s. `env` adds to that environment, and
// `input` is piped in. Given `keys_by_prompt`, it runs at a terminal, a
// pseudo-terminal that `script` opens: the keys of each prompt are pressed
// once it asks, and the output is all that the terminal shows.
function bin_run(name, args, {input = '', env = {}, keys_by_prompt = null} = {})
{
    return new Promise(function (resolve, reject) {
        const chunks = [];
        const keys_left = Object.entries(keys_by_prompt ?? {});
        const child = bin_spawn(name, args, env, Boolean(keys_by_prompt));
        child.stdout.on('data', on_data);
        child.stderr.on('data', on_data);

        // A script that refuses before it reads has closed the pipe.
        child.stdin.on('error', ignore);
        child.on('error', reject);
        child.on('close', function (code, signal) {
            child.stdin.end();
            resolve({code: code ?? signal, output: output_read()});
        });
        if (!keys_by_prompt) {
            child.stdin.end(input);
        }
        function on_data(chunk) {
            chunks.push(chunk);
            while (keys_left.length && output_read().includes(keys_left[0][0])) {
                child.stdin.write(keys_left.shift()[1]);
            }
        }
        function output_read() {
            return Buffer.concat(chunks).toString();
        }
    });
}

function bin_spawn(name, args, env, is_at_a_terminal)
{
    const file = path.join(ROOT, 'bin', name);
    const options = {cwd: ROOT, env: {...process.env, TEST_UPLOADS_DIR: config.uploads_dir, NODE_OPTIONS: `--require=${JSON.stringify(PRELOAD)}`, ...env}};
    if (!is_at_a_terminal) {
        return child_process.spawn(file, args, options);
    }
    const command = [file, ...args].map(shell_word_from_string).join(' ');
    return child_process.spawn('script', ['-q', '-e', '-c', command, '/dev/null'], options);
}

function shell_word_from_string(s)
{
    return `'${s.replaceAll('\'', '\'\\\'\'')}'`;
}

module.exports = bin_run;
