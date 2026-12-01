/* global document, getComputedStyle, innerWidth */

/**
 * The level details lay themselves out by the width of their panel: a compact thumbnail beside the name, two columns of sections when both
 * fit, full-width notes and histogram, a capped 16:9 video and no gap where a section is missing. Pass this to the browser runner.
 */
export default async function checkDetailLayout(page) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const pixel = { status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#357"/></svg>' };
    await page.route(/levelthumbs|img\.youtube/, route => route.fulfill(pixel));
    const ALL = { levelId: '10565740', creator: 'Riot', diff: 'Extreme Demon', rating: 'epic', attN: 11511, attC: 250, tN: 25200, tP: 3600, tPC: 60, date: '2026-01-02',
        link: 'https://youtu.be/Ab_12-cDef3', enj: 7.5, gameplay: 8.1, creativity: 8.1, song: 8.1, decoration: 8.2, lik: 8.125, tags: ['Rebeated', 'Fluked'],
        notes: 'A long note about the level. '.repeat(30), deaths: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 40, i % 7 + 1])), ar: { s: 'r', p: 12 }, gdl: 45 };
    const pick = keys => Object.fromEntries(keys.map(key => [key, ALL[key]]));
    const show = (kind, fields) => page.evaluate(`profile = emptyProfile(); profile.levels = [{ id: 'a', name: 'A level with quite a long name', kind: '${kind}', tags: [], deaths: {}, ...${JSON.stringify(fields)} }];
        profile.order.${kind} = ['a']; ui.tab = '${kind}'; ui.sel = 'a'; ui.edit = 0; render(); new Promise(resolve => setTimeout(resolve, 60))`);
    const layout = () => page.evaluate(() => {
        const rect = node => { const box = node.getBoundingClientRect(); return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height }; };
        const one = selector => { const node = document.querySelector('.rcol ' + selector); return node && rect(node); };
        const panel = document.querySelector('.rcol'), box = panel.querySelector('.box');
        return {
            panel: rect(panel), sideways: panel.scrollWidth - panel.clientWidth, page: document.documentElement.scrollWidth - innerWidth,
            hero: one('.hero'), title: one('h2'), identity: one('.level-identity'), ranks: one('.detail-ranks'), video: one('.yt'), grid: one('.dgrid'), notes: one('.level-notes'), hist: one('.hist'),
            sections: [...panel.querySelectorAll('.level-section')].map(node => ({ ...rect(node), wide: node.classList.contains('wide'), name: node.querySelector('summary').textContent })),
            rows: [...panel.querySelectorAll('.level-section[open]')].map(node => ({ name: node.querySelector('summary').textContent,
                blank: Math.round(node.getBoundingClientRect().bottom - Math.max(...[...node.querySelectorAll('*')].map(child => child.getBoundingClientRect().bottom)) - 12) })),
            clipped: [...box.querySelectorAll('dd, dt, b, small, .chip, .level-link, summary')].filter(node => node.getClientRects().length && !node.closest('.hist, .ax')
                && (node.getBoundingClientRect().right > panel.getBoundingClientRect().right + 1 || node.getBoundingClientRect().left < panel.getBoundingClientRect().left - 1)).map(node => node.textContent.slice(0, 30)),
            chip: one('.nlw-tier')?.height, link: panel.querySelector('.yt')?.href, target: panel.querySelector('.yt')?.target, icon: !!panel.querySelector('.yt .i'), fit: panel.querySelector('.yt img') && getComputedStyle(panel.querySelector('.yt img')).objectFit
        };
    });
    const assertTidy = (state, label, blank = 90) => {
        check(state.sideways <= 0 && state.page <= 0, `${label}: sideways scrolling ${state.sideways} ${state.page}`);
        check(!state.clipped.length, `${label}: clipped ${state.clipped.join(' | ')}`);
        for (const [index, a] of state.sections.entries())
            for (const b of state.sections.slice(index + 1))
                check(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${label}: ${a.name} overlaps ${b.name}`);
        // Every row reaches both edges of the grid and its cards end together, so nothing leaves a hole.
        for (const row of Map.groupBy(state.sections, section => Math.round(section.top)).values()) {
            check(Math.abs(Math.min(...row.map(section => section.left)) - state.grid.left) < 2 && Math.abs(Math.max(...row.map(section => section.right)) - state.grid.right) < 2, `${label}: a row with ${row.map(section => section.name)} leaves a gap`);
            check(Math.max(...row.map(section => section.bottom)) - Math.min(...row.map(section => section.bottom)) < 2, `${label}: uneven cards ${row.map(section => section.name)}`);
        }
        for (const row of state.rows)
            check(row.blank <= blank, `${label}: ${row.name} has ${row.blank}px of empty space`);
        for (const section of state.sections.filter(candidate => candidate.wide))
            check(Math.abs(section.width - state.grid.width) < 2, `${label}: ${section.name} does not use the full width`);
    };
    const columns = state => Math.max(...[...Map.groupBy(state.sections, section => Math.round(section.top)).values()].map(row => row.length));
    for (const theme of ['nebula', 'porcelain', 'crimson']) {
        for (const lang of ['es', 'en']) {
            await page.evaluate(`ui.theme = '${theme}'; ui.lang = '${lang}'`);
            for (const kind of ['classic', 'platform']) {
                for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1100, 800], [932, 430], [768, 1024], [390, 844], [320, 640]]) {
                    const label = `${theme} ${lang} ${kind} ${width}x${height}`;
                    await page.setViewportSize({ width, height });
                    await show(kind, ALL);
                    const state = await layout();
                    assertTidy(state, label);
                    check(columns(state) == (state.panel.width >= 34 * 16 ? 2 : 1), `${label}: ${columns(state)} columns in a ${state.panel.width}px panel`);
                    check(state.hero.height >= 85 && state.hero.height <= 121, `${label}: the thumbnail is ${state.hero.height}px tall`);
                    if (state.panel.width >= 28 * 16) {
                        check(Math.abs(state.hero.width / state.hero.height - 16 / 9) < 0.05, `${label}: the thumbnail is not 16:9`);
                        check(state.title.left >= state.hero.right && state.identity.left >= state.hero.right && state.title.top < state.hero.bottom, `${label}: the name is not beside the thumbnail`);
                        check(state.ranks.top >= state.hero.bottom && state.ranks.top >= state.identity.bottom, `${label}: the ranks overlap the header`);
                    }
                    check(!state.chip || state.chip < 40, `${label}: the NLW tier breaks into several lines`);
                    check(Math.abs(state.video.width / state.video.height - 16 / 9) < 0.06 && state.video.width <= 289 && state.fit == 'cover', `${label}: video ${state.video.width}x${state.video.height}`);
                    check(state.link == ALL.link && state.target == '_blank' && state.icon, `${label}: the video link changed`);
                    check(state.hist.width >= state.grid.width * 0.85 && state.notes.width >= state.grid.width * 0.85, `${label}: the notes or the histogram are squeezed`);
                    const bar = await page.evaluate(() => {
                        const pane = document.querySelector('.rcol');
                        pane.scrollTop = 99999;
                        document.scrollingElement.scrollTop = 99999;
                        const actions = document.querySelector('.level-action-bar').getBoundingClientRect(), last = document.querySelector('.level-section:last-child').getBoundingClientRect();
                        return { last: last.bottom, top: actions.top, shown: actions.bottom <= document.documentElement.clientHeight + 1 };
                    });
                    check(bar.shown && bar.last <= bar.top + 1, `${label}: the actions overlap the content at the end`);
                }
            }
        }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const keys of [[], ['attN'], ['date'], ['enj'], ['tags'], ['notes'], ['deaths'], ['attN', 'enj'], ['attN', 'deaths'], ['date', 'tags', 'notes'], ['attN', 'date', 'enj', 'deaths'], ['attN', 'date', 'enj', 'tags'], ['attN', 'enj', 'tags', 'notes', 'deaths']]) {
        await show('classic', pick(keys));
        const state = await layout();
        check(!state.hero, `${keys}: a level without an ID shows an empty thumbnail`);
        if (state.sections.length)
            assertTidy(state, `only ${keys}`, 170);
    }
    await show('classic', ALL);
    await page.locator('.level-section summary').first().click();
    const folded = await layout();
    check(folded.sections[0].height < 60 && columns(folded) == 2, 'a folded section keeps its row height or moves the others');
    // A narrow panel in a wide window falls back to one column: the layout follows the panel.
    await page.evaluate(() => document.querySelector('.split').style.setProperty('grid-template-columns', 'minmax(0, 1fr) 420px'));
    check(columns(await layout()) == 1, 'a narrow panel in a wide window keeps two columns');
    return 'passed';
}
