require('./tests/test_run_refused_in_production');
require('./tests/test_run_leaves_no_temp_files');

const crypto = require('crypto');
const mocha_reporter = require('./tests/mocha_reporter');

// The run's own secret: the tests that load config/index.js would otherwise
// write data/secret.key, the developer's (load_secret in config/make_config.js).
process.env.AUTHWALL_SECRET ??= crypto.randomBytes(32).toString('base64url');

module.exports = {
    spec: ['config/**/*.test.js', 'src/**/*.test.js'],
    timeout: 5000,
    reporter: mocha_reporter,
};
