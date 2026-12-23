const sign_up_with_primary = require('./sign_up_with_primary');
const view_draw = require('./view_draw');
const {expect, test} = require('@playwright/test');

// What tests/api/stories/page_runs_its_own_script_alone.md tells of the
// browser: the page's script and style work under its policy, and markup that
// gets into the page runs nothing and lays nothing over it.
test.describe('the page runs its own script alone', function () {

    // Each refusal of the policy, by what was refused.
    test.beforeEach(async function ({page}) {
        await page.addInitScript(function () {
            window.refused = [];
            window.ran = [];
            document.addEventListener('securitypolicyviolation', v => window.refused.push(`${v.effectiveDirective} ${v.blockedURI} ${v.lineNumber}`));
        });
    });

    test('Mallory\'s markup in Ann\'s page runs nothing, and his style is not applied', async function ({page}) {
        await page.route('**/mallory.js', v => v.fulfill({contentType: 'text/javascript', body: 'window.ran.push("file")'}));
        await page.goto('/auth/sign-in');
        await expect(page.getByTestId('signin-csrf')).toHaveValue(/.+/);

        await page.evaluate(function () {
            const box = document.createElement('div');
            box.id = 'mallory';
            document.body.append(box);
            box.innerHTML = `
                <img src="data:," onerror="window.ran.push('image')">
                <svg onload="window.ran.push('drawing')"></svg>
                <iframe srcdoc="<script>parent.ran.push('frame')</scr${''}ipt><p>drawn</p>"></iframe>
                <a href="javascript:window.ran.push('link')">Win a prize</a>
                <button onclick="window.ran.push('button')">Close</button>
                <style>[data-testid="signin-submit"] { position: fixed !important; }</style>
                <p style="position: fixed; top: 0">Your session has ended</p>
            `;
            const script = document.createElement('script');
            script.src = '/mallory.js';
            script.addEventListener('load', () => window.refused.push('mallory.js was let in'));
            box.append(script);
        });
        await page.getByText('Win a prize').click();
        await page.locator('#mallory button').click();

        // His frame is drawn, its script behind it; the others are refused, or
        // had the time a click takes, twice.
        await expect(page.frameLocator('#mallory iframe').locator('p')).toHaveText('drawn');
        await expect.poll(() => page.evaluate(() => window.refused.some(v => v.includes('mallory.js')))).toBe(true);
        expect(await page.evaluate(() => window.ran)).toEqual([]);
        await expect(page.locator('#mallory p')).toHaveCSS('position', 'static');
        await expect(page.getByTestId('signin-submit')).not.toHaveCSS('position', 'fixed');
    });

    test('every view is drawn with nothing of its own refused', async function ({page}) {
        await sign_up_with_primary(page);
        await page.goto('/auth/profile?demo=1');
        await expect(page.locator('#preloader')).toHaveCount(0);

        const paths = await page.evaluate(() => Object.keys(ROUTES));
        expect(paths.length).toBeGreaterThan(15);
        for (const path of paths) {
            await view_draw(page, path);
            await expect(page.locator('[data-view].active')).toBeVisible();
        }
        expect(await page.evaluate(() => window.refused)).toEqual([]);
    });

    // The two labels of one button, one of them hidden by the script: kept as
    // text while it said "Please wait…", both came back shown.
    test('a button that waited shows the one label it showed', async function ({page}) {
        await sign_up_with_primary(page, {primary: false});
        await page.goto('/auth/email-verify');
        await expect(page.locator('#preloader')).toHaveCount(0);
        const button = page.locator('#ev-submit');
        const label = await button.innerText();

        await page.evaluate(function () {
            button_set_loading('ev-submit', true);
            button_set_loading('ev-submit', true);
        });
        await expect(button).toHaveText('Please wait…');
        await expect(button).toBeDisabled();

        await page.evaluate(() => button_set_loading('ev-submit', false));
        await expect(button).toBeEnabled();
        expect(await button.innerText()).toBe(label);
        expect(await page.evaluate(() => window.refused)).toEqual([]);
    });

});
