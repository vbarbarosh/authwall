const UserFriendlyError = require('@vbarbarosh/node-helpers/src/errors/UserFriendlyError');
const const_user_identity = require('./const/const_user_identity');
const db = require('../../db');
const format_account = require('./format/format_account');
const format_stored_text = require('./format/format_stored_text');
const normalize_email = require('./normalize/normalize_email');
const normalize_username = require('./normalize/normalize_username');

// The account an operator names to a script of bin/, with its identities.
// The name is an address, a username, each read as a sign-in reads it, or
// the account's uid, which the app gets in X-Auth-User: the one name of an
// account that has a provider alone. An address finds its account confirmed
// or not: with no mail service none ever is. A name that fits no account, or
// two, for a username may spell another account's uid, is refused.
async function account_find(name)
{
    const accounts = [];
    for (const user of await users_find_named(name)) {
        accounts.push({user, identities: await db('user_identities').where({user_id: user.id}).orderBy('id')});
    }
    if (!accounts.length) {
        throw new UserFriendlyError(`No account has the ${kind_of_name(name)} ${format_stored_text(name)}`);
    }
    if (accounts.length > 1) {
        throw new UserFriendlyError([`${format_stored_text(name)} names two accounts, by its uid and by its username: name the one you mean another way`, ...accounts.map(format_account)].join('\n'));
    }
    return accounts[0];
}

// The account of this uid, then the one that signs in with this name.
async function users_find_named(name)
{
    const type = name.includes('@') ? const_user_identity.email : const_user_identity.username;
    const value_normalized = (type === const_user_identity.email) ? normalize_email(name) : normalize_username(name);
    const out = await db('users').where({uid: name.trim()});
    if (!value_normalized) {
        return out;
    }
    const ident = await db('user_identities').where({type, value_normalized}).first('user_id');
    if (ident && !out.some(v => v.id === ident.user_id)) {
        out.push(await db('users').where({id: ident.user_id}).first());
    }
    return out;
}

function kind_of_name(name)
{
    if (name.includes('@')) {
        return 'address';
    }
    return name.trim().startsWith('awuser_') ? 'uid' : 'username';
}

module.exports = account_find;
