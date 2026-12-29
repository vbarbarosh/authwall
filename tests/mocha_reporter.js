// On GitHub a run's page tells how each test failed: the log, thousands of
// lines, opens for those signed in alone. What a test starts is no run of
// GitHub's: a suite started to see it fail would be told there too.
const is_run_by_github = Boolean(process.env.GITHUB_ACTIONS);
delete process.env.GITHUB_ACTIONS;

const mocha_reporter = is_run_by_github ? 'github-actions' : 'spec';

module.exports = mocha_reporter;
