import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

function statsApp(nodes = new Map()) {
    const document = { body: {}, addEventListener() {}, querySelector: selector => nodes.get(selector) ?? null, querySelectorAll: () => [] };
    const files = ['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/empty-list.js',
        'js/components/timeline.js', 'js/components/rankings.js', 'js/components/compare.js', 'js/components/estimate-place.js', 'js/components/estimate-screen.js', 'js/components/compare-screen.js', 'js/components/stats.js', 'js/components/level-form-guard.js', 'js/render.js', 'js/components/help-tip.js', 'js/events.js'];
    const loaded = loadScripts(files, { localStorage: {}, document, window: { addEventListener() {}, scrollTo() {} } });
    loaded.app('profile = emptyProfile(); ui.lang = "en"');
    return loaded.app;
}

const plainStats = value => JSON.parse(JSON.stringify(value));
const statsFixture = `profile.levels = [
    { id: 'b', name: 'Beta', kind: 'classic', diff: 'Easy', attN: 10, tN: 36000, enj: 0, date: '2025-01-01', levelId: '123' },
    { id: 'a', name: 'Alpha', kind: 'classic', diff: 'Hard', attC: 10, tP: 77400, enj: 7.5, date: '2025-01-02' },
    { id: 'z', name: 'Zero', kind: 'classic', attN: 0, tN: 0, enj: 5, date: '2025-01-03' },
    { id: 'm', name: 'Missing', kind: 'classic', attN: null, enj: null, date: '2025-01-04' },
    { id: 'n', name: 'Absent', kind: 'classic' },
    { id: 'u', name: 'Undated', kind: 'classic', attN: 20, enj: 9 },
    { id: 'p', name: 'Platform', kind: 'platform', diff: 'Hard', attN: 30, tN: 18000, date: '2025-01-01' }
]`;

test('rankings sort both directions with alphabetical ties, preserving zero and excluding missing metrics', () => {
    const app = statsApp();
    app(statsFixture);
    assert.deepEqual(plainStats(app('rankingData().ranked.map(level => level.id)')), ['u', 'a', 'b', 'z']);
    app('ui.rankingDirection = "asc"');
    assert.deepEqual(plainStats(app('rankingData().ranked.map(level => level.id)')), ['z', 'a', 'b', 'u']);
    app('ui.rankingMetric = "time"');
    assert.deepEqual(plainStats(app('rankingData().ranked.map(level => level.id)')), ['z', 'b', 'a']);
    assert.equal(app('LEVEL_METRICS.time.read(findLevel("m"))'), null);
    assert.equal(app('LEVEL_METRICS.att.read(findLevel("m"))'), null);
    app('ui.rankingMetric = "enj"');
    assert.deepEqual(plainStats(app('rankingData().ranked.map(level => level.id)')), ['b', 'z', 'a', 'u']);
    app('ui.rankingDirection = "desc"');
    assert.deepEqual(plainStats(app('rankingData().ranked.map(level => level.id)')), ['u', 'a', 'z', 'b']);
    app('ui.rankingMode = "platform"');
    assert.deepEqual(plainStats(app('rankingData().ranked')), []);
    app('ui.rankingMetric = "att"');
    assert.deepEqual(plainStats(app('rankingData().ranked.map(level => level.id)')), ['p']);
});

test('top ten limits results; View all keeps ordering and appends alphabetized missing levels with no position', () => {
    const app = statsApp();
    app(`profile.levels = Array.from({ length: 12 }, (_, index) => ({ id: 'l' + index, name: 'Level ' + index, kind: 'classic', attN: index }));
        profile.levels.push({ id: 'm', name: 'Missing', kind: 'classic' }, { id: 'a', name: 'Absent', kind: 'classic' })`);
    assert.equal(app('rankingData().ranked.length'), 10);
    assert.equal(app('rankingData().missing.length'), 0);
    app('ui.rankingAll = true');
    assert.equal(app('rankingData().ranked.length'), 12);
    assert.deepEqual(plainStats(app('rankingData().missing.map(level => level.id)')), ['a', 'm']);
    const markup = app('rankingsHtml()');
    assert.ok(markup.indexOf('Level 0') < markup.indexOf('Absent'));
    assert.match(markup, /<h3 class=grp>Attempts not recorded<\/h3>/);
    assert.match(app('statCard(profile.levels.at(-1), null, [])'), /class=stat-position>—<\/span>/);
    app('ui.rankingDirection = "asc"; ui.rankingMetric = "time"; setRankingAll()');
    assert.deepEqual(plainStats(app('[ui.rankingAll, ui.rankingDirection, ui.rankingMetric]')), [false, 'asc', 'time']);
});

test('rankings distinguish an empty mode from no recorded metric and escape card data', () => {
    const app = statsApp();
    assert.match(app('rankingsHtml()'), /No levels in this mode/);
    app(`profile.levels = [{ id: 'x"', name: '<img onerror=bad>', kind: 'classic', levelId: '123' }]`);
    assert.match(app('rankingsHtml()'), /No levels have this metric/);
    app('ui.rankingAll = true');
    assert.match(app('rankingsHtml()'), />&lt;img onerror=bad&gt;<\/span>/);
    assert.doesNotMatch(app('rankingsHtml()'), /<img onerror=bad>/);
    assert.doesNotMatch(app('rankingsHtml()'), /<button[^>]*stat-card|compare/);
});

test('changing-label ranking buttons omit pressed state while segments expose it', () => {
    const app = statsApp();
    for (const allLevels of [false, true]) {
        app(`ui.rankingAll = ${allLevels}; ui.rankingDirection = '${allLevels ? 'asc' : 'desc'}'`);
        const markup = app('rankingControls(7)');
        for (const action of ['ranking-order', 'ranking-all'])
            assert.doesNotMatch(markup.match(new RegExp(`<button[^>]*data-act=${action}[^>]*>`))[0], /aria-pressed/);
        assert.doesNotMatch(markup, /compare/);
        assert.match(markup, /data-act=ranking-mode data-v="classic" aria-pressed=true/);
        assert.match(markup, /data-act=ranking-metric data-v="att" aria-pressed=true/);
        assert.ok(markup.includes(allLevels ? '>Lowest first</button>' : '>Highest first</button>'));
        assert.ok(markup.includes(allLevels ? '>Top 10</button>' : '>View all (7)</button>'));
    }
});

test('timeline selects dated levels with the active metric and keeps recorded zero', () => {
    const app = statsApp();
    app(statsFixture);
    assert.deepEqual(plainStats(app('timelineData().levels.map(level => level.id)')), ['b', 'a', 'z', 'p']);
    app('ui.timelineMetric = "time"');
    assert.deepEqual(plainStats(app('timelineData().levels.map(level => level.id)')), ['b', 'a', 'z', 'p']);
    app('profile.levels[0].tN = null; profile.levels[3].tN = 1');
    assert.deepEqual(plainStats(app('timelineData().levels.map(level => level.id)')), ['a', 'z', 'm', 'p']);
    const markup = app('timelineHtml()');
    assert.match(markup, /data-id="z"/);
    assert.doesNotMatch(markup, /data-id="b"|data-id="u"|data-id="n"/);
    app('ui.timelineMetric = "att"; profile.levels[0].attN = 21500');
    assert.deepEqual(plainStats(app('timelineData().grid')), [10000, 20000, 21500]);
});

test('playtime timeline labels ten-hour guides and shows short hour values at high zoom', () => {
    const app = statsApp();
    app(statsFixture);
    app('ui.timelineMetric = "time"; ui.z = 60');
    assert.deepEqual(plainStats(app('timelineData().grid')), [36000, 72000, 77400]);
    const markup = app('timelineHtml()');
    assert.match(markup, />10h<\/text>/);
    assert.match(markup, />20h<\/text>/);
    assert.equal((markup.match(/>21\.5h<\/text>/g) || []).length, 2);
    app('profile.levels = [{ id: "only", name: "Only", kind: "classic", date: "2025-01-01", tN: 72001 }]');
    assert.deepEqual(plainStats(app('timelineData().grid')), [36000, 72001]);
    app('profile.levels = []');
    assert.doesNotMatch(app('timelineHtml()'), /NaN|Infinity/);
});

for (const metric of ['att', 'time']) {
    test(`${metric} timeline keeps full-width guides and axis fixed while the plot zooms`, () => {
        const app = statsApp();
        app(statsFixture);
        app(`ui.timelineMetric = '${metric}'; findLevel('b').attN = 21500`);
        const layersAt = zoom => {
            app(`ui.z = ${zoom}`);
            const markup = app('timelineHtml()');
            const grid = markup.match(/<svg class=timeline-grid\b[^>]*>[\s\S]*?<\/svg>/)?.[0];
            const plot = markup.match(/<div id=tlw tabindex=-1>(<svg\b[^>]*>[\s\S]*?<\/svg>)<\/div>/)?.[1];
            assert.ok(grid && plot, 'The fixed grid and scrolling plot are separate SVGs');
            return { grid, plot };
        };
        const minimum = layersAt(6), maximum = layersAt(160);
        assert.equal(minimum.grid, maximum.grid);
        assert.match(minimum.grid, /<svg\b[^>]*aria-hidden=true[^>]*width="100%"[^>]*height=370/);
        assert.match(minimum.plot, /<svg\b[^>]*width="68"/);
        assert.match(maximum.plot, /<svg\b[^>]*width="530"/);
        const lines = minimum.grid.match(/<line\b[^>]*>/g);
        assert.equal(lines.length, 4);
        for (const line of lines)
            assert.match(line, /\bx1=0 x2="100%"/);
        for (const guide of lines.slice(0, 2))
            assert.match(guide, /stroke-dasharray="4"/);
        assert.match(lines[2], /y1=25 y2=25/);
        assert.doesNotMatch(lines[2], /stroke-dasharray/);
        assert.match(lines[3], /y1=290 y2=290[^>]*stroke-width=2/);
        for (const { plot } of [minimum, maximum]) {
            assert.doesNotMatch(plot, /<line\b/);
            assert.match(plot, /<polyline\b/);
            assert.match(plot, /<rect class=pt\b/);
        }
    });
}

test('timeline markers sit on the grid line of their value', () => {
    const app = statsApp();
    app('profile.levels = [{ id: "mid", name: "Mid", kind: "classic", date: "2025-01-01", attN: 10000 }, { id: "top", name: "Top", kind: "classic", date: "2025-01-02", attN: 25000 }]');
    const markup = app('timelineHtml()'), grid = plainStats(app('timelineData().grid'));
    const gridLineY = [...markup.matchAll(/y1=([\d.]+) y2=[\d.]+ stroke="var\(--ln\)"/g)].map(match => +match[1]);
    const markerCenterY = id => +markup.split(`<rect class=pt data-id="${id}"`)[1].match(/y=(-?[\d.]+)/)[1] + 6;
    assert.deepEqual(grid, [10000, 20000, 25000]);
    assert.equal(markerCenterY('mid'), gridLineY[grid.indexOf(10000)]);
    assert.equal(markerCenterY('top'), gridLineY[grid.indexOf(25000)]);
});

test('timeline tooltip uses the current metric, formatted date and escaped user content', () => {
    const app = statsApp();
    app(statsFixture);
    app('profile.levels[0].name = "<b>Beta</b>"');
    assert.equal(app('timelineTooltip(findLevel("b"))'), '<img src="https://levelthumbs.prevter.me/thumbnail/123/small" alt=""><b>&lt;b&gt;Beta&lt;/b&gt;</b><br>10 attempts · 01/01/2025');
    app('ui.timelineMetric = "time"');
    assert.match(app('timelineTooltip(findLevel("b"))'), /10h 0m 0s · 01\/01\/2025/);
    assert.doesNotMatch(app('timelineTooltip(findLevel("a"))'), /<img/);
});

for (const [metric, ids, rows] of [
    ['att', ['b', 'p', 'a', 'z'], [
        ['01/01/2025', '&lt;b&gt;Beta&lt;/b&gt;', '10'], ['01/01/2025', 'Platform', '1,234'],
        ['02/01/2025', 'Alpha', '10'], ['03/01/2025', 'Zero', '0']
    ]],
    ['time', ['p', 'b', 'a', 'z'], [
        ['01/01/2025', 'Platform', '5h'], ['01/01/2025', '&lt;b&gt;Beta&lt;/b&gt;', '10h'],
        ['02/01/2025', 'Alpha', '21.5h'], ['03/01/2025', 'Zero', '0h']
    ]]
]) {
    test('timeline table matches the plotted ' + metric + ' points and their order', () => {
        const app = statsApp();
        app(statsFixture);
        app("ui.timelineMetric = '" + metric + "'; findLevel('p').attN = 1234; findLevel('b').name = '<b>Beta</b>'");
        const markup = app('timelineHtml()');
        assert.deepEqual([...markup.matchAll(/<rect class=pt data-id="([^"]+)"/g)].map(match => match[1]), ids);
        const details = markup.match(/<details([^>]*)>([\s\S]*?)<\/details>/);
        assert.ok(details);
        assert.doesNotMatch(details[1], /\bopen\b/);
        assert.match(details[2], /<summary[^>]*>Show data<\/summary>/);
        assert.match(details[2], /<table><caption>[^<]+<\/caption>/);
        assert.deepEqual([...details[2].matchAll(/<th scope=col>([^<]+)<\/th>/g)].map(match => match[1]), ['Date', 'Level', 'Value']);
        assert.deepEqual([...details[2].matchAll(/<tr><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(match => match.slice(1)), rows);
    });
}

test('timeline exposes a localized chart summary and distinct zoom names', () => {
    const app = statsApp();
    app(statsFixture);
    let markup = app('timelineHtml()');
    const label = markup.match(/role=img aria-label="([^"]+)"/)[1];
    assert.match(label, /Attempts per level.*\b4\b.*January 1, 2025.*January 3, 2025.*\b30\b/);
    assert.equal((markup.match(/<svg aria-hidden=true/g) || []).length, 2);
    assert.match(markup, /data-act=zo aria-label="Zoom out timeline"/);
    assert.match(markup, /data-act=zi aria-label="Zoom in timeline"/);
    app('ui.lang = "es"; ui.timelineMetric = "time"; profile.levels = [findLevel("z")]');
    markup = app('timelineHtml()');
    assert.match(markup, /aria-label="Tiempo de juego por nivel[^"]*\b1\b[^"]*3 de enero de 2025[^"]*3 de enero de 2025[^"]*0h/);
    assert.match(markup, /<summary[^>]*>Ver datos<\/summary>/);
});

test('Statistics offers an add action only on an editable empty profile', () => {
    const app = statsApp();
    let markup = app('stats()');
    assert.match(markup, /class=empty/);
    assert.ok(markup.includes(app('ICONS.metricLevels')));
    assert.match(markup, /<h3>No levels yet<\/h3><p>[^<]+<\/p><button[^>]*data-act=add>.* Add level<\/button>/);
    assert.doesNotMatch(markup, /class=kpis|id=timeline-well/);
    app('viewing = {}');
    markup = app('stats()');
    assert.equal(markup, '<p class=by>No levels yet</p>');
});

test('Statistics uses a singular level KPI label for one level', () => {
    const app = statsApp();
    for (const [lang, singular, plural] of [['en', 'Level', 'Levels'], ['es', 'Nivel', 'Niveles']]) {
        app(`ui.lang = '${lang}'; profile.levels = []`);
        assert.doesNotMatch(app('stats()'), /class=kpis/);
        app(statsFixture);
        for (const [count, label] of [[2, plural], [1, singular]]) {
            app(`profile.levels = profile.levels.slice(0, ${count})`);
            assert.match(app('stats()'), new RegExp(`>${label}</small><b>${count}</b>`));
        }
    }
});

test('timeline keeps metric controls when levels lack a dated value', () => {
    const app = statsApp();
    app("profile.levels = [{ attN: 10 }, { date: '2025-01-01', tN: 20 }]");
    const markup = app('timelineHtml()');
    assert.equal((markup.match(/data-act=timeline-metric/g) || []).length, 2);
    assert.match(markup, /No dated levels have this metric/);
    assert.doesNotMatch(markup, /<svg|<details/);
});

test('timeline keeps its data disclosure open after metric changes, including an empty metric', () => {
    const nodes = new Map();
    const well = {
        dataset: {},
        set innerHTML(markup) {
            const details = markup.match(/<details[^>]*>/);
            nodes.set('#timeline-data', details ? { open: /\bopen\b/.test(details[0]) } : null);
        }
    };
    nodes.set('#timeline-well', well);
    const app = statsApp(nodes);
    app(statsFixture);
    well.innerHTML = app('timelineHtml()');
    assert.equal(nodes.get('#timeline-data').open, false);
    nodes.get('#timeline-data').open = true;
    app('ACTIONS["timeline-metric"]({ dataset: { v: "time" } })');
    assert.equal(nodes.get('#timeline-data').open, true);
    app('profile.levels = [{ date: "2025-01-01", tN: 10 }]; setTimelineMetric("att")');
    assert.equal(nodes.get('#timeline-data'), null);
    app('setTimelineMetric("time")');
    assert.equal(nodes.get('#timeline-data').open, true);
    nodes.get('#timeline-data').open = false;
    app('setTimelineMetric("time")');
    assert.equal(nodes.get('#timeline-data').open, false);
});

test('rankings changes preserve metric, direction and the comparison, which lives in its own screen', () => {
    const app = statsApp();
    app(statsFixture);
    app('ui.comparison.slots = ["a", null]');
    app('setRankingMetric("time"); setRankingOrder(); setRankingAll()');
    assert.deepEqual(plainStats(app('[ui.rankingMetric, ui.rankingDirection, ui.rankingAll, ui.comparison.slots]')), ['time', 'asc', true, ['a', null]]);
    app('setRankingMode("platform")');
    assert.equal(app('ui.rankingMode'), 'platform');
    assert.deepEqual(plainStats(app('ui.comparison')), { kind: 'classic', slots: ['a', null], target: null, queries: ['', ''] });
});

test('existing totals and distributions remain before rankings and count all modes', () => {
    const app = statsApp();
    app(statsFixture);
    assert.deepEqual(plainStats(app('statsSummary()')), { levelCount: 7, attemptTotal: 70, playSeconds: 131400, playHours: 37, average: 14, averageSeconds: 32850, enjoymentCount: 4, enjoymentAverage: 5.375 });
    const markup = app('stats()').replace(/<svg\b[^>]*aria-hidden=true[^>]*>[\s\S]*?<\/svg>/g, '');
    assert.match(markup, /<div class=kpi><small>Levels<\/small><b>7<\/b><div class=kpi-modes><div><small>Classic<\/small><b>6<\/b><\/div><div><small>Platformer<\/small><b>1<\/b><\/div><\/div><\/div>/);
    assert.match(markup, /<small>Total attempts<\/small><b>70<\/b><small class=kpi-sub>Average attempts per level<\/small><b class=kpi-sub-value>14<\/b>/);
    assert.match(markup, /<small>Total hours<\/small><b>36.5<\/b><small class=kpi-sub>Average time per level<\/small><b class=kpi-sub-value>9 h 7 min<\/b>/);
    assert.doesNotMatch(markup, /Most attempts/);
    const counts = type => [...markup.match(new RegExp('<div class="well ' + type + '">([\\s\\S]+?)</div></div>'))[1]
        .matchAll(/<div class=hb><span>([^<]+)<\/span>.*?<b>(\d+)<\/b>/g)]
        .map(match => [match[1], Number(match[2])]);
    assert.deepEqual(counts('d'), [['Easy', 1], ['Hard', 2], ['Unknown', 4]]);
    assert.deepEqual(counts('y'), [['2025', 5]]);
    assert.ok(markup.indexOf('class=kpis') < markup.indexOf('id=timeline-well'));
    assert.ok(markup.indexOf('By difficulty') < markup.indexOf('id=rankings-well'));
    assert.ok(markup.indexOf('By year') < markup.indexOf('id=rankings-well'));
});

test('average enjoyment counts recorded zeros and decimals across both modes, and skips missing, invalid and wishlist scores', () => {
    const app = statsApp();
    app(`profile.levels = [
        { kind: 'classic', enj: 0 }, { kind: 'classic', enj: 7.5 }, { kind: 'platform', enj: 9.2 },
        { kind: 'classic', enj: null }, { kind: 'classic' }, { kind: 'classic', enj: '' }, { kind: 'classic', enj: '8' },
        { kind: 'classic', enj: NaN }, { kind: 'classic', enj: Infinity }, { kind: 'classic', enj: -1 }, { kind: 'platform', enj: 10.5 }
    ]; profile.wishlists = [{ id: 'w', name: 'W', items: [{ id: 'i', name: 'I', enj: 10 }] }]`);
    const summary = plainStats(app('statsSummary()'));
    assert.equal(summary.enjoymentCount, 3);
    assert.ok(Math.abs(summary.enjoymentAverage - 16.7 / 3) < 1e-9);
    assert.equal(summary.levelCount, 11);
});

test('the enjoyment card shows one localized decimal out of 10 and how many levels are scored', () => {
    const app = statsApp();
    const card = () => app('stats()').replace(/<svg\b[^>]*aria-hidden=true[^>]*>[\s\S]*?<\/svg>/g, '').match(/<div class="kpi kpi-pair"><small>Average enjoyment[\s\S]*?<\/b><\/div>|<div class="kpi kpi-pair"><small>Disfrutabilidad promedio[\s\S]*?<\/b><\/div>/)?.[0];
    app(statsFixture);
    assert.equal(card(), '<div class="kpi kpi-pair"><small>Average enjoyment</small><b>5.4<span class=kpi-scale>/10</span></b><small class=kpi-sub>Levels scored</small><b class=kpi-sub-value>4 of 7</b></div>');
    app("ui.lang = 'es'");
    assert.equal(card(), '<div class="kpi kpi-pair"><small>Disfrutabilidad promedio</small><b>5,4<span class=kpi-scale>/10</span></b><small class=kpi-sub>Niveles con puntuación</small><b class=kpi-sub-value>4 de 7</b></div>');
    app("ui.lang = 'en'; profile.levels = [{ kind: 'classic', enj: 10 }, { kind: 'platform', enj: 10 }]");
    assert.match(card(), /<b>10\.0<span class=kpi-scale>\/10<\/span><\/b>[\s\S]*<b class=kpi-sub-value>2 of 2<\/b>/);
    app("profile.levels = [{ kind: 'classic', enj: 3.25 }]");
    assert.match(card(), /<b>3\.3<span class=kpi-scale>/);
    app("profile.levels = [{ kind: 'classic' }, { kind: 'classic', enj: null }]");
    assert.match(card(), /<b>—<\/b><small class=kpi-sub>Levels scored<\/small><b class=kpi-sub-value>0 of 2<\/b>/);
});

test('the Levels card localizes its total and its Classic and Platformer counts', () => {
    const app = statsApp();
    app(statsFixture);
    app("profile.levels = Array.from({ length: 1500 }, (_, i) => ({ kind: i < 1499 ? 'classic' : 'platform' })); ui.lang = 'en'");
    assert.match(app('levelsKpi(1500)'), /<b>1,500<\/b><div class=kpi-modes><div><small>Classic<\/small><b>1,499<\/b><\/div><div><small>Platformer<\/small><b>1<\/b>/);
    app("profile.levels = [{ kind: 'platform' }]; ui.lang = 'es'");
    assert.match(app('levelsKpi(1)'), /<\/svg>Nivel<\/small><b>1<\/b><div class=kpi-modes><div><small>Clásicos<\/small><b>0<\/b><\/div><div><small>Plataforma<\/small><b>1<\/b>/);
});
test('the difficulty chart tells unrated levels from unknown difficulties without changing saved data', () => {
    const app = statsApp();
    app(`profile.levels = [
        { id: 'r', name: 'Rated', kind: 'classic', diff: 'Insane', rating: 'rated' },
        { id: 'u', name: 'Unrated', kind: 'classic', diff: null, rating: 'unrated' },
        { id: 'k', name: 'Unknown', kind: 'classic', rating: 'featured' },
        { id: 'o', name: 'Old value', kind: 'platform', diff: 'Legacy' }
    ]`);
    for (const [lang, unrated, unknown] of [['es', 'Sin rate', 'Desconocida'], ['en', 'Unrated', 'Unknown']]) {
        app(`ui.lang = '${lang}'`);
        const chart = app('stats()').match(/<div class="well d">([\s\S]+?)<\/div><\/div>/)[1];
        assert.deepEqual([...chart.matchAll(/<div class=hb><span>([^<]+)<\/span>.*?<b>(\d+)<\/b>/g)].map(match => [match[1], Number(match[2])]),
            [['Insane', 1], [unrated, 1], [unknown, 2]]);
    }
    assert.equal(app('findLevel("o").diff'), 'Legacy');
    assert.equal(app('findLevel("u").diff'), null);
});

test('summary play time reads in hours and minutes, or seconds under a minute', () => {
    const app = statsApp();
    app("ui.lang = 'en'");
    for (const [seconds, text] of [[0, '0 s'], [59, '59 s'], [60, '1 min'], [3599, '59 min'], [3600, '1 h 0 min'], [36000000 + 120, '10,000 h 2 min']])
        assert.equal(app('formatPlaytime')(seconds), text);
});
