const als = require('./als');
const log_value_from_string = require('./log_value_from_string');

// Short of the 10 seconds a stop is given (express_run): a question the
// service never answers keeps the process from ending.
const DEADLINE_MS = 5*1000;

// Asks the mail service whether it takes the key: true when it does, and
// an error when it refuses it: told now, not by the first mail that does
// not leave. A service that could not be asked says nothing of the key:
// false, and a line in the log, and it is asked the next time.
async function mail_key_check()
{
    let refusal;

    const signal = AbortSignal.timeout(DEADLINE_MS);
    try {
        refusal = await als.mailer.check_key({signal});
    }
    catch (error) {
        const reason = signal.aborted ? `no answer in ${DEADLINE_MS}ms` : error.message;
        als.logger.write(`[mail_key_unanswered] ⚠️ error=${log_value_from_string(reason)}`);
        return false;
    }
    if (refusal !== null) {
        throw new Error(`No mail leaves: ${refusal}`);
    }
    als.logger.write('[mail_key_accepted]');
    return true;
}

module.exports = mail_key_check;
