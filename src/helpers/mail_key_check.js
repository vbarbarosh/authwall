const accepted_key_remember = require('./accepted_key_remember');
const als = require('./als');
const log_value_from_string = require('./log_value_from_string');
const mail_key = require('./mail_key');

// Short of the 10 seconds a stop is given (express_run): a question the
// service never answers keeps the process from ending.
const DEADLINE_MS = 5*1000;

// Asks the mail service whether it takes the key, and throws when it
// refuses it: told now, not by the first mail that does not leave. A key
// it takes is remembered (is_key_accepted_before). A service that could
// not be asked says nothing of the key: it is a line in the log, and is
// asked the next time.
async function mail_key_check()
{
    const signal = AbortSignal.timeout(DEADLINE_MS);
    let refusal;
    try {
        refusal = await als.mailer.check_key({signal});
    }
    catch (error) {
        const reason = signal.aborted ? `no answer in ${DEADLINE_MS}ms` : error.message;
        als.logger.write(`[mail_key_unanswered] ⚠️ error=${log_value_from_string(reason)}`);
        return;
    }
    if (refusal !== null) {
        throw new Error(`No mail leaves: ${refusal}`);
    }
    als.logger.write('[mail_key_accepted]');
    await accepted_key_remember(mail_key());
}

module.exports = mail_key_check;
