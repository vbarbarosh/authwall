const accepted_key_remember = require('../../src/helpers/accepted_key_remember');
const assert = require('assert');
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

});
