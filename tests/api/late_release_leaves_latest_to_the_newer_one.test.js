const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');

// Docker Hub as a folder: a file for each tag, holding the image the tag
// names. An image's id is its two labels, "<version>+<revision>".
const DOCKER_STAND_IN = `#!/bin/bash
case "$1" in
image) [[ $4 == *version* ]] && echo "\${5%+*}" || echo "\${5#*+}" ;;
tag) echo "\${2%+*}" > "$HUB/.\${3#*/}" ;;
push) mv "$HUB/.\${2#*/}" "$HUB/\${2#*/}" ;;
esac
`;

// Two releases made close together end in either order: each passes its gate,
// then its checks take half an hour, and a failed push is run again up to a
// day later. bin/deploy runs here as in the release job, in a checkout of
// the tag that has every branch and tag.
describe('A late release leaves latest to the newer one', function () {

    it('goes out under its own version alone, a newer one being out', function () {
        using dir = make_releases_dir(['1.18.0', '1.18.1']);
        release_deploy(dir.path, '1.18.1');
        release_deploy(dir.path, '1.18.0');
        assert.deepStrictEqual(hub_read(dir.path), {'latest': '1.18.1', '1': '1.18.1', '1.18.1': '1.18.1', '1.18.0': '1.18.0'});
    });

    it('takes the tag of its major, where the newer one has another', function () {
        using dir = make_releases_dir(['1.18.0', '2.0.0']);
        release_deploy(dir.path, '2.0.0');
        release_deploy(dir.path, '1.18.0');
        assert.deepStrictEqual(hub_read(dir.path), {'latest': '2.0.0', '2': '2.0.0', '2.0.0': '2.0.0', '1': '1.18.0', '1.18.0': '1.18.0'});
    });

});

// A repository with a tag for each version, the project's bin/deploy in it,
// the stand-in for docker and an empty hub.
function make_releases_dir(versions)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authwall-releases-'));
    const origin = path.join(dir, 'origin');
    for (const name of ['origin/bin', 'programs', 'hub']) {
        fs.mkdirSync(path.join(dir, name), {recursive: true});
    }
    fs.writeFileSync(path.join(dir, 'programs/docker'), DOCKER_STAND_IN, {mode: 0o755});
    fs.copyFileSync(path.join(ROOT, 'bin/deploy'), path.join(origin, 'bin/deploy'));
    git(origin, 'init', '--initial-branch=master');
    for (const version of versions) {
        fs.writeFileSync(path.join(origin, 'package.json'), JSON.stringify({version}));
        git(origin, 'add', '.');
        git(origin, 'commit', `--message=release: v${version}`);
        git(origin, 'tag', `v${version}`);
    }
    return {path: dir, [Symbol.dispose]: () => fs.rmSync(dir, {recursive: true, force: true})};
}

function release_deploy(dir, version)
{
    const checkout = path.join(dir, version);
    git(dir, 'clone', 'origin', version);
    git(checkout, 'checkout', `v${version}`);
    const revision = git(checkout, 'rev-parse', '--short=12', 'HEAD').trim();
    const env = {...process.env, HUB: path.join(dir, 'hub'), PATH: `${dir}/programs:${process.env.PATH}`};
    child_process.execFileSync('bin/deploy', [`${version}+${revision}`], {cwd: checkout, env, stdio: 'pipe'});
}

// The version each tag of the hub names, the tags of revisions left out.
function hub_read(dir)
{
    const out = {};
    for (const name of fs.readdirSync(path.join(dir, 'hub'))) {
        const [, tag = 'latest'] = name.split(':');
        if (!/^[0-9a-f]{12}$/.test(tag)) {
            out[tag] = fs.readFileSync(path.join(dir, 'hub', name), 'utf8').trim();
        }
    }
    return out;
}

// Without the settings of whoever runs the suite: a hook, a signature.
function git(cwd, ...args)
{
    const env = {...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null'};
    return child_process.execFileSync('git', ['-c', 'user.name=ann', '-c', 'user.email=ann@authwall.test', ...args], {cwd, env, encoding: 'utf8', stdio: 'pipe'});
}
