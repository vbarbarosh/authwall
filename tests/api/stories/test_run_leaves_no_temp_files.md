# Test run leaves no temporary files

Ben runs the suites many times a day. He stops a run with Ctrl+C when he
has seen enough, his editor stops one with SIGTERM, and a spec with a
slip in it does not load at all.

## Expected

Finished, failed or stopped, a run leaves nothing of its own in the
temporary folder: no database, no photos or logs, no folder a test made
for itself. A run stopped by a signal ends with 128 and the signal's
number, as a shell counts it: 130 after a Ctrl+C. Only a run killed
outright (SIGKILL) leaves its folder: it gets to run nothing more.

## Why

A run removed its database and folders in its last hook, and a run that
never reached that hook left them: some 260 kB each time, a migrated
database among them. A test's own folder stayed after a run stopped in
that test, and one unit test never removed its own. All of a run goes
into one folder now, and that folder goes with the run (AW-183).
