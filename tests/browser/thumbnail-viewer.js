/* global document, getComputedStyle, innerWidth, innerHeight, location, scrollY, ui, scrollerOf, qs */

/**
 * The expanded level's thumbnail opens an in-app viewer that fits every viewport, closes by its button, the backdrop or Escape,
 * returns focus to the thumbnail and leaves the level, the address and the panel's scroll untouched. Pass this to the browser runner.
 */
export default async function checkThumbnailViewer(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const picture = (width, height, fill) => ({ status: 200, contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${fill}"/></svg>` });
    await page.route(/levelthumbs\.prevter\.me\/thumbnail\/\d+\/small$/, route => route.fulfill(picture(480, 270, '#753')));
    await page.route(/levelthumbs\.prevter\.me\/thumbnail\/\d+$/, route =>
        route.request().url().endsWith('/404') ? route.fulfill({ status: 404, body: '' }) : route.fulfill(picture(1920, 1080, '#357')));

    const show = levelId => page.evaluate(`profile = emptyProfile(); profile.levels = [
        { id: 'a', name: 'Viewer level', kind: 'classic', levelId: '${levelId}', tags: [], deaths: {}, notes: 'Long notes. '.repeat(400) },
        { id: 'b', name: 'Other level', kind: 'classic', levelId: '42', tags: [], deaths: {} }];
        profile.order.classic = ['a', 'b']; ui.tab = 'classic'; ui.sel = 'a'; ui.edit = 0; render(); new Promise(resolve => setTimeout(resolve, 60))`);
    const hero = page.locator('.rcol button.hero[data-act=thumbview]');
    const viewer = page.locator('#md dialog[open] .thumb-viewer');
    const image = viewer.locator('img');
    const state = () => page.evaluate(() => ({ url: location.href, sel: ui.sel, panel: scrollerOf(qs('.rcol')).scrollTop, page: scrollY,
        focus: document.activeElement?.matches('.rcol button.hero') }));
    const open = async () => {
        await hero.click();
        await image.waitFor();
        await page.waitForFunction(() => document.querySelector('#md .thumb-viewer img')?.complete && !document.querySelector('#md .thumb-viewer').getAnimations().length);
    };
    const closedBy = async (how, label) => {
        await how();
        await viewer.waitFor({ state: 'detached' });
        const after = await state();
        check(after.focus, `${label}: focus returns to the thumbnail`);
        return after;
    };

    for (const [width, height] of [[1280, 900], [820, 1180], [390, 844], [844, 390]]) {
        const label = `${width}x${height}`;
        await page.setViewportSize({ width, height });
        await show('4125776');
        check(await page.locator('[data-act=thumbview]').count() == 1, `${label}: only the detail thumbnail is a viewer trigger`);
        check(await page.locator('.lv [data-act=thumbview], .lv.th[data-act]').count() == 0, `${label}: list cards keep their thumbnails`);
        await hero.scrollIntoViewIfNeeded();
        await page.evaluate(() => { const pane = scrollerOf(qs('.rcol')); pane.scrollTop = Math.min(40, pane.scrollHeight - pane.clientHeight); });

        await open();
        // Playwright scrolls the thumbnail into view to click it, so the scroll to keep is the one behind the open viewer.
        const before = await state();
        const fit = await image.evaluate(img => {
            const box = img.getBoundingClientRect(), trigger = document.querySelector('.rcol button.hero');
            return { box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height },
                src: img.getAttribute('src'), full: trigger.dataset.th, fit: getComputedStyle(img).objectFit, natural: img.naturalWidth / img.naturalHeight,
                triggerArea: trigger.getBoundingClientRect().width * trigger.getBoundingClientRect().height, viewport: { width: innerWidth, height: innerHeight },
                sideways: document.documentElement.scrollWidth - innerWidth, focusInside: !!document.activeElement.closest('.thumb-viewer') };
        });
        check(fit.src == fit.full, `${label}: the viewer reuses the detail's full image`);
        check(fit.fit == 'contain' && Math.abs(fit.box.width / fit.box.height - 16 / 9) < .02 && Math.abs(fit.natural - 16 / 9) < .01, `${label}: the image keeps its proportions`);
        check(fit.box.left >= 0 && fit.box.top >= 0 && fit.box.right <= fit.viewport.width && fit.box.bottom <= fit.viewport.height, `${label}: the image fits the viewport`);
        const room = Math.min(fit.viewport.width - 40, (fit.viewport.height - 40) * 16 / 9);
        check(fit.box.width >= room * .95 && fit.box.width * fit.box.height > fit.triggerArea * 1.4,
            `${label}: the image uses the room it has and shows more than the thumbnail (${fit.box.width} of ${room})`);
        check(fit.sideways <= 0 && fit.focusInside, `${label}: no sideways scroll and focus inside the viewer`);
        check(await viewer.locator('.thumb-close').evaluate(button => button.getBoundingClientRect().width >= 44 && button.getBoundingClientRect().height >= 44), `${label}: close target is 44px`);
        await page.keyboard.press('Tab');
        check(await page.evaluate(() => !!document.activeElement.closest('.thumb-viewer')), `${label}: Tab stays inside the viewer`);

        await image.click();
        check(await viewer.count() == 1, `${label}: a click on the image keeps the viewer open`);
        const afterEscape = await closedBy(() => page.keyboard.press('Escape'), `${label} Escape`);
        check(afterEscape.url == before.url && afterEscape.sel == 'a' && afterEscape.panel == before.panel && afterEscape.page == before.page,
            `${label}: Escape keeps the level, the address and the scroll ${JSON.stringify([before, afterEscape])}`);
        await open();
        await closedBy(() => viewer.locator('.thumb-close').click(), `${label} close button`);
        await open();
        const opened = await state();
        const corner = await image.evaluate(img => { const box = img.getBoundingClientRect(); return { x: Math.max(2, box.left / 2), y: Math.max(2, box.top / 2) }; });
        const afterBackdrop = await closedBy(() => page.mouse.click(corner.x, corner.y), `${label} backdrop`);
        check(afterBackdrop.sel == 'a' && afterBackdrop.panel == opened.panel && afterBackdrop.page == opened.page, `${label}: the backdrop keeps the level and scroll`);
    }
    check(page.context().pages().length == 1, 'No tab was opened');

    await page.setViewportSize({ width: 1280, height: 900 });
    await show('404');
    await hero.click();
    await page.waitForFunction(() => document.querySelector('#md .thumb-viewer img')?.currentSrc.endsWith('/404/small'));
    await page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'detached' });
    return 'thumbnail viewer ok';
}
