const assert = require('assert');
const bcrypt = require('bcrypt');
const child_process = require('child_process');
const path = require('path');

const SCRIPT = path.resolve(__dirname, '../../../bin/password-hash');

// See password_hash_takes_the_password_unseen.md. bin/password-hash run as
// an operator runs it: with a password on its command line, with one piped
// in, and at a terminal, the terminal a pseudo-terminal that `script` opens.
describe('Password hash takes the password unseen | stories', function () {

    this.timeout(20000);

    it('refuses a password on its command line, saying how to give it, and hashes nothing', async function () {
        const run = await run_password_hash(['alice-pass-1'], '');
        assert.strictEqual(run.code, 1, run.output);
        assert.strictEqual(run.stdout, '');
        assert.ok(run.stderr.includes('bin/password-hash takes no password on its command line, where ps and the shell\'s history show it: run it alone and type the password, or pipe it in'), run.stderr);
    });

    it('hashes a password piped in, its line ending dropped', async function () {
        for (const input of ['alice-pass-1\n', 'alice-pass-1\r\n', 'alice-pass-1']) {
            const run = await run_password_hash([], input);
            assert.strictEqual(run.code, 0, run.output);
            assert.match(run.stdout, /^\$2b\$04\$[./A-Za-z0-9]{53}\n$/);
            assert.ok(bcrypt.compareSync('alice-pass-1', run.stdout.trim()), JSON.stringify(input));
        }
    });

    it('hashes a password typed twice at a terminal, never showing it', async function () {
        const run = await run_password_hash_at_a_terminal(['alice-pass-1\r', 'alice-pass-1\r']);
        assert.strictEqual(run.code, 0, run.output);
        assert.ok(run.output.includes('Password again: '), run.output);
        assert.ok(!run.output.includes('alice-pass-1'), run.output);
        const hash = run.output.match(/\$2b\$04\$[./A-Za-z0-9]{53}/)?.[0];
        assert.ok(hash && bcrypt.compareSync('alice-pass-1', hash), run.output);
    });

    it('takes back a character typed at a terminal when Backspace is pressed', async function () {
        const run = await run_password_hash_at_a_terminal(['alice-pass-11\x7f\r', 'alice-pass-1\r']);
        assert.strictEqual(run.code, 0, run.output);
        const hash = run.output.match(/\$2b\$04\$[./A-Za-z0-9]{53}/)?.[0];
        assert.ok(hash && bcrypt.compareSync('alice-pass-1', hash), run.output);
    });

    it('takes both lines typed at a terminal in one go, as pasted', async function () {
        const run = await run_password_hash_at_a_terminal(['alice-pass-1\ralice-pass-1\r']);
        assert.strictEqual(run.code, 0, run.output);
        const hash = run.output.match(/\$2b\$04\$[./A-Za-z0-9]{53}/)?.[0];
        assert.ok(hash && bcrypt.compareSync('alice-pass-1', hash), run.output);
    });

    it('refuses two passwords typed at a terminal that differ, hashing neither', async function () {
        const run = await run_password_hash_at_a_terminal(['alice-pass-1\r', 'alice-pass-2\r']);
        assert.strictEqual(run.code, 1, run.output);
        assert.doesNotMatch(run.output, /\$2b\$/);
        assert.ok(run.output.includes('bin/password-hash read two passwords that differ, and hashed neither: type the same one at both prompts'), run.output);
    });

    it('refuses nothing piped in, saying how to give a password', async function () {
        const run = await run_password_hash([], '');
        assert.strictEqual(run.code, 1, run.output);
        assert.strictEqual(run.stdout, '');
        assert.ok(run.stderr.includes('bin/password-hash read no password: type it at its prompt, or pipe it in; in a container, run it with -it to type it, or -i to pipe it'), run.stderr);
    });

    it('refuses two lines piped in, hashing neither', async function () {
        const run = await run_password_hash([], 'alice-pass-1\nbob-pass-1\n');
        assert.strictEqual(run.code, 1, run.output);
        assert.strictEqual(run.stdout, '');
        assert.ok(run.stderr.includes('bin/password-hash takes one password, on one line'), run.stderr);
    });

});

// bin/password-hash with none of this run's AUTHWALL_ settings but a secret,
// which it would otherwise write to data/secret.key, and the lowest cost
function make_env()
{
    const clean_env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    return {...clean_env, AUTHWALL_SECRET: 'a'.repeat(32), AUTHWALL_BCRYPT_ROUNDS: '4'};
}

function run_password_hash(args, input)
{
    return new Promise(function (resolve) {
        const stdout = [];
        const stderr = [];
        const child = child_process.spawn(SCRIPT, args, {env: make_env()});
        child.stdout.on('data', v => stdout.push(v));
        child.stderr.on('data', v => stderr.push(v));
        child.on('close', function (code) {
            const stdout_text = Buffer.concat(stdout).toString();
            const stderr_text = Buffer.concat(stderr).toString();
            resolve({code, stdout: stdout_text, stderr: stderr_text, output: `${stdout_text}${stderr_text}`});
        });
        child.stdin.end(input);
    });
}

// The script at a terminal: each answer's keys are pressed once it asks
// for the next line, and what the terminal shows is everything it printed
// and echoed
function run_password_hash_at_a_terminal(answers)
{
    const command = `'${SCRIPT.replace(/'/g, '\'\\\'\'')}'`;
    const prompts = ['Password: ', 'Password again: '];
    return new Promise(function (resolve) {
        let pressed = 0;

        const chunks = [];
        const child = child_process.spawn('script', ['-q', '-e', '-c', command, '/dev/null'], {env: make_env()});
        child.stdout.on('data', function (chunk) {
            chunks.push(chunk);
            const shown = Buffer.concat(chunks).toString();
            while ((pressed < answers.length) && shown.includes(prompts[pressed])) {
                child.stdin.write(answers[pressed]);
                pressed++;
            }
        });
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code) {
            child.stdin.end();
            resolve({code, output: Buffer.concat(chunks).toString()});
        });
    });
}
