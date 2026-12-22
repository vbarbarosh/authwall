const const_email = {
    welcome: 'welcome',
    welcome_and_confirm_email: 'welcome_and_confirm_email',
    welcome_and_confirm_email_without_code: 'welcome_and_confirm_email_without_code',
    welcome_and_confirm_email_without_link: 'welcome_and_confirm_email_without_link',

    magic_link: 'magic_link',
    magic_link_without_code: 'magic_link_without_code',
    magic_link_without_link: 'magic_link_without_link',
    password_reset: 'password_reset',
    confirm_code: 'confirm_code',

    confirm_email: 'confirm_email',
    confirm_email_without_code: 'confirm_email_without_code',
    confirm_email_without_link: 'confirm_email_without_link',
    email_change_requested: 'email_change_requested',
    email_change_approve: 'email_change_approve', // sent to the current primary: approve the move
    email_changed: 'email_changed', // sent to old email: "your email is being changed"

    // notifications
    new_sign_in: 'new_sign_in',
    new_sign_in_from_new_browser: 'new_sign_in_from_new_browser',
    google_connected: 'google_connected',
    google_disconnected: 'google_disconnected',
    github_connected: 'github_connected',
    github_disconnected: 'github_disconnected',
    microsoft_connected: 'microsoft_connected',
    microsoft_disconnected: 'microsoft_disconnected',
    facebook_connected: 'facebook_connected',
    facebook_disconnected: 'facebook_disconnected',
    twitter_connected: 'twitter_connected',
    twitter_disconnected: 'twitter_disconnected',
    discord_connected: 'discord_connected',
    discord_disconnected: 'discord_disconnected',
    password_changed_from_profile: 'password_changed_from_profile',
    password_changed_via_reset_link: 'password_changed_via_reset_link',
    personal_access_token_created: 'personal_access_token_created',
    email_removed: 'email_removed', // sent to the removed address itself
    account_removed: 'account_removed',
};

module.exports = const_email;
