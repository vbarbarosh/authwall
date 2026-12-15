const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');

// See save_refused_at_its_commit_stops_nothing_after_it.md.
describe('Save refused at its commit stops nothing after it | stories', function () {

    // From now on the database refuses, at its COMMIT, each save that
    // changes the account `user_id`: the save writes a row for an account
    // nobody has, under a foreign key checked as it commits.
    async function commit_refusal_create(user_id) {
        await db.raw('CREATE TABLE aw210_refused (user_id INTEGER REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED)');
        if (config.knexvars.custom.name === 'sqlite') {
            await db.raw(`CREATE TRIGGER aw210_refuse AFTER UPDATE ON users WHEN NEW.id = ${Number(user_id)} BEGIN INSERT INTO aw210_refused (user_id) VALUES (0); END`);
            return;
        }
        await db.raw('CREATE FUNCTION aw210_refuse() RETURNS TRIGGER AS $$ BEGIN INSERT INTO aw210_refused (user_id) VALUES (0); RETURN NEW; END $$ LANGUAGE plpgsql');
        await db.raw(`CREATE TRIGGER aw210_refuse AFTER UPDATE ON users FOR EACH ROW WHEN (NEW.id = ${Number(user_id)}) EXECUTE FUNCTION aw210_refuse()`);
    }

    async function commit_refusal_drop() {
        if (config.knexvars.custom.name === 'sqlite') {
            await db.raw('DROP TRIGGER aw210_refuse');
        }
        else {
            await db.raw('DROP TRIGGER aw210_refuse ON users');
            await db.raw('DROP FUNCTION aw210_refuse()');
        }
        await db.raw('DROP TABLE aw210_refused');
    }

    // A save is a transaction of its own on the pool alone: inside a test's
    // transaction it is a savepoint, and no COMMIT checks it.
    it('signs Bob in and keeps Ann\'s name after the database refused her save at its commit (AW-210) [concurrent]', async function () {
        // MySQL has no check that waits for the COMMIT.
        if (config.knexvars.custom.name === 'mysql') {
            this.skip();
        }
        const {user_id} = await this.sign_in({username: 'ann', password: 'ann-password'});
        await commit_refusal_create(user_id);
        await using _ = {[Symbol.asyncDispose]: commit_refusal_drop};

        await this.http_post_json('/auth/profile', {display_name: 'Ann Lee'});
        assert.match((await this.http_get_json('/auth/status')).error, /^An error occurred \[req_\w+\]$/);

        this.client.cookies = new Map();
        await this.sign_in({username: 'bob', password: 'bob-password'});
        assert.partialDeepStrictEqual(await this.http_get_json('/auth/status'), {authenticated: true, error: null});
        assert.strictEqual((await db('users').where({id: user_id}).first()).display_name, null);
    });

});
