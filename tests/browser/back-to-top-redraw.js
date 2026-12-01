/* global document, scrollY */

/** Back to top reaches the start even if the screen is redrawn while it scrolls, and gives way to the user. Pass this to the browser runner. */
export default async function checkBackToTopRedraw(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const position = () => page.evaluate(() => Math.round(document.querySelector('.lcol').scrollTop || scrollY));
    const wait = ms => page.evaluate(time => new Promise(resolve => setTimeout(resolve, time)), ms);
    // A list of 60 levels, scrolled down, with the return to the start on its way.
    const start = async () => {
        await page.evaluate(`profile = emptyProfile(); profile.levels = Array.from({ length: 60 }, (_, i) => ({ id: 'n' + i, name: 'L' + i, kind: 'classic', tags: [], deaths: {} }));
            profile.order.classic = profile.levels.map(level => level.id); ui.tab = 'classic'; ui.sel = null; ui.edit = 0; resetListFilters(); render();
            (scrollingListPane() || document.scrollingElement).scrollTop = 3000`);
        await page.waitForFunction(() => !document.querySelector('#back-top').hidden);
        await page.locator('#back-top').click();
        await wait(60);
        check(await position() > 0, 'the scroll is not animated, so this check proves nothing');
    };
    for (const [width, height] of [[1440, 900], [1100, 560], [390, 844], [844, 390]]) {
        const label = `${width}x${height}`;
        await page.setViewportSize({ width, height });
        for (const redraws of [0, 1, 3]) {
            await start();
            for (let i = 0; i < redraws; i++) {
                await page.evaluate('render()');
                await wait(60);
            }
            await wait(1800);
            check(await position() == 0, `${label}: after ${redraws} redraws it stops at ${await position()}px`);
            check(await page.evaluate(() => document.querySelector('#back-top').hidden), `${label}: the button stays at the start`);
        }
        await page.evaluate('(scrollingListPane() || document.scrollingElement).scrollTop = 2000; render()');
        await wait(600);
        check(await position() == 2000, `${label}: a later redraw moves the list to ${await position()}px`);

        await start();
        await page.mouse.move(width / 4, height / 2);
        await page.mouse.wheel(0, 600);
        await wait(150);
        await page.evaluate('render()');
        await wait(1200);
        check(await position() > 500, `${label}: it keeps going after the user scrolls`);

        await start();
        await page.keyboard.press('Shift');
        await page.evaluate('render()');
        await wait(1200);
        check(await position() > 500, `${label}: it keeps going after the user presses a key`);
    }
    return 'passed';
}
