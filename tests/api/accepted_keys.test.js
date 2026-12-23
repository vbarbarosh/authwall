const accepted_key_hash = require('../../src/helpers/accepted_key_hash');
const accepted_key_remember = require('../../src/helpers/accepted_key_remember');
const assert = require('assert');
const config = require('../../config');
const crypto = require('crypto');
const db = require('../../db');
const is_key_accepted_before = require('../../src/helpers/is_key_accepted_before');

describe('accepted_keys', function () {

    it('[concurrent] keeps one row, a hash alone, for a key two copies of Authwall remember at once', async function () {
        const service_key = {service: 'mailjet', key: 'ann-key', secret: 'ann-secret'};
        await Promise.all([accepted_key_remember(service_key), accepted_key_remember(service_key)]);
        const rows = await db('accepted_keys');
        assert.strictEqual(rows.length, 1);
        assert.ok(!JSON.stringify(rows).includes('ann-'), JSON.stringify(rows));
        assert.strictEqual(await is_key_accepted_before(service_key), true);
    });

    it('knows a key by its service, the key and its secret together', async function () {
        await accepted_key_remember({service: 'mailjet', key: 'ab', secret: 'c'});
        assert.strictEqual(await is_key_accepted_before({service: 'mailjet', key: 'ab', secret: 'c'}), true);
        assert.strictEqual(await is_key_accepted_before({service: 'mailjet', key: 'ab', secret: 'd'}), false);
        assert.strictEqual(await is_key_accepted_before({service: 'mailjet', key: 'a', secret: 'bc'}), false);
        assert.strictEqual(await is_key_accepted_before({service: 'ses', key: 'ab', secret: 'c'}), false);
    });

    // Whoever copies the database may try, against the hash it holds, every
    // password a person could have made up: without the install's secret,
    // the right one makes no hash found there.
    it('keeps of a mail server an address no copy of the database gives away', async function () {
        const service_key = {service: 'smtp', key: 'smtps://olga:hunter2@mail.myapp.test'};
        await accepted_key_remember(service_key);

        const {key_hash} = await db('accepted_keys').first();
        for (const guess of [service_key.key, 'hunter2', JSON.stringify(['smtp', service_key.key, null])]) {
            assert.notStrictEqual(key_hash, crypto.createHash('sha256').update(guess).digest('hex'));
        }
        assert.strictEqual(await is_key_accepted_before(service_key), true);
        assert.strictEqual(await is_key_accepted_before({...service_key, key: 'smtps://olga:hunter3@mail.myapp.test'}), false);

        config.secrets.accepted_keys = 'the secret of another install';
        assert.strictEqual(await is_key_accepted_before(service_key), false);
    });

    // The rows of an install that upgrades: its key stays known.
    it('keeps the hash of a mail service\'s key as it was', function () {
        assert.strictEqual(accepted_key_hash({service: 'resend', key: 're_key'}), crypto.createHash('sha256').update('["resend","re_key",null]').digest('hex'));
    });

});
