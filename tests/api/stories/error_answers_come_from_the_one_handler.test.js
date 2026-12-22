const assert = require('assert');
const fs = require('fs/promises');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// A line that writes an error's answer, or a page's error, itself
const WRITES_AN_ERROR = /res\.status\(([45]\d\d|error\.status)\)|res\.sendStatus\(|\.(send|json)\(\{ *error\b|session\.error *=|HTTP\/1\.1 \$\{/;

// The lines written past the handler today, by file, each kind with the
// comment that says why above it
const ALLOWED = {
    // The handler itself
    'src/helpers/errors/error_handler.js': 6,
    // A link page asks whether the link would work now, before it draws its
    // button; one sends a person to sign in first, a way on; the magic
    // link's page and the email change's are told as well that their
    // button would remove an account
    'src/routes/email_change.js': 3,
    'src/routes/email_verify.js': 4,
    'src/routes/magic_link.js': 2,
    'src/routes/password.js': 1,
    // The sidecar's decision, read by nginx or Caddy: a bodiless 401 or 403
    'src/routes/status.js': 5,
    // A person sent to confirm their address first, a way on
    'src/create_app.js': 1,
};

// See error_answers_come_from_the_one_handler.md.
describe('Error answers come from the one handler | stories', function () {

    it('finds no error answer written past the handler but the ones listed', async function () {
        const found = {};
        const lines = [];
        for (const file of await source_files(path.join(ROOT, 'src'))) {
            const name = path.relative(ROOT, file);
            const text = await fs.readFile(file, 'utf8');
            for (const [i, line] of text.split('\n').entries()) {
                if (WRITES_AN_ERROR.test(line)) {
                    found[name] = (found[name] ?? 0) + 1;
                    lines.push(`${name}:${i + 1}: ${line.trim()}`);
                }
            }
        }
        const unlisted = lines.filter(v => found[v.split(':')[0]] !== ALLOWED[v.split(':')[0]]);
        assert.deepStrictEqual(found, ALLOWED, `throw the error where its condition is checked, and error_handler answers it (AGENTS.md, Errors):\n${unlisted.join('\n')}`);
    });

});

// Every .js file under `dir` but the tests
async function source_files(dir)
{
    const out = [];
    for (const entry of await fs.readdir(dir, {withFileTypes: true})) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...await source_files(file));
        }
        else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) {
            out.push(file);
        }
    }
    return out;
}
