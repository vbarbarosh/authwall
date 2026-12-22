const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');

// The password an operator gives a script of bin/: typed twice at prompts
// that show nothing, or piped in, on one line. Never on the command line,
// where ps shows it to every user of the machine and the shell's history
// keeps it. `script` and `done` word the refusals: 'bin/password-hash' and
// 'hashed'.
async function password_from_stdin(script, done)
{
    const password = process.stdin.isTTY ? await password_from_terminal(script, done) : await password_from_pipe();
    if (!password) {
        throw new UserFriendlyError(`${script} read no password: type it at its prompt, or pipe it in; in a container, run it with -it to type it, or -i to pipe it`);
    }
    if (/[\r\n]/.test(password)) {
        throw new UserFriendlyError(`${script} takes one password, on one line`);
    }
    return password;
}

// The password typed at the terminal, then once more: the keys are never
// shown, so a typo would make a password nobody knows.
async function password_from_terminal(script, done)
{
    const [password, again] = await lines_from_terminal(['Password: ', 'Password again: ']);
    if (password && (again !== password)) {
        throw new UserFriendlyError(`${script} read two passwords that differ, and ${done} neither: type the same one at both prompts`);
    }
    return password;
}

// A line typed at the terminal after each prompt, none of its keys shown.
// The prompts go to stderr, so stdout holds the answer alone. Enter ends a
// line, and so does Ctrl-D, which on an empty line ends the typing too.
// Ctrl-C stops the script; Node gives the terminal its echo back as it
// exits.
function lines_from_terminal(prompts)
{
    return new Promise(function (resolve) {
        const lines = [];

        let typed = '';
        process.stdin.setRawMode(true);
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', on_data);
        process.stdin.resume();
        process.stderr.write(prompts[0]);

        function on_data(chunk) {
            for (const key of chunk) {
                if ((key === '\r') || (key === '\n') || (key === '\x04')) {
                    const is_last = (key === '\x04') && (typed === '');
                    lines.push(typed);
                    typed = '';
                    process.stderr.write('\n');
                    if (is_last || (lines.length === prompts.length)) {
                        finish();
                        return;
                    }
                    process.stderr.write(prompts[lines.length]);
                    continue;
                }
                if (key === '\x03') {
                    process.stderr.write('\n');
                    process.exit(130);
                }
                if ((key === '\x7f') || (key === '\b')) {
                    typed = Array.from(typed).slice(0, -1).join('');
                    continue;
                }
                if (key >= ' ') {
                    typed += key;
                }
            }
        }

        function finish() {
            process.stdin.off('data', on_data);
            process.stdin.setRawMode(false);
            process.stdin.pause();
            resolve(lines);
        }
    });
}

// The password piped in, its one line ending dropped
async function password_from_pipe()
{
    const chunks = [];
    for await (const chunk of process.stdin) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

module.exports = password_from_stdin;
