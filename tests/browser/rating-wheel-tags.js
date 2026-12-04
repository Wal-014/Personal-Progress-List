/* global document, getComputedStyle, innerWidth, profile, findLevel, scrollerOf, qs */

/**
 * The level form's enjoyment and four criteria share one compact size at every width, the wheel steps only a focused
 * numeric field and scrolls the form otherwise, and tags have their own section with chosen and suggested tags apart.
 * Pass this to the browser runner.
 */
export default async function checkRatingWheelTags(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    await page.route(/levelthumbs|api\.aredl\.net|api\.demonlist\.org|workers\.dev/, route => route.abort());
    const edit = () => page.evaluate(`profile = emptyProfile(); profile.tags = [{ name: 'Rebeated', color: '#e05050' }, { name: 'Fluked', color: '#50a0e0' }];
        profile.levels = [{ id: 'a', name: 'Wheel level', kind: 'classic', levelId: '1', tags: ['Rebeated'], deaths: {}, enj: 8, gameplay: 7.5, creativity: 9.9, song: 0.1, decoration: 8 },
            { id: 'b', name: 'Second', kind: 'classic', levelId: '2', tags: [], deaths: {} }];
        profile.order.classic = ['a', 'b']; ui.tab = 'classic'; ui.sel = 'a'; ui.edit = 1; render(); new Promise(resolve => setTimeout(resolve, 60))`);
    const sizes = scope => page.evaluate(root => [...document.querySelectorAll(root + ' #fm .num:has(> :is([name=enj], [data-rating-part]))')]
        .map(node => Math.round(node.getBoundingClientRect().width)), scope);

    for (const [width, height] of [[1280, 900], [820, 1180], [360, 800]]) {
        await page.setViewportSize({ width, height });
        await edit();
        const panel = await sizes('.rcol');
        check(panel.length == 5 && new Set(panel).size == 1 && panel[0] <= 160, `${width}: the five scores share one compact size ${panel}`);
        check(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${width}: no sideways scroll`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate("ui.edit = 0; ui.sel = null; render(); ACTIONS.add()");
    const added = await sizes('#md');
    check(added.length == 5 && new Set(added).size == 1 && added[0] <= 160, `add dialog: the five scores share one compact size ${added}`);
    await page.evaluate('closeModal()');

    await page.setViewportSize({ width: 1280, height: 600 });
    await edit();
    const wheelOn = async (selector, deltaY) => {
        const box = await page.locator(selector).boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, deltaY);
        await page.waitForTimeout(80);
        return page.locator(selector).inputValue();
    };
    const scrollOf = () => page.evaluate(() => scrollerOf(qs('.rcol')).scrollTop);
    await page.locator('#fm-gameplay').scrollIntoViewIfNeeded();
    const before = await scrollOf();
    check(await wheelOn('#fm-gameplay', -100) == '7.5', 'an unfocused field keeps its value');
    check(await scrollOf() != before, 'the wheel over an unfocused field scrolls the form');

    await page.locator('#fm-gameplay').focus();
    await page.locator('#fm-gameplay').scrollIntoViewIfNeeded();
    const held = await scrollOf();
    check(await wheelOn('#fm-gameplay', -100) == '7.6', 'wheel up raises a focused score by its step');
    check(await scrollOf() == held, 'stepping does not scroll the form');
    check(/^6[.,]4$/.test(await page.locator('#fm-lik').textContent()), 'the overall rating follows the wheel');
    check(await wheelOn('#fm-gameplay', 100) == '7.5' && await wheelOn('#fm-gameplay', 100) == '7.4', 'wheel down lowers it');
    await page.locator('#fm-creativity').focus();
    check(await wheelOn('#fm-creativity', -100) == '10' && await wheelOn('#fm-creativity', -100) == '10', 'the maximum holds');
    await page.locator('#fm-song').focus();
    check(await wheelOn('#fm-song', 100) == '0' && await wheelOn('#fm-song', 100) == '0', 'the minimum holds');
    await page.locator('#fm-pos').focus();
    check(await wheelOn('#fm-pos', -100) == '2' && await wheelOn('#fm-pos', -100) == '2', 'the position stops at the last place');
    await page.locator('#fm-attN').focus();
    check(await wheelOn('#fm-attN', -100) == '1', 'attempts step by one from empty');
    check(await page.locator('#fm-attT').textContent() == '1', 'the total attempts follow');
    await page.locator('#fm-tN_m').focus();
    check(await wheelOn('#fm-tN_m', -100) == '1' && await wheelOn('#fm-tN_m', 100) == '0' && await wheelOn('#fm-tN_m', 100) == '0', 'a focused duration part steps inside its range');
    await page.locator('#fm-enj').focus();
    await page.mouse.move(5, 5);
    await page.mouse.wheel(0, -100);
    check(await page.locator('#fm-enj').inputValue() == '8', 'the wheel elsewhere leaves the focused field alone');

    const sections = await page.evaluate(() => [...document.querySelectorAll('#fm > fieldset')].map(set => ({ legend: set.querySelector('legend').firstChild.textContent.trim(), tags: !!set.querySelector('#tgq, #tgs'), help: !!set.querySelector('legend .help-tip') })));
    const tagSection = sections.filter(section => section.tags);
    check(tagSection.length == 1 && tagSection[0].legend == 'Tags' && tagSection[0].help, 'tags have one titled section with help ' + JSON.stringify(sections));
    check(sections.indexOf(tagSection[0]) == sections.findIndex(section => /Valoraci|Rating/.test(section.legend)) + 1, 'the tags section follows the rating');
    const look = await page.evaluate(() => {
        const paint = node => ({ background: getComputedStyle(node).backgroundColor, border: getComputedStyle(node).borderTopColor, color: getComputedStyle(node).color });
        return { chosen: paint(document.querySelector('#tgs .chip')), suggested: paint(document.querySelector('#tgr .chip')) };
    });
    check(look.chosen.background != look.suggested.background && look.chosen.border != look.suggested.border, 'chosen and suggested tags look different ' + JSON.stringify(look));

    await page.locator('#tgr [data-act=tgadd]').click();
    await page.locator('#fm [type=submit]').click();
    await page.waitForFunction(() => !document.querySelector('.rcol #fm'));
    const saved = await page.evaluate(() => ({ ...findLevel('a'), tags: [...findLevel('a').tags], order: [...profile.order.classic] }));
    check(JSON.stringify(saved.tags) == '["Rebeated","Fluked"]' && saved.gameplay == 7.4 && saved.creativity == 10 && saved.song == 0 && saved.enj == 8 && saved.attN == 1 && saved.tN == 0,
        'saving keeps the tags and the stepped values ' + JSON.stringify(saved));
    check(JSON.stringify(saved.order) == '["b","a"]', 'the stepped position was saved');
    return 'rating, wheel and tags ok';
}
