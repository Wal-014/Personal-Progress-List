/* global document, innerWidth, ui, profile, findLevel, emptyEstimate, estimateResult */

/**
 * Estimate rank opens over the Add and Edit level forms without moving or changing them, estimates the form's own totals,
 * fills only the position when the user picks one, and leaves the Compare screen's estimate as it was. Pass this to the browser runner.
 */
export default async function checkEstimateForm(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    await page.route(/levelthumbs|api\.aredl\.net|api\.demonlist\.org|workers\.dev/, route => route.abort());
    const seed = () => page.evaluate(`closeModal(); document.querySelector('dialog.estimate-overlay')?.remove(); viewing = null; profile = store.profs[store.cur].data = emptyProfile();
        profile.levels = Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, name: 'Classic level ' + i, kind: 'classic', levelId: String(1000 + i), diff: 'Extreme Demon', attN: 1000 + i * 400, tN: 3600 + i * 1800, tags: [], notes: 'note ' + i, deaths: {} }));
        profile.order = { classic: profile.levels.slice(0, 25).map(level => level.id), platform: [] };
        save(); ui.estimate = emptyEstimate(); ui.compareView = 'lists'; ui.tab = 'classic'; ui.sel = null; ui.edit = 0; render()`);
    const overlay = page.locator('dialog.estimate-overlay[open]');
    const layout = scope => page.evaluate(root => [...document.querySelectorAll(root + ' #fm input, ' + root + ' #fm textarea, ' + root + ' #fm button')]
        .map(node => { const box = node.getBoundingClientRect(); return [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)].join(); }).join('|'), scope);
    const names = () => page.evaluate(() => estimateResult().closest?.map(reference => reference.level.name) ?? []);

    for (const [width, height] of [[1280, 900], [390, 844]]) {
        const label = `${width}x${height}`;
        await page.setViewportSize({ width, height });

        // Edit: the saved level, estimated from the form's current figures, without moving or changing the form.
        await seed();
        await page.evaluate("ui.sel = 'c12'; ui.edit = 1; render()");
        await page.fill('#fm-notes', 'draft note');
        await page.fill('#fm-attN', '1500');
        const button = page.locator('.rcol [data-act=estimate-form]');
        await button.scrollIntoViewIfNeeded();
        const before = await layout('.rcol');
        await button.click();
        await overlay.waitFor();
        const shown = await page.evaluate(() => ({ title: document.querySelector('dialog.estimate-overlay h2').textContent, target: document.querySelector('dialog.estimate-overlay .estimate-target .nm').textContent,
            facts: document.querySelector('dialog.estimate-overlay .estimate-target dl').textContent, search: document.querySelectorAll('dialog.estimate-overlay #gdq, dialog.estimate-overlay #est-own-q, dialog.estimate-overlay [data-act=estimate-clear]').length,
            path: ui.estimate.path, focus: !!document.activeElement.closest('dialog.estimate-overlay'), sideways: document.documentElement.scrollWidth - innerWidth }));
        check(shown.target == 'Classic level 12' && shown.path == 'own' && shown.search == 0 && shown.focus && shown.sideways <= 0, `${label}: edit opens the wrong estimate ${JSON.stringify(shown)}`);
        check(/1[.,]?500/.test(shown.facts), `${label}: the form's typed attempts are not used ${shown.facts}`);
        check((await names()).length == 5 && !(await names()).includes('Classic level 12'), `${label}: references ${await names()}`);
        check(await layout('.rcol') == before, `${label}: opening the estimate moves the form`);
        await page.keyboard.press('Escape');
        await overlay.waitFor({ state: 'detached' });
        check(await page.evaluate(() => document.activeElement.matches('.rcol [data-act=estimate-form]')), `${label}: Escape does not return to the button`);
        check(await page.inputValue('#fm-notes') == 'draft note' && await page.inputValue('#fm-attN') == '1500' && await layout('.rcol') == before, `${label}: closing changes the form`);
        check(await page.evaluate(() => JSON.stringify(ui.estimate) == JSON.stringify(emptyEstimate())), `${label}: the Compare estimate is not restored`);

        // Picking a position fills only the form's position; saving the form saves it with the rest.
        await button.click();
        await overlay.waitFor();
        const use = overlay.locator('.estimate-card.is-similar').first();
        const rank = await use.getAttribute('data-v');
        await use.click();
        check(await page.inputValue('dialog.estimate-overlay #est-position') == rank, `${label}: a reference does not give its place`);
        await overlay.locator('#estimate-place [type=submit]').click();
        await overlay.waitFor({ state: 'detached' });
        check(await page.inputValue('#fm-pos') == rank && await page.evaluate(() => document.activeElement.id == 'fm-pos'), `${label}: the position is not filled`);
        check(await page.evaluate("profile.order.classic.indexOf('c12')") == 12 && await page.evaluate("findLevel('c12').attN") == 5800, `${label}: the estimate saved something`);
        await page.locator('#fm [type=submit]').click();
        await page.waitForFunction(() => !document.querySelector('.rcol #fm'));
        const saved = await page.evaluate(() => ({ rank: profile.order.classic.indexOf('c12') + 1, attN: findLevel('c12').attN, notes: findLevel('c12').notes, count: profile.levels.length }));
        check(saved.rank == +rank && saved.attN == 1500 && saved.notes == 'draft note' && saved.count == 30, `${label}: the saved level ${JSON.stringify(saved)}`);

        // Add: a level not in a list yet, with only the attempts typed in the form; the time typed in the estimate stays there.
        await seed();
        await page.evaluate("ui.compareView = 'estimate'; ui.tab = 'compare'; ui.estimate = { ...emptyEstimate(), path: 'own', id: 'c3' }; render(); ACTIONS.add()");
        const behind = await page.evaluate(() => JSON.stringify(ui.estimate));
        await page.evaluate("pickLevel(document.querySelector('#md #fm'), { name: 'Brand new', levelId: '9999', kind: 'classic', diff: 'Insane Demon', rating: 'rated' })");
        await page.fill('#md #fm-attN', '5000');
        const addButton = page.locator('#md [data-act=estimate-form]');
        await addButton.scrollIntoViewIfNeeded();
        const addBefore = await layout('#md');
        await addButton.click();
        await overlay.waitFor();
        check(await page.evaluate(() => ui.estimate.path) == 'scratch' && (await overlay.locator('.estimate-target').textContent()).includes('Brand new'), `${label}: Add does not estimate the new level`);
        check(/(intentos registrados|attempts recorded)\.$/.test(await overlay.locator('#estimate-status').textContent()) && (await names()).length == 5, `${label}: attempts alone do not estimate`);
        check(await overlay.locator('#est-attempts').count() == 0 && await overlay.locator('#fm-tT_h').count() == 1, `${label}: it asks for figures the form has`);
        await overlay.locator('#fm-tT_h').fill('9');
        check(/(intentos y tiempo registrados|attempts and time recorded)\.$/.test(await overlay.locator('#estimate-status').textContent()), `${label}: the typed time is not used`);
        check(await overlay.locator('#estimate-place h3').textContent() != '' && await overlay.locator('#estimate-place [type=submit]').count() == 1, `${label}: no position to use`);
        await overlay.locator('#est-position').fill('4');
        await overlay.locator('#est-position').press('Enter');
        await overlay.waitFor({ state: 'detached' });
        const added = await page.evaluate(() => ({ pos: document.querySelector('#md #fm-pos').value, time: document.querySelector('#md #fm-tN_h').value, attN: document.querySelector('#md #fm-attN').value,
            name: document.querySelector('#md #fm').elements.name.value, estimate: JSON.stringify(ui.estimate), body: document.querySelector('.estimate-target .nm')?.textContent, count: profile.levels.length }));
        check(added.pos == '4' && added.time == '' && added.attN == '5000' && added.name == 'Brand new' && added.count == 30, `${label}: the Add form ${JSON.stringify(added)}`);
        check(added.estimate == behind && added.body == 'Classic level 3', `${label}: the Compare estimate behind the form is lost`);
        check(await layout('#md') == addBefore, `${label}: the Add form moved`);

        // Nothing to estimate yet: the user is asked for at least one figure; the backdrop closes the estimate.
        await page.fill('#md #fm-attN', '');
        await addButton.click();
        await overlay.waitFor();
        check(/(Escribe al menos|Type at least)/.test(await overlay.locator('#estimate-status').textContent()) && await overlay.locator('#est-attempts').count() == 1, `${label}: no figure is not explained`);
        const box = await overlay.locator('.box').boundingBox();
        check(box.x >= 0 && box.x + box.width <= width && await overlay.locator('[data-act=estimate-close]').evaluate(node => node.getBoundingClientRect().height >= 40), `${label}: the estimate does not fit`);
        await page.mouse.click(3, 3);
        await overlay.waitFor({ state: 'detached' });
        check(await page.locator('#md #fm').count() == 1 && await page.inputValue('#md #fm-pos') == '4', `${label}: the backdrop closes the form too or changes it`);
    }
    await page.evaluate('closeModal()');
    return 'estimate over the level form ok';
}
