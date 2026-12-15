/* global document, innerWidth, getComputedStyle, currentWishlist */

/**
 * An in-progress wishlist card draws the progress from 0% and the runs that extend it at their places with the gaps left empty, keeps
 * one line for runs however many there are, highlights a run's whole range from the bar, records and takes runs back in the runs dialog,
 * follows the percentage, survives a reload and shows no editing to visitors. Pass this to the browser runner.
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
    const card = '.wi[data-id=run]', dialog = '#md dialog[open]';
    /** Each drawn element of a bar, or of the highlight over it, as [class, left %, right %] of the bar's inside. */
    const parts = (selector, children) => page.evaluate(([trackSelector, partsSelector]) => {
        const track = document.querySelector(trackSelector + ' .run-bar'), box = track.getBoundingClientRect(), border = track.clientLeft, inner = box.width - 2 * border;
        return [...document.querySelectorAll(trackSelector + ' ' + partsSelector)].map(node => {
            const part = node.getBoundingClientRect();
            return [node.classList[0], Math.round((part.left - box.left - border) / inner * 100), Math.round((part.right - box.left - border) / inner * 100)];
        });
    }, [selector, children]);
    const bar = (selector = card) => parts(selector, '.run-bar > i');
    const openRuns = async () => {
        await page.click(`${card} [data-act=wruns]`);
        await page.waitForSelector(`${dialog} .runs-panel`);
    };
    const closeRuns = () => page.click(`${dialog} [data-act=close]`);
    const addRun = async (from, to) => {
        await page.fill(`${dialog} [data-run=from]`, String(from));
        await page.fill(`${dialog} [data-run=to]`, String(to));
        await page.locator(`${dialog} [data-run=to]`).press('Enter');
        await page.waitForFunction(range => document.querySelector('#md .run-list')?.textContent.includes(range), `${from}% → ${to}%`);
    };
    const near = (actual, expected, label) => check(actual.length == expected.length && actual.every(([kind, left, right], i) =>
        kind == expected[i][0] && Math.abs(left - expected[i][1]) <= 1 && Math.abs(right - expected[i][2]) <= 1), `${label}: ${JSON.stringify(actual)}`);
    const count = range => page.inputValue(`${dialog} [data-run-count][data-v="${range}"]`);
    const cardHeight = () => page.locator(card).evaluate(node => node.getBoundingClientRect().height);

    for (const [width, height] of [[1280, 900], [390, 844]]) {
        const label = `${width}x${height}`;
        await page.setViewportSize({ width, height });
        await seed();
        check(await page.locator('.wruns').count() == 1, `${label}: only the in-progress card has runs`);
        near(await bar(), [['run-base', 0, 43]], `${label} start`);
        const emptyHeight = await cardHeight();
        await openRuns();

        // Example A, typed: the runs complete the bar after 43% without overlapping it.
        await addRun(29, 80);
        check(await page.evaluate(() => document.activeElement.matches('#md [data-run=from]')), `${label}: focus does not return to the start field`);
        await addRun(64, 100);
        near(await bar(), [['run-base', 0, 43], ['run-segment', 43, 80], ['run-segment', 80, 100]], `${label} example A`);
        near(await bar(dialog), [['run-base', 0, 43], ['run-segment', 43, 80], ['run-segment', 80, 100]], `${label} example A in the dialog`);
        await addRun(29, 80);
        check(await count('29-80') == '2' && await page.locator(`${dialog} .run-list li`).count() == 2, `${label}: a repeated range is not counted`);
        check(await page.locator(dialog).count() == 1, `${label}: the dialog closes after a change`);

        // A contained run stays in the history only; a run from 0% moves the progress from 0%.
        await addRun(50, 60);
        near(await bar(), [['run-base', 0, 43], ['run-segment', 43, 80], ['run-segment', 80, 100]], `${label} contained`);
        check((await page.locator(`${dialog} .run-list li`).count()) == 3 && (await page.locator(`${dialog} .run-list .run-flag`).count()) == 2, `${label}: the history or its flags are wrong`);
        check(await cardHeight() == emptyHeight, `${label}: the card grows with its runs`);
        await closeRuns();
        check(await page.textContent(`${card} [data-act=wruns]`) == 'Runs · 3', `${label}: the runs line does not count the ranges`);

        // A run's whole range shows over the bar on hover, stays when clicked, and goes on a second click or Escape.
        const run = `${card} .run-hit[data-v="29-80"]`;
        await page.hover(run);
        near(await parts(card, '.run-mark'), [['run-mark', 29, 80]], `${label} hover covers the run's whole range, over the progress from 0%`);
        check(await page.textContent(`${card} .run-mark-from`) == '29%' && await page.textContent(`${card} .run-mark-to`) == '80%', `${label}: the edges are not written`);
        check((await page.textContent(`${card} .run-readout`)).includes('29% → 80%'), `${label}: the readout does not follow the hover`);
        await page.mouse.move(1, 1);
        check(await page.locator(`${card} .run-mark`).count() == 0, `${label}: a hover outlives the pointer`);
        await page.click(run);
        await page.mouse.move(1, 1);
        check(await page.locator(`${card} .run-mark`).count() == 1 && await page.getAttribute(run, 'aria-pressed') == 'true', `${label}: a click does not keep the run`);
        await page.hover(`${card} .run-hit[data-v="64-100"]`);
        near(await parts(card, '.run-mark'), [['run-mark', 64, 100]], `${label} another run previews over the picked one`);
        await page.mouse.move(1, 1);
        near(await parts(card, '.run-mark'), [['run-mark', 29, 80]], `${label} the picked run comes back`);
        await openRuns();
        // The dialog can open under the pointer, which would preview the run there.
        await page.mouse.move(1, 1);
        near(await parts(dialog, '.run-mark'), [['run-mark', 29, 80]], `${label} the dialog shows the picked run`);
        await page.evaluate(() => { currentWishlist().items[0].runs.push({ from: 10, to: 30, count: 1 }); currentWishlist().items[0].pct = 5; });
        await closeRuns();
        await page.evaluate('render()');
        await openRuns();
        await page.mouse.move(1, 1);
        near(await parts(dialog, '.run-mark'), [['run-mark', 29, 80]], `${label} the dialog opens on another run than the first one on its bar`);
        check(await page.evaluate(() => document.activeElement.matches('#md [data-act=close]')), `${label}: the dialog does not open on Close`);
        await page.evaluate(() => { const item = currentWishlist().items[0]; item.runs.pop(); item.pct = 43; });
        await closeRuns();
        await page.evaluate('render()');
        await openRuns();
        await page.mouse.move(1, 1);
        await page.click(`${dialog} .run-range:text("50% → 60%")`);
        near(await parts(dialog, '.run-mark'), [['run-mark', 50, 60]], `${label} a run the bar leaves out can be highlighted from the list`);
        await page.keyboard.press('Escape');
        check(await page.locator(dialog).count() == 1 && await page.locator(`${dialog} .run-mark`).count() == 0, `${label}: Escape does not let the run go first`);
        await page.click(`${dialog} .run-range:text("29% → 80%")`);
        await page.click(`${dialog} .run-range:text("29% → 80%")`);
        check(await page.locator(`${dialog} .run-mark`).count() == 0, `${label}: a second click keeps the run`);

        await addRun(0, 70);
        await closeRuns();
        check(await page.inputValue(`${card} [data-wp]`) == '70', `${label}: a run from 0% does not move the progress`);
        near(await bar(), [['run-base', 0, 70], ['run-segment', 70, 100]], `${label} after a 0% run`);

        // The percentage redraws the chain at once and keeps its focus; a gap stays empty.
        await page.fill(`${card} [data-wp]`, '20');
        await page.locator(`${card} [data-wp]`).dispatchEvent('change');
        check(await page.evaluate(selector => document.activeElement.matches(selector + ' [data-wp]'), card), `${label}: the percentage loses its focus`);
        near(await bar(), [['run-base', 0, 20], ['run-segment', 29, 80], ['run-segment', 80, 100]], `${label} gap`);

        // Invalid runs are explained and change nothing.
        await openRuns();
        const before = await page.evaluate(() => JSON.stringify(currentWishlist().items[0].runs));
        await page.fill(`${dialog} [data-run=from]`, '80');
        await page.fill(`${dialog} [data-run=to]`, '30');
        await page.click(`${dialog} [data-act=wrunadd]`);
        check((await page.locator(`${dialog} [data-run=to]`).evaluate(input => input.validationMessage)).length > 5, `${label}: an invalid run is not explained`);
        check(await page.evaluate(() => JSON.stringify(currentWishlist().items[0].runs)) == before, `${label}: an invalid run changed the history`);

        // Taking back one run, then a whole range.
        await page.click(`${dialog} [data-act=wrunless][data-v="29-80"]`);
        check(await count('29-80') == '1', `${label}: − does not remove one run`);
        check(await page.evaluate(() => document.activeElement.matches('#md [data-run-count][data-v="29-80"]')), `${label}: − loses the focus`);
        await page.click(`${dialog} [data-act=wrundel][data-v="50-60"]`);
        check(await page.locator(`${dialog} .run-list li`).count() == 3, `${label}: a range is not deleted`);

        // A range's count goes up or is typed in place, never as a new record, and a range reached once can only be deleted.
        await page.click(`${dialog} [data-act=wrunmore][data-v="29-80"]`);
        check(await count('29-80') == '2' && await page.evaluate(() => document.activeElement.matches('#md [data-act=wrunmore][data-v="29-80"]')), `${label}: + does not count once more`);
        await page.fill(`${dialog} [data-run-count][data-v="29-80"]`, '7');
        await page.locator(`${dialog} [data-run-count][data-v="29-80"]`).press('Enter');
        check(await count('29-80') == '7' && await page.locator(`${dialog} .run-list li`).count() == 3
            && await page.evaluate(() => JSON.stringify(currentWishlist().items[0].runs.find(run => run.count == 7)) == '{"from":29,"to":80,"count":7}'), `${label}: a typed count is not kept on its range`);
        await page.fill(`${dialog} [data-run-count][data-v="29-80"]`, '0');
        await page.locator(`${dialog} [data-run-count][data-v="29-80"]`).press('Enter');
        check(await page.evaluate(() => currentWishlist().items[0].runs.some(run => run.count == 7)), `${label}: an invalid count changed the run`);
        check(await page.locator(`${dialog} [data-act=wrunless][data-v="64-100"]`).isDisabled(), `${label}: a range reached once can lose one`);

        // Every run keeps one colour, on the bar and in the list, and runs on the bar never share one.
        const colours = await page.evaluate(() => {
            const paint = node => getComputedStyle(node).backgroundColor;
            return { bar: [...document.querySelectorAll('#md .run-bar > .run-segment')].map(paint),
                list: Object.fromEntries([...document.querySelectorAll('#md .run-list > li')].map(row => [row.querySelector('.run-range').textContent, paint(row.querySelector('.run-swatch'))])) };
        });
        check(colours.bar.length == 2 && colours.bar[0] != colours.bar[1] && colours.bar[0] == colours.list['29% → 80%'] && colours.bar[1] == colours.list['64% → 100%'], `${label}: colours ${JSON.stringify(colours)}`);

        const layout = await page.evaluate(selector => ({ sideways: document.documentElement.scrollWidth - innerWidth,
            dialogSideways: document.querySelector('#md dialog').scrollWidth - document.querySelector('#md dialog').clientWidth,
            small: [...document.querySelectorAll(`${selector} .wruns button, ${selector} .run-hit, #md .runs-panel button, #md .runs-panel input`)].filter(node => node.getBoundingClientRect().height < 32).length }), card);
        check(layout.sideways <= 0 && layout.dialogSideways <= 0 && !layout.small, `${label}: layout ${JSON.stringify(layout)}`);
        await closeRuns();

        // The picked run is counted again from the card, which keeps its focus.
        await page.click(`${card} .run-hit[data-v="29-80"]`);
        await page.click(`${card} .run-readout [data-act=wrunmore]`);
        check((await page.textContent(`${card} .run-readout`)).includes('×8') && await page.evaluate(selector => document.activeElement.matches(selector + ' [data-act=wrunmore]'), card), `${label}: +1 on the card does not count the picked run`);
        await page.click(`${card} .run-hit[data-v="29-80"]`);

        // Status changes keep the history; finishing never happens on its own.
        await page.click(`${card} [data-act=wstatus][data-v=todo]`);
        check(await page.locator(`${card} .wruns`).count() == 0 && await page.evaluate(() => currentWishlist().items[0].runs.length) == 3, `${label}: leaving In progress loses the runs`);
        await page.click(`${card} [data-act=wstatus][data-v=prog]`);
        await openRuns();
        check(await page.locator(`${dialog} .run-list li`).count() == 3, `${label}: the runs do not come back`);
        await page.evaluate(() => { currentWishlist().items[0].pct = 0; });
        await addRun(1, 100);
        check(await page.evaluate(() => currentWishlist().items[0].status) == 'prog', `${label}: full coverage finishes the level`);
        await closeRuns();

        // Saved and reloaded; visitors see the bar and the runs without editing.
        check(await page.evaluate(() => JSON.parse(localStorage.gdp).profs[JSON.parse(localStorage.gdp).cur].data.wishlists[0].items[0].runs.length) == 4, `${label}: the runs are not saved`);
        await page.reload();
        await page.waitForFunction(() => typeof render == 'function');
        await page.evaluate("ui.tab = 'wish'; ui.wl = 'w'; render()");
        await openRuns();
        check(await page.locator(`${dialog} .run-list li`).count() == 4, `${label}: the runs are lost on reload`);
        await closeRuns();
        await page.evaluate("viewing = { username: 'visitor', identity: { display_name: 'Visitor' } }; render()");
        check(await page.locator(`${card} .run-bar .run-segment`).count() > 0 && await page.locator(`${card} .wruns`).count() == 1, `${label}: visitors lose the runs`);
        await openRuns();
        check(await page.locator(`${dialog} .run-list li`).count() == 4 && await page.locator(`${dialog} [data-run], ${dialog} [data-run-count], ${dialog} [data-act=wrunadd], ${dialog} [data-act=wrunless], ${dialog} [data-act=wrunmore], ${dialog} [data-act=wrundel]`).count() == 0, `${label}: visitors get editing`);
        await closeRuns();
        await page.evaluate('viewing = null; render()');
    }
    return 'wishlist runs ok';
}
