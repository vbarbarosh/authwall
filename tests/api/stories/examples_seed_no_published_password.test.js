const assert = require('assert');
const fs = require('fs');
const os = require('os');
const parse_authwall_seed = require('../../../src/helpers/parse/parse_authwall_seed');
const parse_authwall_seed_file = require('../../../src/helpers/parse/parse_authwall_seed_file');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');

// See examples_seed_no_published_password.md.
describe('Examples seed no published password | stories', function () {

    it('gives every seeded user a password made on the spot, or a placeholder (AW-159)', function () {
        const files_checked = [];
        for (const [file, text] of examples_read()) {
            for (const seed of seeds_from_text(text)) {
                assert.deepStrictEqual(seed.map(v => v.password).filter(v => v !== '*'), [], `${file}: a password anyone can read`);
                files_checked.push(file);
            }
        }
        assert.deepStrictEqual(Array.from(new Set(files_checked)).sort(), ['.env.example', 'docs/config.md', 'docs/recipes.md']);
    });

    it('shows no bcrypt hash of a password (AW-159)', function () {
        for (const [file, text] of examples_read()) {
            assert.doesNotMatch(text, /\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}/, file);
        }
    });

    it('stops the start on the recipe\'s users.csv as it stands (AW-159)', function () {
        const recipes = fs.readFileSync(path.join(ROOT, 'docs/recipes.md'), 'utf8');
        const [, csv] = recipes.match(/^```\n(username,emails,[\s\S]*?)```$/m);
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-users-csv-'));
        try {
            const file = path.join(dir, 'users.csv');
            fs.writeFileSync(file, csv);
            assert.throws(() => parse_authwall_seed_file(file), /user 1: "password_hash" is not a bcrypt hash/);
        }
        finally {
            fs.rmSync(dir, {recursive: true});
        }
    });

});

// The files an operator copies from, each with its text.
function examples_read()
{
    const docs = fs.readdirSync(path.join(ROOT, 'docs'), {recursive: true, withFileTypes: true});
    const files = docs.filter(v => v.isFile()).map(v => path.relative(ROOT, path.join(v.parentPath, v.name)));
    return ['.env.example', 'README.md', 'docker-compose.yaml', ...files].map(v => [v, fs.readFileSync(path.join(ROOT, v), 'utf8')]);
}

// Every seed of a text, as Authwall reads it, a "*" where the text has a
// placeholder, a variable or a command.
function seeds_from_text(text)
{
    const hidden = text.replace(/\$\{[^}]*\}|\$\([^)]*\)|<[^>\n]*>/g, '*');
    const values = Array.from(hidden.matchAll(/AUTHWALL_SEED(?:=|: (?='))(\S+)/g), v => v[1]);
    return values.map(v => parse_authwall_seed(v.replace(/^['"]|['"]$/g, '')));
}
