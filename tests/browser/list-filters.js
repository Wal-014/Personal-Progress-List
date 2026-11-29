/* global document, getComputedStyle, profile */

/**
 * The list filters and display order fit every width without clipping, keep saved ranks, block reordering and clear back to the ranking.
 * Pass this to the browser runner with a Classic list of at least three ranked levels open.
 */
export default async function checkListFilters(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    for (const lang of ['es', 'en']) {
        for (const width of [320, 360, 390, 420, 480, 768, 1440]) {
            for (const order of ['rank', 'name', 'diff', 'rate']) {
                const label = `${lang} ${width} ${order}`;
                await page.setViewportSize({ width, height: 800 });
                await page.evaluate(`ui.lang = '${lang}'; ui.tab = 'classic'; ui.sel = null; resetListFilters(); ui.diffFilter = ['Extreme Demon']; ui.listSort = '${order}'; render()`);
                const layout = await page.evaluate(() => {
                    const select = document.querySelector('#listsort'), style = getComputedStyle(select);
                    const probe = Object.assign(document.createElement('span'), { textContent: select.selectedOptions[0].textContent });
                    probe.style.cssText = `position: absolute; font: ${style.font}`;
                    document.body.append(probe);
                    const text = probe.getBoundingClientRect().width;
                    probe.remove();
                    const arrow = 20, room = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - arrow;
                    const clear = document.querySelector('.lh .list-clear').getBoundingClientRect();
                    return { text, room, clear: [clear.width, clear.height], overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
                });
                check(layout.text <= layout.room, `${label}: the order picker clips its text (${Math.round(layout.text)} > ${Math.round(layout.room)})`);
                check(layout.clear.every(size => size >= 44), `${label}: the clear button is smaller than 44px`);
                check(!layout.overflow, `${label}: the page overflows sideways`);
            }
            await page.click('.lh .ms summary');
            // The first frame of a just-opened panel is laid out at the summary's width; measure once the entrance ends.
            await page.waitForFunction(() => !document.querySelector('.lh .msp').getAnimations().length);
            const truncated = await page.evaluate(() => [...document.querySelectorAll('.lh .msp .filter-label')].filter(label => label.scrollWidth > label.clientWidth + 1).length);
            check(!truncated, `${lang} ${width}: ${truncated} filter options are cut off`);
            await page.keyboard.press('Escape');
        }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate("ui.lang = 'en'; resetListFilters(); render()");
    const saved = await page.evaluate(() => [...profile.order.classic]);
    const ranks = () => page.evaluate(() => [...document.querySelectorAll('#lst .lv .rk')].map(rank => rank.getAttribute('aria-label')));
    const before = await ranks();
    await page.selectOption('#listsort', 'name');
    const sorted = await ranks();
    check(sorted.length == before.length && sorted.some((rank, index) => rank != before[index]), 'sorting by name changes nothing on screen');
    check([...sorted].sort().join() == [...before].sort().join(), 'sorting renumbers the ranks');
    check(await page.evaluate(() => !document.querySelector('#lst .grip') && !document.querySelector('#list-reorder-hint').hidden), 'a sorted list can still be dragged or shows no hint');
    await page.click('.lh [data-act=ct]');
    check(await page.evaluate(() => document.querySelector('#listsort').value == 'rank' && !!document.querySelector('#lst .grip') && document.activeElement.matches('.lh .ms summary')), 'clearing does not restore the ranking, the grips and the focus');
    check(JSON.stringify(await ranks()) == JSON.stringify(before), 'clearing does not restore the ranking order');
    check(JSON.stringify(await page.evaluate(() => profile.order.classic)) == JSON.stringify(saved), 'the saved ranking changed');
}
