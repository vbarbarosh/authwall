# Allow list refuses a provider without a verified email

When `config.access` is not empty, Google and GitHub logins should be rejected when no verified emails was provided.
Also, all verified emails should pass through authorize_email helper: one a deny rule names
refuses the login, and one outside the allow list is left out of the account, so a login with
another that passes goes through.
