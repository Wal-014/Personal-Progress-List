/* global document, getComputedStyle, innerHeight, innerWidth, requestAnimationFrame */

/**
 * The Compare screen opens from the sidebar with its own title; both searches and the comparison stay in view while the levels scroll,
 * search, slots, cards and keyboard work as they did in Statistics, and Statistics keeps its rankings. Pass this to the browser runner.
 */
export default async function checkCompare(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    await page.route(/levelthumbs/, route => route.abort());
    const seed = () => page.evaluate(`closeModal(); profile = emptyProfile();
        profile.levels = Array.from({ length: 60 }, (_, i) => ({ id: 'c' + i, name: 'Classic level ' + i, kind: 'classic', levelId: String(1000 + i), diff: 'Extreme Demon', attN: i % 7 ? 100 + i : null, tN: 3600 + i * 60, enj: i % 11, tags: [], deaths: {} }))
            .concat(Array.from({ length: 3 }, (_, i) => ({ id: 'p' + i, name: 'Platform level ' + i, kind: 'platform', attN: i, tags: [], deaths: {} })));
        profile.order = { classic: profile.levels.slice(0, 50).map(level => level.id).reverse(), platform: ['p1'] };
        ui.comparison = { ...ui.comparison, kind: 'classic', slots: [null, null], target: null }; ui.tab = 'home'; ui.wl = null; ui.sel = null; render()`);
    const open = async tab => {
        if (await page.evaluate(() => document.querySelector('#shell-menu').getClientRects().length))
            await page.click('#shell-menu');
        await page.click(`#shell-sidebar [data-act=tab][data-v=${tab}]`);
    };
    const slots = () => page.evaluate('[...ui.comparison.slots]');
    const same = async (expected, message) => check(JSON.stringify(await slots()) == JSON.stringify(expected), `${message}: ${JSON.stringify(await slots())}`);
    const active = selector => page.evaluate(css => !!document.activeElement?.matches(css), selector);
    for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768], [1100, 560], [844, 390], [390, 844], [320, 640]]) {
        for (const [theme, lang] of [['nebula', 'es'], ['porcelain', 'en']]) {
            const label = `${width}x${height} ${theme}`;
            await page.setViewportSize({ width, height });
            await page.evaluate(`ui.theme = '${theme}'; ui.lang = '${lang}'`);
            await seed();
            await open('compare');
            check((await page.textContent('#screen-title')).trim() == (lang == 'es' ? 'Comparar' : 'Compare'), `${label}: the page title is wrong`);
            check(await page.locator('#shell-sidebar [data-v=compare][aria-current=page]').count() == 1, `${label}: the sidebar does not mark Compare`);
            check(await page.locator('.compare-list [data-act=compare-pick]').count() == 60, `${label}: the Classic levels are missing`);
            check(await page.locator('.compare-list .stat-position').first().textContent() == '#1', `${label}: the levels are not in ranking order`);

            const card = index => page.locator(`.compare-list li:nth-child(${index}) [data-act=compare-pick]`);
            await card(1).click();
            await card(3).click();
            await same(['c49', 'c47'], `${label}: cards do not fill the slots`);
            check(await page.locator('.compare-row').count() == 3 && await page.locator('.compare-difficulty').count() == 1, `${label}: the comparison is incomplete`);
            check(await active('[data-act=compare-pick][data-id=c47]'), `${label}: picking a card drops the keyboard focus`);

            // The last level is reachable and the comparison is still on screen there.
            await page.evaluate(() => {
                const list = document.querySelector('.compare-list');
                const scroller = getComputedStyle(list).overflowY == 'visible' ? document.scrollingElement : list;
                scroller.scrollTop = 99999;
            });
            await page.waitForTimeout(80);
            await page.evaluate(() => { document.querySelector('.compare-list li:last-child').scrollIntoView({ block: 'end' }); });
            await page.waitForTimeout(80);
            const pinned = await page.evaluate(() => {
                const panel = document.querySelector('.compare-panel').getBoundingClientRect(), last = document.querySelector('.compare-list li:last-child').getBoundingClientRect();
                const inputs = [...document.querySelectorAll('.compare-slot input')].map(input => input.getBoundingClientRect());
                return { top: panel.top, bottom: panel.bottom, height: panel.height, lastTop: last.top, lastBottom: last.bottom, inputs: inputs.every(box => box.top >= -1 && box.bottom <= innerHeight && box.width > 60),
                    results: document.querySelector('.compare-results').getBoundingClientRect().bottom <= innerHeight + 1, sideways: document.documentElement.scrollWidth - innerWidth,
                    panelSideways: document.querySelector('.compare-panel').scrollWidth - document.querySelector('.compare-panel').clientWidth };
            });
            check(pinned.top >= -1 && pinned.inputs && pinned.results, `${label}: the comparison leaves the screen ${JSON.stringify(pinned)}`);
            check(pinned.lastTop >= pinned.bottom - 1 && pinned.lastBottom <= height + 1, `${label}: the last level cannot be seen under the comparison ${JSON.stringify(pinned)}`);
            check(pinned.height <= height * 0.62, `${label}: the pinned comparison takes ${Math.round(pinned.height / height * 100)}% of the screen`);
            check(pinned.sideways <= 0 && pinned.panelSideways <= 0, `${label}: sideways scrolling`);

            const place = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.querySelector('.compare-list li:nth-child(58)').getBoundingClientRect().top)))));
            const before = await place();
            await page.evaluate(() => { document.querySelector('.compare-list li:nth-child(58) button').click(); });
            const after = await place();
            check(Math.abs(after - before) < 3, `${label}: picking a level moves the list by ${after - before}px`);
            await page.evaluate(() => { document.querySelector('.compare-list li:nth-child(58) button').click(); });

            // Search, keyboard, target, replace, clear and duplicates.
            await page.locator('#compare-search-1').fill('level 12');
            await page.waitForFunction(() => document.querySelectorAll('.compare-slot.compare-2 .compare-options button').length == 1);
            const option = page.locator('.compare-slot.compare-2 .compare-options button');
            check(await option.evaluate(node => { const box = node.getBoundingClientRect(); return document.elementFromPoint(box.left + 8, box.top + box.height / 2) == node; }), `${label}: the suggestions are covered`);
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Enter');
            await same(['c49', 'c12'], `${label}: the keyboard does not pick a suggestion`);
            check(await active('[data-act=compare-clear][data-v="1"]'), `${label}: focus is lost after picking a suggestion`);
            await page.locator('#compare-search-0').focus();
            check(await page.locator('.compare-slot.compare-1.is-target').count() == 1, `${label}: a focused search is not the target`);
            await page.evaluate(() => { document.querySelector('[data-act=compare-pick][data-id=c5]').click(); });
            await same(['c5', 'c12'], `${label}: the target slot is not replaced`);
            await page.evaluate("document.querySelector('[data-act=compare-pick][data-id=c12]').click()");
            await same(['c5', null], `${label}: a chosen card does not toggle off`);
            await page.locator('#compare-search-1').fill('Classic level 5 · ID 1005');
            await same([null, 'c5'], `${label}: the same level fills both slots`);
            await page.locator('#compare-search-0').fill('1014');
            await page.evaluate(() => { document.querySelector('.compare-slot.compare-1 .compare-options button').click(); });
            await same(['c14', 'c5'], `${label}: the ID search fails`);
            check(await page.locator('.compare-value').first().textContent() == '-', `${label}: a missing value is not a dash`);
            await page.locator('#compare-search-0').fill('zzzz');
            check(await page.locator('.compare-empty').count() == 1, `${label}: the search with no matches says nothing`);
            await page.locator('#compare-search-0').fill('');
            await page.evaluate("document.querySelector('[data-act=compare-clear][data-v=\"0\"]').click()");
            await same([null, 'c5'], `${label}: clearing a slot changes the other`);
            check(await active('#compare-search-0'), `${label}: clearing a slot loses the focus`);

            await page.locator('[data-act=compare-kind][data-v=platform]').click();
            await same([null, null], `${label}: changing the mode keeps levels of the other one`);
            check(await page.locator('.compare-list [data-act=compare-pick]').count() == 3 && await active('[data-act=compare-kind][data-v=platform]'), `${label}: the Platformer levels or the focus are missing`);

            await open('stats');
            check(await page.locator('[data-act^=compare], .compare-panel').count() == 0, `${label}: Statistics still has the comparison`);
            check(await page.locator('.kpi').count() == 4 && await page.locator('#timeline-well').count() == 1 && await page.locator('.side .well').count() == 2, `${label}: Statistics lost a section`);
            check(await page.locator('.stat-card').count() == 10, `${label}: the Top 10 is missing`);
            await page.locator('[data-act=ranking-all]').click();
            await page.locator('[data-act=ranking-metric][data-v=time]').click();
            await page.locator('[data-act=ranking-order]').click();
            check(await page.locator('.stat-card').count() == 60 && await page.locator('.stat-card .nm').first().textContent() == 'Classic level 0', `${label}: the ranking filters fail`);
            await page.locator('[data-act=ranking-order]').click();
            await page.locator('[data-act=ranking-metric][data-v=att]').click();
            await page.locator('[data-act=ranking-all]').click();
        }
    }
    return 'passed';
}
