import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDurationFields, loadScripts } from './load-scripts.js';

const plain = value => JSON.parse(JSON.stringify(value));

test('the suggestion is the rank of the most similar ranked reference, with the span of the rest', () => {
    const { app } = loadScripts(['js/utils.js', 'js/estimate.js']);
    const suggest = (ids, ranks) => plain(app('suggestedPosition')(ids.map(id => ({ level: { id } })), new Map(Object.entries(ranks))));
    assert.deepEqual(suggest(['a', 'b', 'c'], { a: 7, b: 3, c: 12 }), { position: 7, from: 3, to: 12 });
    assert.deepEqual(suggest(['x', 'b'], { b: 3 }), { position: 3, from: 3, to: 3 });
    assert.equal(suggest(['x'], {}), null);
    assert.equal(suggest([], {}), null);
});

function screen({ width = 1366, confirm = true } = {}) {
    const nodes = {}, toasts = [], questions = [], saved = [], focused = [];
    const card = { classes: new Set(), classList: { add: name => card.classes.add(name) }, scrollIntoView: options => card.scrolled = options, focus: () => focused.push('card') };
    const document = { body: {}, addEventListener() {}, querySelector: selector => selector.startsWith('.lv[data-id=') ? (nodes.revealed = selector, card) : nodes[selector] ?? null, querySelectorAll: () => [] };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/help-tip.js', 'js/components/duration-input.js', 'js/components/deaths-input.js',
        'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/search.js', 'js/components/rankings.js', 'js/components/estimate-place.js', 'js/components/estimate-screen.js',
        'js/components/stats.js', 'js/render.js', 'js/events.js'], {
        document, localStorage: {}, clearTimeout, innerWidth: width, CSS: { escape: String }, window: { addEventListener() {}, scrollTo() {} }, matchWithAredl() {}, matchWithDemonlist() {}, closeModal() {}, openModal() {},
        showDialog: options => { questions.push(options); return typeof confirm == 'function' ? confirm() : Promise.resolve(confirm); }, showToast: text => toasts.push(text), prefersReducedMotion: () => false,
        FormData: class extends URLSearchParams { constructor(form) { super(form.entries); } }
    });
    let renders = 0;
    context.render = () => renders++;
    context.prefersReducedMotion = () => true;
    app(`store = { cur: 'p', profs: { p: { data: emptyProfile() } } }; profile = store.profs.p.data; ui.lang = 'en'; ui.tab = 'compare'; ui.compareView = 'estimate';
        profile.levels = Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, name: 'Level ' + i, kind: 'classic', levelId: String(100 + i), attN: (i + 1) * 1000, tN: (i + 1) * 3600, notes: 'n' + i, tags: ['T'], deaths: { 50: i } }))
            .concat(Array.from({ length: 4 }, (_, i) => ({ id: 'p' + i, name: 'Plat ' + i, kind: 'platform', attN: i, tN: i })));
        profile.order = { classic: Array.from({ length: 10 }, (_, i) => 'c' + i), platform: ['p0'] }`);
    const order = kind => [...app(`profile.order.${kind}`)];
    const form = position => {
        const target = { id: 'estimate-place', reported: 0, elements: { position: { value: String(position) } }, reportValidity() { this.reported++; } };
        return target;
    };
    const submit = async position => {
        const target = form(position);
        const result = document.body.onsubmit({ preventDefault() {}, target });
        await result;
        return target;
    };
    return { app, context, nodes, card, toasts, questions, saved, focused, order, submit, document, renders: () => renders };
}

test('an unplaced level is inserted by its own id at the chosen position, without a duplicate or any other change', async () => {
    const f = screen();
    f.app("ui.estimate = { ...emptyEstimate(), id: 'c10' }");
    const before = plain(f.app('profile.levels'));
    await f.submit(3);
    assert.deepEqual(f.order('classic'), ['c0', 'c1', 'c10', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']);
    assert.deepEqual(plain(f.app('profile.levels')), before);
    assert.deepEqual(f.order('platform'), ['p0']);
    assert.equal(f.questions.length, 0, 'nothing recorded is moved, so there is nothing to confirm');
    assert.equal(JSON.parse(f.context.localStorage.gdp).profs.p.data.order.classic[2], 'c10');
    assert.deepEqual(f.toasts, ['Level 10 is at #3.']);
});

for (const [from, to, expected] of [
    ['c8', 2, ['c0', 'c8', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c9']],
    ['c1', 10, ['c0', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c1']],
    ['c0', 5, ['c1', 'c2', 'c3', 'c4', 'c0', 'c5', 'c6', 'c7', 'c8', 'c9']]
])
    test(`a ranked level moves from ${from} to #${to} after a confirmation and its record stays the same`, async () => {
        const f = screen();
        f.app(`ui.estimate = { ...emptyEstimate(), id: '${from}' }`);
        const before = plain(f.app('profile.levels'));
        await f.submit(to);
        assert.deepEqual(f.order('classic'), expected);
        assert.equal(f.questions.length, 1);
        assert.match(f.questions[0].title, new RegExp(`Move Level \\d from #\\d+ to #${to}\\?`));
        assert.equal(f.questions[0].ok, 'Move');
        assert.deepEqual(plain(f.app('profile.levels')), before);
        assert.deepEqual(f.toasts, [`Level ${from.slice(1)} is at #${to}.`]);
    });

test('declining the move, or a change of profile or of the level while it is asked, leaves the ranking alone', async () => {
    for (const confirm of [false, f => f.app("profile = emptyProfile()"), f => f.app("profile = JSON.parse(JSON.stringify(profile))"), f => f.app("profile.levels = profile.levels.filter(level => level.id != 'c8')"), f => f.app("viewing = { identity: {} }")]) {
        let f;
        f = screen({ confirm: confirm ? async () => { confirm(f); return true; } : false });
        const original = f.app('profile');
        f.app("ui.estimate = { ...emptyEstimate(), id: 'c8' }");
        await f.submit(2);
        assert.equal(original.order.classic[8], 'c8');
        assert.equal(f.app('profile.order.classic')[8] ?? 'c8', 'c8');
        assert.equal(f.toasts.length, 0);
        assert.equal(f.app('ui.tab'), 'compare');
    }
});

test('keeping the same place asks nothing, saves nothing and still shows the level', async () => {
    const f = screen();
    f.app("ui.estimate = { ...emptyEstimate(), id: 'c4' }");
    await f.submit(5);
    assert.equal(f.questions.length, 0);
    assert.equal(f.context.localStorage.gdp, undefined);
    assert.equal(f.app('ui.tab'), 'classic');
});

test('a position outside the list of the mode, or not a whole number, is refused', async () => {
    for (const [id, position] of [['c10', 0], ['c10', 12], ['c8', 11], ['c10', -1], ['c10', 1.5], ['c10', ''], ['c10', 'x'], ['p1', 3]]) {
        const f = screen();
        f.app(`ui.estimate = { ...emptyEstimate(), id: '${id}' }`);
        const before = [f.order('classic'), f.order('platform')];
        const target = await f.submit(position);
        assert.equal(target.reported, 1, `${id} at ${position}`);
        assert.deepEqual([f.order('classic'), f.order('platform')], before);
        assert.equal(f.app('ui.tab'), 'compare');
    }
    const last = screen();
    last.app("ui.estimate = { ...emptyEstimate(), id: 'c10' }");
    await last.submit(11);
    assert.equal(last.order('classic')[10], 'c10', 'one past the end is the last place');
});

test('after placing, the list of the level opens unfiltered with the level selected, in view and focused', async () => {
    const f = screen();
    f.app("ui.estimate = { ...emptyEstimate(), id: 'p1' }; ui.q = 'x'; ui.listSort = 'name'");
    await f.submit(1);
    assert.deepEqual(f.order('platform'), ['p1', 'p0']);
    assert.deepEqual(plain(f.app('[ui.tab, ui.sel, ui.edit, ui.q, ui.listSort]')), ['platform', 'p1', 0, '', 'rank']);
    assert.equal(f.nodes.revealed, '.lv[data-id="p1"]');
    assert.ok(f.card.classes.has('sel'));
    assert.equal(f.card.scrolled.block, 'center');
    assert.deepEqual(f.focused, ['card']);
});

test('on phones the list is shown instead of the details, with the level marked', async () => {
    const f = screen({ width: 390 });
    f.app("ui.estimate = { ...emptyEstimate(), id: 'p1' }");
    await f.submit(2);
    assert.equal(f.app('ui.sel'), null);
    assert.ok(f.card.classes.has('sel'));
});

const NEW = "{ name: 'New', levelId: '777', kind: 'classic', creator: 'X', diff: 'Insane Demon', rating: 'epic' }";

/** The Add form the estimator opens: only what addEstimatedLevel touches. */
function openAddForm(f) {
    const form = f.nodes['#fm'] = { dataset: {}, elements: { pos: { value: '' }, attN: { value: '', focus: () => f.focused.push('attN') } } };
    const calls = [];
    f.context.ACTIONS_add = () => calls.push(['add', f.app('ui.tab')]);
    f.app('ACTIONS.add = () => ACTIONS_add()');
    f.context.pickLevel = (target, level) => calls.push(['pick', target == form, plain(level)]);
    return { form, calls };
}

test('a new level opens the normal Add form on its list with its details and position, and no invented figures', async () => {
    for (const kind of ['classic', 'platform']) {
        const f = screen(), { form, calls } = openAddForm(f);
        f.app(`ui.estimate = { ...emptyEstimate(), level: { ...${NEW}, kind: '${kind}' }, attempts: '5000', seconds: 18000 }`);
        const before = plain(f.app('profile'));
        await f.submit(2);
        assert.deepEqual(calls[0], ['add', kind]);
        assert.deepEqual(calls[1], ['pick', true, { name: 'New', levelId: '777', kind, creator: 'X', diff: 'Insane Demon', rating: 'epic' }]);
        assert.equal(form.elements.pos.value, 2);
        assert.equal(form.elements.attN.value, '');
        assert.equal(form.dataset.fromEstimate, '1');
        assert.deepEqual(f.focused, ['attN']);
        assert.deepEqual(plain(f.app('profile')), before, 'nothing is saved until the form is');
    }
});

test('a level added while it was being estimated is placed instead of being added again', async () => {
    const f = screen(), { calls } = openAddForm(f);
    f.app(`ui.estimate = { ...emptyEstimate(), level: ${NEW}, attempts: '5000', seconds: 18000 };
        profile.levels.push({ id: 'now', name: 'Renamed', kind: 'classic', levelId: '777', attN: 1, tN: 1 })`);
    await f.submit(1);
    assert.equal(calls.length, 0);
    assert.equal(f.order('classic')[0], 'now');
    assert.equal(f.app("profile.levels.filter(level => level.levelId == '777').length"), 1);
});

const addForm = (f, dataset) => ({ dataset, reportValidity() {}, elements: { ...emptyDurationFields(), pos: { value: '2' }, notes: { setCustomValidity() {} } },
    entries: [['name', 'New'], ['lid', '777'], ['kind', 'classic'], ['attN', '12']] });

test('saving the form the estimator opened adds the level once at the position, with only the figures the user typed', () => {
    const f = screen();
    f.app('saveLevel')(addForm(f, { fromEstimate: '1' }));
    const level = plain(f.app('profile.levels.at(-1)'));
    assert.equal(f.order('classic')[1], level.id);
    assert.deepEqual([level.attN, level.attC ?? null, level.tN ?? null], [12, null, null]);
    assert.equal(f.nodes.revealed, `.lv[data-id="${level.id}"]`);
    assert.deepEqual(f.toasts, ['New is at #2.']);
});

test('the form the estimator opened refuses a level that is already in the list, and the normal form keeps its behavior', () => {
    const f = screen();
    const box = f.nodes['#gdq'] = { setCustomValidity(message) { this.message = message; }, reportValidity() { this.reported = true; } };
    f.app("profile.levels.push({ id: 'now', name: 'Other name', kind: 'classic', levelId: '777' })");
    const before = plain(f.app('profile'));
    f.app('saveLevel')(addForm(f, { fromEstimate: '1' }));
    assert.equal(box.message, 'This level is already in your list.');
    assert.ok(box.reported);
    assert.deepEqual(plain(f.app('profile')), before);
    f.context.focusLevelPanel = () => {};
    f.context.scrollSel = () => {};
    f.app('saveLevel')(addForm(f, {}));
    assert.equal(f.app('profile.levels.length'), before.levels.length + 1);
});

test('the place form offers the action that fits the level and the positions of its list', () => {
    const f = screen();
    const draw = target => f.app(`ui.estimate = { ...emptyEstimate(), ${target} }; estimatePlace(estimateResult())`);
    let html = draw("id: 'c4'");
    assert.match(html, /min=1 max=10 step=1 required.*value="6"/);
    assert.match(html, /<button type=submit class=pri>Move<\/button>/);
    assert.match(html, /between #3 and #8\. The position is your choice\. Pick a level in the list and this one takes its position, or type the position\./);
    assert.match(html, /aria-describedby="est-position-hint est-position-place".*<p id=est-position-place class=estimate-placement>#6: between Level 5 and Level 6\.<\/p>/s, 'it leaves its own place first');
    html = draw("id: 'c10'");
    assert.match(html, /max=11 .*<button type=submit class=pri>Place<\/button>/s);
    assert.match(html, />#10: between Level 8 and Level 9\.</);
    html = draw(`level: ${NEW}, attempts: '5000', seconds: 18000`);
    assert.match(html, /max=11 .*value="5".*<button type=submit class=pri>Add to the list<\/button>/s);
    html = draw(`level: { ...${NEW}, kind: 'platform' }, attempts: '2', seconds: 2`);
    assert.match(html, /max=2 .*value="1"/s);
    assert.match(html, />#1: first, above Plat 0\.</);
    assert.match(html, /Your similar level with a rank is #1/);
    f.app('profile.order.classic = []');
    html = draw("id: 'c4'");
    assert.match(html, /None of your most similar levels has a rank/);
    assert.match(html, /max=1 .*value=""/s);
    assert.match(html, /<p id=est-position-place class=estimate-placement><\/p>/, 'no position, no sentence');
});

test('without references there is nothing to place, and read-only profiles cannot place or pick positions', async () => {
    const f = screen();
    assert.equal(f.app("ui.estimate = emptyEstimate(); estimatePlace(estimateResult())"), '');
    f.app("ui.estimate = { ...emptyEstimate(), id: 'c10' }");
    assert.match(f.app('estimateResults()'), /<button type=button class="obj stat-card estimate-card[^"]*" data-act=estimate-use data-v=\d+ aria-pressed=(true|false)/);
    f.app('viewing = { identity: {} }');
    assert.equal(f.app('estimatePlace(estimateResult())'), '');
    assert.match(f.app('estimateResults()'), /class=estimate-ranking/, 'the ranking is still shown to read');
    assert.doesNotMatch(f.app('estimateResults()'), /estimate-use|estimate-end|is-chosen/);
    const before = f.order('classic');
    await f.submit(1);
    assert.deepEqual(f.order('classic'), before);
    assert.equal(f.app('ui.tab'), 'compare');
});

test('a typed or picked position stays while the ranking is browsed and is forgotten with the target', () => {
    const f = screen();
    const place = () => f.app('estimatePlace(estimateResult())').match(/id=est-position [^>]*value="([^"]*)"/)[1];
    f.app("ui.estimate = { ...emptyEstimate(), id: 'c10' }");
    assert.equal(place(), '10');
    f.document.body.oninput({ target: { id: 'est-position', value: '4', dataset: {} } });
    assert.equal(place(), '4');
    const input = f.nodes['#est-position'] = { focus() { f.focused.push('position'); } };
    f.app('ACTIONS')['estimate-use']({ dataset: { v: '8' } });
    assert.equal(input.value, 8);
    assert.deepEqual(f.focused, [], 'the focus stays on the picked card');
    assert.equal(place(), '8');
    f.app("ui.estimate = emptyEstimate(); ui.estimate.id = 'c10'");
    assert.equal(place(), '10');
});

/** A ranking pane with cards at the given ranks, 80 px apart, that records how it is scrolled. */
function rankingPane(f, ranks) {
    const rows = ranks.map(rank => {
        const card = { classes: new Set(), attrs: {}, offsetWidth: 300, matches: () => true, setAttribute(name, value) { card.attrs[name] = value; } };
        card.classList = { toggle: (name, on) => on ? card.classes.add(name) : card.classes.delete(name), add: name => card.classes.add(name), remove: name => card.classes.delete(name) };
        const row = { dataset: { rank: String(rank) }, offsetTop: rank * 80, offsetHeight: 72, firstElementChild: card };
        card.parentElement = row;
        return row;
    });
    const pane = f.nodes['.estimate-ranking'] = { clientHeight: 400, scrolls: [], scrollTo(options) { pane.scrolls.push(options); },
        querySelectorAll: selector => selector == '[data-rank]' ? rows : rows.map(row => row.firstElementChild),
        querySelector: selector => rows.find(row => selector == `[data-rank="${row.dataset.rank}"]`) ?? null };
    return { pane, cards: rows.map(row => row.firstElementChild) };
}

test('picking a card or typing a position marks only that card and says where the level goes, without redrawing the ranking', () => {
    const f = screen();
    f.app("ui.estimate = { ...emptyEstimate(), id: 'c10' }");
    const { pane, cards } = rankingPane(f, [1, 2, 10, 11]);
    f.context.matchMedia = () => ({ matches: true });
    f.nodes['#est-position-place'] = { textContent: '' };
    f.nodes['#est-position'] = {};
    const pressed = () => cards.map(card => card.attrs['aria-pressed']);
    f.app('ACTIONS')['estimate-use']({ dataset: { v: '2' } });
    assert.deepEqual(pressed(), ['false', 'true', 'false', 'false']);
    assert.deepEqual(cards.map(card => card.classes.has('is-chosen')), [false, true, false, false]);
    assert.equal(f.nodes['#est-position-place'].textContent, '#2: between Level 0 and Level 1.');
    assert.equal(pane.scrolls.length, 0, 'a picked card is already in view');
    f.document.body.oninput({ target: { id: 'est-position', value: '11', dataset: {} } });
    assert.deepEqual(pressed(), ['false', 'false', 'false', 'true']);
    assert.equal(f.nodes['#est-position-place'].textContent, '#11: last, after Level 9.');
    assert.deepEqual(plain(pane.scrolls), [{ top: 11 * 80 - (400 - 72) / 2, behavior: 'instant' }], 'the typed position is brought to the middle of the ranking');
    f.document.body.oninput({ target: { id: 'est-position', value: '12', dataset: {} } });
    assert.deepEqual(pressed(), ['false', 'false', 'false', 'false']);
    assert.equal(f.nodes['#est-position-place'].textContent, '', 'a position outside the list puts it nowhere');
    assert.equal(pane.scrolls.length, 1);
    f.context.matchMedia = () => ({ matches: false });
    f.document.body.oninput({ target: { id: 'est-position', value: '1', dataset: {} } });
    assert.equal(pane.scrolls.at(-1).behavior, 'smooth');
});

test('a shortcut scrolls the ranking to the middle of its levels, stays marked as the one in view and flashes only its cards', () => {
    const f = screen();
    f.app("ui.estimate = { ...emptyEstimate(), id: 'c10' }");
    const { pane, cards } = rankingPane(f, [1, 2, 3, 4, 5, 6, 7]);
    f.context.matchMedia = () => ({ matches: true });
    const shortcut = (from, to) => ({ dataset: { v: String(from), to: String(to) }, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; }, removeAttribute(name) { delete this.attrs[name]; } });
    const shortcuts = [shortcut(1, 1), shortcut(4, 6)];
    f.nodes['.estimate-shortcuts'] = { querySelectorAll: () => shortcuts };
    const flashing = () => cards.flatMap((card, index) => card.classes.has('is-flash') ? [index + 1] : []);
    f.app('ACTIONS')['estimate-jump'](shortcuts[1]);
    assert.deepEqual(plain(pane.scrolls), [{ top: 5 * 80 - (400 - 72) / 2, behavior: 'instant' }]);
    assert.deepEqual(flashing(), [4, 5, 6]);
    assert.deepEqual(shortcuts.map(button => button.attrs['aria-current']), [undefined, 'true']);
    f.app('ACTIONS')['estimate-jump'](shortcuts[0]);
    assert.deepEqual(flashing(), [1]);
    assert.deepEqual(shortcuts.map(button => button.attrs['aria-current']), ['true', undefined]);
    assert.equal(pane.scrolls.at(-1).top, 80 - (400 - 72) / 2);
});

test('placeInOrder keeps unknown ids of the saved order and moves a position outside the list inside', () => {
    const f = screen();
    f.app("profile.order.classic = ['c0', 'gone', 'c1']");
    f.app("placeInOrder(findLevel('c2'), 2)");
    assert.deepEqual(f.order('classic'), ['c0', 'gone', 'c2', 'c1']);
    f.app("placeInOrder(findLevel('c2'), 99)");
    assert.deepEqual(f.order('classic'), ['c0', 'gone', 'c1', 'c2']);
    f.app("placeInOrder(findLevel('c2'), null)");
    assert.deepEqual(f.order('classic'), ['c0', 'gone', 'c1']);
});
