/* global document, getComputedStyle, innerHeight, requestAnimationFrame */

/**
 * On desktop the list column scrolls its controls and cards together while the headers and the detail stay put, and Back to top sits in
 * the column's corner and returns it to the start. Pass this to the browser runner with any profile open.
 */
export default async function checkDesktopListScroll(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const seed = (tab, count) => page.evaluate(`closeModal(); ui.levelSelection = null; profile = emptyProfile();
        profile.levels = Array.from({ length: ${count} }, (_, i) => ({ id: 'l' + i, name: 'Level ' + i, kind: '${tab}', tags: ['Tag ' + i % 9], deaths: {}, notes: 'Line. '.repeat(400) }));
        profile.order.${tab} = profile.levels.slice(0, ${count} - 2).map(level => level.id);
        ui.tab = '${tab}'; ui.sel = null; ui.edit = 0; resetListFilters(); render(); document.querySelector('.lcol').scrollTop = 0`);
    const scrollTo = top => page.evaluate(y => new Promise(resolve => {
        document.querySelector('.lcol').scrollTop = y;
        requestAnimationFrame(() => requestAnimationFrame(resolve));
    }), top);
    const state = () => page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const pane = box('.lcol'), button = document.querySelector('#back-top'), corner = button.getBoundingClientRect();
        const last = box('#lw > .lv:last-child');
        return {
            scrollTop: document.querySelector('.lcol').scrollTop, header: box('.shell-header').top, title: box('#screen-title').bottom,
            controls: box('.list-view').bottom - pane.top, search: box('#q').bottom - pane.top, add: box('.list-add').bottom - pane.top, selection: box('#list-actions').bottom - pane.top,
            firstVisibleCards: [...document.querySelectorAll('#lw .lv')].filter(card => card.getBoundingClientRect().top >= pane.top - 1 && card.getBoundingClientRect().bottom <= pane.bottom + 1).length,
            listScroller: getComputedStyle(document.querySelector('#lw')).overflowY, pageScrolls: document.scrollingElement.scrollHeight > innerHeight + 1,
            sideways: document.querySelector('.lcol').scrollWidth - document.querySelector('.lcol').clientWidth,
            button: !button.hidden && getComputedStyle(button).display != 'none',
            inside: corner.left > pane.left && corner.right <= pane.right && corner.bottom <= pane.bottom && pane.bottom - corner.bottom < 60,
            lastClear: last.bottom <= corner.top
        };
    });
    const hiddenSoon = hidden => page.waitForFunction(value => document.querySelector('#back-top').hidden == value, hidden, { timeout: 3000 });
    for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768], [1100, 560], [960, 600]]) {
        for (const tab of ['classic', 'platform']) {
            const label = `${width}x${height} ${tab}`;
            await page.setViewportSize({ width, height });
            await seed(tab, 40);
            const top = await state();
            check(top.listScroller == 'visible' && !top.pageScrolls && !top.sideways, `${label}: nested or sideways scrolling ${JSON.stringify(top)}`);
            check(!top.button, `${label}: the button shows at the top`);

            await page.click('[data-act=list-select]');
            await page.click('#lst .lv:nth-child(1)');
            await scrollTo(700);
            await hiddenSoon(false);
            const down = await state();
            check(down.header == top.header && down.title == top.title, `${label}: the headers move`);
            check(Math.max(down.controls, down.search, down.add, down.selection) <= 0, `${label}: the list controls stay on screen`);
            check(down.firstVisibleCards > top.firstVisibleCards, `${label}: the cards gain no space (${top.firstVisibleCards} to ${down.firstVisibleCards})`);
            check(down.button && down.inside, `${label}: the button is not in the pane's lower corner`);
            await page.click('#back-top');
            await page.waitForFunction(() => document.querySelector('.lcol').scrollTop == 0, null, { timeout: 3000 });
            await hiddenSoon(true);
            check(await page.evaluate(() => document.activeElement.id == 'q'), `${label}: focus does not land on the list controls`);
            check(await page.evaluate(() => document.querySelectorAll('.lv[aria-pressed=true]').length) == 1, `${label}: the bulk selection is lost`);
            await page.click('[data-act=list-select]');

            await scrollTo(99999);
            check((await state()).lastClear, `${label}: the button covers the last card`);

            await scrollTo(600);
            await page.evaluate(() => { document.querySelector('#lst .lv:nth-child(9)').click(); });
            check((await state()).scrollTop == 600, `${label}: opening a level moves the list`);
            await page.evaluate(() => { document.querySelector('.rcol').scrollTop = 200; });
            check((await state()).scrollTop == 600 && await page.evaluate(() => document.querySelector('.rcol').scrollTop) == 200, `${label}: the detail does not scroll on its own`);
            await page.evaluate('render()');
            check((await state()).scrollTop == 600, `${label}: a redraw moves the list`);
            await page.evaluate(() => { document.querySelector('[data-act=lvclose]').click(); });
            check((await state()).scrollTop == 600, `${label}: closing a level moves the list`);

            await page.evaluate(() => { document.querySelector('[data-act=pause]').click(); });
            check(!(await state()).button, `${label}: the button stays over a dialog`);
            await page.evaluate('closeModal()');
            if (width < 1280) {
                await page.evaluate('setDrawer(true)');
                check(!(await state()).button, `${label}: the button stays over the navigation drawer`);
                await page.evaluate('setDrawer(false)');
            }

            await scrollTo(0);
            await page.evaluate(() => { document.querySelector('.lh .ms summary').click(); });
            await page.waitForTimeout(250);
            const menu = await page.evaluate(() => {
                const menuBox = document.querySelector('.lh .msp').getBoundingClientRect(), pane = document.querySelector('.lcol').getBoundingClientRect();
                return { fits: menuBox.bottom <= pane.bottom && menuBox.right <= pane.right && menuBox.left >= pane.left, height: menuBox.height };
            });
            check(menu.fits && menu.height > 80, `${label}: the filter menu is clipped by the pane ${JSON.stringify(menu)}`);
            await page.keyboard.press('Escape');

            await page.locator('#q').pressSequentially('Level 3');
            check((await state()).search > 0, `${label}: typing scrolls the search away`);
            await page.evaluate(() => { document.querySelector('.lv').click(); });
            await page.fill('#q', '');
            check((await state()).search > 0, `${label}: clearing the search scrolls it away`);

            await page.evaluate(() => { document.querySelector('#lst .lv:nth-child(12)').focus(); });
            const before = await page.evaluate(`profile.order.${tab}.indexOf('l11')`);
            await page.keyboard.press('Alt+ArrowUp');
            check(await page.evaluate(`profile.order.${tab}.indexOf('l11')`) == before - 1, `${label}: keyboard reordering fails`);
            check(await page.evaluate(() => {
                const card = document.activeElement.getBoundingClientRect(), pane = document.querySelector('.lcol').getBoundingClientRect();
                return document.activeElement.matches('.lv') && card.top >= pane.top && card.bottom <= pane.bottom;
            }), `${label}: the moved card is out of sight`);

            await seed(tab, 3);
            check(!(await state()).button, `${label}: a short list shows the button`);
        }
    }

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed('classic', 40);
    await scrollTo(900);
    await hiddenSoon(false);
    check(await page.evaluate(() => { document.querySelector('#back-top').click(); return document.querySelector('.lcol').scrollTop; }) == 0, 'reduced motion: the return is animated');
    await page.emulateMedia({ reducedMotion: null });

    await seed('classic', 40);
    const handle = await page.evaluate(() => {
        const card = document.querySelector('#lst .lv').getBoundingClientRect(), pane = document.querySelector('.lcol').getBoundingClientRect();
        return { x: card.left + card.width / 2, y: card.top + card.height / 2, bottom: pane.bottom - 10 };
    });
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, handle.y + 30, { steps: 4 });
    await page.mouse.move(handle.x, handle.bottom, { steps: 12 });
    await page.waitForFunction(() => document.querySelector('.lcol').scrollTop > 150, null, { timeout: 5000 });
    await page.mouse.up();
    check(await page.evaluate("profile.order.classic[0] != 'l0' && profile.order.classic.includes('l0') && profile.order.classic.length == 38"), 'drag and drop: the dragged card was not moved');
    return 'passed';
}
