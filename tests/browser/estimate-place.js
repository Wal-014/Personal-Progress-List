/* global document, getComputedStyle, innerHeight, innerWidth */

/**
 * The estimator places an unplaced level, moves a ranked one after a confirmation, hands a new one to the normal Add form and opens the
 * right list with the level in view; read-only profiles cannot place anything. Pass this to the browser runner.
 */
export default async function checkEstimatePlace(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    await page.route(/levelthumbs/, route => route.abort());
    await page.route(/ppl-level-relay/, route => route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ levels: [{ levelId: '777', name: 'New challenge', creator: 'Someone', diff: 'Insane Demon', rating: 'epic', kind: 'platform', downloads: 10 }], more: false }) }));
    const seed = () => page.evaluate(`closeModal(); viewing = null; profile = store.profs[store.cur].data = emptyProfile();
        for (const [kind, letter] of [['classic', 'c'], ['platform', 'p']])
            profile.levels.push(...Array.from({ length: 40 }, (_, i) => ({ id: letter + i, name: kind + ' level ' + i, kind, levelId: letter == 'c' ? String(1000 + i) : String(2000 + i), diff: 'Extreme Demon', attN: 1000 + i * 400, tN: 3600 + i * 1800, tags: ['T'], notes: 'note ' + i, deaths: { 50: i } })));
        profile.tags = [{ name: 'T', color: '#00e5ff' }];
        profile.order = { classic: profile.levels.slice(0, 35).map(level => level.id), platform: profile.levels.slice(40, 75).map(level => level.id) };
        save(); ui.estimate = emptyEstimate(); ui.compareView = 'estimate'; ui.tab = 'compare'; ui.sel = null; ui.edit = 0; ui.q = 'zzz'; ui.listSort = 'name'; render()`);
    const order = kind => page.evaluate(`[...profile.order.${kind}]`);
    // The background ranking sync may fill these positions at any time.
    const record = id => page.evaluate(`JSON.stringify({ ...findLevel('${id}'), ar: 0, gdl: 0 })`);
    const path = async choice => {
        if (await page.locator('[data-act=estimate-back]').count())
            await page.click('[data-act=estimate-back]');
        await page.click(`[data-act=estimate-path][data-v=${choice}]`);
    };
    const pick = async (query, id) => {
        await path('own');
        await page.click(`[data-act=estimate-kind][data-v=${id.startsWith('p') ? 'platform' : 'classic'}]`);
        await page.fill('#est-own-q', query);
        await page.locator(`#estimate-own [data-id=${id}]`).click();
    };
    const submit = () => page.evaluate(() => document.querySelector('#estimate-place').requestSubmit());
    const revealed = async (kind, id, rank, label) => {
        await page.waitForFunction(value => document.querySelector(`.lv[data-id="${value}"]`)?.classList.contains('sel'), id);
        await page.waitForTimeout(600);
        const state = await page.evaluate(value => {
            const card = document.querySelector(`.lv[data-id="${value}"]`), box = card.getBoundingClientRect();
            return { tab: document.querySelector('.mode-switch [aria-pressed=true]').dataset.v, rank: card.querySelector('.rk').getAttribute('aria-label'), visible: box.height > 0 && box.top >= -1 && box.bottom <= innerHeight + 1,
                focused: document.activeElement == card, search: document.querySelector('#q').value, toast: document.querySelector('#toast').textContent };
        }, id);
        check(state.tab == kind && state.visible && state.focused && !state.search, `${label}: the level is not shown in its list ${JSON.stringify(state)}`);
        check(state.rank.startsWith('#' + rank + ' '), `${label}: rank ${state.rank} instead of #${rank}`);
        check(state.toast.includes('#' + rank), `${label}: the result is not announced: ${state.toast}`);
    };
    const answer = async ok => {
        await page.waitForFunction(() => document.querySelector('dialog[open] [data-r]'));
        await page.evaluate(value => { document.querySelector(`dialog[open] [data-r="${value}"]`).click(); }, ok ? '1' : '0');
        await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    };
    for (const [width, height] of [[1440, 900], [1024, 768], [844, 390], [390, 844], [320, 640]]) {
        for (const [theme, lang] of [['nebula', 'es'], ['porcelain', 'en']]) {
            const label = `${width}x${height} ${theme}`;
            await page.setViewportSize({ width, height });
            await page.evaluate(`ui.theme = '${theme}'; ui.lang = '${lang}'`);

            // Unplaced: a similar card gives its position, which stays while the shortcuts are used.
            await seed();
            await pick('classic level 37', 'c37');
            const use = page.locator('.estimate-ranking .estimate-card.is-similar').first();
            check(await use.count() == 1, `${label}: the ranking does not mark the similar levels`);
            const rank = await use.getAttribute('data-v');
            await use.focus();
            await page.keyboard.press('Enter');
            check((await page.inputValue('#est-position')) == rank && await use.getAttribute('aria-pressed') == 'true' && await page.evaluate(() => document.activeElement.matches('.estimate-card')),
                `${label}: a card does not give its place`);
            await page.locator('[data-act=estimate-jump]').first().click();
            check((await page.inputValue('#est-position')) == rank, `${label}: a shortcut changes the position`);
            const limits = await page.evaluate(() => [document.querySelector('#est-position').min, document.querySelector('#est-position').max]);
            check(limits.join() == '1,36', `${label}: limits ${limits}`);
            for (const bad of ['0', '37', '', '1.5']) {
                await page.fill('#est-position', bad);
                await submit();
                check(await page.evaluate(() => !!document.querySelector('#estimate-place')) && (await order('classic')).length == 35, `${label}: position "${bad}" is accepted`);
            }
            await page.fill('#est-position', '20');
            const before = await record('c37');
            await page.focus('#est-position');
            await page.keyboard.press('Enter');
            await revealed('classic', 'c37', 20, `${label} unplaced`);
            const placed = await order('classic');
            check(placed.length == 36 && placed[19] == 'c37' && placed.filter(id => id == 'c37').length == 1 && await record('c37') == before, `${label}: the level is duplicated or changed`);

            // Ranked: confirmation, cancel, move.
            await seed();
            await pick('platform level 30', 'p30');
            await page.fill('#est-position', '2');
            const ranked = await record('p30');
            await submit();
            await answer(false);
            check((await order('platform')).indexOf('p30') == 30 && await page.evaluate(() => !!document.querySelector('#estimate-place')), `${label}: cancelling moves the level`);
            await submit();
            await answer(true);
            await revealed('platform', 'p30', 2, `${label} ranked`);
            check((await order('platform')).length == 35 && await record('p30') == ranked && (await order('classic')).length == 35, `${label}: moving changes something else`);

            // New: the normal Add form, with its details and position but without figures.
            await seed();
            await path('scratch');
            await page.fill('#gdq', 'new challenge');
            await page.locator('[data-act=gdpick]').first().waitFor();
            await page.evaluate(() => { document.querySelector('[data-act=gdpick]').click(); });
            await page.fill('#est-attempts', '5000');
            await page.fill('#fm-tT_h', '6');
            await page.fill('#est-position', '7');
            await submit();
            await page.waitForFunction(() => document.querySelector('dialog[open] #fm'));
            const form = await page.evaluate(() => {
                const { elements } = document.querySelector('dialog[open] #fm');
                return { name: elements.name.value, id: elements.lid.value, kind: elements.kind.value, pos: elements.pos.value, max: elements.pos.max, figures: ['attN', 'attC', 'tN_h', 'tP_h', 'tPC_h'].map(field => elements[field].value).join(''),
                    focus: document.activeElement.id, behind: document.querySelector('.mode-switch [aria-pressed=true]').dataset.v, duplicated: document.querySelectorAll('#gdq').length };
            });
            check(JSON.stringify(form) == JSON.stringify({ name: 'New challenge', id: '777', kind: 'platform', pos: '7', max: '36', figures: '', focus: 'fm-attN', behind: 'platform', duplicated: 1 }), `${label}: the Add form ${JSON.stringify(form)}`);
            await page.fill('dialog[open] #fm-attN', '4200');
            await page.evaluate(() => document.querySelector('dialog[open] #fm').requestSubmit());
            const id = await page.evaluate("profile.levels.at(-1).id");
            await revealed('platform', id, 7, `${label} new`);
            check(await page.evaluate("profile.levels.filter(level => level.levelId == '777').length") == 1 && await page.evaluate("profile.levels.at(-1).attN") == 4200, `${label}: the new level is wrong`);

            // Added meanwhile: the open form refuses to add it twice.
            await seed();
            await page.evaluate("ui.estimate = { ...emptyEstimate(), path: 'scratch', level: { name: 'New challenge', levelId: '777', kind: 'platform' }, attempts: '5000', seconds: 18000, position: '3' }; render()");
            await submit();
            await page.waitForFunction(() => document.querySelector('dialog[open] #fm'));
            await page.evaluate("profile.levels.push({ id: 'late', name: 'New challenge', kind: 'platform', levelId: '777', tags: [], deaths: {} }); document.querySelector('dialog[open] #fm').requestSubmit()");
            check(await page.evaluate("profile.levels.filter(level => level.levelId == '777').length") == 1 && await page.evaluate(() => !!document.querySelector('dialog[open] #fm')), `${label}: a duplicate is saved`);

            // Layout and read-only profiles.
            await seed();
            await pick('classic level 12', 'c12');
            await page.locator('.estimate-place').scrollIntoViewIfNeeded();
            const layout = await page.evaluate(() => ({
                sideways: document.documentElement.scrollWidth - innerWidth, inner: document.querySelector('.estimate').scrollWidth - document.querySelector('.estimate').clientWidth,
                small: [...document.querySelectorAll('.estimate-place button, .estimate-place input, .estimate-card, [data-act=estimate-jump]')].filter(node => node.getBoundingClientRect().height < 44).length,
                overlap: [...document.querySelectorAll('.estimate-card')].filter(row => [...row.children].some((a, i) => [...row.children].slice(i + 1).some(b => {
                    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
                    return x.right > y.left + 1 && y.right > x.left + 1 && x.bottom > y.top + 1 && y.bottom > x.top + 1;
                }))).length, display: getComputedStyle(document.querySelector('.estimate-place')).display
            }));
            check(layout.sideways <= 0 && layout.inner <= 0 && !layout.small && !layout.overlap && layout.display == 'grid', `${label}: layout ${JSON.stringify(layout)}`);
            await page.evaluate("viewing = { username: 'someone', identity: { display_name: 'Someone' } }; render()");
            check(await page.locator('.estimate-card').count() == 35 && await page.locator('#estimate-place, [data-act=estimate-use]').count() == 0, `${label}: a read-only profile can place levels`);
            await page.evaluate('viewing = null; render()');
        }
    }
    return 'passed';
}
