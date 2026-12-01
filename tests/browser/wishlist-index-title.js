/* global document, getComputedStyle */

/** On the Wishlists overview the title stays on one line and the Add wishlist action wraps below it on narrow screens. Pass this to the browser runner with an editable profile. */
export default async function checkWishlistIndexTitle(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    for (const lang of ['es', 'en']) {
        for (const width of [320, 360, 390, 430, 768, 1440]) {
            const label = `${lang} ${width}`;
            await page.setViewportSize({ width, height: 800 });
            await page.evaluate(`document.querySelector('dialog[open]')?.close(); ui.lang = '${lang}'; ui.tab = 'wish'; ui.wl = null; render()`);
            const { title, lineHeight, action, overflow } = await page.evaluate(() => {
                const heading = document.querySelector('.page-title h2');
                const box = heading.getBoundingClientRect(), button = document.querySelector('.page-title [data-act=wnew]').getBoundingClientRect();
                return { title: box, lineHeight: parseFloat(getComputedStyle(heading).lineHeight), action: { top: button.top, right: button.right }, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
            });
            check(title.height < lineHeight * 1.5, `${label}: the title wraps onto ${Math.round(title.height / lineHeight)} lines`);
            check(action.right <= width, `${label}: the Add wishlist button leaves the viewport`);
            check(!overflow, `${label}: the page overflows sideways`);
        }
    }
    await page.click('.page-title [data-act=wnew]');
    check(await page.evaluate(() => Boolean(document.querySelector('dialog[open]'))), 'the Add wishlist button opens no dialog');
    await page.evaluate(() => document.querySelector('dialog[open]')?.close());
}
