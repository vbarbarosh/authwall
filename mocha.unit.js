require('./tests/test_run_refused_in_production');

// The run's own secret: the tests that load config/index.js would otherwise
// write data/secret.key, the developer's (load_secret in config/make_config.js).
process.env.AUTHWALL_SECRET ??= require('crypto').randomBytes(32).toString('base64url');

module.exports = {
    spec: ['config/**/*.test.js', 'src/**/*.test.js'],
    timeout: 5000,
};
