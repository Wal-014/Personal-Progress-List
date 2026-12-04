import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDurationFields, loadScripts } from './load-scripts.js';

function fixture(width = 1366) {
    const root = { contains: () => false }, nodes = { '#app': root }, focused = [];
    const control = name => ({ focus: () => focused.push(name) });
    nodes['.rcol .box > h2'] = control('heading');
    nodes['.rcol [data-act=edit]'] = control('edit');
    nodes['.lh .ms summary'] = control('filters');
    nodes['.list-add'] = control('add');
    nodes['.lv[data-id="c1"]'] = control('c1');
    const document = {
        body: {}, documentElement: { dataset: {} }, addEventListener() {},
        querySelector: selector => nodes[selector], querySelectorAll: () => []
    };
    const { app, context } = loadScripts([
        'js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js',
        'js/components/duration-input.js', 'js/components/deaths-input.js', 'js/components/search.js',
        'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/thumbnail-viewer.js', 'js/components/level-form-guard.js', 'js/render.js', 'js/components/help-tip.js', 'js/events.js'
    ], {
        document, innerWidth: width, CSS: { escape: String }, window: { addEventListener() {} },
        localStorage: {}, FormData: class extends URLSearchParams { constructor(form) { super(form.entries); } },
        sharedShell: screen => screen, askConfirm: async () => true, syncDrawer() {}, syncBackToTop() {}, finishBackToTop() {}, initWishlistSort() {},
        getComputedStyle: () => ({ overflowY: 'auto' }),
        matchWithAredl() {}, matchWithDemonlist() {}, closeModal() {}, showToast() {}
    });
    app(`accountRendered = () => {};
        profile = emptyProfile();
        store = { cur: 'local', profs: { local: { data: profile } } };
        ui.lang = 'en'; ui.tab = 'classic'; ui.sel = 'c1';
        profile.levels = [
            { id: 'c1', kind: 'classic', name: 'Classic first', tags: ['A'] },
            { id: 'c2', kind: 'classic', name: 'Classic second' },
            { id: 'p1', kind: 'platform', name: 'Platform first' }
        ];
        profile.order = { classic: ['c1', 'c2'], platform: ['p1'] };
        render();`);
    const save = (kind = 'classic') => app('saveLevel')({
        dataset: { id: 'c1' }, elements: { ...emptyDurationFields(), pos: { value: '1' } },
        entries: [['name', 'Edited first'], ['kind', kind], ['attN', '42'], ['tg', 'A']]
    });
    const order = kind => [...app('profile.order')[kind]];
    const detail = () => root.innerHTML.split('class="rcol')[1];
    const keydown = (key, closest = () => null) => document.onkeydown({
        key, target: { closest, dataset: {}, matches: () => false }, preventDefault() {}
    });
    return { app, context, nodes, document, focused, save, order, detail, keydown };
}

test('switching modes clears search, tag filters, bulk selection and edit state and preserves both orders', () => {
    const f = fixture();
    f.app(`ui.q = 'classic'; ui.tagFilter = ['A']; ui.edit = 1;
        ui.levelSelection = { profile, kind: 'classic', ids: new Set(['c1']) };
        ACTIONS.tab({ dataset: { v: 'platform' } });`);
    assert.deepEqual([...f.app('[ui.tab, ui.q, ui.tagFilter.length, ui.sel, ui.edit, ui.levelSelection]')], ['platform', '', 0, null, 0, null]);
    assert.deepEqual(f.order('classic'), ['c1', 'c2']);
    assert.deepEqual(f.order('platform'), ['p1']);
    assert.doesNotMatch(f.detail(), /Classic first|Platform first/);
    f.app('ACTIONS.tab({ dataset: { v: "classic" } })');
    assert.deepEqual([...f.app('rankedIds(ui.tab)')], ['c1', 'c2']);
});

test('saving and reordering by keyboard or drag renders the same edited level until it is deleted', async () => {
    const f = fixture();
    f.app('ui.edit = 1');
    f.save();
    assert.equal(f.app('findLevel(ui.sel).attN'), 42);
    assert.equal(f.app('ui.edit'), 0);
    assert.match(f.detail(), /Edited first/);
    assert.equal(f.focused.at(-1), 'heading');

    assert.equal(f.app('moveRankedLevel("c1", 1)'), true);
    assert.deepEqual(f.order('classic'), ['c2', 'c1']);
    assert.equal(f.app('ui.sel'), 'c1');
    assert.match(f.detail(), /Edited first/);
    f.nodes['#lst'] = { children: ['c1', 'c2'].map(id => ({ dataset: { id } })), parentElement: {} };
    f.context.Sortable = class {};
    f.app('reorderList({ originalEvent: { type: "drop" } })');
    assert.deepEqual(f.order('classic'), ['c1', 'c2']);
    assert.equal(f.app('ui.sel'), 'c1');
    assert.match(f.detail(), /Edited first/);

    await f.app('ACTIONS.del')({}, 'c1');
    assert.equal(f.app('findLevel("c1")'), undefined);
    assert.equal(f.app('ui.sel'), null);
    assert.deepEqual(f.order('classic'), ['c2']);
    assert.deepEqual(f.order('platform'), ['p1']);
    assert.doesNotMatch(f.detail(), /Edited first|Classic second/);
});

test('saving a level into the other mode resets its filters and picks the saved level in the new list', () => {
    const f = fixture();
    f.app(`ui.q = 'classic'; ui.tagFilter = ['A']; ui.edit = 1;
        ui.levelSelection = { profile, kind: 'classic', ids: new Set(['c1']) };`);
    f.save('platform');
    assert.deepEqual([...f.app('[ui.tab, ui.q, ui.tagFilter.length, ui.sel, ui.edit, ui.levelSelection]')], ['platform', '', 0, 'c1', 0, null]);
    assert.deepEqual(f.order('classic'), ['c2']);
    assert.deepEqual(f.order('platform'), ['c1', 'p1']);
    assert.match(f.detail(), /Edited first/);
});

test('a redraw uses refreshed data for the selected ID and clears the panel when that ID leaves the list', () => {
    const f = fixture(390);
    f.app(`profile.levels[0] = { ...profile.levels[0], levelId: '123', ar: { s: 'r', p: 18 }, gdl: 45 };
        profile.levels.reverse();
        render();`);
    assert.equal(f.app('ui.sel'), 'c1');
    assert.match(f.detail(), /thumbnail\/123/);
    assert.match(f.detail(), /<dd>#18<\/dd>.*<dd>#45<\/dd>/);
    f.app('findLevel("c1").kind = "platform"; ui.edit = 1; render()');
    assert.deepEqual([...f.app('[ui.sel, ui.edit, rankedIds("classic").join(",")]')], [null, 0, 'c2']);
    assert.doesNotMatch(f.detail(), /^ has|Classic first/);
    f.app('ui.sel = "removed"; render()');
    assert.equal(f.app('ui.sel'), null);
});

test('filter hint responds to search, filters and order and stays hidden in bulk-only and public views', () => {
    const f = fixture();
    f.nodes['#lw'] = { innerHTML: '' };
    const hint = f.nodes['#list-reorder-hint'] = { hidden: true };
    f.document.body.oninput({ target: { id: 'q', value: 'First', dataset: {} } });
    assert.equal(f.app('ui.q'), 'first');
    assert.equal(f.app('canReorder()'), false);
    assert.equal(hint.hidden, false);
    let scrolledAway = 0;
    f.nodes['.lv.sel'] = { scrollIntoView: () => scrolledAway++ };
    f.document.body.oninput({ target: { id: 'q', value: '', dataset: {} } });
    assert.equal(scrolledAway, 0, 'clearing the search keeps its box in view instead of jumping to the open level');
    f.app('ui.levelSelection = { profile, kind: ui.tab, ids: new Set() }; renderList()');
    assert.equal(f.app('canReorder()'), false);
    assert.equal(hint.hidden, true);

    f.document.querySelectorAll = selector => selector.includes('name=tagf') ? [{ value: 'A' }] : [];
    f.app('ui.levelSelection = null; setListFilters()');
    assert.deepEqual([...f.app('ui.tagFilter')], ['A']);
    assert.equal(hint.hidden, false);
    f.document.querySelectorAll = () => [];
    f.app('setListFilters()');
    assert.equal(hint.hidden, true);
    f.app('setListSort("name")');
    assert.equal(f.app('canReorder()'), false);
    assert.equal(hint.hidden, false);
    f.app('setListSort("rank")');
    assert.equal(f.app('canReorder()'), true);
    assert.equal(hint.hidden, true);
    f.app('setListSort("diff")');
    f.app('viewing = { identity: {} }; renderList()');
    assert.equal(f.app('canReorder()'), false);
    assert.equal(hint.hidden, true);
});

/** A phone's list pane: hidden behind the open level when the old screen is captured, shown again in the redrawn one. */
const phoneList = () => {
    let shown = false;
    return { scrollTop: 0, innerHTML: '', getClientRects: () => shown ? [{}] : (shown = true, []) };
};

test('mobile Escape returns to the same card and remembered list scroll', async () => {
    const f = fixture(390);
    f.nodes['.lcol'] = phoneList();
    f.app('ui.listReturnY = 4100');
    f.keydown('Escape', selector => selector === '.rcol.has' ? {} : null);
    await new Promise(setImmediate);
    assert.equal(f.app('ui.sel'), null);
    assert.equal(f.nodes['.lcol'].scrollTop, 4100);
    assert.equal(f.focused.at(-1), 'c1');
});

test('when the page scrolls instead of the panes, opening a level starts at the top and closing it returns to the list position', async () => {
    const f = fixture(390);
    const page = f.document.scrollingElement = { scrollTop: 2300 };
    f.context.getComputedStyle = () => ({ overflowY: 'visible' });
    f.nodes['.lcol'] = phoneList();
    f.nodes['.rcol'] = { classList: { toggle() {} }, dataset: {}, innerHTML: '', querySelector: () => null };
    f.app('ui.sel = null; selectLevel("c2")');
    assert.equal(f.app('ui.listReturnY'), 2300);
    assert.equal(page.scrollTop, 0);
    page.scrollTop = 150;
    f.keydown('Escape', selector => selector === '.rcol.has' ? {} : null);
    await new Promise(setImmediate);
    assert.equal(f.app('ui.sel'), null);
    assert.equal(page.scrollTop, 2300);
});

test('when the page scrolls, a redraw of the same screen keeps the page position and a new screen starts at the top', () => {
    const f = fixture(390);
    const page = f.document.scrollingElement = { scrollTop: 0 };
    f.context.getComputedStyle = () => ({ overflowY: 'visible' });
    f.nodes['.lcol'] = { scrollTop: 0, innerHTML: '', getClientRects: () => [{}] };
    f.app("ui.sel = null; render()");
    page.scrollTop = 900;
    f.app('render()');
    assert.equal(page.scrollTop, 900);
    f.app("ui.tab = 'platform'; render()");
    assert.equal(page.scrollTop, 0);
});

test('resizing the window, which can change what scrolls, updates the Back to top button', () => {
    const f = fixture();
    let updates = 0;
    f.context.syncBackToTop = () => updates++;
    f.app('resizeOverlays()');
    assert.equal(updates, 1);
});

test('a control that gets focus under the sticky level actions scrolls clear of them, and others stay put', () => {
    const f = fixture();
    const bar = { getBoundingClientRect: () => ({ top: 500 }), contains: node => node.inBar };
    const field = (bottom, inBar = false) => {
        const node = { inBar, scrolls: [], getBoundingClientRect: () => ({ bottom }), scrollIntoView: options => node.scrolls.push(options) };
        node.closest = selector => selector == '.rcol, dialog .box' ? { querySelector: () => bar } : null;
        return node;
    };
    const covered = field(540), clear = field(480), action = field(560, true), outside = { closest: () => null };
    for (const target of [covered, clear, action, outside])
        f.app('revealFocusUnderActions')({ target });
    assert.deepEqual(JSON.parse(JSON.stringify(covered.scrolls)), [{ block: 'nearest' }]);
    assert.deepEqual([clear.scrolls.length, action.scrolls.length], [0, 0]);
});

test('activating a tag in mobile detail returns to the filtered list and focuses its filter', () => {
    const f = fixture(390);
    const tag = { dataset: { tag: 'A' }, closest: selector => selector === '.rcol' ? {} : null };
    const target = { classList: { contains: () => false }, closest: selector => selector === '[data-tag]' ? tag : null };
    f.document.body.onclick({ target });
    assert.deepEqual([...f.app('ui.tagFilter')], ['A']);
    assert.equal(f.app('ui.sel'), null);
    assert.equal(f.app('canReorder()'), false);
    assert.equal(f.focused.at(-1), 'filters');
});

test('leaving an edited level through navigation, another card or mobile Escape asks first and goes on only after discarding', async () => {
    const f = fixture(390);
    f.nodes['.rcol #fm'] = {};
    const element = (props = {}) => ({ dataset: {}, classList: { contains: () => false }, matches: () => false, closest: () => null, ...props });
    const nav = element({ dataset: { act: 'tab', v: 'platform' } });
    const navTarget = element({ closest: selector => selector == '[data-act]' ? nav : null });
    const card = element({ dataset: { id: 'c2' }, classList: { contains: name => name == 'lv' }, matches: selector => selector == '.lv, .pt' });
    const cardTarget = element({ closest: selector => selector == '[data-id]' ? card : null });
    const tagRemove = element({ dataset: { act: 'tgrm' } });
    const asked = [];
    f.context.answers = [false, true, false, true];
    f.app('confirmLevelFormExit = root => { asked.push(root); return Promise.resolve(answers.shift()); }');
    f.context.asked = asked;
    f.app("ui.sel = 'c1'; ui.edit = 1");
    f.document.body.onclick({ target: navTarget });
    await new Promise(setImmediate);
    assert.equal(f.app('ui.tab'), 'classic');
    f.document.body.onclick({ target: navTarget });
    await new Promise(setImmediate);
    assert.equal(f.app('ui.tab'), 'platform');
    f.app("ui.tab = 'classic'; ui.sel = 'c1'; ui.edit = 1");
    assert.equal(f.app('leavesLevelEditor')(cardTarget, null, card), true);
    assert.equal(f.app('leavesLevelEditor')(element({ closest: selector => selector == 'form' ? {} : null }), null, card), false);
    assert.equal(f.app('leavesLevelEditor')(tagRemove, tagRemove, null), false);
    f.keydown('Escape', selector => selector === '.rcol.has' ? {} : null);
    await new Promise(setImmediate);
    assert.equal(f.app('ui.edit'), 1);
    f.keydown('Escape', selector => selector === '.rcol.has' ? {} : null);
    await new Promise(setImmediate);
    assert.equal(f.app('ui.edit'), 0);
    assert.equal(asked.length, 4);
    delete f.nodes['.rcol #fm'];
    assert.equal(f.app('leavesLevelEditor')(navTarget, nav, null), false);
});
