import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

/** Loads the list scripts and the event handlers with a stub DOM; `calls` records the redraws they ask for. */
const createApp = () => {
    const calls = [], dom = {}, listeners = [];
    const document = { body: {}, addEventListener: (type, listener) => listeners.push([type, listener]), querySelector: selector => dom[selector] ?? null, querySelectorAll: selector => dom[selector] ?? [] };
    const { context, app, load } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/demonlist.js', 'js/api.js', 'js/components/faces.js', 'js/components/help-tip.js', 'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/events.js'], { localStorage: {}, document, window: { addEventListener() {} } });
    for (const name of ['render', 'closeModal', 'openModal', 'tagsUI'])
        context[name] = () => calls.push(name);
    context.askConfirm = async () => true;
    app('store = { cur: "p", profs: { p: { name: "P", color: "#ffe94d", data: emptyProfile() } } }; profile = store.profs.p.data; ui.tab = "classic"');
    return { app, calls, context, dom, load, listeners };
};
const tagFilter = app => [...app('ui.tagFilter')];
const flush = () => new Promise(resolve => setImmediate(resolve));

test('clicking a tag chip filters the list by that tag alone', () => {
    const { app, calls } = createApp();
    app('ui.tagFilter = ["A", "B"]; ui.tab = "home"');
    const target = { classList: { contains: () => false }, closest: selector => selector == '[data-tag]' ? { dataset: { tag: 'C' } } : null };
    app('document.body.onclick')({ target });
    assert.deepEqual(tagFilter(app), ['C']);
    assert.equal(app('ui.tab'), 'classic', 'a chip outside the lists opens the Classic list');
    assert.ok(calls.includes('render'));
});

test('leaving the list clears the name search and the tag filter', () => {
    const { app } = createApp();
    app('ui.q = "blood"; ui.tagFilter = ["A"]');
    app('ACTIONS.tab({ dataset: { v: "home" } })');
    assert.equal(app('ui.q'), '');
    assert.deepEqual(tagFilter(app), []);
});

test('opening a level from the timeline or from a dialog clears the list filters so the level shows', () => {
    const { app, dom } = createApp();
    app('profile.levels = [{ id: "l1", kind: "platform", name: "Level" }]; ui.tab = "stats"; ui.q = "other"; ui.tagFilter = ["A"]');
    const point = { classList: { contains: name => name == 'pt' }, dataset: { id: 'l1' } };
    const target = { classList: { contains: () => false }, closest: selector => selector == '[data-id]' ? point : null };
    app('document.body.onclick')({ target });
    assert.deepEqual([app('ui.tab'), app('ui.sel'), app('ui.q'), tagFilter(app)], ['platform', 'l1', '', []]);
    app('ui.q = "other"; ui.tagFilter = ["A"]');
    dom['#md .modal'] = {};
    app('ACTIONS.edit(null, "l1")');
    assert.deepEqual([app('ui.edit'), app('ui.q'), tagFilter(app)], [1, '', []]);
});

test('the clear button empties every filter group and the order, keeps the name search and focuses the dropdown', () => {
    const { app, context, dom } = createApp();
    let focused = false;
    const redraws = [];
    dom['.lh .ms summary'] = { focus: () => focused = true };
    context.renderListFilters = () => redraws.push('filters');
    context.renderList = () => redraws.push('list');
    app('ui.q = "blood"; ui.tagFilter = ["A", "B"]; ui.diffFilter = ["Hard"]; ui.rateFilter = ["epic"]; ui.listSort = "name"');
    app('ACTIONS.ct()');
    assert.deepEqual(tagFilter(app), []);
    assert.deepEqual([[...app('ui.diffFilter')], [...app('ui.rateFilter')], app('ui.listSort')], [[], [], 'rank']);
    assert.equal(app('ui.q'), 'blood');
    assert.deepEqual(redraws, ['filters', 'list']);
    assert.equal(focused, true);
});

test('ticking any group of the dropdown sets every group from its checked boxes', () => {
    const { app, context, dom } = createApp();
    const redraws = [];
    dom['.lh input[name=tagf]:checked'] = [{ value: 'A' }, { value: 'C' }];
    dom['.lh input[name=difff]:checked'] = [{ value: 'Extreme Demon' }];
    dom['.lh input[name=ratef]:checked'] = [{ value: 'epic' }, { value: 'unrated' }];
    context.renderListFilters = () => redraws.push('filters');
    context.renderList = () => redraws.push('list');
    for (const name of ['tagf', 'difff', 'ratef']) {
        app('document.body.onchange')({ target: { name, dataset: {} } });
        assert.deepEqual([tagFilter(app), [...app('ui.diffFilter')], [...app('ui.rateFilter')]], [['A', 'C'], ['Extreme Demon'], ['epic', 'unrated']]);
    }
    assert.deepEqual(redraws, ['filters', 'list', 'filters', 'list', 'filters', 'list']);
});

test('choosing a display order sets it, and an unknown value falls back to the ranking', () => {
    const { app, context } = createApp();
    const redraws = [];
    context.renderListFilters = () => redraws.push('filters');
    context.renderList = () => redraws.push('list');
    app('document.body.onchange')({ target: { id: 'listsort', value: 'rate', dataset: {} } });
    assert.equal(app('ui.listSort'), 'rate');
    app('document.body.onchange')({ target: { id: 'listsort', value: 'bogus', dataset: {} } });
    assert.equal(app('ui.listSort'), 'rank');
    assert.deepEqual(redraws, ['filters', 'list', 'filters', 'list']);
});

test('deleting a tag removes it from the active filter', async () => {
    const { app } = createApp();
    app('profile.tags = [{ name: "A", color: "#000000" }, { name: "B", color: "#ffffff" }]; ui.tagFilter = ["A", "B"]');
    app('ACTIONS.tdel({ dataset: { i: "0" } })');
    await flush();
    assert.deepEqual(tagFilter(app), ['B']);
});

test('renaming a tag renames it inside the active filter', () => {
    const { app } = createApp();
    app('profile.tags = [{ name: "A", color: "#000000" }, { name: "B", color: "#ffffff" }]; ui.tagFilter = ["A", "B"]');
    app('renameTag')({ dataset: { tn: '0' }, value: 'Z' });
    assert.deepEqual(tagFilter(app), ['Z', 'B']);
});

test('invalid tag changes keep the draft and expose the error beside its field', () => {
    const { app, context, dom, load } = createApp();
    context.CSS = { escape: String };
    load(['js/components/dialogs.js']);
    app('profile.tags = [{ name: "A", color: "#000000" }, { name: "B", color: "#ffffff" }]');
    const input = (id, value, dataset = {}) => {
        const attributes = new Map([['aria-describedby', 'tag-limit']]);
        return { id, value, dataset, getAttribute: name => attributes.get(name), removeAttribute: name => attributes.delete(name),
            setAttribute: (name, next) => attributes.set(name, next), focus() { this.focused = true; } };
    };
    const added = dom['#nn'] = input('nn', '   ');
    dom['#nn-error'] = {};
    app('ACTIONS.tadd()');
    assert.equal(added.value, '   ');
    assert.equal(added.focused, true);
    assert.equal(added.getAttribute('aria-describedby'), 'tag-limit nn-error');
    assert.equal(dom['#nn-error'].textContent, app("t('tagEmpty')"));
    const renamed = input('', 'B', { tn: '0' });
    dom['#tag-name-0-error'] = {};
    app('renameTag')(renamed);
    assert.equal(renamed.value, 'B');
    assert.equal(renamed.getAttribute('aria-invalid'), 'true');
    assert.equal(dom['#tag-name-0-error'].textContent, app("t('tagExists')"));
    assert.equal(app('profile.tags.map(tag => tag.name).join(",")'), 'A,B');
});

test('an open dropdown fits above the viewport edge, or above the edge of the dialog it scrolls in', () => {
    const { app, context } = createApp();
    context.innerHeight = 800;
    const disclosure = dialogBottom => ({
        querySelector: () => ({ getBoundingClientRect: () => ({ top: 300 }) }),
        closest: selector => selector == 'dialog .box' && dialogBottom != null ? { getBoundingClientRect: () => ({ bottom: dialogBottom }) } : null
    });
    const room = app('dropdownRoom');
    assert.equal(room(disclosure()), 488);
    assert.equal(room(disclosure(600)), 288);
    assert.equal(room(disclosure(900)), 488, 'a dialog taller than the viewport still stops at the viewport');
    assert.equal(room(disclosure(250)), 0);
});

test('the list filters fit above the edge of the list pane while it scrolls on its own, and above the viewport edge while the page scrolls', () => {
    const { app, context } = createApp();
    context.innerHeight = 800;
    const pane = { getBoundingClientRect: () => ({ bottom: 700 }) };
    context.scrollingListPane = () => pane;
    const inList = { querySelector: () => ({ getBoundingClientRect: () => ({ top: 300 }) }), closest: selector => selector == '.lcol' ? pane : null };
    const elsewhere = { ...inList, closest: () => null };
    const room = app('dropdownRoom');
    assert.equal(room(inList), 388);
    assert.equal(room(elsewhere), 488);
    context.scrollingListPane = () => null;
    assert.equal(room(inList), 488);
});

test('opening a dropdown inside a dialog caps its panel at the dialog edge', () => {
    const { context, listeners } = createApp();
    context.innerHeight = 800;
    const props = {};
    const panel = { getBoundingClientRect: () => ({ top: 300 }), querySelector: () => null, style: { setProperty: (name, value) => props[name] = value } };
    const disclosure = { open: true, matches: selector => selector == '.ms', contains: () => false,
        querySelector: selector => selector == 'summary' ? {} : panel,
        closest: selector => selector == 'dialog .box' ? { getBoundingClientRect: () => ({ bottom: 600 }) } : null };
    for (const [type, listener] of listeners.filter(([type]) => type == 'toggle'))
        listener({ type, target: disclosure });
    assert.equal(props['--ms-height'], '288px');
});

test('the dropdown summary names the one chosen value of any group and counts several', () => {
    const { app } = createApp();
    const summary = (tags, diffs = [], rates = []) => app(`ui.tagFilter = ${JSON.stringify(tags)}; ui.diffFilter = ${JSON.stringify(diffs)}; ui.rateFilter = ${JSON.stringify(rates)}; listFilterSummary()`);
    assert.equal(summary([]), 'Filtros');
    assert.equal(summary(['Fluked']), 'Filtros · Fluked');
    assert.equal(summary([], ['Extreme Demon']), 'Filtros · Extreme Demon');
    assert.equal(summary([], ['unrated']), 'Filtros · Sin rate');
    assert.equal(summary([], [], ['legendary']), 'Filtros · Legendary');
    assert.equal(summary([], [], ['unknown']), 'Filtros · Desconocido');
    assert.equal(summary(['Fluked', 'Rebeated']), 'Filtros · 2');
    assert.equal(summary(['Fluked'], ['Hard'], ['epic']), 'Filtros · 3');
});

test('renderListFilters syncs every group, the summary, the order and the clear button in place', () => {
    const { app, dom } = createApp();
    const inputs = [{ name: 'tagf', value: 'A', checked: true }, { name: 'tagf', value: 'B', checked: false },
        { name: 'difff', value: 'Hard', checked: false }, { name: 'ratef', value: 'epic', checked: true }];
    const summary = {}, clear = {}, order = {};
    dom['.lh .ms'] = { querySelectorAll: () => inputs, querySelector: () => summary };
    dom['.lh [data-act=ct]'] = clear;
    dom['#listsort'] = order;
    app('ui.tagFilter = ["B"]; ui.diffFilter = ["Hard"]; renderListFilters()');
    assert.deepEqual(inputs.map(input => input.checked), [false, true, true, false]);
    assert.equal(summary.textContent, 'Filtros · 2');
    assert.equal(order.value, 'rank');
    assert.equal(clear.hidden, false);
    app('ui.tagFilter = []; ui.diffFilter = []; renderListFilters()');
    assert.deepEqual(inputs.map(input => input.checked), [false, false, false, false]);
    assert.equal(clear.hidden, true);
    app('ui.listSort = "name"; renderListFilters()');
    assert.equal(order.value, 'name');
    assert.equal(clear.hidden, false, 'a display order alone can be cleared');
});

test('the list header offers only its own tags, escaped, with the selection checked', () => {
    const { app } = createApp();
    app(`profile.levels = [
        { id: 'c1', kind: 'classic', name: 'Classic one', tags: ['x"y', 'B'] },
        { id: 'c2', kind: 'classic', name: 'Classic two', tags: ['B'] },
        { id: 'p1', kind: 'platform', name: 'Platform one', tags: ['Plat'] },
        { id: 'p2', kind: 'platform', name: 'Platform two' }
    ]; profile.order = { classic: ['c1', 'c2'], platform: ['p1', 'p2'] }; ui.tagFilter = ['B']`);
    const classic = app('lcol()');
    assert.deepEqual([...classic.matchAll(/name=tagf value="([^"]*)"/g)].map(m => m[1]), ['B', 'x&quot;y']);
    assert.match(classic, /value="B" checked>/);
    assert.match(classic, /class=filter-label>Filtros · B<\/span>/);
    assert.match(classic, /data-act=ct aria-label="Quitar filtros y orden" title="Quitar filtros y orden">/);
    assert.doesNotMatch(classic, /name=tagf value="Plat"/);
    app('ui.tab = "platform"; ui.tagFilter = []');
    const platform = app('lcol()');
    assert.deepEqual([...platform.matchAll(/name=tagf value="([^"]*)"/g)].map(m => m[1]), ['Plat']);
    assert.match(platform, /data-act=ct [^>]* hidden>/);
    app('profile.levels = profile.levels.map(level => ({ ...level, tags: [] }))');
    assert.ok(app('lcol()').includes(app("t('noListTags')")), 'an empty filter menu explains why it has no options');
});

test('a finished AREDL update does not redraw over an open dropdown or an active drag', async () => {
    const { app, calls, context, load } = createApp();
    let present = ['.ms[open]'];
    context.document.querySelector = selector => selector.split(', ').some(part => present.includes(part)) ? {} : null;
    context.loadAredlList = async () => ({ d: false, p: false });
    context.renderRankingStatus = () => {};
    context.cloudSession = null;
    load(['js/ranking-sync.js']);
    app("store = { cur: 'p1' }");
    await app('syncRankings({ force: true })');
    assert.equal(calls.includes('render'), false);
    present = ['.sortable-chosen'];
    await app('syncRankings({ force: true })');
    assert.equal(calls.includes('render'), false);
    present = [];
    await app('syncRankings({ force: true })');
    assert.ok(calls.includes('render'));
});
