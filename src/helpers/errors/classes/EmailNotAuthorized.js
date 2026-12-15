const Forbidden = require('./Forbidden');

// A refusal by the email access rules: 403, and the sentence the person
// reads. outside_allow_list marks an address no allow rule admits and no
// deny rule names: a provider's other address may still let its user in,
// where a denied one refuses them (email_access_from_provider_emails).
class EmailNotAuthorized extends Forbidden
{
    constructor(message, {outside_allow_list = false} = {}) {
        super(message);
        this.outside_allow_list = outside_allow_list;
    }
}

module.exports = EmailNotAuthorized;
