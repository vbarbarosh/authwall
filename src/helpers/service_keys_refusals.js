const accepted_key_remember = require('./accepted_key_remember');

// Asks the services of these keys, all at once, whether they take them,
// and remembers each key taken (is_key_accepted_before). What comes back is
// an error for each one refused.
async function service_keys_refusals(service_keys)
{
    const checks = await Promise.allSettled(service_keys.map(async function (service_key) {
        const is_accepted = await service_key.check();
        if (is_accepted) {
            await accepted_key_remember(service_key);
        }
    }));
    return checks.filter(v => v.status === 'rejected').map(v => v.reason);
}

module.exports = service_keys_refusals;
