const config = require('../../../config');
const sentry_init = require('./sentry_init');

// ⚠️ Sentry must initialize before `require('express')`: src/index.js
// requires this file before any other.
sentry_init(config);
