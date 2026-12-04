/* global document, getComputedStyle, innerWidth */

/**
 * The estimator finds ranked, unplaced and new levels, asks only for the figures that are missing, shows the closest references and
 * explores higher and lower ones without losing the target, by mouse, keyboard and on phones. Pass this to the browser runner.
 */
export default async function checkEstimate(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    await page.route(/levelthumbs/, route => route.abort());
    await page.route(/ppl-level-relay/, route => route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ levels: [{ levelId: '777', name: 'New challenge', creator: 'Someone', diff: 'Insane Demon', rating: 'epic', kind: 'classic', downloads: 10 }], more: false }) }));
    const seed = () => page.evaluate(`closeModal(); profile = store.profs[store.cur].data = emptyProfile();
        profile.levels = Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, name: 'Classic level ' + i, kind: 'classic', levelId: String(1000 + i), diff: 'Extreme Demon', attN: 1000 + i * 400, tN: 3600 + i * 1800, tags: [], deaths: {} }))
            .concat([{ id: 'p0', name: 'Platform only', kind: 'platform', attN: 5, tN: 5, tags: [], deaths: {} }, { id: 'half', name: 'Half recorded', kind: 'classic', attN: 5000, tags: [], deaths: {} }]);
        profile.order = { classic: profile.levels.slice(0, 25).map(level => level.id), platform: [] };
        save(); ui.estimate = emptyEstimate(); ui.compareView = 'lists'; ui.tab = 'compare'; render()`);
    const names = () => page.$$eval('.estimate-reference .nm', nodes => nodes.map(node => node.textContent));
    const status = () => page.textContent('#estimate-status');
    const path = async choice => {
        if (await page.locator('[data-act=estimate-cancel]').count())
            await page.click('[data-act=estimate-cancel]');
        await page.click(`[data-act=estimate-path][data-v=${choice}]`);
    };
    const own = async (query, id, kind = 'classic') => {
        if (!await page.locator('#est-own-q').count())
            await path('own');
        await page.click(`[data-act=estimate-kind][data-v=${kind}]`);
        await page.fill('#est-own-q', query);
        return page.locator(`#estimate-own [data-id=${id}]`);
    };
    for (const [width, height] of [[1440, 900], [1024, 768], [844, 390], [390, 844], [320, 640]]) {
        for (const [theme, lang] of [['nebula', 'es'], ['porcelain', 'en']]) {
            const label = `${width}x${height} ${theme}`;
            await page.setViewportSize({ width, height });
            await page.evaluate(`ui.theme = '${theme}'; ui.lang = '${lang}'`);
            await seed();
            await page.click('[data-act=compare-view][data-v=estimate]');
            check(await page.locator('[data-act=compare-view][data-v=estimate][aria-pressed=true]').count() == 1, `${label}: the view does not change`);
            check((await page.textContent('.estimate-note')).includes(lang == 'es' ? 'no una dificultad oficial' : 'not an official'), `${label}: the result passes for an official rating`);

            // The two paths come first; Cancel goes back to them.
            check(await page.locator('.estimate-choice').count() == 2 && await page.locator('#gdq, #est-own-q').count() == 0, `${label}: the paths are not offered first`);
            await path('scratch');
            await page.click('[data-act=estimate-cancel]');
            check(await page.locator('.estimate-choice').count() == 2 && await page.evaluate(() => document.activeElement.matches('.estimate-choice')), `${label}: Cancel does not return to the paths`);

            // Ranked level of the profile, found by name.
            await (await own('classic level 12', 'c12')).press('Enter');
            check((await names()).join() == 'Classic level 13,Classic level 11,Classic level 14,Classic level 10,Classic level 15', `${label}: ${await names()}`);
            check(await page.locator('#estimate-metrics').count() == 0, `${label}: a recorded level asks for figures`);
            check(await page.evaluate(() => document.activeElement.matches('[data-act=estimate-clear]')), `${label}: choosing a level loses the focus`);
            check((await page.textContent('.estimate-target')).includes('#13'), `${label}: the target does not show its place`);

            // Explore both ways and back; the target stays.
            await page.locator('[data-act=estimate-page][data-v="1"]').press('Enter');
            const higher = await names();
            check(higher.length == 5 && !higher.includes('Classic level 13') && higher.every(name => +name.split(' ')[2] > 12), `${label}: higher references are wrong ${higher}`);
            for (let step = 0; step < 6 && !await page.locator('.estimate-explorer button').last().isDisabled(); step++)
                await page.locator('.estimate-explorer button').last().press('Enter');
            check((await names()).includes('Classic level 29') && await page.evaluate(() => document.activeElement.closest('.estimate-explorer')), `${label}: the highest level or the focus is lost ${await names()}`);
            await page.evaluate("document.querySelector('[data-act=estimate-page][data-v=\"0\"]').click(); document.querySelector('[data-act=estimate-page][data-v=\"-1\"]').click()");
            check((await names()).every(name => +name.split(' ')[2] < 12), `${label}: lower references are wrong ${await names()}`);
            check((await page.textContent('.estimate-target .nm')) == 'Classic level 12', `${label}: exploring changes the target`);

            // Unplaced level, by ID.
            await page.click('[data-act=estimate-clear]');
            check(await page.evaluate(() => document.activeElement.id == 'est-own-q'), `${label}: clearing the target loses the focus`);
            await (await own('1027', 'c27')).click();
            check((await page.textContent('.estimate-target')).includes(lang == 'es' ? 'Sin colocar' : 'Unplaced'), `${label}: an unplaced target is not marked`);

            // New level, with typed figures that survive a redraw of the whole screen.
            await path('scratch');
            await page.fill('#gdq', 'new challenge');
            await page.locator('[data-act=gdpick]').first().waitFor();
            await page.evaluate(() => { document.querySelector('[data-act=gdpick]').click(); });
            check((await status()).length > 10 && (await names()).length == 0, `${label}: an estimate without figures`);
            const attempts = page.locator('#est-attempts');
            await attempts.focus();
            await page.keyboard.type('5000');
            check(await page.evaluate(() => document.activeElement.id == 'est-attempts'), `${label}: typing loses the focus`);
            check((await names()).length == 5 && /(intentos registrados|attempts recorded)\.$/.test(await status()), `${label}: attempts alone give no estimate: ${await status()}`);
            await page.locator('#fm-tT_h').focus();
            await page.keyboard.type('6');
            await page.locator('#fm-tT_m').focus();
            await page.keyboard.press('ArrowUp');
            check((await page.inputValue('#fm-tT_m')) == '1' && (await names()).length == 5, `${label}: the time fields do not work`);
            check((await names())[0] == 'Classic level 10', `${label}: wrong closest reference ${await names()}`);
            await page.keyboard.press('Enter');
            await page.evaluate('render()');
            check((await page.inputValue('#est-attempts')) == '5000' && (await page.inputValue('#fm-tT_h')) == '06' && (await names())[0] == 'Classic level 10', `${label}: a redraw loses the typed figures`);
            await page.fill('#est-attempts', '-3');
            check((await names()).length == 0, `${label}: a negative figure gives an estimate`);
            await page.fill('#est-attempts', '0');
            await page.fill('#fm-tT_h', '0');
            await page.fill('#fm-tT_m', '0');
            check((await names())[0] == 'Classic level 0', `${label}: zero is not a value`);
            check(await page.evaluate("JSON.parse(localStorage.gdp).profs[store.cur].data.levels.length == 32 && !localStorage.gdp.includes('New challenge')"), `${label}: estimating saves something`);

            // Only the missing figure is asked for, and only the same mode counts.
            await (await own('half', 'half')).click();
            check(await page.locator('#est-attempts').count() == 0 && await page.locator('#fm-tT_h').count() == 1, `${label}: it does not ask for the missing figure only`);
            await page.fill('#est-own-q', 'platform');
            check(await page.locator('#estimate-own [data-id=p0]').count() == 0, `${label}: the Classic search lists a Platformer level`);
            await (await own('platform', 'p0', 'platform')).click();
            check((await names()).length == 0 && (await status()).includes('3'), `${label}: another mode is used as a reference`);

            await (await own('classic level 12', 'c12')).click();
            const layout = await page.evaluate(() => ({
                sideways: document.documentElement.scrollWidth - innerWidth, inner: document.querySelector('.estimate').scrollWidth - document.querySelector('.estimate').clientWidth,
                small: [...document.querySelectorAll('.estimate-explorer button, .estimate-target > button, #estimate-own button, .estimate-path > button, .estimate-choice, .compare-views button')].filter(node => node.getBoundingClientRect().height < 40).length,
                clipped: [...document.querySelectorAll('.estimate-reference dd, .estimate-reference .nm')].filter(node => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow != 'hidden').length
            }));
            check(layout.sideways <= 0 && layout.inner <= 0 && !layout.small && !layout.clipped, `${label}: layout ${JSON.stringify(layout)}`);
            await page.locator('.estimate-explorer').scrollIntoViewIfNeeded();
            check(await page.locator('.estimate-explorer').isVisible(), `${label}: the explorer cannot be reached`);
            await page.click('[data-act=compare-view][data-v=lists]');
            check(await page.locator('.compare-panel').count() == 1, `${label}: the comparison does not come back`);
            await page.click('[data-act=compare-view][data-v=estimate]');
            check((await page.textContent('.estimate-target .nm')) == 'Classic level 12', `${label}: switching views forgets the target`);
        }
    }
    return 'passed';
}
