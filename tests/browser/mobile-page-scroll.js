/* global document, getComputedStyle, innerHeight, scrollTo, scrollY */

/**
 * On phones and short screens the page scrolls: both headers leave the viewport, the Back to top button appears after one screen and
 * returns to the start, lists, wishlists and statistics reach their end, and a level's detail returns to the list position.
 * On desktop the panes keep scrolling on their own. Pass this to the browser runner with a profile of 40+ Classic levels and a
 * wishlist of 15+ items as its first wishlist.
 */
export default async function checkMobilePageScroll(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const show = (tab, wishlist = null) => page.evaluate(`ui.tab = '${tab}'; ui.wl = ${wishlist ? 'profile.wishlists[0].id' : 'null'}; ui.sel = null; ui.edit = 0; resetListFilters(); render()`);
    const state = () => page.evaluate(() => {
        const button = document.querySelector('#back-top');
        return {
            scrollY, header: document.querySelector('.shell-header').getBoundingClientRect().bottom,
            title: document.querySelector('.page-title')?.getBoundingClientRect().bottom ?? 0,
            button: !button.hidden && getComputedStyle(button).display != 'none'
        };
    });
    // Scroll events reach the page on the next frame, so wait for the button instead of reading it at once.
    const buttonShown = () => page.waitForFunction(() => !document.querySelector('#back-top').hidden, null, { timeout: 2000 }).then(() => true, () => false);
    const scrollToEnd = () => page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight));
    for (const [width, height] of [[390, 844], [375, 667], [844, 390], [932, 430]]) {
        const label = `${width}x${height}`;
        await page.setViewportSize({ width, height });
        await show('classic');
        let now = await state();
        check(now.scrollY == 0 && now.header > 0 && !now.button, `${label}: the list does not open at the top with the headers shown and no button`);
        await page.evaluate(() => scrollTo(0, innerHeight * 1.5));
        now = await state();
        check(now.header <= 0 && now.title <= 0, `${label}: the headers stay on screen after scrolling down`);
        check(await buttonShown(), `${label}: Back to top is missing after one screen of scrolling`);
        await page.evaluate(() => scrollTo(0, scrollY - 40));
        check((await state()).header <= 0, `${label}: a small upward scroll brings the header back`);
        await page.click('#back-top');
        await page.waitForFunction(() => scrollY == 0);
        now = await state();
        check(now.header > 0 && now.title > 0, `${label}: Back to top does not reveal both headers`);
        await page.waitForFunction(() => document.querySelector('#back-top').hidden);
        check(await page.evaluate(() => document.activeElement.id == 'screen-title'), `${label}: Back to top leaves focus stranded`);

        await scrollToEnd();
        check(await page.evaluate(() => document.querySelector('#lst .lv:last-child').getBoundingClientRect().bottom <= innerHeight + 1), `${label}: the last level cannot be reached`);
        await page.evaluate(() => scrollTo(0, innerHeight));
        const listY = await page.evaluate(() => scrollY);
        await page.evaluate(() => document.querySelector('#lst .lv:nth-child(8)').click());
        const twoPanes = await page.evaluate(() => document.querySelector('.lcol').getClientRects().length > 0);
        if (twoPanes) {
            check(await page.evaluate(() => scrollY) == listY, `${label}: choosing a level beside the list moves the page`);
            check(await page.evaluate(() => getComputedStyle(document.querySelector('.rcol')).position == 'sticky'), `${label}: the detail beside the list does not stay in view`);
        }
        else {
            check(await page.evaluate(() => scrollY) == 0, `${label}: a level's detail does not open at the top`);
            await page.keyboard.press('Escape');
            await page.waitForFunction(y => scrollY == y, listY);
        }

        for (const [tab, wishlist, last] of [['wish', true, '.wl > .wi:last-child'], ['stats', false, '#rankings-well']]) {
            await show(tab, wishlist);
            check(await page.evaluate(() => scrollY) == 0, `${label} ${tab}: a new screen does not start at the top`);
            await scrollToEnd();
            check(await page.evaluate(selector => document.querySelector(selector).getBoundingClientRect().bottom <= innerHeight + 1, last), `${label} ${tab}: the end of the page cannot be reached`);
            check(await buttonShown(), `${label} ${tab}: Back to top is missing at the end of a long page`);
        }
        check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${label}: the page overflows sideways`);
        await page.evaluate(() => { document.querySelector('[data-act=pause]').click(); });
        check(!(await state()).button, `${label}: Back to top stays over an open dialog`);
        await page.keyboard.press('Escape');
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await show('classic');
    const desktop = await page.evaluate(() => {
        const list = document.querySelector('.lcol');
        list.scrollTop = 600;
        return { pane: list.scrollTop, page: document.scrollingElement.scrollHeight <= innerHeight + 1 };
    });
    check(desktop.pane > 0 && desktop.page, 'desktop: the list no longer scrolls inside its pane, or the page scrolls');
    for (const [tab, wishlist] of [['wish', true], ['stats', false]]) {
        await show(tab, wishlist);
        check(await page.evaluate(() => document.querySelector('#back-top').hidden), `desktop ${tab}: Back to top belongs to My Lists only`);
    }
}
