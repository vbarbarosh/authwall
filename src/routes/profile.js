const BadRequest = require('../helpers/errors/classes/BadRequest');
const Conflict = require('../helpers/errors/classes/Conflict');
const Forbidden = require('../helpers/errors/classes/Forbidden');
const UserNotFound = require('../helpers/errors/classes/UserNotFound');
const als = require('../helpers/als');
const assert_password_fits_bcrypt = require('../helpers/assert/assert_password_fits_bcrypt');
const assert_password_valid = require('../helpers/assert/assert_password_valid');
const auth_middleware = require('../helpers/middleware/auth_middleware');
const bcrypt = require('bcrypt');
const complete_password_change = require('../actions/complete_password_change');
const config = require('../../config');
const confirmation_digest = require('../helpers/confirmation_digest');
const const_auth_event = require('../helpers/const/const_auth_event');
const const_user_identity = require('../helpers/const/const_user_identity');
const csrf_middleware = require('../helpers/middleware/csrf_middleware');
const db = require('../../db');
const fs_mkdirp = require('@vbarbarosh/node-helpers/src/fs_mkdirp');
const fs_path_resolve = require('@vbarbarosh/node-helpers/src/fs_path_resolve');
const fs_rm = require('@vbarbarosh/node-helpers/src/fs_rm');
const fs_rmrf = require('@vbarbarosh/node-helpers/src/fs_rmrf');
const fs_write = require('@vbarbarosh/node-helpers/src/fs_write');
const insert_auth_event = require('../helpers/insert_auth_event');
const multer = require('multer');
const plural = require('@vbarbarosh/node-helpers/src/plural');
const redirect = require('../helpers/redirect');
const release_confirmation_try = require('../helpers/release_confirmation_try');
const report_error = require('../helpers/errors/report_error');
const require_confirmation = require('../helpers/require_confirmation');
const reserve_confirmation_try = require('../helpers/reserve_confirmation_try');
const restart_session = require('../helpers/session/restart_session');
const revoke_pending_tokens = require('../helpers/revoke_pending_tokens');
const sharp = require('sharp');
const text_fields_middleware = require('../helpers/middleware/text_fields_middleware');

// The largest photo a profile takes, in megabytes.
const AVATAR_MAX_MB = 5;

const upload_avatar = multer({
    dest: config.temp_uploads_dir,
    limits: {
        fileSize: AVATAR_MAX_MB*1024*1024,
    },
    fileFilter: function (req, file, callback) {
        if (!file.mimetype.startsWith('image/')) {
            callback(new BadRequest('Invalid file type'));
            return;
        }
        callback(null, true);
    }
});
const avatar_single_upload = upload_avatar.single('avatar');

const routes = [
    {prepend: [auth_middleware], routes: [
        // ⚠️ avatar_upload must run before csrf_middleware:
        // multer parses the multipart body and populates req.body,
        // which csrf_middleware reads
        {req: 'POST /auth/profile', fn: [avatar_upload, remove_temp_upload, text_fields_middleware, csrf_middleware, profile_post]},
    ]},
];

// Takes the photo, if one is sent. The upload's refusals are the person's to
// read, as "Invalid image" is, and a photo over the limit names the limit:
// passed on as they came, they reached the page as "An error occurred [req_…]"
// and Sentry as failures. Its other refusals come only from a request the page
// never makes, a file in another field say.
function avatar_upload(req, res, next)
{
    avatar_single_upload(req, res, function (error) {
        if ((error instanceof multer.MulterError) && (error.code === 'LIMIT_FILE_SIZE')) {
            next(new BadRequest(`This photo is too large: up to ${AVATAR_MAX_MB}\u00a0MB`));
            return;
        }
        if (error instanceof multer.MulterError) {
            next(new BadRequest('This upload could not be read'));
            return;
        }
        next(error);
    });
}

// Because multer has to run first (see above), the temp file already exists by
// the time anything downstream can reject the request. A failed CSRF check or
// an image sharp cannot decode would otherwise leave up to 5 MB behind on every
// attempt, and nothing in the codebase ever sweeps that directory. Registering
// the cleanup on the response covers every outcome, including the paths where
// profile_post never runs at all.
function remove_temp_upload(req, res, next)
{
    if (req.file) {
        const path = req.file.path;
        res.on('close', function () {
            fs_rm(path).catch(function (error) {
                if (error.code !== 'ENOENT') {
                    report_error(error);
                }
            });
        });
    }
    next();
}

// POST /auth/profile
async function profile_post(req, res)
{
    const {current_password, password, password_confirm} = req.body;
    const is_password_change = current_password || password || password_confirm;

    if (is_password_change) {
        // current_password is checked further down, once the user row tells us
        // whether there is an existing password to verify against.
        if (!password || !password_confirm) {
            throw new BadRequest('Missing fields');
        }
        if (password !== password_confirm) {
            throw new BadRequest('Passwords do not match');
        }
        if (password.length < config.flows.password.min_password_length) {
            throw new BadRequest(plural(config.flows.password.min_password_length, 'Password must be at least # character', 'Password must be at least # characters'));
        }
        assert_password_fits_bcrypt(password);
    }

    const update = {};

    if ('display_name' in req.body) {
        const display_name = String(req.body.display_name).replace(/[\u0000-\u001f\u007f]/g, '').trim();
        if (display_name.length > 100) {
            throw new BadRequest('Display name must be at most 100 characters');
        }
        update.display_name = display_name || null;
    }

    const user = await db('users').where({id: req.session.user_id}).first();
    if (!user) {
        throw new UserNotFound();
    }

    // The photo is decoded now and kept in memory: its file is written with
    // the rest of the save, once every check has passed (AW-39).
    let avatar_webp = null;
    if (req.file) {
        try {
            avatar_webp = await sharp(req.file.path).autoOrient().resize(256, 256, {fit: 'cover'}).webp({quality: 90}).toBuffer();
        }
        catch (error) {
            // The multer fileFilter only sees the content type the client
            // declared, so a non-image first actually fails here. Keep the real
            // cause in the log and give the user something they can act on.
            als.logger.write(`[avatar_process_error] ⚠️ ${error.message}`);
            throw new BadRequest('Invalid image');
        }
        update.avatar_url = `${config.public_url}/auth/uploads/${user.slug}/avatar.webp`;
    }

    if (is_password_change) {
        const ident = await db('user_identities')
            .where({user_id: req.session.user_id})
            .whereIn('type', [const_user_identity.email, const_user_identity.username])
            .whereNotNull('verified_at')
            .first();
        if (!ident) {
            throw new Forbidden('Cannot set or change password without a verified email or username');
        }

        // A user who signed up through an OAuth provider has no password yet.
        // Setting the first one has nothing to verify against, so
        // current_password is not required — and must not be compared either,
        // since bcrypt.compare(x, null) throws rather than returning false.
        const has_password = user.password_hash !== null;

        if (has_password && !current_password) {
            throw new BadRequest('Missing fields');
        }
        if (has_password) {
            const tried = await reserve_confirmation_try(req, user.id, 'current_password');
            await assert_password_valid(user, current_password);
            await release_confirmation_try(tried);
        }
        // A first password has no current one to prove the owner (AW-04).
        if (!has_password) {
            await require_confirmation(req, {reason: 'first_password', next: config.pages.profile, message: 'Confirm it is you before setting a password', request_key: confirmation_digest(password)});
        }
        update.password_hash = await bcrypt.hash(password, config.bcrypt_rounds);
    }

    // Remove photo: the initials come back, and the stored photo is no longer
    // served. Its file goes with the rest of the save, below.
    if (!req.file && (req.body.remove_avatar === '1')) {
        update.avatar_url = null;
    }

    // One transaction, as a reset's: a new password and the end of every
    // credential the old one vouched for, or neither (AW-110).
    const written = await db.transaction(async function () {
        const now = new Date();
        // A new password is written over the one that was proven only, as on
        // /auth/change-password.
        const proven = is_password_change ? {password_hash: user.password_hash} : {};
        if (!await db('users').where({id: user.id, ...proven}).update({...update, updated_at: now})) {
            return false;
        }
        if (is_password_change) {
            await revoke_pending_tokens(user.id);
            await db('sessions').where({user_id: user.id}).whereNot({uid: req.sessionID}).del();
            await db('personal_access_tokens').where({user_id: user.id}).whereNull('revoked_at').update({revoked_at: now, updated_at: now});
        }
        // The photo's file changes last, once every row of the save is
        // written: a save refused on the way leaves the photo as it was and
        // makes no folder, and a file that cannot be written undoes the rows
        // (AW-39). A photo removed takes its folder along; a provider's
        // picture has none.
        const avatar_dir = fs_path_resolve(config.uploads_dir, user.slug);
        if (avatar_webp) {
            await fs_mkdirp(avatar_dir);
            await fs_write(fs_path_resolve(avatar_dir, 'avatar.webp'), avatar_webp);
        }
        else if (update.avatar_url === null) {
            await fs_rmrf(avatar_dir);
        }
        return true;
    });
    if (is_password_change && !written) {
        await restart_session(req);
        throw new Conflict('The password changed meanwhile: sign in again');
    }

    if ('display_name' in update) {
        await insert_auth_event({
            req,
            event_type: const_auth_event.profile_updated,
            custom: {fields: ['display_name']},
        });
    }

    if ('avatar_url' in update) {
        await insert_auth_event({
            req,
            event_type: const_auth_event.avatar_updated,
            custom: {avatar_url: update.avatar_url},
        });
    }

    // A save keeps its session: it changes nothing a session holds, and the
    // new one it made restarted the 30 days from sign-in (a copied cookie
    // kept alive for ever by saving) and closed its own open WebSockets. A
    // password change makes a new one, as a sign-in does.
    if (is_password_change) {
        await complete_password_change(req, res, user.id);
    }
    else {
        redirect(req, res, config.pages.profile);
    }
}

module.exports = routes;
