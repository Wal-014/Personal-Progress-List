/* global document */

/**
 * The level form scores four criteria and shows their exact mean as it is typed; the details show the criteria and the overall rating.
 * Legacy ratings stay until the breakdown is complete, and enjoyment is never touched. Pass this to the browser runner.
 */
export default async function checkLevelRating(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const PARTS = ['gameplay', 'creativity', 'song', 'decoration'];
    const stored = () => page.evaluate("(({ enj, lik, gameplay, creativity, song, decoration }) => ({ enj, lik, gameplay, creativity, song, decoration }))(profile.levels[0])");
    const open = (kind, fields) => page.evaluate(`closeModal(); profile = emptyProfile();
        profile.levels = [{ id: 'a', name: 'Level', kind: '${kind}', tags: [], deaths: {}, enj: 4.5, ...${JSON.stringify(fields)} }]; profile.order.${kind} = ['a'];
        ui.tab = '${kind}'; ui.sel = 'a'; ui.edit = 1; resetListFilters(); render()`);
    const overall = () => page.evaluate(() => [document.querySelector('#fm-lik').value, document.querySelector('#fm-rating-state').textContent]);
    const fits = selector => page.evaluate(css => {
        const root = document.querySelector(css), box = root.getBoundingClientRect();
        return root.scrollWidth <= root.clientWidth && [...root.querySelectorAll('input, button, output, dd')].every(node => {
            const rect = node.getBoundingClientRect();
            return rect.width > 0 && rect.left >= box.left - 1 && rect.right <= box.right + 1;
        });
    }, selector);
    for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]]) {
        for (const kind of ['classic', 'platform']) {
            for (const lang of ['es', 'en']) {
                for (const theme of ['nebula', 'porcelain']) {
                    const label = `${width} ${kind} ${lang} ${theme}`, comma = lang == 'es' ? ',' : '.';
                    await page.setViewportSize({ width, height });
                    await page.evaluate(`ui.lang = '${lang}'; ui.theme = '${theme}'`);
                    await open(kind, { lik: 7.5 });
                    check(await fits('.rating-input'), `${label}: the criteria do not fit`);
                    check((await overall())[0] == '7' + comma + '5', `${label}: the legacy rating is missing`);
                    for (const [index, part] of PARTS.entries())
                        await page.fill('#fm-' + part, index == 3 ? '8.2' : '8.1');
                    check((await overall()).join() == '8' + comma + '125,', `${label}: ${await overall()}`);
                    await page.locator('#fm .rating-fields .num').nth(2).locator('button').last().click();
                    check((await overall())[0] == '8' + comma + '15', `${label}: a step button does not recalculate`);
                    await page.locator('#fm .rating-fields .num').nth(2).locator('button').first().click();
                    await page.evaluate(() => document.querySelector('#fm').requestSubmit());
                    check(JSON.stringify(await stored()) == JSON.stringify({ enj: 4.5, lik: 8.125, gameplay: 8.1, creativity: 8.1, song: 8.1, decoration: 8.2 }), `${label}: ${JSON.stringify(await stored())}`);
                    check(await page.evaluate(() => [...document.querySelectorAll('.rating-detail dd')].length) == 4 && await fits('.rating-detail'), `${label}: the details do not show the criteria`);
                    check((await page.locator('.rating-detail .mh b').textContent()) == '8' + comma + '125', `${label}: the details round the overall rating`);

                    await open(kind, { lik: 7.5 });
                    await page.fill('#fm-song', '0');
                    check((await overall())[1].endsWith('1/4'), `${label}: the progress is missing`);
                    await page.evaluate(() => document.querySelector('#fm').requestSubmit());
                    const partial = await stored();
                    check(partial.lik == 7.5 && partial.song === 0 && partial.gameplay === null && partial.enj == 4.5, `${label}: ${JSON.stringify(partial)}`);

                    await open(kind, {});
                    for (const bad of ['10.1', '-0.1', '7.55']) {
                        await page.fill('#fm-song', bad);
                        check(!await page.evaluate(() => document.querySelector('#fm-song').checkValidity()), `${label}: ${bad} is accepted`);
                    }
                }
            }
        }
    }
    return 'passed';
}
