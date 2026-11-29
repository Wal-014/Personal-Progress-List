/* global document */

/** Wishlist cards keep their content height on short and landscape screens, and the last card scrolls into view. Pass this to the browser runner with a wishlist of several items open. */
export default async function checkWishlistShortViewport(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    for (const [width, height] of [[1366, 600], [1024, 500], [932, 430], [844, 390], [390, 844]]) {
        await page.setViewportSize({ width, height });
        const result = await page.evaluate(() => {
            const list = document.querySelector('.wl');
            const cards = [...list.children];
            const squeezed = cards.filter(card => card.getBoundingClientRect().height + 1 < card.scrollHeight).length;
            list.scrollTop = list.scrollHeight;
            const last = cards.at(-1).getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1;
            return { squeezed, last, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
        });
        const label = `${width}x${height}`;
        check(!result.squeezed, `${label}: ${result.squeezed} cards are shorter than their content`);
        check(result.last, `${label}: the last card cannot be scrolled into view`);
        check(!result.overflow, `${label}: the page overflows sideways`);
    }
}
