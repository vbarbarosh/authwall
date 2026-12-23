const als = require('../../src/helpers/als');
const log_value_from_string = require('../../src/helpers/log_value_from_string');

// "José" can be written with its é in one character, or with an e and its
// accent. Up to 1.17 each spelling was a name of its own: typed the other way
// it was not found, or was another account's. From here on a name is stored
// and looked for in its composed spelling (Unicode's NFC), so the ones stored
// before are composed here; `value`, the name as its owner typed it, stays.
//
// Where another row holds the composed name already, the row keeps its own
// spelling, and the log names the two accounts: each is found by the spelling
// it was made with (src/helpers/name_normalized_find.js). Of several that
// become one name a confirmed one gets it, then the oldest. The links and the
// codes in flight follow the address they were mailed for. Run twice, it
// changes nothing more.

const BATCH_SIZE = 1000;

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
    const idents = await names_find(knex, v => !is_composed(v.value_normalized));
    idents.sort((a, b) => Number(a.verified_at === null) - Number(b.verified_at === null));
    const emails_kept = new Set();
    for (const ident of idents) {
        const holder = await name_give(knex, ident, ident.value_normalized.normalize('NFC'));
        if (!holder) {
            continue;
        }
        if (ident.type === 'email') {
            emails_kept.add(ident.value_normalized);
        }
        if (holder.user_id !== ident.user_id) {
            const uid = await user_uid(knex, ident.user_id);
            const uid_same_name = await user_uid(knex, holder.user_id);
            als.logger.write(`[unicode_spelling_kept] ⚠️ user_uid=${uid} ${ident.type}=${log_value_from_string(ident.value_normalized)} user_uid_same_name=${uid_same_name} two accounts hold one name in two Unicode spellings: each signs in with its own`);
        }
    }

    for (const table of ['email_change_tokens', 'email_verify_tokens', 'magic_links']) {
        const emails = await knex(table).distinct('email_normalized').pluck('email_normalized');
        for (const email of emails.filter(v => !is_composed(v) && !emails_kept.has(v))) {
            await knex(table).where({email_normalized: email}).update({email_normalized: email.normalize('NFC')});
        }
    }
};

/**
 * The versions before look for a name in the spelling it is typed in: each
 * gets back the one its owner typed.
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
    for (const ident of await names_find(knex, v => is_composed_from_typed(v))) {
        await name_give(knex, ident, name_typed(ident));
    }
};

// The addresses and the usernames `is_wanted` says true of. No query tells
// one spelling from another on every database, so all of them are read, a
// batch at a time.
async function names_find(knex, is_wanted)
{
    const out = [];
    let id = 0;
    while (true) {
        const rows = await knex('user_identities').whereIn('type', ['email', 'username']).where('id', '>', id).orderBy('id').limit(BATCH_SIZE)
            .select('id', 'user_id', 'type', 'value', 'value_normalized', 'verified_at');
        if (!rows.length) {
            return out;
        }
        out.push(...rows.filter(is_wanted));
        id = rows.at(-1).id;
    }
}

// Stores the name in the spelling given, unless a row holds that one: the row
// is returned.
async function name_give(knex, ident, value_normalized)
{
    const holder = await knex('user_identities').where({type: ident.type, value_normalized}).first('user_id');
    if (!holder) {
        await knex('user_identities').where({id: ident.id}).update({value_normalized});
    }
    return holder;
}

async function user_uid(knex, user_id)
{
    const user = await knex('users').where({id: user_id}).first('uid');
    return user?.uid ?? null;
}

function is_composed(name)
{
    return name === name.normalize('NFC');
}

function is_composed_from_typed(ident)
{
    const typed = name_typed(ident);
    return (typed !== ident.value_normalized) && (typed.normalize('NFC') === ident.value_normalized);
}

// As the versions before stored it. A Gmail address, whose dots they drop,
// has no accents.
function name_typed({type, value})
{
    return (type === 'email') ? value.trim().toLowerCase() : value.trim();
}
