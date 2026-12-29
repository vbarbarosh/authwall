const config = require('../../config');
const const_email = require('../helpers/const/const_email');
const const_user_identity = require('../helpers/const/const_user_identity');
const crypto_hash_sha256 = require('@vbarbarosh/node-helpers/src/crypto_hash_sha256');
const db = require('../../db');
const name_normalized_find = require('../helpers/name_normalized_find');
const report_error = require('../helpers/errors/report_error');
const return_url_from_request = require('../helpers/return_url_from_request');
const send_email_or_remove_row = require('../helpers/send_email_or_remove_row');
const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');

const MAGIC_LINK_EMAIL_BY_MODE = {
    link: const_email.magic_link_without_code,
    code: const_email.magic_link_without_link,
    link_and_code: const_email.magic_link,
};

async function complete_magic_link_request(req, res, email, code, token)
{
    // The mailed link brings the person back to the page they asked for; the
    // request itself always lands on the notice.
    const return_url = return_url_from_request(req);

    // With sign-up open every allowed address gets its mail: delivery reveals
    // nothing, so a failure reaches the browser and the error handler.
    if (config.sign_up.enabled) {
        const ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: await name_normalized_find(const_user_identity.email, email)}).first();
        await send_magic_link_email(ident ? ident.value : email.trim(), code, token, return_url);
        res.redirect(urlmod(config.pages.magic_link_notice, {email}));
        return;
    }

    // Account lookup and mail latency must not affect the public response.
    res.redirect(urlmod(config.pages.magic_link_notice, {email}));

    try {
        const ident = await db('user_identities').where({type: const_user_identity.email, value_normalized: await name_normalized_find(const_user_identity.email, email)}).whereNotNull('verified_at').first();
        if (!ident) {
            return;
        }
        await send_magic_link_email(ident.value, code, token, return_url);
    }
    catch (error) {
        // The response is already sent; a session error would reveal eligibility
        // on the next status request, even if the request itself looked uniform.
        report_error(error);
    }
}

// A link that failed to leave does not hold the address's minute: asked
// again at once, it is sent. It goes to the address as the account holds
// it, whatever spelling was typed (MOCHA@ for mocha@), as the reset and
// verification mails do: a mail host may tell the two apart (RFC 5321), and
// the link proves the mailbox it reaches (AW-82). An address no account
// holds keeps the spelling typed. A browser that asked while the mail was
// on its way holds a copy of its code (routes/magic_link.js), which a mail
// that failed takes with it.
async function send_magic_link_email(email, code, token, return_url)
{
    const token_hash = crypto_hash_sha256(token).toString('base64url');
    const magic_link = await db('magic_links').where({token_hash}).first('email_normalized', 'code_hash');
    const mail_rows_where = magic_link?.code_hash ? {email_normalized: magic_link.email_normalized, code_hash: magic_link.code_hash} : {token_hash};
    const mail = {
        name: MAGIC_LINK_EMAIL_BY_MODE[config.flows.magic_link.mode],
        to: {email},
        placeholders: {
            display_name: '',
            link: config.public_url + urlmod(config.pages.magic_link_confirm, {token, return: return_url}),
            code,
            token,
        },
    };
    await send_email_or_remove_row(mail, 'magic_links', mail_rows_where);
}

module.exports = complete_magic_link_request;
