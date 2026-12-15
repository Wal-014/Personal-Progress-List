import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const plain = value => JSON.parse(JSON.stringify(value));
const core = () => loadScripts(['js/utils.js', 'js/estimate.js']).app;

test('the distance compares both metrics by ratio and with the same weight, whatever their units', () => {
    const distance = core()('metricDistance');
    const metrics = (attempts, seconds) => ({ attempts, seconds });
    assert.equal(distance(metrics(1000, 36000), metrics(1000, 36000)), 0);
    const near = (a, b) => assert.ok(Math.abs(a - b) < 2e-3, `${a} and ${b}`);
    near(distance(metrics(1000, 36000), metrics(2000, 36000)), distance(metrics(1000, 36000), metrics(1000, 72000)));
    near(distance(metrics(1000, 36000), metrics(2000, 36000)), distance(metrics(1000, 36000), metrics(500, 36000)));
    near(distance(metrics(1000, 36000), metrics(2000, 36000)), distance(metrics(20000, 36000), metrics(40000, 36000)));
    assert.equal(distance(metrics(5, 7), metrics(9, 2)), distance(metrics(9, 2), metrics(5, 7)));
    assert.ok(distance(metrics(1000, 36000), metrics(1500, 54000)) > distance(metrics(1000, 36000), metrics(1500, 36000)), 'both metrics count together');
    assert.equal(distance(metrics(0, 0), metrics(0, 0)), 0);
    assert.ok(Number.isFinite(distance(metrics(0, 0), metrics(1000000000, 1000000000))));
});

test('references are the other completed levels of the mode with both metrics, closest first, and zero is a real value', () => {
    const app = core();
    const levels = [
        { id: 'far', name: 'Far', kind: 'classic', attN: 90000, tN: 900000 },
        { id: 'target', name: 'Target', kind: 'classic', attN: 1000, tN: 36000 },
        { id: 'close', name: 'Close', kind: 'classic', attN: 900, attC: 150, tN: 30000, tP: 5000, tPC: 500 },
        { id: 'zero', name: 'Zero', kind: 'classic', attN: 0, tN: 0 },
        { id: 'other', name: 'Other mode', kind: 'platform', attN: 1000, tN: 36000 },
        { id: 'noTime', name: 'No time', kind: 'classic', attN: 1000 },
        { id: 'noAttempts', name: 'No attempts', kind: 'classic', tN: 36000 },
        { id: 'text', name: 'Text', kind: 'classic', attN: 'abc', tN: 36000 },
        { id: 'negative', name: 'Negative', kind: 'classic', attN: -5, tN: 36000 },
        { id: 'nothing', name: 'Nothing', kind: 'classic', attN: null, tN: null }
    ];
    const references = app('estimateReferences')(levels, 'classic', 'target', { attempts: 1000, seconds: 36000 });
    assert.deepEqual(plain(references.map(({ level, attempts, seconds }) => [level.id, attempts, seconds])), [['close', 1050, 35500], ['far', 90000, 900000], ['zero', 0, 0]]);
    assert.deepEqual(app('estimateReferences')(levels, 'classic', undefined, { attempts: 1000, seconds: 36000 })[0].level.id, 'target', 'a level outside the profile excludes none');
});

test('levels that are equally close keep the alphabetical order', () => {
    const levels = ['Zeta', 'Alpha', 'Mid'].map(name => ({ id: name, name, kind: 'platform', attN: 10, tN: 10 }));
    assert.deepEqual(plain(core()('estimateReferences')(levels, 'platform', null, { attempts: 10, seconds: 10 }).map(({ level }) => level.name)), ['Alpha', 'Mid', 'Zeta']);
});

test('shortcuts follow the rank of the closest ranked references, and references on consecutive ranks share one', () => {
    const shortcuts = (closest, ranks) => plain(core()('estimateShortcuts')(closest.map(id => ({ level: { id, name: id.toUpperCase() } })), new Map(Object.entries(ranks))))
        .map(({ from, to, levels }) => [from, to, levels.map(level => level.name).join()]);
    assert.deepEqual(shortcuts(['c', 'a', 'x', 'b', 'e'], { a: 4, b: 5, c: 6, e: 20 }), [[4, 6, 'A,B,C'], [20, 20, 'E']]);
    assert.deepEqual(shortcuts(['a', 'b'], { a: 9, b: 7 }), [[7, 7, 'B'], [9, 9, 'A']], 'a gap of one rank keeps two shortcuts');
    assert.deepEqual(shortcuts(['x', 'y'], {}), [], 'unranked references have nowhere to jump');
    assert.deepEqual(shortcuts([], { a: 1 }), []);
});

test('the neighbours of a position are the levels it ends up between, without the level itself', () => {
    const neighbours = (target, position) => plain(core()('placementNeighbours')(['a', 'b', 'c', 'd'], target, position));
    assert.deepEqual(neighbours(null, 1), { above: null, below: 'a' });
    assert.deepEqual(neighbours(null, 3), { above: 'b', below: 'c' });
    assert.deepEqual(neighbours(null, 5), { above: 'd', below: null });
    assert.deepEqual(neighbours('b', 3), { above: 'c', below: 'd' }, 'moving down puts it after the level that had the position');
    assert.deepEqual(neighbours('d', 2), { above: 'a', below: 'b' }, 'moving up puts it before the level that had the position');
    assert.deepEqual(neighbours('b', 2), { above: 'a', below: 'c' }, 'its own position keeps its neighbours');
    assert.deepEqual(plain(core()('placementNeighbours')([], 'x', 1)), { above: null, below: null });
});

function screen() {
    const nodes = {}, focused = [], requests = [];
    const node = id => nodes[id] = { id, value: '', textContent: '', innerHTML: '', hidden: false, dataset: {}, classList: { toggle() {} }, setCustomValidity() {}, focus(options) { focused.push([id, options]); } };
    for (const id of ['#estimate-status', '#estimate-results', '#estimate-placing', '#estimate-own', '#est-own-q', '.estimate-body', '.estimate-flow', '.estimate-choice', '#gdq', '#gdr', '#gdm', '.gdclr', '[data-act=estimate-clear]'])
        node(id);
    nodes['#app'] = { contains: () => false };
    const document = { body: {}, addEventListener() {}, querySelector: selector => nodes[selector] ?? null, querySelectorAll: () => [] };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/demonlist.js', 'js/api.js', 'js/sheet.js', 'js/relay.js', 'js/gd.js', 'js/components/faces.js', 'js/components/empty-list.js',
        'js/components/help-tip.js', 'js/components/duration-input.js', 'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/search.js',
        'js/components/rankings.js', 'js/components/compare.js', 'js/components/estimate-place.js', 'js/components/estimate-screen.js', 'js/components/compare-screen.js', 'js/components/stats.js', 'js/components/level-form-guard.js', 'js/render.js', 'js/events.js'], {
        document, localStorage: {}, clearTimeout, setTimeout: () => 1, window: { addEventListener() {}, scrollTo() {} }, fetch: url => { requests.push(url); return Promise.reject(Error('offline test')); }
    });
    app(`profile = emptyProfile(); ui.lang = 'en'; ui.tab = 'compare'; ui.compareView = 'estimate'; levelSearch = { ...emptyLevelSearch(), f: { rated: 'all', rates: [], diffs: [] } };
        profile.levels = Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, name: 'Level ' + i, kind: 'classic', levelId: String(100 + i), attN: (i + 1) * 1000, tN: (i + 1) * 3600 }))
            .concat([{ id: 'u', name: '<Unplaced>', kind: 'classic', levelId: '900', attN: 5000, tN: 18000 }, { id: 'half', name: 'Half', kind: 'classic', attN: 5000 }, { id: 'p', name: 'Platform', kind: 'platform', attN: 5, tN: 5 }]);
        profile.order = { classic: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], platform: [] }`);
    const form = (attempts, seconds) => ({ id: 'estimate-metrics', elements: { attempts: attempts == null ? undefined : { value: attempts, validity: { badInput: false } },
        ...(seconds === undefined ? {} : Object.fromEntries(['h', 'm', 's'].map((part, i) => ['tT_' + part, { value: seconds[i], setCustomValidity() {} }]))) } });
    return { app, context, nodes, document, focused, requests, form };
}

/** The names of the most similar levels the estimate found, closest first. */
const closestNames = f => plain(f.app('estimateResult().closest?.map(reference => reference.level.name) ?? []'));

/** The cards of the ranking: their rank and their marks. */
const cards = html => [...html.matchAll(/<li data-rank=(\d+)><(?:button type=button|div) class="obj stat-card estimate-card([^"]*)"/g)].map(([, rank, marks]) => [+rank, marks.trim()]);

const shortcuts = html => [...html.matchAll(/data-act=estimate-jump data-v=\d+ data-to=\d+><b>([^<]+)<\/b><span class=nm>([^<]*)<\/span>/g)].map(([, label, names]) => [label, names]);

test('a target already in the profile reuses its record, is left out of the references and needs no input', () => {
    for (const choose of ["chooseOwnEstimate('c4')", "chooseEstimateResult({}, { name: 'Level 4', levelId: '104', kind: 'classic' })"]) {
        const f = screen();
        f.app(choose);
        const html = f.nodes['.estimate-body'].innerHTML;
        assert.match(html, /class="obj estimate-target"/);
        assert.match(html, /Classic · #5 · ID 104/);
        assert.match(html, /<dt>Total attempts<\/dt><dd>5,?000<\/dd>.*<dt>Total time<\/dt><dd>5h 0m 0s<\/dd>/);
        assert.doesNotMatch(html, /id=estimate-metrics/);
        assert.deepEqual(closestNames(f), ['<Unplaced>', 'Level 5', 'Level 3', 'Level 6', 'Level 7']);
        assert.deepEqual(cards(html).slice(4), [[5, 'is-target'], [6, 'is-similar is-chosen']], 'the level keeps its own card, and the suggestion is the rank of the closest ranked level');
        assert.doesNotMatch(html, /estimate-end/, 'a ranked level has no place after the last one');
    }
});

test('an unplaced target works the same and says so', () => {
    const f = screen();
    f.app("chooseOwnEstimate('u')");
    const html = f.nodes['.estimate-body'].innerHTML;
    assert.match(html, /Classic · Unplaced · ID 900/);
    assert.equal(closestNames(f)[0], 'Level 4');
    assert.deepEqual(shortcuts(html), [['#4–6', 'Level 3, Level 4, Level 5']]);
    assert.match(html, /<p class=by>Also similar, without a position: Level 6, Level 7\.<\/p>/);
});

test('a level outside the profile asks for its totals, estimates with them and saves nothing', () => {
    const f = screen();
    const before = JSON.stringify(f.app('profile'));
    f.app("chooseEstimateResult({}, { name: 'New <level>', levelId: '777', kind: 'classic', creator: 'X', diff: 'Insane Demon', rating: 'rated' })");
    let html = f.nodes['.estimate-body'].innerHTML;
    assert.match(html, /New &lt;level&gt;.*Not in your lists/s);
    assert.match(html, /<form id=estimate-metrics.*name=attempts type=number min=0 max=1000000000 step=1.*id="fm-tT_h"/s);
    assert.match(html, /Type your total attempts, total play time or both on this level\. One is enough/);
    assert.match(html, /Type at least the total attempts or the total play time to estimate\./);
    f.app('setEstimateMetrics')(f.form('5000', ['5', '0', '0']));
    html = f.nodes['#estimate-results'].innerHTML;
    assert.deepEqual(closestNames(f).slice(0, 2), ['<Unplaced>', 'Level 4']);
    assert.match(html, /<li data-rank=5><button [^>]*>.*?Level 4.*?5,?000.*?5h 0m 0s.*?<\/button><\/li>/, 'each card shows its rank, name, attempts and time');
    assert.match(html, /<li data-rank=7><button type=button class="estimate-end" data-act=estimate-use data-v=7 aria-pressed=false>At the end of the list \(#7\)<\/button><\/li>/);
    assert.equal(f.nodes['#estimate-status'].textContent, 'Compared with 13 Classic levels that have attempts and time recorded.');
    assert.equal(JSON.stringify(f.app('profile')), before);
});

test('zero is a valid figure, an empty one is missing and an invalid one is explained', () => {
    const f = screen();
    f.app("chooseEstimateResult({}, { name: 'New', levelId: '777', kind: 'classic' })");
    const status = (attempts, seconds) => (f.app('setEstimateMetrics')(f.form(attempts, seconds)), f.nodes['#estimate-status'].textContent);
    assert.match(status('0', ['0', '0', '0']), /^Compared with 13/);
    assert.equal(closestNames(f)[0], 'Level 0');
    assert.equal(status('', ['1', '', '']), 'Compared with 13 Classic levels that have time recorded.', 'time alone is enough');
    assert.equal(status('12', ['', '', '']), 'Compared with 14 Classic levels that have attempts recorded.', 'attempts alone are enough');
    assert.notEqual(f.nodes['#estimate-results'].innerHTML, '');
    assert.equal(status('', ['', '', '']), 'Type at least the total attempts or the total play time to estimate.');
    assert.equal(f.nodes['#estimate-results'].innerHTML, '');
    for (const [attempts, seconds] of [['-1', ['1', '', '']], ['1.5', ['1', '', '']], ['1e3', ['1', '', '']], ['1000000001', ['1', '', '']], ['12', ['1', '75', '']], ['12', ['x', '', '']]])
        assert.match(status(attempts, seconds), /Check the figures/, `${attempts} ${seconds}`);
    const invalid = f.form('', ['1', '', '']);
    invalid.elements.attempts.validity.badInput = true;
    f.app('setEstimateMetrics')(invalid);
    assert.match(f.nodes['#estimate-status'].textContent, /Check the figures/, 'text the number input rejects is not an empty field');
});

test('a saved level that lacks one figure asks only for that one and never overwrites the recorded one', () => {
    const f = screen();
    f.app("chooseOwnEstimate('half')");
    const html = f.nodes['.estimate-body'].innerHTML;
    assert.match(html, /missing this figure/);
    assert.doesNotMatch(html, /name=attempts/);
    assert.match(html, /id="fm-tT_h"/);
    assert.match(html, /Compared with 13 Classic levels that have attempts recorded\./, 'its recorded attempts already give an estimate');
    f.app('ui.estimate.attempts = "1"');
    f.app('setEstimateMetrics')(f.form(null, ['5', '0', '0']));
    assert.equal(closestNames(f)[0], '<Unplaced>');
    assert.equal(f.app("findLevel('half').tN"), undefined);
});

test('too few references give no estimate and say why; a handful gives a low-confidence one', () => {
    const f = screen();
    f.app("profile.levels.push({ id: 'p2', name: 'P2', kind: 'platform', attN: 6, tN: 6 }); chooseOwnEstimate('p')");
    assert.match(f.nodes['.estimate-body'].innerHTML, /Not enough data: you have 1 Platformer levels with attempts and time recorded, and at least 3 are needed\./);
    assert.deepEqual(closestNames(f), []);
    assert.doesNotMatch(f.nodes['.estimate-body'].innerHTML, /estimate-ranking/);
    f.app("for (const i of [3, 4]) profile.levels.push({ id: 'p' + i, name: 'P' + i, kind: 'platform', attN: i, tN: i }); renderEstimate()");
    assert.match(f.nodes['.estimate-body'].innerHTML, /Low confidence: only 3 Platformer levels/);
    assert.equal(closestNames(f).length, 3);
    assert.ok(closestNames(f).every(name => /^P\d$/.test(name)), 'only levels of the same mode');
    assert.match(f.nodes['.estimate-body'].innerHTML, /<p class=by>None of your Platformer levels has a position yet\.<\/p>|data-rank=1><button type=button class="estimate-end"/, 'an empty ranking still offers its first place');
});

test('the results are the whole ranking of the mode in its own order, with the most similar levels marked and offered as shortcuts', () => {
    const f = screen();
    f.app("chooseEstimateResult({}, { name: 'New', levelId: '777', kind: 'classic' })");
    f.app('setEstimateMetrics')(f.form('5000', ['5', '0', '0']));
    const html = f.nodes['#estimate-results'].innerHTML;
    assert.match(html, /^<h3>Your Classic ranking<\/h3>/);
    assert.deepEqual(cards(html), [[1, ''], [2, ''], [3, ''], [4, 'is-similar'], [5, 'is-similar is-chosen'], [6, 'is-similar']]);
    assert.deepEqual([...html.matchAll(/<li data-rank=\d+>.*?<span class=nm title="([^"]+)"/g)].map(([, name]) => name), ['Level 0', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'], 'ranking order, not the order of the figures');
    assert.match(html, /<span class=estimate-note>Similar<\/span>/);
    assert.deepEqual(shortcuts(html), [['#4–6', 'Level 3, Level 4, Level 5']]);
    assert.match(html, /Also similar, without a position: &lt;Unplaced&gt;, Level 6\./);
    assert.match(html, /<div class=estimate-ranking role=region aria-label="Your Classic ranking" tabindex=0><ol class=stat-cards>/);
    assert.doesNotMatch(html, /estimate-page|Higher|Lower/);
    f.app("ui.lang = 'es'; renderEstimate()");
    assert.match(f.nodes['.estimate-body'].innerHTML, /<h3>Tu ranking de Clásicos<\/h3>.*Ir a tus niveles más parecidos:/s);
});

test('the level is found by name or ID among the saved ones, of both modes, and the text is escaped', () => {
    const f = screen();
    const ids = (query, kind = 'classic') => f.app('estimateOwnMatches')(query, kind).map(level => level.id);
    assert.deepEqual(plain(ids('LEVEL 1')), ['c1', 'c10', 'c11']);
    assert.deepEqual(plain(ids('900')), ['u']);
    assert.deepEqual(plain(ids('90')), [], 'part of an ID is not a match');
    assert.deepEqual(plain(ids('platform')), [], 'only the list being searched');
    assert.deepEqual(plain(ids('platform', 'platform')), ['p']);
    assert.deepEqual(plain(ids('  ')), []);
    assert.equal(ids('l').length, 8);
    f.app("ui.estimate.path = 'own'");
    f.document.body.oninput({ target: { id: 'est-own-q', value: 'unpl', dataset: {}, form: { id: 'estimate-search' } } });
    assert.match(f.nodes['#estimate-own'].innerHTML, /^<button type=button class=xs-txt data-act=estimate-own data-id="u">&lt;Unplaced&gt; · Unplaced<\/button>$/);
    f.document.body.oninput({ target: { id: 'est-own-q', value: 'nothing like it', dataset: {}, form: { id: 'estimate-search' } } });
    assert.equal(f.nodes['#estimate-own'].innerHTML, '<p class=by>No Classic level matches.</p>');
    f.document.body.oninput({ target: { id: 'gdq', value: 'unpl', dataset: {}, form: { id: 'estimate-search' }, setCustomValidity() {} } });
    assert.equal(f.nodes['#estimate-own'].innerHTML, '<p class=by>No Classic level matches.</p>', 'the online search does not list saved levels');
});

test('picking a result in the estimator chooses the target instead of filling a form, and other forms still get theirs', () => {
    const f = screen(), filled = [];
    f.context.chooseLevelResult = (...args) => filled.push(args);
    f.app("levelSearch.results = [{ name: 'Found', levelId: '5', kind: 'platform' }]");
    const button = id => ({ form: { id }, dataset: { i: 0 }, matches: () => true });
    f.app('ACTIONS').gdpick(button('estimate-search'));
    assert.equal(f.app('ui.estimate.level.name'), 'Found');
    assert.equal(f.nodes['#gdq'].value, '');
    assert.deepEqual(f.focused.at(-1), ['[data-act=estimate-clear]', f.focused.at(-1)[1]]);
    assert.equal(filled.length, 0);
    f.app("levelSearch.results = [{ name: 'Found', levelId: '5', kind: 'platform' }]");
    f.app('ACTIONS').gdpick(button('wf'));
    assert.equal(filled.length, 1);
    assert.equal(filled[0][2], true);
});

test('choosing another target starts over, and a target that leaves the profile is forgotten', () => {
    const f = screen();
    f.app("chooseEstimateResult({}, { name: 'New', levelId: '777', kind: 'classic' })");
    f.app('setEstimateMetrics')(f.form('5000', ['5', '0', '0']));
    f.app("ui.estimate.position = '3'; chooseOwnEstimate('c0')");
    assert.deepEqual(plain(f.app('ui.estimate')), { ...plain(f.app('emptyEstimate()')), id: 'c0' });
    f.app("profile.levels = profile.levels.filter(level => level.id != 'c0')");
    assert.equal(f.app('estimateTarget()'), null);
    f.app('clearEstimate()');
    assert.deepEqual(plain(f.app('ui.estimate')), plain(f.app('emptyEstimate()')));
    assert.equal(f.focused.at(-1)[0], '#gdq');
});

test('a level added to the profile while it is being estimated is recognized as the same one', () => {
    const f = screen();
    f.app("chooseEstimateResult({}, { name: 'New', levelId: '777', kind: 'classic' })");
    f.app("profile.levels.push({ id: 'new', name: 'New', kind: 'classic', levelId: '777', attN: 3000, tN: 9000 }); renderEstimate()");
    assert.equal(f.app('estimateTarget().id'), 'new');
    assert.ok(closestNames(f).every(name => name != 'New'));
});

test('the estimator forms never submit, and the screen says the result is a personal estimate in both languages', () => {
    const f = screen();
    for (const id of ['estimate-search', 'estimate-metrics']) {
        let prevented = false;
        f.document.body.onsubmit({ preventDefault() { prevented = true; }, target: { id, elements: {} } });
        assert.ok(prevented);
    }
    assert.match(f.app('compareScreen()'), /not an official Geometry Dash difficulty/);
    assert.match(f.app('compareScreen()'), /<div class=compare-views><div class=view-switch role=group aria-label="Compare"><button type=button data-act=compare-view data-v=lists aria-pressed=false>Compare<\/button><button type=button data-act=compare-view data-v=estimate aria-pressed=true>Estimate<\/button><\/div><\/div>/);
    f.app("ui.estimate.path = 'scratch'");
    assert.match(f.app('compareScreen()'), /<small id=gdh class=by>Type any part of the level name, or its ID\.<\/small>/);
    assert.match(f.app('levelSearchBox()'), /<small id=gdh class=by>[^<]*Picking a result fills in the level details/);
    f.app("ui.lang = 'es'");
    assert.match(f.app('compareScreen()'), /no una dificultad oficial de Geometry Dash/);
    f.app("ui.compareView = 'lists'");
    assert.match(f.app('compareScreen()'), /class=compare-lists/);
    assert.doesNotMatch(f.app('compareScreen()'), /class=estimate\b/);
});

test('switching the view redraws the screen once and forgets the target slot', () => {
    const f = screen();
    let renders = 0;
    f.context.render = () => renders++;
    f.app('ui.comparison.target = 1; setCompareView("estimate")');
    assert.equal(renders, 0);
    f.app('setCompareView("lists")');
    assert.equal(renders, 1);
    assert.equal(f.app('ui.comparison.target'), null);
});

test('only a switch between Compare and Estimate on the Compare screen plays the view transition', () => {
    const f = screen();
    const changed = () => f.app('captureView().changedView');
    f.app("ui.renderedTab = 'compare'; ui.renderedCompareView = 'lists'");
    assert.equal(changed(), true);
    assert.equal(changed(), false, 'a redraw of the same view');
    f.app("ui.renderedTab = 'home'; ui.compareView = 'lists'");
    assert.equal(changed(), false, 'arriving from another screen');
});

test('typing a figure updates the results and the place at once', () => {
    const f = screen();
    f.app("chooseEstimateResult({}, { name: 'New', levelId: '777', kind: 'classic' })");
    const form = f.form('5000', ['5', '0', '0']);
    f.document.body.oninput({ target: { name: 'attempts', value: '5000', dataset: {}, form } });
    assert.equal(cards(f.nodes['#estimate-results'].innerHTML).length, 6);
    assert.match(f.nodes['#estimate-placing'].innerHTML, /id=estimate-place/);
    f.document.body.oninput({ target: { name: 'attempts', value: '', dataset: {}, form: f.form('', ['', '', '']) } });
    assert.equal(f.nodes['#estimate-placing'].innerHTML, '', 'nothing to place without an estimate');
});

test('a public profile can use the estimator with its own levels', () => {
    const f = screen();
    f.app("viewing = { username: 'a', identity: {} }; chooseOwnEstimate('c4')");
    assert.equal(closestNames(f).length, 5);
    assert.equal(cards(f.nodes['.estimate-body'].innerHTML).length, 6);
});

test('one metric is enough: the references need only that one and the distance compares only it', () => {
    const app = core();
    const levels = [
        { id: 'both', name: 'Both', kind: 'classic', attN: 1000, tN: 99999 },
        { id: 'attempts', name: 'Attempts', kind: 'classic', attN: 1100 },
        { id: 'time', name: 'Time', kind: 'classic', tN: 3600 },
        { id: 'zero', name: 'Zero', kind: 'classic', attN: 0 },
        { id: 'none', name: 'None', kind: 'classic' }
    ];
    const byAttempts = app('estimateReferences')(levels, 'classic', null, { attempts: 1000, seconds: null });
    assert.deepEqual(plain(byAttempts.map(({ level }) => level.id)), ['both', 'attempts', 'zero'], 'the time of a reference does not move it');
    assert.equal(byAttempts[0].distance, 0);
    const byTime = app('estimateReferences')(levels, 'classic', null, { attempts: null, seconds: 3600 });
    assert.deepEqual(plain(byTime.map(({ level }) => level.id)), ['time', 'both']);
    assert.deepEqual(plain(app('usedMetrics')({ attempts: 0, seconds: null })), ['attempts']);
    assert.deepEqual(plain(app('usedMetrics')({ attempts: NaN, seconds: -1 })), []);
});

test('the estimator starts with the two paths, each path searches its own way, and Back goes back without touching the comparison', () => {
    const f = screen();
    f.app("ui.comparison.slots = ['c0', 'c1']");
    const start = f.app('compareScreen()');
    assert.match(start, /<h3 class=estimate-question id=estimate-question>How do you want to estimate\?<\/h3><div class=estimate-choices role=group aria-labelledby=estimate-question>/);
    assert.deepEqual([...start.matchAll(/data-act=estimate-path data-v=(\w+)>.*?<strong>([^<]+)<\/strong>/g)].map(([, path, title]) => [path, title]), [['scratch', 'Start from scratch'], ['own', 'Search in my list']]);
    assert.doesNotMatch(start, /id=gdq|id=est-own-q|estimate-body/);

    f.app('ACTIONS')['estimate-path']({ dataset: { v: 'own' } });
    assert.equal(f.app('ui.estimate.path'), 'own');
    let flow = f.nodes['.estimate-flow'].innerHTML;
    assert.match(flow, /<div class=estimate-path><button type=button data-act=estimate-back><svg[^]*?<\/svg><span>Back<\/span><\/button><span class=estimate-step>Search in my list<\/span><\/div>/);
    assert.match(flow, /data-act=estimate-kind data-v="classic" aria-pressed=true>Classic<.*data-act=estimate-kind data-v="platform" aria-pressed=false>Platformer</s);
    assert.match(flow, /<label for=est-own-q>Level name or ID<\/label><input id=est-own-q type=search/);
    assert.doesNotMatch(flow, /id=gdq/);
    assert.match(flow, /Search for one of the levels you saved\./);
    assert.equal(f.focused.at(-1)[0], '#est-own-q');

    f.app('ACTIONS')['estimate-own']({}, 'c4');
    assert.equal(f.app('ui.estimate.path'), 'own', 'choosing a level keeps the path');
    f.app('ACTIONS')['estimate-clear']();
    assert.equal(f.focused.at(-1)[0], '#est-own-q', 'another level is searched where the first one was');
    assert.equal(f.app('ui.estimate.path'), 'own');
    f.app('ACTIONS')['estimate-back']();
    assert.deepEqual(plain(f.app('ui.estimate')), plain(f.app('emptyEstimate()')));
    assert.match(f.nodes['.estimate-flow'].innerHTML, /data-act=estimate-path/);
    assert.equal(f.focused.at(-1)[0], '.estimate-choice');
    assert.deepEqual(plain(f.app('ui.comparison.slots')), ['c0', 'c1']);

    f.app('ACTIONS')['estimate-path']({ dataset: { v: 'scratch' } });
    flow = f.nodes['.estimate-flow'].innerHTML;
    assert.match(flow, /<span class=estimate-step>Start from scratch<\/span>/);
    assert.match(flow, /<form id=estimate-search><fieldset class=gds/);
    assert.doesNotMatch(flow, /est-own-q|estimate-kind/);
    assert.match(flow, /Search for the level you want to estimate\./);
    assert.equal(f.focused.at(-1)[0], '#gdq');
});

test('the own path searches the chosen list and keeps the typed text when the list changes', () => {
    const f = screen();
    f.app("ui.estimate.path = 'own'");
    const buttons = [{ dataset: { v: 'classic' }, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } }, { dataset: { v: 'platform' }, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } }];
    f.document.querySelectorAll = selector => selector == '[data-act=estimate-kind]' ? buttons : [];
    f.nodes['#est-own-q'].value = 'plat';
    f.app('ACTIONS')['estimate-kind']({ dataset: { v: 'platform' } });
    assert.equal(f.app('ui.estimate.ownKind'), 'platform');
    assert.deepEqual(buttons.map(button => button.attrs['aria-pressed']), ['false', 'true']);
    assert.match(f.nodes['#estimate-own'].innerHTML, /data-id="p">Platform · Unplaced</);
    assert.equal(f.nodes['#est-own-q'].value, 'plat');
});

test('placing asks to add a new level to its list and moves or places a saved one', () => {
    const f = screen();
    const heading = () => f.nodes['.estimate-body'].innerHTML.match(/<form id=estimate-place class=estimate-place><h3>([^<]+)<\/h3>(?:<p class=by>([^<]+)<\/p>)?/).slice(1, 3);
    const action = () => f.nodes['.estimate-body'].innerHTML.match(/<button type=submit class=pri>([^<]+)</)[1];
    f.app("chooseEstimateResult({}, { name: 'New', levelId: '777', kind: 'classic' }); ui.estimate.attempts = '5000'; renderEstimate()");
    assert.deepEqual(heading(), ['Add it to your Classic list?', 'The normal Add form opens with the position you choose. The totals typed here are not saved.']);
    assert.equal(action(), 'Add to the list');
    f.app("chooseOwnEstimate('c4')");
    assert.equal(heading()[0], 'Place it in my ranking');
    assert.doesNotMatch(f.nodes['.estimate-body'].innerHTML, /normal Add form/);
    assert.equal(action(), 'Move');
    f.app("chooseOwnEstimate('u')");
    assert.equal(action(), 'Place');
});
