// A test run stops before it reads a setting where NODE_ENV says
// production, in any case and with spaces around it. On such a host
// AUTHWALL_DB may name the empty database of an install not yet started:
// the API suite and the e2e server would take it, migrate it and mark it
// as the suites' own, and Authwall then refuses to start on it. Each
// suite's configuration requires this file first, and npm run
// test:coverage too, before it empties coverage/tmp and writes a report.
//
// The line is written and the process exits, where an error would be
// thrown: Mocha shows an error its configuration throws under a frame of
// its own code and a stack, the line fourth.
if (process.env.NODE_ENV?.trim().toLowerCase() === 'production') {
    console.error('Tests do not run where NODE_ENV=production: unset it to run them.');
    process.exit(1);
}
