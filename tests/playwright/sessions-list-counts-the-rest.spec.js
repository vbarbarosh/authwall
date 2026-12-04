const sign_up_with_primary = require('./sign_up_with_primary');
const {test, expect} = require('@playwright/test');

// The sessions page of an account with many sessions (the story
// sessions_list_shows_the_20_used_most_recently_and_counts_the_rest): the
// answer lists 20 others and counts the rest. States the e2e server does not
// hold, played from its answer: 20 others and a count of 0, 1 or 1,980.
test.describe('the sessions list of an account with many sessions', function () {

    async function sessions_open(page, unlisted_count) {
        await sign_up_with_primary(page);
        await page.route('**/auth/status', async function (route) {
            const response = await route.fetch();
            const status = await response.json();
            const current = status.sessions.find(v => v.uid === status.current_session_uid);
            const others = Array.from({length: 20}, (v, i) => ({...current, uid: `other${i}`, ip: `203.0.113.${i + 1}`, last_seen_at: new Date(Date.now() - (i + 1)*60000).toISOString()}));
            status.sessions = [current, ...others];
            status.sessions_unlisted_count = unlisted_count;
            await route.fulfill({response, json: status});
        });
        await page.goto('/auth/sessions');
        await expect(page.locator('#sessions-others .session-item')).toHaveCount(20);
    }

    // Runs in the page: the tops and bottoms of the last row, the count line
    // and Revoke all, and how wide and tall the page is.
    function boxes_measure() {
        function box_of(el) {
            if (!el) {
                return null;
            }
            const rect = el.getBoundingClientRect();
            return {top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY};
        }
        const rows = document.querySelectorAll('#sessions-others .session-item');
        return {
            last_row: box_of(rows[rows.length - 1]),
            unlisted: box_of(document.querySelector('[data-testid="sessions-unlisted"]')),
            revoke_all: box_of(document.getElementById('sess-revoke-all')),
            page_width: document.documentElement.scrollWidth,
            page_height: document.documentElement.scrollHeight,
        };
    }

    test('1,980 more: the count sits under the 20 rows and above Revoke all, within three screens', async function ({page}) {
        await page.setViewportSize({width: 1280, height: 800});
        await sessions_open(page, 1980);

        await expect(page.getByTestId('sessions-unlisted')).toHaveText('1,980 more sessions, not listed: Revoke all other sessions signs them out too.');
        const boxes = await page.evaluate(boxes_measure);
        expect(boxes.unlisted.top).toBeGreaterThanOrEqual(boxes.last_row.bottom);
        expect(boxes.revoke_all.top).toBeGreaterThanOrEqual(boxes.unlisted.bottom);
        expect(boxes.revoke_all.bottom).toBeLessThan(3*800);
    });

    test('1,980 more on a phone: the count wraps inside the page, nothing wider than it', async function ({page}) {
        await page.setViewportSize({width: 320, height: 700});
        await sessions_open(page, 1980);

        await expect(page.getByTestId('sessions-unlisted')).toBeVisible();
        const boxes = await page.evaluate(boxes_measure);
        expect(boxes.page_width).toBe(320);
        expect(boxes.unlisted.top).toBeGreaterThanOrEqual(boxes.last_row.bottom);
        expect(boxes.revoke_all.top).toBeGreaterThanOrEqual(boxes.unlisted.bottom);
    });

    test('1 more: the count says one session', async function ({page}) {
        await sessions_open(page, 1);

        await expect(page.getByTestId('sessions-unlisted')).toHaveText('1 more session, not listed: Revoke all other sessions signs them out too.');
    });

    test('none more: the 20 rows and no count', async function ({page}) {
        await sessions_open(page, 0);

        await expect(page.getByTestId('sessions-unlisted')).toHaveCount(0);
    });

});
