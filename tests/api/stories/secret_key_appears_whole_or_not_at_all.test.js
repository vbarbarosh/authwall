const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// A start's use of its key: the session secret it derives from it.
const CONFIG_PRINT = 'process.stdout.write(require("./config").secrets.express_session)';

// The same where link(2) answers EPERM, as on a file system that makes no
// hard links: vfat, exFAT, some SMB shares.
const CONFIG_PRINT_WITHOUT_HARD_LINKS = 'require("fs").linkSync = function () { throw Object.assign(new Error("EPERM: operation not permitted, link"), {code: "EPERM"}); }; process.stdout.write(require("./config").secrets.express_session)';

// See secret_key_appears_whole_or_not_at_all.md.
describe('Secret key appears whole or not at all | stories', function () {

    this.timeout(30000);

    // Room for 20 bytes of the key stopped every start after it, room for
    // 40 left a key 3 characters short, used with no word.
    for (const room of [20, 40]) {
        it(`makes a whole key at the next start when the first had room for ${room} bytes of it (AW-211)`, async function () {
            await using app = await make_config_copy();
            const cut = await config_load(app.path, {room});
            assert.notStrictEqual(cut.code, 0, cut.output);
            assert.match(cut.output, /EFBIG: file too large/);
            const files_after_cut = await files_of(app.data);

            const next = await config_load(app.path);
            assert.strictEqual(next.code, 0, next.output);
            assert.match(await fs.readFile(path.join(app.data, 'secret.key'), 'utf8'), /^[\w-]{43}\n$/);
            assert.deepStrictEqual(files_after_cut, []);
            assert.deepStrictEqual(await files_of(app.data), ['secret.key']);
        });
    }

    it('gives starts made at once one key, which each of them uses (AW-211)', async function () {
        await using app = await make_config_copy();
        const runs = await Promise.all(Array.from({length: 8}, () => config_load(app.path)));
        const later = await config_load(app.path);
        assert.strictEqual(later.code, 0, later.output);
        assert.deepStrictEqual(runs.map(v => [v.code, v.output]), runs.map(() => [0, later.output]));
        assert.deepStrictEqual(await files_of(app.data), ['secret.key']);
    });

    it('makes a whole key where the data folder makes no hard links, as before (AW-211)', async function () {
        await using app = await make_config_copy();
        const first = await config_load(app.path, {hard_links: false});
        assert.strictEqual(first.code, 0, first.output);
        assert.match(await fs.readFile(path.join(app.data, 'secret.key'), 'utf8'), /^[\w-]{43}\n$/);
        assert.deepStrictEqual(await files_of(app.data), ['secret.key']);
        const later = await config_load(app.path);
        assert.strictEqual(later.output, first.output);
    });

});

// The configuration's code with a data folder of its own, empty.
async function make_config_copy()
{
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'authwall-secret-'));
    for (const name of ['config', 'src', 'knexfile.js']) {
        await fs.cp(path.join(ROOT, name), path.join(dir, name), {recursive: true});
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    const data = path.join(dir, 'data');
    await fs.mkdir(data);
    return {
        path: dir,
        data,
        [Symbol.asyncDispose]: () => fs.rm(dir, {recursive: true, force: true}),
    };
}

// Loads the configuration in the copy with no AUTHWALL_SECRET, as a start
// does, and prints the session secret it derives from its key. With `room`,
// the process may write no file past that many bytes, as on a full disk.
function config_load(cwd, {room = null, hard_links = true} = {})
{
    const env = Object.fromEntries(Object.entries(process.env).filter(v => !v[0].startsWith('AUTHWALL_')));
    const node = [process.execPath, '-e', hard_links ? CONFIG_PRINT : CONFIG_PRINT_WITHOUT_HARD_LINKS];
    const [command, ...args] = (room === null) ? node : ['prlimit', `--fsize=${room}`, ...node];
    return new Promise(function (resolve) {
        const chunks = [];
        const child = child_process.spawn(command, args, {cwd, env});
        child.stdout.on('data', v => chunks.push(v));
        child.stderr.on('data', v => chunks.push(v));
        child.on('close', function (code, signal) {
            resolve({code: code ?? signal, output: Buffer.concat(chunks).toString()});
        });
    });
}

// The files of the data folder, its folders left out.
async function files_of(dir)
{
    const entries = await fs.readdir(dir, {withFileTypes: true});
    return entries.filter(v => v.isFile()).map(v => v.name).sort();
}
