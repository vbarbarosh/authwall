const assert = require('assert');
const fs = require('fs/promises');
const path = require('path');

const SRC_DIR = path.resolve(__dirname, '../../../src');

// See handler_left_unmounted_never_ships.md. Every table of src/routes/ is
// one create_app.js mounts, behind its own switch if it has one: a handler
// kept off by a comment still ships in the image, one line from answering
// everyone. The mounts are read from the source, so a table whose switch
// is off counts as mounted.
describe('Handler left unmounted never ships | stories', function () {

    it('finds every table of src/routes/ mounted by create_app.js', async function () {
        const code = code_without_comments(await fs.readFile(path.join(SRC_DIR, 'create_app.js'), 'utf8'));
        const mounted = new Set(Array.from(code.matchAll(/express_routes\(app, require\('\.\/routes\/([\w-]+)'\)\)/g), v => `${v[1]}.js`));
        const tables = (await fs.readdir(path.join(SRC_DIR, 'routes'))).filter(v => v.endsWith('.js') && !v.endsWith('.test.js'));
        assert.ok(mounted.size > 0, 'create_app.js mounts no table the way this story reads it: express_routes(app, require(\'./routes/<name>\'))');
        assert.deepStrictEqual(tables.filter(v => !mounted.has(v)).map(v => `src/routes/${v}`), [], 'mount the table in create_app.js, or remove the file');
    });

});

// The code with its comments taken out: a mount in a comment mounts nothing
function code_without_comments(code)
{
    return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
