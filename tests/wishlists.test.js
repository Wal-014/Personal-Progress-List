import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

function fixture({ localStorage = {}, ...extra } = {}) {
    const calls = [], timers = [], nodes = new Map();
    const item = { id: 'i1', name: 'A $& <level>', levelId: '42', creator: 'Maker', diff: 'Hard', rating: 'epic', status: 'prog', pct: 63 };
    const wishlist = { id: 'w1', name: 'Goals', items: [item] };
    nodes.set('#md', { innerHTML: '' });
    const f = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/wishlist-runs.js', 'js/sheet.js', 'js/demonlist.js', 'js/components/faces.js', 'js/components/empty-list.js', 'js/components/deaths-input.js', 'js/components/duration-input.js', 'js/components/help-tip.js', 'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/wishlists.js', 'js/components/wishlist-runs-ui.js', 'js/notifications.js', 'js/components/search.js', 'js/components/dialogs.js', 'js/events.js'], {
        profile: { levels: [], order: { classic: [], platform: [] }, tags: [], wishlists: [wishlist] },
        ui: { tab: 'wish', wl: 'w1', lang: 'en', wishFx: null },
        document: { body: {}, querySelector: s => nodes.get(s) || null, querySelectorAll: () => [], addEventListener() {} },
        window: { addEventListener() {} },
        localStorage: new Proxy(localStorage, {
            set(storage, key, value) {
                if (key === 'gdp') calls.push('save');
                return Reflect.set(storage, key, value);
            }
        }),
        CSS: { escape: s => s },
        render() { calls.push(['render', JSON.parse(JSON.stringify(f.app('ui.wishFx') ?? null))]); },
        renderTagSuggestions() {},
        matchWithAredl: levels => { calls.push(['match', levels[0]]); levels[0].ar = { s: 'r', p: 9 }; },
        enrichWishlistItem: () => calls.push('enrich'),
        matchMedia: () => ({ matches: false }),
        setTimeout: (fn, delay) => { timers.push({ fn, delay }); return timers.length; },
        clearTimeout: id => calls.push(['clear', id]),
        queueMicrotask: run => run(),
        FormData: class { constructor(form) { return Object.entries(form.fields); } },
        ...extra
    });
    f.app(`profile = globalThis.profile;
        store = { cur: 'local', profs: { local: { data: profile } } };
        Object.assign(ui, globalThis.ui);
        globalThis.ui = ui;`);
    return { ...f, calls, timers, nodes, item, wishlist };
}

for (const [name, level, expected] of [
    ['matching IDs', { kind: 'classic', levelId: 42, name: 'Other' }, true],
    ['different IDs with the same name', { kind: 'classic', levelId: 43, name: 'A $& <level>' }, false],
    ['missing saved ID', { kind: 'classic', name: 'a $& <LEVEL>' }, true],
    ['different kind', { kind: 'platform', levelId: 42, name: 'A $& <level>' }, false]
])
    test(`isInList handles ${name}`, () => {
        const f = fixture();
        f.context.profile.levels = [level];
        assert.equal(f.app('isInList')(f.item, 'classic'), expected);
    });

test('isInList falls back to name when the wishlist ID is missing', () => {
    const f = fixture();
    delete f.item.levelId;
    f.context.profile.levels = [{ kind: 'classic', levelId: 99, name: 'a $& <LEVEL>' }];
    assert.equal(f.app('isInList')(f.item, 'classic'), true);
});

test('transferred state follows the current lists and ignores old added flags', () => {
    const f = fixture();
    f.item.status = 'done';
    f.item.added = true;
    assert.equal(f.app('wishlistTransferred')(f.item), false);
    f.context.profile.levels.push({ kind: 'platform', name: f.item.name, levelId: 42 });
    assert.equal(f.app('wishlistTransferred')(f.item), true);
    f.item.kind = 'classic';
    assert.equal(f.app('wishlistTransferred')(f.item), false);
    f.item.kind = 'platform';
    assert.equal(f.app('wishlistTransferred')(f.item), true);
    f.context.profile.levels = [];
    assert.equal(f.app('wishlistTransferred')(f.item), false);
});

test('fillFromSheet fills kind without overwriting an existing kind', () => {
    const f = fixture();
    f.app('useSheetLevels')([[42, 'Level', 'Creator', 3, 1, 2], [43, 'Classic', '', 2, 0, 0]]);
    f.app('fillFromSheet')(f.item);
    assert.equal(f.item.kind, 'platform');
    const classic = { levelId: '43' }, saved = { levelId: '42', kind: 'classic' };
    f.app('fillFromSheet')(classic);
    f.app('fillFromSheet')(saved);
    assert.equal(classic.kind, 'classic');
    assert.equal(saved.kind, 'classic');
});

test('ensureProfileDefaults removes invalid kinds and percentages from imported data', () => {
    const f = loadScripts(['js/config.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/wishlist-runs.js'], { localStorage: {} });
    f.app(`profile = emptyProfile(); profile.wishlists = [{ id: 'w', items: [
        { id: 'a', name: 'A', kind: 'classic', pct: 0 },
        { id: 'b', name: 'B', kind: 'platform', pct: 100 },
        { id: 'c', name: 'C', kind: 'other', pct: 63.6 },
        { id: 'd', name: 'D', kind: '<script>', pct: '50' },
        { id: 'e', name: 'E', kind: null, pct: -1 },
        { id: 'f', name: 'F', pct: 101 }
    ] }]; ensureProfileDefaults()`);
    const items = f.app('profile.wishlists[0].items');
    assert.equal(items[0].kind, 'classic');
    assert.equal(items[0].pct, 0);
    assert.equal(items[1].kind, 'platform');
    assert.equal(items[1].pct, 100);
    for (const item of items.slice(2)) {
        assert.equal('kind' in item, false);
        assert.equal('pct' in item, false);
    }
});

test('ensureProfileDefaults keeps valid runs, drops the rest of each history and leaves no empty one behind', () => {
    const f = loadScripts(['js/config.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/wishlist-runs.js'], { localStorage: {} });
    f.app(`profile = emptyProfile(); profile.wishlists = [{ id: 'w', items: [
        { id: 'a', name: 'A', status: 'prog', runs: [{ from: 29, to: 80, count: 2 }, { from: 90, to: 80, count: 1 }, { from: 29, to: 80, count: 1 }] },
        { id: 'b', name: 'B', status: 'done', runs: [{ from: 0, to: 100, count: 1 }] },
        { id: 'c', name: 'C', status: 'prog', runs: [{ from: 'x' }] },
        { id: 'd', name: 'D', status: 'todo', runs: [] },
        { id: 'e', name: 'E', status: 'prog', runs: 'broken' }
    ] }]; ensureProfileDefaults()`);
    const items = JSON.parse(JSON.stringify(f.app('profile.wishlists[0].items')));
    assert.deepEqual(items[0].runs, [{ from: 29, to: 80, count: 3 }]);
    assert.deepEqual(items[1].runs, [{ from: 0, to: 100, count: 1 }], 'a finished level keeps its history');
    for (const item of items.slice(2))
        assert.equal('runs' in item, false);
    assert.deepEqual(items.map(item => item.name), ['A', 'B', 'C', 'D', 'E']);
});

test('setWishlistStatus leaves a repeated state untouched', () => {
    const f = fixture();
    f.app('setWishlistStatus')('i1', 'prog');
    assert.deepEqual(f.calls, []);
    assert.deepEqual(f.timers, []);
});

test('status changes retain percentage and expose transient motion only during render', () => {
    const f = fixture();
    f.wishlist.items.push({ id: 'i2', name: 'Done', status: 'done' });
    f.app('setWishlistStatus')('i1', 'done');
    assert.equal(f.item.pct, 63);
    assert.deepEqual(f.calls.slice(0, 2), ['save', ['render', { id: 'i1', from: 63, ratio: 50 }]]);
    assert.equal(f.app('ui.wishFx'), null);
    assert.equal(f.timers.filter(x => x.delay == 1200).length, 1);
    f.app('setWishlistStatus')('i1', 'todo');
    f.app('setWishlistStatus')('i1', 'prog');
    assert.equal(f.item.pct, 63);
    assert.match(f.app('wishView()'), /data-wp="i1" value="63"/);
    assert.equal(f.timers.filter(x => x.delay == 1200).length, 1);
    assert.deepEqual(f.calls.at(-1), ['render', { id: null, from: 0, ratio: 50 }]);
});

test('wishlist status actions move through every state and back without losing progress', () => {
    const f = fixture();
    f.item.status = 'todo';
    for (const [status, completed] of [['prog', 0], ['done', 1], ['prog', 0], ['todo', 0]]) {
        f.app('ACTIONS.wstatus')({ dataset: { v: status } }, 'i1');
        assert.equal(f.item.status, status);
        assert.equal(f.item.pct, 63);
        assert.deepEqual({ ...f.app('wishlistProgress')(f.wishlist) }, { n: 1, d: completed, s: status });
        assert.match(f.app('wishView()'), new RegExp('data-v=' + status + ' aria-pressed=true'));
    }
    assert.equal(f.calls.filter(call => call == 'save').length, 4);
});

test('completion from todo starts at zero and offers immediately with reduced motion', () => {
    const f = fixture({ matchMedia: () => ({ matches: true }) });
    f.item.status = 'todo';
    f.app('setWishlistStatus')('i1', 'done');
    assert.deepEqual(f.calls[1], ['render', { id: 'i1', from: 0, ratio: 0 }]);
    assert.equal(f.timers.some(x => x.delay == 0), true);
});

for (const reason of ['closed', 'other wishlist', 'status changed', 'removed', 'modal', 'transferred'])
    test(`completion offer is skipped when ${reason}`, () => {
        const f = fixture();
        f.item.status = 'done';
        assert.equal(f.app('canOfferWishlistTransfer')(f.wishlist, f.item), true);
        if (reason == 'closed') f.context.ui.tab = 'home';
        if (reason == 'other wishlist') f.context.ui.wl = 'w2';
        if (reason == 'status changed') f.item.status = 'prog';
        if (reason == 'removed') f.wishlist.items = [];
        if (reason == 'modal') f.nodes.set('#md dialog', {});
        if (reason == 'transferred') f.context.profile.levels.push({ kind: 'classic', name: f.item.name, levelId: 42 });
        assert.equal(f.app('canOfferWishlistTransfer')(f.wishlist, f.item), false);
    });

for (const status of ['todo', 'done'])
    test(`setWishlistPercent ignores a ${status} item`, () => {
        const f = fixture();
        f.item.status = status;
        f.app('setWishlistPercent')({ dataset: { wp: 'i1' }, value: '10' });
        assert.equal(f.item.pct, 63);
        assert.deepEqual(f.calls, []);
    });

for (const [value, expected] of [['-5', 0], ['150', 100], ['63.6', 64], ['', 0]])
    test(`setWishlistPercent normalizes ${JSON.stringify(value)} and updates without rendering`, () => {
        const f = fixture(), parts = { '.run-track': {} };
        f.item.runs = [{ from: 70, to: 90, count: 2 }];
        const input = { dataset: { wp: 'i1' }, value, closest: () => ({ querySelector: selector => parts[selector] }) };
        f.app('setWishlistPercent')(input);
        assert.equal(f.item.pct, expected);
        assert.equal(String(input.value), String(expected));
        const base = expected ? `<i class=run-base data-from="0" data-pct="${expected}"` : '';
        const track = parts['.run-track'].outerHTML;
        assert.match(track, /^<div class=run-track data-id="i1">/);
        assert.equal(track.includes(base), true);
        assert.equal(/class=run-base/.test(track), expected > 0, 'no progress from 0% draws no base');
        assert.equal(track.includes('<i class="run-segment run-c4" data-from="70" data-pct="20">'), expected < 90, 'the run shows while it adds coverage');
        assert.equal(track.includes('data-act=wrunpick'), expected < 90, 'a run the bar leaves out has no button on it');
        assert.deepEqual(f.calls, ['save']);
    });

for (const kind of ['classic', 'platform'])
    test(`transfer opens the editor for an unplaced ${kind} level without changing wishlist progress`, () => {
        const f = fixture();
        const { profile, ui } = f.context;
        f.item.status = 'done';
        const before = { ...f.item };
        ui.q = 'no match';
        ui.tagFilter = ['Unrelated'];
        ui.levelSelection = { profile, kind, ids: new Set() };
        let focused = false, scrolled = false, closed = false;
        f.nodes.set('#md dialog', { close: () => { closed = true; } });
        f.nodes.set('.lv.sel', { scrollIntoView: () => { scrolled = true; } });
        f.nodes.set('.rcol .box > h2', { focus: () => { focused = true; } });
        f.app('ACTIONS.wto')({ dataset: { v: kind } }, 'i1');
        assert.deepEqual(f.item, { ...before, kind });
        assert.equal(f.wishlist.items[0], f.item);
        const level = profile.levels[0];
        assert.ok(level.id);
        assert.equal(level.name, before.name);
        assert.equal(level.kind, kind);
        assert.equal(level.levelId, '42');
        assert.equal(level.creator, 'Maker');
        assert.equal(level.diff, 'Hard');
        assert.equal(level.rating, 'epic');
        assert.deepEqual(JSON.parse(JSON.stringify(level.ar)), { s: 'r', p: 9 });
        assert.deepEqual(JSON.parse(JSON.stringify(level.deaths)), {});
        assert.deepEqual(Array.from(level.tags), []);
        assert.equal(level.notes, '');
        for (const field of ['attN', 'attC', 'tN', 'tP', 'tPC', 'enj', 'lik', 'link'])
            assert.equal(level[field], undefined);
        assert.equal(level.date, f.app('todayLocal()'));
        assert.equal(profile.order[kind].length, 0);
        assert.deepEqual(f.calls.slice(-2), ['save', ['render', null]]);
        assert.equal(ui.tab, kind);
        assert.equal(ui.sel, level.id);
        assert.equal(ui.edit, 1);
        assert.equal(ui.q, '');
        assert.deepEqual(Array.from(ui.tagFilter), []);
        assert.equal(f.app('currentLevelSelection()'), null);
        assert.match(f.app('list()'), new RegExp(`<h2 class=grp>Unplaced</h2><div class="obj lv sel" data-id="${level.id}"`));
        assert.match(f.app('panel()'), new RegExp(`<form id=fm data-id="${level.id}"`));
        assert.equal(f.nodes.get('#md').innerHTML, '');
        assert.equal(closed, true);
        assert.equal(scrolled, true);
        assert.equal(focused, true);
    });

for (const [kind, name, levelId] of [['classic', 'Renamed', 42], ['platform', 'a $& <LEVEL>', undefined]])
    test(`transfer opens the existing ${kind} level and preserves its personal stats`, () => {
        const f = fixture();
        const { profile, ui } = f.context;
        f.item.status = 'done';
        const existing = { id: 'existing', kind, name, levelId, notes: 'Keep', attN: 87, tN: 120, enj: 9, deaths: { 75: 2 }, tags: ['Personal'] };
        const before = structuredClone(existing);
        const toast = { textContent: '', classList: { add() {}, remove() {} } };
        f.nodes.set('#toast', toast);
        profile.levels.push(existing);
        f.app('transferWishlistItem')('i1', kind);
        assert.deepEqual(profile.levels, [before]);
        assert.equal(profile.levels[0], existing);
        assert.equal(ui.tab, kind);
        assert.equal(ui.sel, existing.id);
        assert.equal(ui.edit, 1);
        assert.match(f.app('panel()'), /<form id=fm data-id="existing"/);
        assert.match(toast.textContent, /A \$& <level> is already in your (Classic|Platformer) list\./);
        assert.equal(f.item.kind, kind);
        assert.equal(f.item.status, 'done');
        assert.equal(f.item.pct, 63);
    });

for (const [id, kind] of [['missing', 'classic'], ['i1', 'invalid']])
    test(`transfer ignores ${id}/${kind} without closing the offer or navigating`, () => {
        const f = fixture(), { ui, profile } = f.context;
        f.item.status = 'done';
        const before = { ...f.item };
        const host = f.nodes.get('#md');
        host.innerHTML = 'transfer offer';
        f.app('transferWishlistItem')(id, kind);
        assert.deepEqual(profile.levels, []);
        assert.deepEqual(f.item, before);
        assert.equal(ui.tab, 'wish');
        assert.equal(ui.sel, undefined);
        assert.equal(ui.edit, undefined);
        assert.equal(host.innerHTML, 'transfer offer');
        assert.deepEqual(f.calls, []);
    });

for (const fromDialog of [false, true])
    test(`Edit ${fromDialog ? 'from a dialog reveals the level' : 'from the detail panel preserves its filters'}`, () => {
        const f = fixture(), { profile, ui } = f.context;
        profile.levels.push({ id: 'level', kind: 'classic', name: 'Target', tags: ['Personal'] });
        ui.tab = 'classic';
        ui.q = 'target';
        ui.tagFilter = ['Personal'];
        const selection = { profile, kind: 'classic', ids: new Set(['level']) };
        ui.levelSelection = selection;
        let scrolled = false;
        f.nodes.set('.lv.sel', { scrollIntoView: () => { scrolled = true; } });
        if (fromDialog) f.nodes.set('#md .modal', {});
        f.app('ACTIONS.edit')(null, 'level');
        assert.equal(ui.sel, 'level');
        assert.equal(ui.edit, 1);
        assert.equal(ui.q, fromDialog ? '' : 'target');
        assert.deepEqual(Array.from(ui.tagFilter), fromDialog ? [] : ['Personal']);
        assert.equal(f.app('currentLevelSelection()'), fromDialog ? null : selection);
        assert.equal(scrolled, fromDialog);
    });

test('transferDialog offers the detected kind or both unknown choices and escapes names', () => {
    const f = fixture();
    for (const kind of [undefined, 'classic', 'platform']) {
        f.item.kind = kind;
        const html = f.app('transferDialog')(f.item, true);
        assert.equal((html.match(/data-act=wto/g) || []).length, kind ? 1 : 2);
        assert.match(html, /Level completed!/);
        assert.match(html, /Congratulations on completing A \$&amp; &lt;level&gt;!/);
        assert.doesNotMatch(html, /<level>/);
        assert.match(html, /data-act=close>Not now/);
        if (kind) assert.match(html, new RegExp(`data-v=${kind}[^>]*autofocus`));
    }
    assert.match(f.app('transferDialog')(f.item, false), /<h2>Add to a list<\/h2>/);
});

async function deleteWishlist(f, approved) {
    let prompt;
    f.context.showDialog = ({ title }) => { prompt = title; return Promise.resolve(approved); };
    f.app('ACTIONS.wdelL()');
    assert.equal(prompt, 'Delete?');
    await Promise.resolve();
}

for (const hasRemaining of [true, false])
    test(`deleting an open wishlist renders and focuses the ${hasRemaining ? 'overview with the remaining wishlist' : 'empty overview'}`, async () => {
        const f = fixture(), { profile, ui, localStorage } = f.context;
        const remaining = hasRemaining ? [{ id: 'w2', name: 'Later', items: [] }] : [];
        profile.wishlists.push(...remaining);
        f.load(['js/components/shell.js', 'js/components/level-form-guard.js', 'js/render.js']);
        f.context.home = () => '';
        let html = '', focus;
        f.context.render = () => {
            html = f.app('shellPageTitle() + currentScreen()');
            if (html.includes('<h2 id=screen-title ')) f.nodes.set('#screen-title', {
                focus(options) { focus = { ...options }; }
            });
        };

        await deleteWishlist(f, true);

        assert.equal(ui.tab, 'wish');
        assert.equal(ui.wl, null);
        assert.deepEqual(Array.from(profile.wishlists), remaining);
        assert.deepEqual(JSON.parse(localStorage.gdp).profs.local.data.wishlists, remaining);
        assert.match(html, /<h2 id=screen-title tabindex=-1>.*Wishlists<\/h2>/);
        assert.doesNotMatch(html, /data-act=wdelL|data-id="w1"/);
        if (hasRemaining)
            assert.match(html, /data-act=wopen data-id="w2".*<span class=nm>Later<\/span>/);
        else
            assert.match(html, /<div class=empty>.*<h3>No wishlists yet<\/h3>.*data-act=wnew/s);
        assert.deepEqual(focus, { preventScroll: true });
    });

test('captureView can restore focus to the Wishlists overview heading after a redraw', () => {
    const f = fixture();
    f.load(['js/components/shell.js', 'js/components/level-form-guard.js', 'js/render.js']);
    f.context.ui.wl = null;
    const attrs = f.app('shellPageTitle()').match(/<h2([^>]*)>/)[1];
    const heading = { id: attrs.match(/ id=(\S+)/)?.[1] ?? '', hasAttribute: name => attrs.includes(' ' + name + '=') };
    f.nodes.set('#app', { contains: element => element === heading });
    f.context.document.activeElement = heading;

    assert.equal(f.app('captureView().focused'), '#screen-title');
});

test('cancelling wishlist deletion keeps the open wishlist without saving or redrawing', async () => {
    const f = fixture(), { profile, ui, localStorage } = f.context;

    await deleteWishlist(f, false);

    assert.deepEqual(profile.wishlists, [f.wishlist]);
    assert.equal(ui.wl, f.wishlist.id);
    assert.equal(ui.tab, 'wish');
    assert.equal(localStorage.gdp, undefined);
    assert.deepEqual(f.calls, []);
});

test('reorderWishlist saves DOM order without changing item data, while canceled drags only redraw', () => {
    for (const type of ['drop', 'dragend', 'touchcancel', 'pointercancel']) {
        const f = fixture(), other = { id: 'i2', name: 'Other', status: 'done', pct: 20 };
        f.wishlist.items.push(other);
        f.nodes.set('.wl', { children: [{ dataset: { id: 'i2' } }, { dataset: { id: 'i1' } }] });
        f.app('reorderWishlist')({ originalEvent: { type } });
        assert.deepEqual(Array.from(f.wishlist.items), type == 'drop' ? [other, f.item] : [f.item, other]);
        assert.equal(f.item.pct, 63);
        assert.equal(other.status, 'done');
        assert.equal(f.calls.includes('save'), type == 'drop');
        assert.equal(f.calls.filter(x => Array.isArray(x) && x[0] == 'render').length, 1);
    }
});

test('initWishlistSort keeps controls clickable and requires the grip for touch and pen', () => {
    const created = [], f = fixture({ Sortable: function (element, options) { created.push({ element, options }); } });
    f.nodes.set('.wl', {});
    f.app('initWishlistSort()');
    const { options } = created[0];
    assert.equal(options.animation, 180);
    f.context.matchMedia = () => ({ matches: true });
    f.app('initWishlistSort()');
    assert.equal(created.pop().options.animation, 0);
    assert.equal(options.preventOnFilter, false);
    assert.equal(options.fallbackTolerance, 5);
    assert.equal(options.onUpdate, f.app('reorderWishlist'));
    assert.equal('onEnd' in options, false);
    for (const pointerType of ['mouse', 'touch', 'pen'])
        for (const location of ['body', 'grip', 'button', 'input']) {
            const target = { closest: selector => selector == '.grip' ? location == 'grip' : ['button', 'input'].includes(location) };
            assert.equal(Boolean(options.filter({ type: 'pointerdown', pointerType, target })), pointerType == 'mouse' ? ['button', 'input'].includes(location) : location != 'grip');
        }
    f.nodes.delete('.wl');
    f.app('initWishlistSort()');
    assert.equal(created.length, 1);
});

test('saveWishlistItem stores valid kinds and moves an edited item to its chosen position', () => {
    const f = fixture();
    f.wishlist.items.push({ id: 'i2', name: 'Second' }, { id: 'i3', name: 'Third' });
    const form = { dataset: { id: 'i1' }, fields: { name: 'Edited', lid: '42', creator: 'Maker', kind: 'platform', wpos: '3' } };
    f.app('saveWishlistItem')(form);
    assert.deepEqual(Array.from(f.wishlist.items, i => i.id), ['i2', 'i3', 'i1']);
    assert.equal(f.item.kind, 'platform');
    assert.equal(f.item.pct, 63);
    form.fields.kind = 'invalid';
    f.app('saveWishlistItem')(form);
    assert.equal('kind' in f.item, false);
});

test('wishlist form includes list data and an accessible position only for existing items', () => {
    const f = fixture();
    const html = f.app('wform')(f.item);
    assert.match(html, /name=kind value=""/);
    assert.match(html, /name=kindT value=""/);
    assert.doesNotMatch(html, /undefined/);
    assert.match(html, /name=wpos[^>]*min=1[^>]*max=1[^>]*value="1"/);
    assert.doesNotMatch(f.app('wform()'), /name=wpos/);
});

test('wishView renders fixed card structure and state specific accessible controls', () => {
    const f = fixture();
    f.item.kind = 'platform';
    for (const status of ['todo', 'prog', 'done']) {
        f.item.status = status;
        const html = f.app('wishView()');
        assert.match(html, new RegExp(`class="obj wi s-${status}"`));
        assert.equal((html.match(/data-act=wstatus/g) || []).length, 3);
        assert.match(html, new RegExp(`data-v=${status} aria-pressed=true`));
        assert.match(html, /role=group aria-label="Status · A \$&amp; &lt;level&gt;"/);
        assert.ok(html.includes('<span class=grip aria-hidden=true title="Drag or press Alt+↑ / Alt+↓ to reorder"></span>'));
        assert.match(html, /<i class=th aria-hidden=true><\/i>/);
        assert.doesNotMatch(f.app('wishlistCard')({ ...f.item, levelId: null }), /<i class=th\b/);
        assert.match(html, /class=wprog/);
        assert.equal(html.includes('data-wp='), status == 'prog');
        assert.equal(html.includes('data-act=wto'), status == 'done');
        assert.doesNotMatch(html, /data-wi=|<select/);
        if (status == 'todo') assert.match(html, /Set it to In progress/);
        if (status == 'done') assert.match(html, /data-v=platform>Add to Platformer/);
        if (status == 'done') assert.match(html, /class=wprog><div class="pb" aria-hidden=true><i data-pct="100"/, 'a completed card shows a full bar whatever percentage was recorded');
    }
    f.context.profile.levels.push({ kind: 'platform', levelId: '42', name: 'Level' });
    assert.match(f.app('wishView()'), /class=wadded/);
    assert.doesNotMatch(f.app('wishView()'), /data-act=wto/);
    f.context.profile.levels = [];
    delete f.item.kind;
    assert.match(f.app('wishView()'), /data-act=wask/);
});

test('header shows three counts, completion and motion only for the celebrated card', () => {
    const f = fixture();
    f.item.status = 'todo';
    f.wishlist.items.push({ id: 'i2', name: 'Active', status: 'prog' }, { id: 'i3', name: 'Done', status: 'done' });
    let html = f.app('wishView()');
    assert.match(html, /1 \/ 3 completed/);
    for (const text of ['Not started: 1', 'In progress: 1', 'Completed: 1']) assert.ok(html.includes(text));
    assert.doesNotMatch(html, /class=wstamp|class="wh done"/);
    f.wishlist.items.forEach(i => i.status = 'done');
    f.context.ui.wishFx = { id: 'i1', from: 63, ratio: 33 };
    html = f.app('wishView()');
    assert.match(html, /class="wh done"/);
    assert.match(html, /Wishlist completed!/);
    assert.equal((html.match(/class=wstamp/g) || []).length, 1);
    assert.match(html, /data-from="63"/);
    assert.match(html, /<div class="pb wfill" aria-hidden=true><i data-pct="100" data-from="33">/, 'the header bar grows from its previous ratio');
    f.context.ui.wishFx = null;
    assert.doesNotMatch(f.app('wishView()'), /class=wstamp|celebrate/);
    f.wishlist.items = [];
    assert.doesNotMatch(f.app('wishView()'), /class="wh done"/);
});

test('wishlist notifications return after the saved level is removed', () => {
    const f = fixture();
    f.item.status = 'done';
    f.item.added = true;
    assert.equal(f.app('notifications().length'), 1);
    f.context.profile.levels.push({ id: 'n1', kind: 'classic', levelId: 42, name: f.item.name });
    assert.equal(f.app('notifications().length'), 0);
    f.context.profile.levels = [];
    assert.equal(f.app('notifications().length'), 1);
});


test('askTransfer waits for sheet kind detection and keeps unknown levels as a choice', async () => {
    for (const found of [true, false]) {
        const f = fixture();
        f.item.status = 'done';
        const dialog = { querySelector: () => null, addEventListener() {}, showModal() {} };
        let html = '', fetches = 0;
        const host = {
            get innerHTML() { return html; },
            set innerHTML(value) { html = value; if (value) f.nodes.set('#md dialog', dialog); }
        };
        f.nodes.set('#md', host);
        f.context.fetch = async () => {
            fetches++;
            return { ok: true, json: async () => found ? [[42, 'Level', '', 3, 1, 2]] : [] };
        };
        const promise = f.app('askTransfer')(f.item, true);
        assert.equal(html, '');
        await promise;
        assert.equal(fetches, 1);
        assert.equal(f.item.kind, found ? 'platform' : undefined);
        assert.equal(f.calls.some(x => Array.isArray(x) && x[0] == 'render'), found, 'the card redraws only when the sheet filled its data');
        assert.equal((html.match(/data-act=wto/g) || []).length, found ? 1 : 2);
        assert.equal(f.item.status, 'done');
        assert.equal(f.item.pct, 63);
    }
});

for (const knownKind of [true, false])
    test('completed wishlist item transfers once from the ' + (knownKind ? 'detected list button' : 'list chooser'), async () => {
        const f = fixture({ fetch: async () => ({ ok: true, json: async () => [] }) });
        f.item.status = 'done';
        if (knownKind)
            f.item.kind = 'platform';
        const before = { ...f.item };
        const transferred = () => f.app('wishlistTransferred')(f.item);
        assert.equal(transferred(), false);
        if (knownKind) {
            assert.match(f.app('wishView()'), /data-act=wto data-id="i1" data-v=platform/);
        } else {
            const dialog = { querySelector: () => null, addEventListener() {}, showModal() {}, close() {} };
            const host = f.nodes.get('#md');
            f.nodes.set('#md', {
                get innerHTML() { return host.innerHTML; },
                set innerHTML(value) {
                    host.innerHTML = value;
                    f.nodes.set('#md dialog', value ? dialog : null);
                }
            });
            assert.match(f.app('wishView()'), /data-act=wask data-id="i1"/);
            await f.app('ACTIONS.wask')(null, 'i1');
            assert.match(host.innerHTML, /data-act=wto data-id="i1" data-v=classic/);
            assert.match(host.innerHTML, /data-act=wto data-id="i1" data-v=platform/);
        }
        const transfer = () => f.app('ACTIONS.wto')({ dataset: { v: 'platform' } }, 'i1');
        transfer();
        transfer();
        assert.equal(f.context.profile.levels.length, 1);
        assert.equal(f.context.profile.levels[0].kind, 'platform');
        assert.deepEqual(f.wishlist.items, [{ ...before, kind: 'platform' }]);
        assert.equal(transferred(), true);
        assert.match(f.app('wishView()'), /class=wadded/);
        f.context.profile.levels.pop();
        assert.equal(transferred(), false);
        assert.match(f.app('wishView()'), /data-act=wto data-id="i1" data-v=platform/);
    });

test('a delayed completion offer rechecks screen and item after loading the sheet', async () => {
    for (const reason of ['screen', 'removed', 'modal', 'transferred']) {
        const f = fixture();
        let resolveFetch;
        f.context.fetch = () => new Promise(resolve => resolveFetch = resolve);
        f.app('setWishlistStatus')('i1', 'done');
        const timer = f.timers.find(x => x.delay == 1200);
        timer.fn();
        if (reason == 'screen') f.context.ui.tab = 'home';
        if (reason == 'removed') f.wishlist.items = [];
        if (reason == 'modal') f.nodes.set('#md dialog', {});
        if (reason == 'transferred') f.context.profile.levels.push({ kind: 'classic', levelId: '42', name: f.item.name });
        resolveFetch({ ok: true, json: async () => [[42, 'Level', '', 3, 0, 2]] });
        await f.app('sheetLoad');
        await Promise.resolve();
        assert.equal(f.nodes.get('#md').innerHTML, '');
    }
});

test('showToast replaces feedback and restarts its lifetime without inserting user HTML', () => {
    const f = fixture(), classes = new Set();
    const toast = { textContent: '', classList: { add: s => classes.add(s), remove: s => classes.delete(s) } };
    f.nodes.set('#toast', toast);
    f.app('showToast')('First');
    f.app('showToast')('<img src=x> $&');
    assert.equal(toast.textContent, '<img src=x> $&');
    assert.equal(classes.has('show'), true);
    assert.deepEqual(f.calls.at(-1), ['clear', 1]);
    assert.equal(f.timers.at(-1).delay, 4000);
    f.timers.at(-1).fn();
    assert.equal(classes.has('show'), false);
});

test('only the last completed item announces the whole wishlist completion', () => {
    const f = fixture(), toast = { textContent: '', classList: { add() {}, remove() {} } };
    f.nodes.set('#toast', toast);
    f.wishlist.items.push({ id: 'i2', name: 'Second', status: 'todo' });
    f.app('setWishlistStatus')('i1', 'done');
    assert.equal(toast.textContent, '');
    f.app('setWishlistStatus')('i2', 'done');
    assert.equal(toast.textContent, 'Wishlist completed!');
});

test('home progress bars remain static even while the open wishlist is celebrating', () => {
    const f = fixture();
    f.context.ui.wishFx = { id: 'i1', from: 63, ratio: 0 };
    const html = f.app('progressBar')(f.wishlist);
    assert.match(html, /data-pct="0"/);
    assert.doesNotMatch(html, /wfill|data-from/);
});

test('saving a new item keeps detected kind and starts without manual progress', () => {
    const f = fixture();
    f.app('saveWishlistItem')({ dataset: {}, fields: { name: ' New ', kind: 'classic', lid: '99' } });
    const item = f.wishlist.items[1];
    assert.equal(item.name, 'New');
    assert.equal(item.kind, 'classic');
    assert.equal(item.status, 'todo');
    assert.equal('pct' in item, false);
    assert.equal('added' in item, false);
});

for (const lang of ['es', 'en'])
    test(`transfer feedback preserves dollar patterns and escapes names in ${lang}`, () => {
        const f = fixture();
        f.context.ui.lang = lang;
        f.item.name = '<name> $& $\' $$ {list}';
        const toast = { textContent: '', classList: { add() {}, remove() {} } };
        f.nodes.set('#toast', toast);
        f.app('transferWishlistItem')('i1', 'platform');
        assert.ok(toast.textContent.startsWith(f.item.name));
        assert.match(f.app('transferDialog')(f.item, true), /&lt;name&gt; \$&amp;/);
    });


for (const kind of ['classic', 'platform'])
    test(`transfer matches cached ${kind} ranking and publisher without modifying the wishlist item`, () => {
        const f = fixture();
        f.load(['js/api.js']);
        f.item.creator = null;
        f.context.seed = [{ k: kind == 'classic' ? 'd' : 'p', i: 42, n: 'Known', p: 12, u: 'Publisher' }];
        f.app('aredlCache = seed');
        f.app('transferWishlistItem')('i1', kind);
        const level = f.context.profile.levels[0];
        assert.equal(level.creator, 'Publisher');
        assert.deepEqual(JSON.parse(JSON.stringify(level.ar)), { s: 'r', p: 12 });
        assert.equal(f.item.creator, null);
        assert.equal(f.item.pct, 63);
        assert.equal(f.context.profile.order[kind].length, 0);
    });

test('an unmatched transfer starts as unplaced with no AREDL position', () => {
    const f = fixture();
    f.load(['js/api.js']);
    f.app('transferWishlistItem')('i1', 'classic');
    assert.deepEqual(JSON.parse(JSON.stringify(f.context.profile.levels[0].ar)), { s: 'n' });
});

for (const kind of ['classic', 'platform'])
    test(`an unlisted rated Extreme Demon transferred to ${kind} awaits placement`, () => {
        const f = fixture();
        f.load(['js/api.js']);
        f.app(`aredlCache = [{ k: '${kind == 'classic' ? 'd' : 'p'}', i: 1, n: 'Other', p: 1 }]`);
        f.item.diff = 'Extreme Demon';
        f.item.rating = 'rated';
        f.app('transferWishlistItem')('i1', kind);
        assert.deepEqual({ ...f.context.profile.levels[0].ar }, { s: 'p', p: null });
    });

test('controlSelector restores the specific status button and percentage input', () => {
    const f = fixture();
    f.load(['js/components/level-form-guard.js', 'js/render.js']);
    f.nodes.set('#app', { contains: () => true });
    for (const [tag, attrs, expected] of [
        ['BUTTON', { 'data-act': 'wstatus', 'data-id': 'i1', 'data-v': 'prog' }, 'button[data-act="wstatus"][data-id="i1"][data-v="prog"]'],
        ['INPUT', { 'data-wp': 'i1' }, 'input[data-wp="i1"]']
    ]) {
        const element = { tagName: tag, hasAttribute: name => name in attrs, getAttribute: name => attrs[name] };
        assert.equal(f.app('controlSelector')(element), expected);
    }
});

for (const kind of ['classic', 'platform'])
    test(`wishlist transfer applies GDL only for ${kind}`, () => {
        const f = fixture({ localStorage: { ggdl: '[[42,387]]' } });
        f.app('transferWishlistItem')('i1', kind);
        assert.equal(f.context.profile.levels[0].gdl, kind == 'classic' ? 387 : null);
    });

const runInputs = (from, to) => {
    const field = value => ({ value, message: '', reported: 0, setCustomValidity(message) { this.message = message; }, reportValidity() { this.reported++; return false; } });
    const inputs = { '[data-run=from]': field(from), '[data-run=to]': field(to) };
    return { inputs, button: { dataset: { id: 'i1' }, closest: () => ({ querySelector: selector => inputs[selector] }) } };
};

test('an in-progress card draws the progress from 0% and the runs that extend it, with one line for runs however many there are', () => {
    const f = fixture();
    f.item.pct = 43;
    f.item.runs = [{ from: 64, to: 100, count: 1 }, { from: 29, to: 80, count: 3 }, { from: 30, to: 40, count: 1 }, { from: 0, to: 20, count: 2 }];
    const html = f.app('wishlistCard')(f.item);
    assert.deepEqual([...html.matchAll(/<i class=(run-base|"run-segment run-c\d") data-from="(\d+)" data-pct="(\d+)"><\/i>/g)].map(match => match.slice(1)),
        [['run-base', '0', '43'], ['"run-segment run-c3"', '43', '37'], ['"run-segment run-c4"', '80', '20']], 'each run is drawn in its own colour');
    assert.match(html, /<div class="pb run-bar" role=img aria-label="From 0% 0–43%, 43–80% \(29% → 80%\), 80–100% \(64% → 100%\)">/);
    assert.deepEqual([...html.matchAll(/<button type=button class=run-hit data-act=wrunpick data-id="i1" data-v="([\d-]+)" aria-pressed=false data-from="(\d+)" data-pct="(\d+)" aria-label="([^"]+)">/g)].map(match => match.slice(1)),
        [['29-80', '43', '37', 'Show 29% → 80% on the bar, ×3'], ['64-100', '80', '20', 'Show 64% → 100% on the bar, ×1']], 'each run the bar shows has a button over its part');
    assert.match(html, /<div class=run-hits role=group aria-label="Runs on the bar">/);
    assert.match(html, /<span class=run-pick aria-hidden=true><\/span>/, 'nothing is highlighted yet');
    assert.match(html, /<div class=wruns><button type=button class=xs-txt data-act=wruns data-id="i1" aria-haspopup=dialog>Runs · 4<\/button><span class=run-readout data-id="i1"><span class=run-readout-text>Pick a run on the bar to see its whole range<\/span><\/span><\/div>/);
    assert.doesNotMatch(html, /run-list|run-add|data-act=wrun(add|less|del)/, 'the history and its editing live in the dialog');
});

test('the runs dialog lists every range, marks those the bar shows, and records or takes them back', () => {
    const f = fixture();
    f.item.pct = 43;
    f.item.runs = [{ from: 64, to: 100, count: 1 }, { from: 29, to: 80, count: 3 }, { from: 30, to: 40, count: 1 }, { from: 0, to: 20, count: 2 }];
    const html = f.app('runsDialog')(f.item);
    assert.match(html, /^<div class="box runs-box"><h2>Runs · A \$&amp; &lt;level&gt;<\/h2><div class=runs-panel><div class=run-track data-id="i1">/);
    const history = html.match(/<ol class=run-list>(.*?)<\/ol>/)[1];
    assert.deepEqual([...history.matchAll(/<li( class=run-shown)?><i class="run-swatch (run-c\d)" aria-hidden=true><\/i><button type=button class=run-range data-act=wrunpick data-id="i1" data-v="[\d-]+" aria-pressed=false>([^<]+)<\/button><span class=run-stepper>.*?value="(\d+)"/g)].map(([, shown, color, range, count]) => [range, color, +count, !!shown]),
        [['0% → 20%', 'run-c5', 2, false], ['29% → 80%', 'run-c3', 3, true], ['30% → 40%', 'run-c2', 1, false], ['64% → 100%', 'run-c4', 1, true]], 'each range shows the colour it has on the bar');
    assert.equal((history.match(/In the bar/g) || []).length, 2);
    assert.match(html, /<p class=run-legend>.*From 0%.*Runs that extend the progress.*Not covered/);
    assert.match(html, /<input type=number min=0 max=99 step=1 inputmode=numeric data-run=from data-id="i1">.*<input type=number min=1 max=100 step=1 inputmode=numeric data-run=to data-id="i1">.*data-act=wrunadd data-id="i1">/);
    assert.match(history, /<span class=run-stepper><button type=button class=xs-txt data-act=wrunless data-id="i1" data-v="29-80" aria-label="Remove one 29% → 80%">−<\/button><input type=number min=1 max=1000000 step=1 inputmode=numeric data-run-count data-id="i1" data-v="29-80" value="3" aria-label="Times you reached 29% → 80%"><button type=button class=xs-txt data-act=wrunmore data-id="i1" data-v="29-80" aria-label="Add one 29% → 80%">\+<\/button><\/span>/);
    assert.deepEqual([...history.matchAll(/data-act=wrunless data-id="i1" data-v="([\d-]+)" aria-label="[^"]+"( disabled)?>/g)].map(([, key, disabled]) => [key, !!disabled]),
        [['0-20', false], ['29-80', false], ['30-40', true], ['64-100', true]], 'a range reached once cannot lose one, only be deleted');
    assert.equal((html.match(/data-act=wrunmore/g) || []).length, 4);
    assert.equal((html.match(/data-act=wrundel/g) || []).length, 4);
    assert.match(html, /<button type=button data-act=close autofocus>Close<\/button>/, 'focus on a run would preview it');
});

test('visitors see the bar, the runs line and the dialog without editing, and other statuses keep runs without showing them', () => {
    const f = fixture();
    f.item.runs = [{ from: 70, to: 90, count: 1 }];
    f.app("viewing = { username: 'visitor' }");
    const html = f.app('wishlistCard')(f.item);
    assert.match(html, /data-from="70" data-pct="20"/);
    assert.match(html, /data-act=wruns data-id="i1" aria-haspopup=dialog>Runs · 1</);
    assert.doesNotMatch(f.app('runsDialog')(f.item), /data-run|data-act=wrun(add|less|del|more)/);
    assert.match(f.app('runsDialog')(f.item), /<span class=run-count>×1<\/span>/);
    delete f.item.runs;
    assert.doesNotMatch(f.app('wishlistCard')(f.item), /class=wruns/, 'nothing to show to a visitor');
    f.app('viewing = null');
    assert.match(f.app('wishlistCard')(f.item), /Runs · 0<\/button><span class=run-readout data-id="i1"><\/span>/, 'no hint while there is nothing to pick');
    assert.match(f.app('runsDialog')(f.item), /<p class=by>No runs yet\./);
    f.item.runs = [{ from: 70, to: 90, count: 1 }];
    for (const status of ['todo', 'done']) {
        f.item.status = status;
        assert.doesNotMatch(f.app('wishlistCard')(f.item), /class=wruns|run-bar/);
        assert.equal(f.item.runs.length, 1);
    }
});

test('a typed run is recorded, saved and announced; the same range again counts once more', () => {
    const f = fixture();
    for (const count of [1, 2]) {
        const { button } = runInputs('29', '80');
        f.app('addWishlistRun')(button);
        assert.deepEqual(JSON.parse(JSON.stringify(f.item.runs)), [{ from: 29, to: 80, count }]);
    }
    assert.equal(f.item.pct, 63);
    assert.deepEqual(f.calls.filter(call => call == 'save').length, 2);
    assert.equal(f.calls.filter(call => call[0] == 'render').length, 2);
    const panel = { outerHTML: '' }, from = { focused: 0, focus() { this.focused++; } };
    f.nodes.set('#md .runs-panel', panel);
    f.nodes.set('#md [data-run=from]', from);
    f.app('addWishlistRun')(runInputs('29', '80').button);
    assert.match(panel.outerHTML, /^<div class=runs-panel>.*×3/, 'an open dialog is redrawn with the new count');
    assert.equal(from.focused, 1, 'and is back at its start field for the next run');
    const { button } = runInputs('0', '90');
    f.app('addWishlistRun')(button);
    assert.equal(f.item.pct, 90, 'a further run from 0% raises the progress from 0%');
    assert.equal(f.item.status, 'prog');
});

test('a run that is not two whole percentages going up is explained on the end field and changes nothing', () => {
    const f = fixture();
    for (const [from, to, message] of [['80', '29', 'The end must be higher than the start.'], ['50', '50', 'The end must be higher than the start.'], ['1.5', '30', 'Use whole percentages from 0 to 100.'],
        ['-1', '30', 'Use whole percentages from 0 to 100.'], ['0', '101', 'Use whole percentages from 0 to 100.'], ['', '30', 'Use whole percentages from 0 to 100.'], ['1e1', '30', 'Use whole percentages from 0 to 100.']]) {
        const { button, inputs } = runInputs(from, to);
        f.app('addWishlistRun')(button);
        assert.equal(inputs['[data-run=to]'].message, message, `${from}–${to}`);
        assert.equal(inputs['[data-run=to]'].reported, 1);
    }
    assert.equal(f.item.runs, undefined);
    assert.deepEqual(f.calls, []);
    f.item.runs = Array.from({ length: 200 }, (_, i) => ({ from: i % 50, to: 51 + Math.floor(i / 50), count: 1 }));
    const { button, inputs } = runInputs('0', '1');
    f.app('addWishlistRun')(button);
    assert.equal(inputs['[data-run=to]'].message, 'This level already has 200 different runs.');
    assert.equal(f.item.runs.length, 200);
    f.item.runs = [];
    const ok = runInputs('5', '9');
    ok.inputs['[data-run=to]'].message = 'An earlier message';
    f.app('addWishlistRun')(ok.button);
    assert.equal(ok.inputs['[data-run=to]'].message, '', 'a valid run clears an earlier message');
});

test('runs are only recorded on an editable in-progress item of the open wishlist', () => {
    for (const change of [f => { f.item.status = 'done'; }, f => f.app("viewing = { username: 'visitor' }"), f => { f.context.ui.wl = 'other'; }]) {
        const f = fixture();
        change(f);
        f.app('addWishlistRun')(runInputs('10', '20').button);
        assert.equal(f.item.runs, undefined);
        assert.deepEqual(f.calls, []);
    }
});

test('taking back a run removes one or the whole range and keeps everything else', () => {
    const f = fixture();
    f.item.runs = [{ from: 29, to: 80, count: 3 }, { from: 64, to: 100, count: 1 }];
    f.app('takeBackWishlistRun')({ dataset: { id: 'i1', v: '29-80' } }, false);
    assert.deepEqual(JSON.parse(JSON.stringify(f.item.runs)), [{ from: 29, to: 80, count: 2 }, { from: 64, to: 100, count: 1 }]);
    f.app('takeBackWishlistRun')({ dataset: { id: 'i1', v: '29-80' } }, true);
    assert.deepEqual(JSON.parse(JSON.stringify(f.item.runs)), [{ from: 64, to: 100, count: 1 }]);
    assert.equal(f.item.pct, 63);
    assert.equal(f.calls.filter(call => call == 'save').length, 2);
    f.app("viewing = { username: 'visitor' }");
    f.app('takeBackWishlistRun')({ dataset: { id: 'i1', v: '64-100' } }, true);
    assert.equal(f.item.runs.length, 1);
});

/** A document whose run bars, readouts and run buttons are recorded, for the in-place highlight. */
function runPickPage(f) {
    const marks = [{ outerHTML: '' }, { outerHTML: '' }], readouts = [{ innerHTML: '' }], buttons = ['29-80', '64-100'].map(v => ({ dataset: { v }, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } }));
    const nodes = { '.run-track[data-id="i1"] > .run-pick': marks, '.run-readout[data-id="i1"]': readouts, '[data-act=wrunpick][data-id="i1"]': buttons };
    f.context.document.querySelectorAll = selector => nodes[selector] || [];
    const pressed = () => buttons.filter(button => button.attributes['aria-pressed'] == 'true').map(button => button.dataset.v);
    return { marks, readouts, pressed };
}

const pickButton = v => ({ dataset: { id: 'i1', v } });

test('picking a run highlights its whole range on every bar of the item; picking it again or Escape lets it go, another run takes its place', () => {
    const f = fixture(), page = runPickPage(f);
    f.item.pct = 43;
    f.item.runs = [{ from: 29, to: 80, count: 3 }, { from: 64, to: 100, count: 1 }];
    f.app('pickWishlistRun')(pickButton('29-80'));
    for (const mark of page.marks)
        assert.equal(mark.outerHTML, '<span class=run-pick aria-hidden=true><span class="run-mark run-c3" data-from="29" data-pct="51"></span><b class=run-mark-from data-from="29">29%</b><b class=run-mark-to data-pct="80">80%</b></span>', 'the range starts where the run starts, over the progress from 0%');
    assert.equal(page.readouts[0].innerHTML, '<i class="run-swatch run-c3" aria-hidden=true></i><span class=run-readout-text><b>29% → 80%</b> · ×3</span><button type=button class=xs-txt data-act=wrunmore data-id="i1" data-v="29-80" aria-label="Add one 29% → 80%">+1</button>', 'the picked run can be counted again from the card');
    assert.deepEqual(page.pressed(), ['29-80']);
    const card = f.app('wishlistCard')(f.item);
    assert.match(card, /<span class=run-pick aria-hidden=true><span class="run-mark run-c3" data-from="29" data-pct="51">/, 'a redraw keeps the picked run, in its colour');
    assert.match(card, /data-v="29-80" aria-pressed=true/);
    assert.match(card, /<span class=run-readout data-id="i1"><i class="run-swatch run-c3" aria-hidden=true><\/i><span class=run-readout-text><b>29% → 80%<\/b> · ×3<\/span><button [^>]*data-act=wrunmore[^>]*>\+1<\/button><\/span>/);

    f.app('pickWishlistRun')(pickButton('64-100'));
    assert.match(page.marks[0].outerHTML, /class="run-mark run-c4" data-from="64" data-pct="36"/);
    assert.deepEqual(page.pressed(), ['64-100']);
    f.app('pickWishlistRun')(pickButton('64-100'));
    assert.equal(page.marks[0].outerHTML, '<span class=run-pick aria-hidden=true></span>');
    assert.equal(page.readouts[0].innerHTML, '<span class=run-readout-text>Pick a run on the bar to see its whole range</span>');
    assert.deepEqual(page.pressed(), []);

    f.app('pickWishlistRun')(pickButton('29-80'));
    assert.equal(f.app('dismissRunPick')(), true);
    assert.deepEqual(page.pressed(), []);
    assert.equal(f.app('dismissRunPick')(), false, 'with nothing picked, Escape goes on to its usual job');
});

test('hovering or focusing a run previews its range while the picked run stays pressed, and leaving it brings the picked run back', () => {
    const f = fixture(), page = runPickPage(f);
    f.item.runs = [{ from: 29, to: 80, count: 3 }, { from: 64, to: 100, count: 1 }];
    f.app('pickWishlistRun')(pickButton('29-80'));
    const target = { closest: () => pickButton('64-100') };
    for (const [type, from] of [['pointerover', 64], ['pointerout', 29], ['focusin', 64], ['focusout', 29]]) {
        f.app('previewWishlistRun')({ type, target });
        assert.match(page.marks[1].outerHTML, new RegExp(`class="run-mark run-c\\d" data-from="${from}"`), type);
        assert.equal(page.readouts[0].innerHTML.includes('wrunmore'), from == 29, `${type}: only the picked run can be counted from the card`);
        assert.deepEqual(page.pressed(), ['29-80'], `${type} does not change the picked run`);
    }
    assert.equal(page.readouts[0].innerHTML, '<i class="run-swatch run-c3" aria-hidden=true></i><span class=run-readout-text><b>29% → 80%</b> · ×3</span><button type=button class=xs-txt data-act=wrunmore data-id="i1" data-v="29-80" aria-label="Add one 29% → 80%">+1</button>');
    f.app('previewWishlistRun')({ type: 'pointerover', target: { closest: () => null } });
    assert.match(page.marks[1].outerHTML, /data-from="29"/, 'other elements are ignored');
});

test('a pick that no longer matches a run, or an item no longer in progress, highlights nothing', () => {
    const f = fixture(), page = runPickPage(f);
    f.item.runs = [{ from: 29, to: 80, count: 3 }];
    f.app('pickWishlistRun')(pickButton('29-80'));
    const other = { ...f.item, id: 'i2', runs: [{ from: 29, to: 80, count: 1 }] };
    assert.match(f.app('wishlistCard')(other), /<span class=run-pick aria-hidden=true><\/span>.*data-v="29-80" aria-pressed=false/, 'the same range on another card is not the picked run');
    f.item.runs = [];
    assert.match(f.app('wishlistCard')(f.item), /<span class=run-pick aria-hidden=true><\/span>/);
    f.item.status = 'done';
    page.marks[0].outerHTML = 'untouched';
    f.app('pickWishlistRun')(pickButton('29-80'));
    assert.equal(page.marks[0].outerHTML, 'untouched');
});

test('Escape on a run button lets the picked run go before it closes anything', () => {
    const f = fixture();
    runPickPage(f);
    f.item.runs = [{ from: 29, to: 80, count: 3 }];
    const escape = () => {
        const event = { key: 'Escape', prevented: 0, stopped: 0, target: { matches: selector => selector == '[data-act=wrunpick]', closest: () => null }, preventDefault() { this.prevented++; }, stopPropagation() { this.stopped++; } };
        return [f.app('escapeKeydown')(event), event.prevented, event.stopped];
    };
    f.app('pickWishlistRun')(pickButton('29-80'));
    assert.deepEqual(escape(), [true, 1, 1]);
    assert.deepEqual(escape(), [false, 0, 0]);
});

const focusable = () => ({ focused: 0, focus() { this.focused++; } });

test('counting a range once more keeps it one record and stays on the same button, in the dialog or on the card', () => {
    const f = fixture();
    f.item.runs = [{ from: 29, to: 80, count: 3 }, { from: 0, to: 70, count: 1 }];
    const onCard = focusable();
    f.nodes.set('.wi[data-id="i1"] [data-act=wrunmore][data-v="29-80"]', onCard);
    f.app('countWishlistRun')({ dataset: { id: 'i1', v: '29-80' } });
    assert.deepEqual(JSON.parse(JSON.stringify(f.item.runs)), [{ from: 29, to: 80, count: 4 }, { from: 0, to: 70, count: 1 }]);
    assert.equal(onCard.focused, 1, 'without the dialog the card keeps the focus');
    const panel = { outerHTML: '' }, inDialog = focusable();
    f.nodes.set('#md .runs-panel', panel);
    f.nodes.set('#md [data-act=wrunmore][data-v="0-70"]', inDialog);
    f.app('countWishlistRun')({ dataset: { id: 'i1', v: '0-70' } });
    assert.equal(f.item.runs[1].count, 2);
    assert.equal(f.item.pct, 70, 'counting a run from 0% again raises the progress like recording it');
    assert.match(panel.outerHTML, /data-v="0-70" value="2"/);
    assert.equal(inDialog.focused, 1);
    assert.equal(f.calls.filter(call => call == 'save').length, 2);
    for (const change of [f2 => { f2.item.runs = []; }, f2 => f2.app("viewing = { username: 'visitor' }"), f2 => { f2.item.status = 'done'; }]) {
        const other = fixture();
        other.item.runs = [{ from: 29, to: 80, count: 3 }];
        change(other);
        other.app('countWishlistRun')({ dataset: { id: 'i1', v: '29-80' } });
        assert.ok(!other.item.runs.length || other.item.runs[0].count == 3);
        assert.deepEqual(other.calls, []);
    }
});

const countInput = (value, v = '29-80') => ({ value, dataset: { id: 'i1', v }, message: '', reported: 0, setCustomValidity(message) { this.message = message; }, reportValidity() { this.reported++; return false; } });

test('a typed count replaces the range\'s count and stays on its field; anything else is explained and changes nothing', () => {
    const f = fixture();
    f.item.runs = [{ from: 29, to: 80, count: 3 }];
    const field = focusable();
    f.nodes.set('#md .runs-panel', { outerHTML: '' });
    f.nodes.set('#md [data-run-count][data-v="29-80"]', field);
    const typed = countInput(' 12 ');
    typed.message = 'An earlier message';
    f.app('setWishlistRunCount')(typed);
    assert.deepEqual(JSON.parse(JSON.stringify(f.item.runs)), [{ from: 29, to: 80, count: 12 }], 'the range stays as it was');
    assert.equal(typed.message, '');
    assert.equal(field.focused, 1);
    for (const value of ['0', '-1', '1.5', '', 'x', '1000001', '1e3']) {
        const input = countInput(value);
        f.app('setWishlistRunCount')(input);
        assert.equal(input.message, 'Use a whole number from 1 to 1000000.', value);
        assert.equal(input.reported, 1);
    }
    assert.equal(f.item.runs[0].count, 12);
    assert.equal(f.calls.filter(call => call == 'save').length, 1);
    f.app('setWishlistRunCount')(countInput('5', '1-2'));
    f.app("viewing = { username: 'visitor' }");
    f.app('setWishlistRunCount')(countInput('5'));
    assert.equal(f.item.runs[0].count, 12, 'an unknown range or a visitor changes nothing');
    f.app('viewing = null');
    const changed = countInput('9');
    changed.dataset.runCount = '';
    f.context.document.body.onchange({ target: changed });
    assert.equal(f.item.runs[0].count, 9, 'a changed count field is what sets the count');
});

test('one less stays on the range\'s count, while deleting a range goes back to the start field', () => {
    const f = fixture();
    f.item.runs = [{ from: 29, to: 80, count: 2 }];
    const count = focusable(), start = focusable();
    f.nodes.set('#md .runs-panel', { outerHTML: '' });
    f.nodes.set('#md [data-run-count][data-v="29-80"]', count);
    f.nodes.set('#md [data-run=from]', start);
    f.app('takeBackWishlistRun')({ dataset: { id: 'i1', v: '29-80' } }, false);
    assert.deepEqual([count.focused, start.focused], [1, 0]);
    f.app('takeBackWishlistRun')({ dataset: { id: 'i1', v: '29-80' } }, true);
    assert.deepEqual([count.focused, start.focused], [1, 1]);
});

test('visitors read the picked run without a way to count it', () => {
    const f = fixture();
    runPickPage(f);
    f.item.runs = [{ from: 29, to: 80, count: 3 }];
    f.app('pickWishlistRun')(pickButton('29-80'));
    f.app("viewing = { username: 'visitor' }");
    const card = f.app('wishlistCard')(f.item);
    assert.match(card, /<b>29% → 80%<\/b> · ×3<\/span><\/span>/);
    assert.doesNotMatch(card, /wrunmore/);
});

test('leaving a run button for the +1 on the card leaves the readout, and so the button being pressed, in place', () => {
    const f = fixture(), page = runPickPage(f);
    let writes = 0, html = '';
    Object.defineProperty(page.readouts[0], 'innerHTML', { get: () => html, set(value) { writes++; html = value; } });
    f.item.runs = [{ from: 29, to: 80, count: 3 }, { from: 64, to: 100, count: 1 }];
    f.app('pickWishlistRun')(pickButton('29-80'));
    assert.equal(writes, 1);
    const target = { closest: () => pickButton('29-80') };
    f.app('previewWishlistRun')({ type: 'focusout', target });
    f.app('previewWishlistRun')({ type: 'pointerout', target });
    assert.equal(writes, 1, 'the same run shown again is not redrawn');
    f.app('previewWishlistRun')({ type: 'pointerover', target: { closest: () => pickButton('64-100') } });
    assert.equal(writes, 2);
    assert.match(html, /64% → 100%/);
});
