/* global document, innerWidth, estimateResult, scrollerOf */

/**
 * The estimator finds ranked, unplaced and new levels, asks only for the figures that are missing, shows the whole ranking with the
 * closest references marked, jumps to them and picks a position from a card or the field without losing the target, by mouse,
 * keyboard and on phones. Pass this to the browser runner.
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
    const names = () => page.evaluate(() => estimateResult().closest?.map(reference => reference.level.name) ?? []);
    const centered = (rank, label) => page.waitForFunction(rank => {
        const pane = document.querySelector('.estimate-ranking'), row = pane.querySelector(`[data-rank="${rank}"]`).getBoundingClientRect(), box = pane.getBoundingClientRect();
        return Math.abs((row.top + row.bottom) / 2 - (box.top + box.bottom) / 2) < 6;
    }, rank, { timeout: 3000 }).catch(() => { throw new Error(`${label}: #${rank} is not brought to the middle of the ranking`); });
    const status = () => page.textContent('#estimate-status');
    const path = async choice => {
        if (await page.locator('[data-act=estimate-back]').count())
            await page.click('[data-act=estimate-back]');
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

            // The two paths come first; Back returns to them.
            check(await page.locator('.estimate-choice').count() == 2 && await page.locator('#gdq, #est-own-q').count() == 0, `${label}: the paths are not offered first`);
            await path('scratch');
            await page.click('[data-act=estimate-back]');
            check(await page.locator('.estimate-choice').count() == 2 && await page.evaluate(() => document.activeElement.matches('.estimate-choice')), `${label}: Back does not return to the paths`);

            // Ranked level of the profile, found by name.
            await (await own('classic level 12', 'c12')).press('Enter');
            check((await names()).join() == 'Classic level 13,Classic level 11,Classic level 14,Classic level 10,Classic level 15', `${label}: ${await names()}`);
            check(await page.locator('#estimate-metrics').count() == 0, `${label}: a recorded level asks for figures`);
            check(await page.evaluate(() => document.activeElement.matches('[data-act=estimate-clear]')), `${label}: choosing a level loses the focus`);
            check((await page.textContent('.estimate-target')).includes('#13'), `${label}: the target does not show its place`);

            // The whole ranking in its own order: the similar levels and the level itself are marked, the suggestion is picked.
            const ranking = await page.evaluate(() => [...document.querySelectorAll('.estimate-ranking [data-rank]')].map(row => [+row.dataset.rank, row.firstElementChild.className.replace('obj stat-card estimate-card', '').trim()]));
            check(ranking.length == 25 && ranking.every(([rank], index) => rank == index + 1), `${label}: the ranking is not complete ${ranking.length}`);
            check(ranking.filter(([, marks]) => marks.includes('is-similar')).map(([rank]) => rank).join() == '11,12,14,15,16' && ranking[12][1] == 'is-target' && ranking[13][1] == 'is-similar is-chosen',
                `${label}: marks ${JSON.stringify(ranking.slice(9, 17))}`);
            check((await page.$$eval('[data-act=estimate-jump] b', nodes => nodes.map(node => node.textContent))).join() == '#11–12,#14–16', `${label}: consecutive ranks do not share a shortcut`);

            // A shortcut, by keyboard, brings its levels to the middle of the ranking without moving the page, and marks them.
            await page.evaluate(() => { document.querySelector('.estimate-ranking').scrollTop = 0; });
            const pageTop = () => page.evaluate(() => Math.round(scrollerOf(document.querySelector('.estimate-ranking').parentElement).scrollTop));
            await page.locator('[data-act=estimate-jump]').last().focus();
            const before = await pageTop();
            await page.keyboard.press('Enter');
            await centered(15, label);
            const jumped = await page.evaluate(() => ({ flashing: [...document.querySelectorAll('.estimate-card.is-flash')].map(card => card.parentElement.dataset.rank).join(), current: document.querySelector('[data-act=estimate-jump][aria-current=true] b')?.textContent }));
            check(jumped.flashing == '14,15,16' && jumped.current == '#14–16' && await pageTop() == before, `${label}: the shortcut ${JSON.stringify(jumped)}, page ${before} → ${await pageTop()}`);

            // Picking a card fills the position and says where the level goes; the focus stays in the ranking.
            await page.locator('.estimate-ranking [data-rank="3"] > button').click();
            const picked = await page.evaluate(() => ({ value: document.querySelector('#est-position').value, pressed: [...document.querySelectorAll('.estimate-ranking [aria-pressed=true]')].map(card => card.parentElement.dataset.rank).join(),
                text: document.querySelector('#est-position-place').textContent, focus: document.activeElement.closest('[data-rank]')?.dataset.rank }));
            check(picked.value == '3' && picked.pressed == '3' && picked.focus == '3' && /#3: .*Classic level 1 .*Classic level 2\./.test(picked.text), `${label}: picking a card ${JSON.stringify(picked)}`);

            // Typing a position picks its card and brings it into view.
            await page.fill('#est-position', '20');
            await centered(20, label);
            const typed = await page.evaluate(() => ({ pressed: [...document.querySelectorAll('.estimate-ranking [aria-pressed=true]')].map(card => card.parentElement.dataset.rank).join(), text: document.querySelector('#est-position-place').textContent }));
            check(typed.pressed == '20' && /#20: .*Classic level 19 .*Classic level 20\./.test(typed.text), `${label}: typing a position ${JSON.stringify(typed)}`);
            check((await page.textContent('.estimate-target .nm')) == 'Classic level 12', `${label}: browsing changes the target`);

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
                small: [...document.querySelectorAll('[data-act=estimate-jump], .estimate-target > button, #estimate-own button, .estimate-path > button, .estimate-choice, .compare-views button, .estimate-card')].filter(node => node.getBoundingClientRect().height < 40).length,
                ranking: document.querySelector('.estimate-ranking').scrollWidth - document.querySelector('.estimate-ranking').clientWidth
            }));
            check(layout.sideways <= 0 && layout.inner <= 0 && !layout.small && layout.ranking <= 0, `${label}: layout ${JSON.stringify(layout)}`);
            await page.locator('#estimate-place').scrollIntoViewIfNeeded();
            check(await page.locator('#estimate-place').isVisible(), `${label}: the place cannot be reached`);
            await page.click('[data-act=compare-view][data-v=lists]');
            check(await page.locator('.compare-panel').count() == 1, `${label}: the comparison does not come back`);
            await page.click('[data-act=compare-view][data-v=estimate]');
            check((await page.textContent('.estimate-target .nm')) == 'Classic level 12', `${label}: switching views forgets the target`);
        }
    }
    return 'passed';
}
