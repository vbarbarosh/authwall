const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const {scripts} = require('../../package.json');

const ROOT = path.resolve(__dirname, '../..');

// `npm run test:coverage` runs the unit suite, the API suite and the report,
// each whatever came of the one before, and passes when all three passed.
// The report alone was asked: a run with a failing suite passed (L-03).
describe('A coverage run fails when a suite of it fails', function () {

    for (const [what, failing, is_passed] of [['nothing', 'none', true], ['the unit suite', 'mocha.unit.js', false], ['the API suite', 'mocha.api.js', false], ['the report', 'report', false]]) {
        it(`${what} fails: every step runs, and the run ${is_passed ? 'passes' : 'fails'}`, async function () {
            await using programs = await make_stand_ins(failing);
            const env = {...process.env, PATH: `${programs.path}:${process.env.PATH}`};
            const run = child_process.spawnSync('sh', ['-c', scripts['test:coverage']], {cwd: ROOT, encoding: 'utf8', env});
            assert.deepStrictEqual(run.stdout.trim().split('\n'), [
                'rimraf coverage/tmp',
                'mocha --no-package --config mocha.unit.js',
                'mocha --no-package --config mocha.api.js',
                'c8 report',
            ], run.stderr);
            assert.strictEqual(run.status === 0, is_passed, run.stderr);
        });
    }

});

// The programs the script runs, in a folder of their own: each says how it
// was called, and the one whose call ends in `failing` fails.
async function make_stand_ins(failing)
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-coverage-'));
    for (const name of ['rimraf', 'mocha', 'c8']) {
        await fs.writeFile(path.join(dir, name), `#!/bin/sh\necho "${name} $*"\ncase "$*" in *${failing}) exit 1;; esac\n`, {mode: 0o755});
    }
    return {
        path: dir,
        [Symbol.asyncDispose]: async function () {
            await fs.rm(dir, {recursive: true, force: true});
        },
    };
}
