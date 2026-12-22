const config = require('../config');

// Loaded before a script of bin/ that a test runs (bin_run.js): the run's
// own folder of photos in place of data/uploads, which is the developer's.
config.uploads_dir = process.env.TEST_UPLOADS_DIR;
