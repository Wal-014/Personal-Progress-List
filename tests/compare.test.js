import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

function compareApp(nodes = new Map()) {
    const document = { body: {}, addEventListener() {}, querySelector: selector => nodes.get(selector) ?? null, querySelectorAll: () => [] };
    const files = ['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/empty-list.js', 'js/components/help-tip.js', 'js/nlw.js',
        'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/rankings.js', 'js/components/compare.js', 'js/components/estimate-place.js', 'js/components/estimate-screen.js', 'js/components/compare-screen.js',
        'js/components/stats.js', 'js/components/level-form-guard.js', 'js/render.js', 'js/events.js'];
    const loaded = loadScripts(files, { localStorage: {}, document, window: { addEventListener() {}, scrollTo() {} } });
    loaded.app('profile = emptyProfile(); ui.lang = "en"; ui.tab = "compare"');
    return loaded.app;
}

const plain = value => JSON.parse(JSON.stringify(value));

const compareFixture = `profile.levels = [
    { id: 'b', name: 'Beta', kind: 'classic', diff: 'Easy', attN: 10, tN: 36000, enj: 0, date: '2025-01-01', levelId: '123' },
    { id: 'a', name: 'Alpha', kind: 'classic', diff: 'Hard', attC: 10, tP: 77400, enj: 7.5, date: '2025-01-02' },
    { id: 'z', name: 'Zero', kind: 'classic', attN: 0, tN: 0, enj: 5, date: '2025-01-03' },
    { id: 'm', name: 'Missing', kind: 'classic', attN: null, enj: null, date: '2025-01-04' },
    { id: 'n', name: 'Absent', kind: 'classic' },
    { id: 'u', name: 'Undated', kind: 'classic', attN: 20, enj: 9 },
    { id: 'p', name: 'Platform', kind: 'platform', diff: 'Hard', attN: 30, tN: 18000, date: '2025-01-01' }
]`;

test('card picks fill slot one then two, replace only two, and remove a selected card without changing its partner', () => {
    const app = compareApp();
    app(compareFixture);
    app('pickComparisonLevel("a")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', null]);
    app('pickComparisonLevel("b")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', 'b']);
    app('pickComparisonLevel("z")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', 'z']);
    app('pickComparisonLevel("z")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', null]);
    app('pickComparisonLevel("b"); pickComparisonLevel("a")');
    assert.deepEqual(plain(app('ui.comparison.slots')), [null, 'b']);
    app('pickComparisonLevel("z")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['z', 'b']);
    app('pickComparisonLevel("p")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['z', 'b']);
    app('setComparisonKind("platform")');
    assert.deepEqual(plain(app('ui.comparison')), { kind: 'platform', slots: [null, null], target: null, queries: ['', ''] });
    assert.equal(app('ui.rankingMode'), 'classic', 'the rankings keep their own mode');
});

test('comparison search requires the exact option in the selected mode; stale ids count as empty', () => {
    const app = compareApp();
    app(compareFixture);
    app('ui.comparison.slots = ["gone", "b"]');
    assert.deepEqual(plain(app('comparisonLevels().map(level => level?.id || null)')), [null, 'b']);
    app('pickComparisonLevel("a")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', 'b']);
    app('setComparisonSearch({ dataset: { compareSlot: "0" }, value: "Zero" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['z', 'b']);
    app('setComparisonSearch({ dataset: { compareSlot: "1" }, value: "Beta · ID 123" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['z', 'b']);
    app('setComparisonSearch({ dataset: { compareSlot: "0" }, value: "Platform" })');
    app('setComparisonSearch({ dataset: { compareSlot: "0" }, value: "Beta" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['z', 'b']);
    assert.match(app('comparisonOptions("a", 0)'), />Beta · ID 123<\/button>/);
    assert.doesNotMatch(app('comparisonOptions("a", 0)'), />Platform<\/button>/);
    app('clearComparisonSlot(0)');
    assert.deepEqual(plain(app('ui.comparison.slots')), [null, 'b']);
});

test('comparison search moves an already selected level between slots without duplicating it or clearing an unrelated partner', () => {
    const app = compareApp();
    app(compareFixture);
    app('ui.comparison.slots = ["a", "b"]');
    app('setComparisonSearch({ dataset: { compareSlot: "1" }, value: "Alpha" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), [null, 'a']);
    app('setComparisonSearch({ dataset: { compareSlot: "0" }, value: "Alpha" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', null]);
    app('setComparisonSearch({ dataset: { compareSlot: "1" }, value: "Beta · ID 123" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', 'b']);
    app('setComparisonSearch({ dataset: { compareSlot: "0" }, value: "Alpha" })');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', 'b']);
});

test('comparison picker arrows wrap through the options and Escape returns to its search box', () => {
    const app = compareApp(), focused = [];
    const control = name => ({ name, focus() { focused.push(name); } });
    const input = control('input'), list = { hidden: true }, options = ['first', 'second', 'third'].map(control);
    const picker = { querySelector: selector => selector == 'input' ? input : list, querySelectorAll: () => options };
    [input, ...options].forEach(el => el.closest = selector => selector == '.compare-picker' ? picker : null);
    const press = (key, target) => {
        const event = { key, target, prevented: false, preventDefault() { this.prevented = true; } };
        return [app('comparePickerKeydown')(event), event.prevented];
    };
    assert.deepEqual(press('ArrowDown', input), [true, true]);
    assert.equal(list.hidden, false);
    press('ArrowDown', options[2]);
    press('ArrowUp', options[0]);
    press('ArrowUp', input);
    assert.deepEqual(focused, ['first', 'first', 'third', 'third']);
    assert.deepEqual(press('Escape', options[1]), [true, true]);
    assert.equal(focused.at(-1), 'input');
    assert.equal(list.hidden, true);
    assert.deepEqual(press('Enter', options[1]), [false, false]);
    assert.deepEqual(press('ArrowDown', { closest: () => null }), [false, false]);
});

test('filled comparison slots keep search inputs empty while their selection row identifies the level', () => {
    const app = compareApp();
    app(compareFixture);
    const markup = app('comparisonSlotHtml(findLevel("b"), 0)');
    const inputMarkup = markup.match(/<input\b[^>]*>/)[0];
    assert.doesNotMatch(inputMarkup, /\bvalue="[^"]+"/);
    assert.match(inputMarkup, /placeholder="Name or ID"/);
    assert.match(markup, /class=nm[^>]*>Beta<\/span>/);
    assert.match(markup, /class=by>ID 123<\/span>/);
});

test('comparison calculates neutral differences, larger side and relative or fixed range bar shares', () => {
    const app = compareApp();
    app(compareFixture);
    const row = (metric, left, right) => plain(app(`comparisonMetric(LEVEL_METRICS.${metric}, findLevel('${left}'), findLevel('${right}'))`));
    assert.deepEqual(row('att', 'a', 'b'), { values: [10, 10], shares: [100, 100], difference: '', arrow: '=' });
    assert.deepEqual(row('time', 'a', 'b'), { values: [77400, 36000], shares: [100, 36000 / 774], difference: '11h 30m 0s', arrow: '←' });
    assert.deepEqual(row('att', 'z', 'u'), { values: [0, 20], shares: [0, 100], difference: '20', arrow: '→' });
    assert.deepEqual(row('att', 'z', 'z'), { values: [0, 0], shares: [0, 0], difference: '', arrow: '=' });
    assert.deepEqual(row('enj', 'b', 'a'), { values: [0, 7.5], shares: [0, 75], difference: '7.5', arrow: '→' });
    assert.deepEqual(row('enj', 'z', 'u'), { values: [5, 9], shares: [50, 90], difference: '4', arrow: '→' });
    assert.deepEqual(row('att', 'm', 'b'), { values: [null, 10], shares: [null, 100], difference: null, arrow: null });
    assert.deepEqual(row('enj', 'm', 'a'), { values: [null, 7.5], shares: [null, 75], difference: null, arrow: null });
    app('ui.comparison.slots = ["m", "b"]');
    assert.match(app('comparisonHtml()'), /class=compare-value>-<\/span>/);
    assert.match(app('comparisonHtml()'), /Difficulty/);
    assert.doesNotMatch(app('comparisonMetricHtml(LEVEL_METRICS.att, findLevel("m"), findLevel("b"))'), /class=compare-gap|compare-track compare-1"><i/);
    assert.match(app('comparisonMetricHtml(LEVEL_METRICS.enj, findLevel("b"), findLevel("a"))'), /class=compare-gap>→ 7\.5/);
    assert.match(app('comparisonMetricHtml(LEVEL_METRICS.att, findLevel("a"), findLevel("b"))'), /class=compare-gap>=<\/small>/);
    assert.match(app('comparisonMetricHtml(LEVEL_METRICS.enj, findLevel("b"), findLevel("a"))'), /class=compare-value>7\.5<\/span>/);
    assert.match(app('comparisonMetricHtml(LEVEL_METRICS.enj, findLevel("b"), findLevel("a"))'), /compare-track compare-2"><i data-pct="75"/);
});

test('comparison suggestions stay empty until something is typed and report no matches', () => {
    const app = compareApp();
    app(compareFixture);
    for (const query of ['', '   '])
        assert.equal(app('comparisonOptions')(query, 0), '');
    assert.match(app('comparisonHtml()'), /<div class=compare-options><\/div>/);
    assert.deepEqual([...app('comparisonOptions')('ALP', 1).matchAll(/data-id="([^"]+)" data-v=1/g)].map(match => match[1]), ['a']);
    assert.match(app('comparisonOptions')('123', 0), />Beta · ID 123</);
    assert.match(app('comparisonOptions')('nothing', 0), /<p class=compare-empty role=status>No levels match the search<\/p>/);
});

test('a focused comparison search makes its slot the destination of card clicks until the screen or the mode changes', () => {
    const marks = [new Set(), new Set()];
    const slots = marks.map(set => ({ classList: { toggle: (name, on) => on ? set.add(name) : set.delete(name) } }));
    const app = compareApp();
    app(compareFixture);
    app('ui.comparison.slots = ["a", "b"]');
    app('document').querySelectorAll = selector => selector == '.compare-slot' ? slots : [];
    app('setComparisonTarget(0)');
    assert.deepEqual(marks.map(set => [...set]), [['is-target'], []]);
    app('pickComparisonLevel("z")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['z', 'b']);
    assert.match(app('comparisonHtml()'), /class="compare-slot compare-1 is-target"/);
    assert.match(app('comparisonHtml()'), /class="compare-slot compare-2">/);
    app('pickComparisonLevel("u")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['u', 'b']);
    app('setComparisonTarget(1)');
    assert.deepEqual(marks.map(set => [...set]), [[], ['is-target']]);
    app('pickComparisonLevel("a")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['u', 'a']);
    app('pickComparisonLevel("u")');
    assert.deepEqual(plain(app('ui.comparison.slots')), [null, 'a']);
    app('pickComparisonLevel("b")');
    assert.deepEqual(plain(app('ui.comparison.slots')), [null, 'b']);
    app('setComparisonKind("platform")');
    assert.equal(app('ui.comparison.target'), null);
    app('render = () => {}; setComparisonKind("classic"); setComparisonTarget(1); ACTIONS.tab({ dataset: { v: "home" } })');
    assert.equal(app('ui.comparison.target'), null);
});

test('choosing the mode already shown keeps both slots', () => {
    const app = compareApp();
    app(compareFixture);
    app('ui.comparison.slots = ["a", "b"]; setComparisonKind("classic")');
    assert.deepEqual(plain(app('ui.comparison.slots')), ['a', 'b']);
});

test('the comparison panel explains both ways to choose levels in both languages', () => {
    const app = compareApp();
    app(compareFixture);
    assert.match(app('comparisonHtml()'), /id=help-compare class=help-pop popover role=tooltip>Compare two levels of the same mode\. Type a name or ID, or click a level in the list/);
    app("ui.lang = 'es'");
    assert.match(app('comparisonHtml()'), /id=help-compare class=help-pop popover role=tooltip>Compara dos niveles de un mismo modo\. Escribe un nombre o ID, o pulsa un nivel/);
    assert.match(app('comparisonHtml()'), /<small class=compare-target>Destino<\/small>/);
});

test('the comparison asks for two levels, then for the second, and then shows the metrics and difficulties', () => {
    const app = compareApp();
    app(compareFixture);
    assert.match(app('comparisonPanel()'), /role=status>Pick two levels/);
    app('pickComparisonLevel("a")');
    assert.match(app('comparisonPanel()'), /role=status>Pick a second level/);
    app('pickComparisonLevel("b")');
    const panel = app('comparisonPanel()');
    assert.equal(panel.match(/class=compare-row/g).length, 3);
    assert.match(panel, /class=compare-difficulty/);
    assert.doesNotMatch(panel, /role=status/);
});

test('the levels to compare are those of the mode, in personal ranking order and then the unplaced ones by name', () => {
    const app = compareApp();
    app(compareFixture);
    app("profile.order = { classic: ['z', 'gone', 'p', 'b'], platform: ['p'] }");
    const rows = kind => [...app(`ui.comparison.kind = '${kind}'; comparisonList()`).matchAll(/data-id="(\w+)"[^>]*><span class=stat-position>(#\d+|<span aria-label="Unplaced">—<\/span>)/g)].map(([, id, rank]) => [id, rank.startsWith('#') ? rank : '—']);
    assert.deepEqual(rows('classic'), [['z', '#1'], ['b', '#2'], ['n', '—'], ['a', '—'], ['m', '—'], ['u', '—']]);
    assert.deepEqual(rows('platform'), [['p', '#1']]);
    app("profile.levels = profile.levels.filter(level => level.kind == 'classic')");
    assert.match(app('comparisonList()'), /<p class=by>No levels in this mode/);
});

test('a candidate is a button that says whether it is chosen, carries its slot number and escapes its data', () => {
    const app = compareApp();
    app(`profile.levels = [{ id: 'x"', name: '<img onerror=bad>', kind: 'classic', levelId: '123', attN: 4 }]`);
    const draw = slots => app(`comparisonCard(profile.levels[0], 3, ${slots})`);
    assert.match(draw('[null, null]'), /<button type=button class="obj stat-card" data-act=compare-pick data-id="x&quot;" aria-pressed=false data-th="[^"]+"><span class=stat-position>#3<\/span>/);
    assert.match(draw('[null, profile.levels[0]]'), /class="obj stat-card chosen-2"[^>]*aria-pressed=true[^>]*><span class=stat-position>#3<span class=stat-badges><span class="compare-badge compare-2">2<\/span>/);
    assert.doesNotMatch(draw('[null, null]'), /<img onerror=bad>|ranked-metric/);
});

test('the comparison screen keeps the searches and the result above the levels in their own region', () => {
    const app = compareApp();
    app(compareFixture);
    const html = app('compareScreen()');
    assert.ok(html.indexOf('class=compare-bar') < html.indexOf('class=compare-panel') && html.indexOf('class=compare-panel') < html.indexOf('<div class=compare-list '));
    assert.match(html, /<div class=compare-list role=region aria-label="Levels you can compare" tabindex=0><ol class=stat-cards>/);
    assert.match(html, /data-act=compare-kind data-v="classic" aria-pressed=true>Classic<.*data-act=compare-kind data-v="platform" aria-pressed=false>Platformer</);
});

test('an empty profile offers to add levels only when it can be edited', () => {
    const app = compareApp();
    assert.match(app('compareScreen()'), /data-act=add/);
    app('viewing = { identity: {} }');
    assert.equal(app('compareScreen()'), '<p class=by>No levels yet</p>');
});

test('a search in progress survives a redraw and is cleared once its slot changes', () => {
    const app = compareApp();
    app(compareFixture);
    const slot = index => app('comparisonHtml()').split('class="compare-slot')[index + 1];
    app('setComparisonSearch({ dataset: { compareSlot: "1" }, value: `bet"` })');
    assert.match(slot(1), /value="bet&quot;"><div class=compare-options><p class=compare-empty/);
    app('setComparisonSearch({ dataset: { compareSlot: "1" }, value: "bet" })');
    assert.match(slot(1), /value="bet"><div class=compare-options><button[^>]*data-id="b"/);
    assert.match(slot(0), /value=""><div class=compare-options><\/div>/);
    app('selectComparisonSlot(1, "b")');
    assert.match(slot(1), /value=""><div class=compare-options><\/div>/);
    app('setComparisonSearch({ dataset: { compareSlot: "1" }, value: "al" }); clearComparisonSlot(1)');
    assert.match(slot(1), /value=""><div class=compare-options><\/div>/);
});

test('picking a level redraws only the panel and the cards whose slot changed, and keeps the keyboard focus', () => {
    const focused = [], panel = {};
    const cards = [['a', 'false'], ['b', 'true'], ['z', 'false'], ['u', 'false']].map(([id, pressed]) => ({ dataset: { id }, getAttribute: () => pressed, }));
    const nodes = new Map([['.compare-panel', panel], ['#app', { contains: () => true }], ['button[data-act="compare-pick"][data-id="a"]', { focus: options => focused.push(options) }]]);
    const app = compareApp(nodes);
    app(compareFixture);
    app('profile.order.classic = ["a"]; ui.comparison.slots = [null, "z"]');
    app('document').querySelectorAll = selector => selector == '.compare-list [data-act=compare-pick]' ? cards : [];
    app('document').activeElement = { tagName: 'BUTTON', closest: () => null, hasAttribute: name => ['data-act', 'data-id'].includes(name), getAttribute: name => ({ 'data-act': 'compare-pick', 'data-id': 'a' })[name] };
    app('globalThis.CSS = { escape: String }; pickComparisonLevel("a")');
    assert.match(panel.outerHTML, /class=compare-results/);
    assert.match(cards[0].outerHTML, /stat-card chosen-1".*aria-pressed=true.*>#1</);
    assert.match(cards[1].outerHTML, /class="obj stat-card".*aria-pressed=false/, 'a card that left its slot');
    assert.match(cards[2].outerHTML, /chosen-2/);
    assert.equal(cards[3].outerHTML, undefined, 'untouched cards stay as they are');
    assert.deepEqual(plain(focused), [{ preventScroll: true }]);
});

test('changing the mode redraws the whole comparison', () => {
    const well = {};
    const app = compareApp(new Map([['.compare-lists', well], ['#app', { contains: () => false }]]));
    app(compareFixture);
    app('setComparisonKind("platform")');
    assert.match(well.innerHTML, /data-id="p"/);
    assert.doesNotMatch(well.innerHTML, /data-id="a"/);
});
