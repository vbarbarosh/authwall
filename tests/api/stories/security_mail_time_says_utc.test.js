const assert = require('assert');
const const_email = require('../../../src/helpers/const/const_email');

// See security_mail_time_says_utc.md.
describe('Security mail time says UTC | stories', function () {

    it('tells Nina the time of her sign-in in UTC, the server in New York', async function () {
        const tz = process.env.TZ;
        process.env.TZ = 'America/New_York';
        try {
            await this.add_user({username: 'nina', email: 'nina@authwall.test', password: 'pass123'});
            const before = new Date();
            await this.http_post_json('/auth/sign-in', {username: 'nina', password: 'pass123'});
            await this.wait_for_emails(1);
            const after = new Date();

            const {date} = this.sent_emails.find(v => v.name === const_email.new_sign_in).placeholders;
            const [, hours] = date.match(/^[A-Z][a-z]{2} \d{1,2}, \d{4} · (\d\d):\d\d UTC$/) ?? [date, null];
            assert.ok([before, after].some(v => v.getUTCHours() === Number(hours)), date);
        }
        finally {
            if (tz === undefined) {
                delete process.env.TZ;
            }
            else {
                process.env.TZ = tz;
            }
        }
    });

});
