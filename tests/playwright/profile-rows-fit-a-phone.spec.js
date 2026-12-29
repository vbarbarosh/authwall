const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// Runs in the page: what is wrong with the rows the selector finds, as
// sentences. A row's parts are its logo, its badges and buttons, and each
// text, as wide as its letters and cut where a parent hides what overflows.
// Two parts must not lie over each other, a part must stay inside its row
// and the window, and a text cut short must keep 100px, about 15 letters.
function rows_find_problems(selector)
{
    const boxes = '.avatar, .connection-logo, .session-icon, .connection-status, .session-badge, .btn, code';
    const width = document.documentElement.clientWidth;
    const rows = Array.from(document.querySelectorAll(selector)).filter(v => v.getClientRects().length > 0);
    const problems = [];
    function text_of(el) {
        return Array.from(el.childNodes).filter(v => v.nodeType === Node.TEXT_NODE).map(v => v.textContent).join('').trim();
    }
    function name_of(el) {
        return `${el.className || el.tagName.toLowerCase()} "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
    }
    function box_of(el, row) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rect = el.matches(boxes) ? el.getBoundingClientRect() : range.getBoundingClientRect();
        const out = {left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, full: rect.width};
        for (let parent = el; parent !== row; parent = parent.parentElement) {
            if (getComputedStyle(parent).overflowX !== 'visible') {
                const clip = parent.getBoundingClientRect();
                out.left = Math.max(out.left, clip.left);
                out.right = Math.min(out.right, clip.right);
            }
        }
        return out;
    }
    for (const row of rows) {
        const edge = row.getBoundingClientRect();
        const parts = [];
        for (const el of row.querySelectorAll('*')) {
            const inside = el.parentElement.closest(boxes);
            if ((el.getClientRects().length > 0) && (el.matches(boxes) || text_of(el)) && !(inside && row.contains(inside))) {
                parts.push({el, name: name_of(el), ...box_of(el, row)});
            }
        }
        for (const [i, part] of parts.entries()) {
            const visible = part.right - part.left;
            if ((part.left < Math.max(0, edge.left) - 0.5) || (part.right > Math.min(width, edge.right) + 0.5)) {
                problems.push(`${part.name} passes the edge: ${Math.round(part.left)} to ${Math.round(part.right)}px`);
            }
            if ((visible < part.full - 0.5) && (visible < 100)) {
                problems.push(`${part.name} is cut to ${Math.round(visible)}px`);
            }
            for (const other of parts.slice(i + 1)) {
                if (part.el.contains(other.el) || other.el.contains(part.el)) {
                    continue;
                }
                const across = Math.min(part.right, other.right) - Math.max(part.left, other.left);
                const down = Math.min(part.bottom, other.bottom) - Math.max(part.top, other.top);
                if ((across > 0.5) && (down > 0.5)) {
                    problems.push(`${part.name} lies over ${other.name}`);
                }
            }
        }
    }
    return {rows: rows.length, problems};
}

// Dana's address is not confirmed yet and is 60 characters with no space,
// on a 320px phone: every row of her profile keeps its parts apart and
// inside the window. The address wraps whole inside its own column, for a
// typo is looked for in it; Unverified, Verify, Change and Remove go under it.
test.describe('the profile rows on a 320px phone', function () {

    test('an unconfirmed 60-character address: every row keeps its parts apart and inside the window', async function ({page}) {
        await page.setViewportSize({width: 320, height: 700});
        const {email} = await sign_up_with_primary(page, {primary: false, address_length: 60});
        await page.goto('/auth/profile');
        await expect(page.locator('#p-connections .connection-item')).toHaveCount(5);

        const found = await page.evaluate(rows_find_problems, '[data-testid="profile-view"] :is(.avatar-upload, .connection-item, .flex.justify-between)');
        expect(found).toEqual({rows: 7, problems: []});
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

        const address = page.locator('#p-connections .connection-item').filter({hasText: 'Unverified'}).locator('.connection-value');
        await expect(address).toHaveText(email);
        expect(await address.evaluate(v => v.scrollWidth - v.clientWidth)).toBe(0);
    });

    // A state the e2e server cannot make, played from its answer: a session
    // from a long IPv6 address and a token with a 100-character label.
    test('a long IPv6 address and a 100-character token label: the sessions and tokens rows hold', async function ({page}) {
        const ip = '2001:0db8:85a3:0000:0000:8a2e:0370:7334';
        const label = 'deploy-script-on-the-build-server-for-the-production-cluster-in-frankfurt-and-the-staging-one-too-xy';
        await page.setViewportSize({width: 320, height: 700});
        await sign_up_with_primary(page);
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            const expires_at = new Date(Date.now() + 90*86400000).toISOString();
            status.sessions = status.sessions.map(v => ({...v, ip}));
            status.actions.can_manage_personal_access_tokens = true;
            status.personal_access_tokens = [{uid: 'pat1', label, token_prefix: 'awp_7Hk2Qm9x', last_used_ip: ip, last_used_at: new Date().toISOString(), expires_at}];
            await route.fulfill({response, json: status});
        });

        await page.goto('/auth/sessions');
        await expect(page.getByTestId('sessions-current-badge')).toBeVisible();
        expect(await page.evaluate(rows_find_problems, '[data-testid="sessions-view"] .session-item')).toEqual({rows: 1, problems: []});

        await page.goto('/auth/personal-access-tokens');
        await expect(page.getByTitle(label)).toBeVisible();
        expect(await page.evaluate(rows_find_problems, '[data-testid="pat-view"] .session-item')).toEqual({rows: 1, problems: []});
    });

});
