/* global document, innerWidth, currentWishlist */

/**
 * An in-progress wishlist card records runs, draws the progress from 0% and the runs that extend it at their places with the gaps left
 * empty, keeps every range in its history, follows the percentage, survives a reload and shows no editing to visitors. Pass this to the browser runner.
 */
export default async function checkWishlistRuns(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    await page.route(/levelthumbs|api\.aredl\.net|api\.demonlist\.org|workers\.dev|docs\.google/, route => route.abort());
    const seed = () => page.evaluate(`closeModal(); viewing = null; profile = store.profs[store.cur].data = emptyProfile();
        profile.wishlists = [{ id: 'w', name: 'Goals', items: [
            { id: 'run', name: 'Runs level', status: 'prog', pct: 43, chk: 1 },
            { id: 'todo', name: 'Later', status: 'todo', chk: 1 },
            { id: 'done', name: 'Beaten', status: 'done', chk: 1, runs: [{ from: 10, to: 90, count: 4 }] }] }];
        save(); ui.tab = 'wish'; ui.wl = 'w'; render()`);
    const card = '.wi[data-id=run]';
    const bar = () => page.evaluate(selector => {
        const track = document.querySelector(selector + ' .run-bar'), box = track.getBoundingClientRect(), inner = box.width - 4;
        return [...track.children].map(node => {
            const part = node.getBoundingClientRect();
            return [node.className, Math.round((part.left - box.left - 2) / inner * 100), Math.round((part.right - box.left - 2) / inner * 100)];
        });
    }, card);
    const addRun = async (from, to) => {
        await page.fill(`${card} [data-run=from]`, String(from));
        await page.fill(`${card} [data-run=to]`, String(to));
        await page.locator(`${card} [data-run=to]`).press('Enter');
        await page.waitForFunction(([selector, range]) => document.querySelector(selector + ' .run-list')?.textContent.includes(range), [card, `${from}% → ${to}%`]);
    };
    const near = (actual, expected, label) => check(actual.length == expected.length && actual.every(([kind, left, right], i) =>
        kind == expected[i][0] && Math.abs(left - expected[i][1]) <= 1 && Math.abs(right - expected[i][2]) <= 1), `${label}: ${JSON.stringify(actual)}`);

    for (const [width, height] of [[1280, 900], [390, 844]]) {
        const label = `${width}x${height}`;
        await page.setViewportSize({ width, height });
        await seed();
        check(await page.locator('.wruns').count() == 1, `${label}: only the in-progress card has runs`);
        near(await bar(), [['run-base', 0, 43]], `${label} start`);
        await page.click(`${card} .wruns > summary`);

        // Example A, typed: the runs complete the bar after 43% without overlapping it.
        await addRun(29, 80);
        check(await page.evaluate(selector => document.activeElement.matches(selector + ' [data-run=from]'), card), `${label}: focus does not return to the start field`);
        await addRun(64, 100);
        near(await bar(), [['run-base', 0, 43], ['run-segment', 43, 80], ['run-segment', 80, 100]], `${label} example A`);
        await addRun(29, 80);
        check((await page.textContent(`${card} .run-list`)).includes('×2'), `${label}: a repeated range is not counted`);
        check(await page.locator(`${card} .wruns[open]`).count() == 1, `${label}: the history closes after a change`);

        // A contained run stays in the history only; a run from 0% moves the progress from 0%.
        await addRun(50, 60);
        near(await bar(), [['run-base', 0, 43], ['run-segment', 43, 80], ['run-segment', 80, 100]], `${label} contained`);
        check((await page.locator(`${card} .run-list li`).count()) == 3 && (await page.locator(`${card} .run-list .run-flag`).count()) == 2, `${label}: the history or its flags are wrong`);
        await addRun(0, 70);
        check(await page.inputValue(`${card} [data-wp]`) == '70', `${label}: a run from 0% does not move the progress`);
        near(await bar(), [['run-base', 0, 70], ['run-segment', 70, 100]], `${label} after a 0% run`);

        // The percentage redraws the chain at once and keeps its focus; a gap stays empty.
        await page.fill(`${card} [data-wp]`, '20');
        await page.locator(`${card} [data-wp]`).dispatchEvent('change');
        check(await page.evaluate(selector => document.activeElement.matches(selector + ' [data-wp]'), card), `${label}: the percentage loses its focus`);
        near(await bar(), [['run-base', 0, 20], ['run-segment', 29, 80], ['run-segment', 80, 100]], `${label} gap`);

        // Invalid runs are explained and change nothing.
        const before = await page.evaluate(() => JSON.stringify(currentWishlist().items[0].runs));
        await page.fill(`${card} [data-run=from]`, '80');
        await page.fill(`${card} [data-run=to]`, '30');
        await page.click(`${card} [data-act=wrunadd]`);
        check((await page.locator(`${card} [data-run=to]`).evaluate(input => input.validationMessage)).length > 5, `${label}: an invalid run is not explained`);
        check(await page.evaluate(() => JSON.stringify(currentWishlist().items[0].runs)) == before, `${label}: an invalid run changed the history`);

        // Taking back one run, then a whole range.
        await page.click(`${card} [data-act=wrunless][data-v="29-80"]`);
        check(!(await page.textContent(`${card} .run-list`)).includes('×2'), `${label}: −1 does not remove one run`);
        await page.click(`${card} [data-act=wrundel][data-v="50-60"]`);
        check(await page.locator(`${card} .run-list li`).count() == 3, `${label}: a range is not deleted`);

        const layout = await page.evaluate(selector => ({ sideways: document.documentElement.scrollWidth - innerWidth,
            small: [...document.querySelectorAll(selector + ' .wruns button, ' + selector + ' .wruns input, ' + selector + ' .wruns summary')].filter(node => node.getBoundingClientRect().height < 32).length }), card);
        check(layout.sideways <= 0 && !layout.small, `${label}: layout ${JSON.stringify(layout)}`);

        // Status changes keep the history; finishing never happens on its own.
        await page.click(`${card} [data-act=wstatus][data-v=todo]`);
        check(await page.locator(`${card} .wruns`).count() == 0 && await page.evaluate(() => currentWishlist().items[0].runs.length) == 3, `${label}: leaving In progress loses the runs`);
        await page.click(`${card} [data-act=wstatus][data-v=prog]`);
        check(await page.locator(`${card} .run-list li`).count() == 3, `${label}: the runs do not come back`);
        await page.evaluate(() => { currentWishlist().items[0].pct = 0; });
        await addRun(1, 100);
        check(await page.evaluate(() => currentWishlist().items[0].status) == 'prog', `${label}: full coverage finishes the level`);

        // Saved and reloaded; visitors see the bar and the history without editing.
        check(await page.evaluate(() => JSON.parse(localStorage.gdp).profs[JSON.parse(localStorage.gdp).cur].data.wishlists[0].items[0].runs.length) == 4, `${label}: the runs are not saved`);
        await page.reload();
        await page.waitForFunction(() => typeof render == 'function');
        await page.evaluate("ui.tab = 'wish'; ui.wl = 'w'; render()");
        check(await page.locator(`${card} .run-list li`).count() == 4, `${label}: the runs are lost on reload`);
        await page.evaluate("viewing = { username: 'visitor', identity: { display_name: 'Visitor' } }; render()");
        check(await page.locator(`${card} .run-bar .run-segment`).count() > 0 && await page.locator(`${card} .wruns`).count() == 1
            && await page.locator(`${card} [data-run], ${card} [data-act^=wrun]`).count() == 0, `${label}: visitors get editing or lose the runs`);
        await page.evaluate('viewing = null; render()');
    }
    return 'wishlist runs ok';
}
