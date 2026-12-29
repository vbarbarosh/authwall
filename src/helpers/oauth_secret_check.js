const als = require('./als');
const log_value_from_string = require('./log_value_from_string');

// As mail_key_check's: short of the 10 seconds a stop is given.
const DEADLINE_MS = 5*1000;

// No provider gave this code. One that takes the app's ID and secret
// refuses the code; one that does not refuses the app before it.
const MADE_UP_CODE = 'made-up-code';
const MADE_UP_CODE_VERIFIER = 'a'.repeat(43);

// Asks a sign-in provider whether it takes the app's ID and secret, as
// mail_key_check asks the mail service: true when it does, an error when it
// refuses them, false and a line in the log when it says neither.
async function oauth_secret_check(oauth_provider)
{
    let refusal;

    const provider = oauth_provider.user_identity_type;
    const signal = AbortSignal.timeout(DEADLINE_MS);
    try {
        refusal = await oauth_secret_refusal(oauth_provider, {signal});
    }
    catch (error) {
        const reason = signal.aborted ? `no answer in ${DEADLINE_MS}ms` : error.message;
        als.logger.write(`[oauth_secret_unanswered] ⚠️ provider=${provider} error=${log_value_from_string(reason)}`);
        return false;
    }
    if (refusal !== null) {
        throw new Error(`${oauth_provider.error_secret_refused}: ${refusal}`);
    }
    als.logger.write(`[oauth_secret_accepted] provider=${provider}`);
    return true;
}

// What the provider says against the app, or null when it takes it. The
// error it answers with tells which, by the words of each provider's own;
// any other word says nothing of the secret.
async function oauth_secret_refusal(oauth_provider, options)
{
    const answer = await oauth_secret_ask(oauth_provider, options);
    // Facebook's error is an object, the others' a word.
    const {message} = answer.error ?? {};
    const word = message ?? answer.error;
    if (oauth_provider.secret_refused_words.includes(word)) {
        return [word, answer.error_description].filter(Boolean).join(': ');
    }
    if (answer.access_token || oauth_provider.secret_accepted_words.includes(word)) {
        return null;
    }
    throw new Error(`Unknown answer: ${word}`);
}

// The provider's answer: to the exchange a sign-in makes, or, of a
// provider that has it (Facebook), to a request for the app's own token.
// An error comes with status 200 from GitHub, with 4xx from the others.
async function oauth_secret_ask(oauth_provider, options)
{
    try {
        if (oauth_provider.fetch_app_tokens) {
            return await oauth_provider.fetch_app_tokens(options);
        }
        return await oauth_provider.exchange_code_for_tokens(MADE_UP_CODE, MADE_UP_CODE_VERIFIER, options);
    }
    catch (error) {
        const {data} = error.response ?? {};
        if (!data?.error) {
            throw error;
        }
        return data;
    }
}

module.exports = oauth_secret_check;
