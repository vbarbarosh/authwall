const Forbidden = require('../errors/classes/Forbidden');
const config = require('../../../config');

function assert_sign_up_enabled()
{
    if (!config.sign_up.enabled) {
        throw new Forbidden('Registration is closed');
    }
}

module.exports = assert_sign_up_enabled;
