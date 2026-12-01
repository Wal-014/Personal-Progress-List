import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const createApp = () => {
    const document = { body: {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
    const { app } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/help-tip.js',
        'js/components/empty-list.js', 'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js'], { localStorage: {}, document, window: { addEventListener() {} } });
    app(`store = { cur: 'p', profs: { p: { name: 'P', color: '#ffe94d', data: emptyProfile() } } }; profile = store.profs.p.data; ui.tab = 'classic'; ui.lang = 'en';
        profile.levels = [
            { id: 'a', kind: 'classic', name: 'Bravo', diff: 'Hard Demon', rating: 'epic', tags: ['Fluked'] },
            { id: 'b', kind: 'classic', name: 'alpha', diff: 'Extreme Demon', rating: 'rated' },
            { id: 'c', kind: 'classic', name: 'Charlie', diff: 'Hard Demon', rating: 'mythic', tags: ['Rebeated'] },
            { id: 'd', kind: 'classic', name: 'Delta', diff: null, rating: 'unrated' },
            { id: 'e', kind: 'classic', name: 'Echo', diff: 'Insane', rating: null },
            { id: 'u', kind: 'classic', name: 'Unplaced Zulu', diff: 'Extreme Demon', rating: 'featured' },
            { id: 'v', kind: 'classic', name: 'Unplaced Yankee', diff: 'Insane', rating: 'epic' },
            { id: 'p', kind: 'platform', name: 'Platform', diff: 'Easy Demon', rating: 'legendary' }
        ];
        profile.order = { classic: ['a', 'b', 'c', 'd', 'e'], platform: ['p'] };`);
    return app;
};

/** Ids and rank labels of the cards a list draws, in order. */
const cards = html => [...html.matchAll(/data-id="([^"]+)"[^>]*>(?:<i class=th[^>]*><\/i>)?(?:<span class=grip[^>]*><\/span>)?<span class=rk aria-label="([^"]+)"/g)].map(match => `${match[1]} ${match[2]}`);
const ids = value => JSON.parse(JSON.stringify(value)).map(level => level.id);

test('levels match any value chosen within a group and every chosen group together', () => {
    const app = createApp();
    const shown = filters => ids(app(`profile.levels.filter(level => level.kind == 'classic' && matchesListFilters(level, ${JSON.stringify(filters)}))`));
    assert.deepEqual(shown({}), ['a', 'b', 'c', 'd', 'e', 'u', 'v']);
    assert.deepEqual(shown({ diffs: ['Hard Demon'] }), ['a', 'c']);
    assert.deepEqual(shown({ diffs: ['Hard Demon', 'Insane'] }), ['a', 'c', 'e', 'v']);
    assert.deepEqual(shown({ rates: ['epic', 'mythic'] }), ['a', 'c', 'v']);
    assert.deepEqual(shown({ diffs: ['Insane'], rates: ['epic'] }), ['v']);
    assert.deepEqual(shown({ diffs: ['Hard Demon'], rates: ['epic', 'mythic'], tags: ['Rebeated'] }), ['c']);
    assert.deepEqual(shown({ q: 'unplaced', diffs: ['Extreme Demon'] }), ['u']);
    assert.deepEqual(shown({ diffs: ['unrated'] }), ['d']);
    assert.deepEqual(shown({ rates: ['unrated'] }), ['d']);
    assert.deepEqual(shown({ rates: ['unknown'] }), ['e']);
    assert.deepEqual(shown({ diffs: ['Easy'] }), []);
});

test('a level without a known difficulty is unknown, and an unrated one is unrated, in both groups', () => {
    const app = createApp();
    assert.equal(app("difficultyBucket({ diff: null, rating: null })"), 'unknown');
    assert.equal(app("difficultyBucket({ diff: null, rating: 'unrated' })"), 'unrated');
    assert.equal(app("rateBucket({ rating: undefined })"), 'unknown');
    assert.equal(app("rateBucket({ rating: 'something else' })"), 'unknown');
    assert.equal(app("rateBucket({ rating: 'unrated' })"), 'unrated');
    assert.equal(app("rateBucket({ rating: 'rated' })"), 'rated');
});

test('display orders sort a copy by name, hardest difficulty or highest rate, keeping ranking order for ties', () => {
    const app = createApp();
    const sorted = order => ids(app(`sortListLevels(profile.levels.filter(level => level.kind == 'classic'), '${order}')`));
    assert.deepEqual(sorted('rank'), ['a', 'b', 'c', 'd', 'e', 'u', 'v']);
    assert.deepEqual(sorted('name'), ['b', 'a', 'c', 'd', 'e', 'v', 'u']);
    assert.deepEqual(sorted('diff'), ['b', 'u', 'a', 'c', 'e', 'v', 'd']);
    assert.deepEqual(sorted('rate'), ['c', 'a', 'v', 'u', 'b', 'd', 'e']);
    assert.deepEqual(ids(app('profile.levels')), ['a', 'b', 'c', 'd', 'e', 'u', 'v', 'p'], 'the saved levels keep their order');
    assert.deepEqual(JSON.parse(JSON.stringify(app('LIST_SORTS'))), ['rank', 'name', 'diff', 'rate']);
});

test('a filtered or re-sorted list keeps each saved rank, keeps unplaced levels apart and cannot be reordered', () => {
    const app = createApp();
    assert.deepEqual(cards(app('list()')), ['a #1 / 5', 'b #2 / 5', 'c #3 / 5', 'd #4 / 5', 'e #5 / 5', 'u Unplaced', 'v Unplaced']);
    assert.match(app('list()'), /class=grip/);
    app("ui.listSort = 'name'");
    assert.deepEqual(cards(app('list()')), ['b #2 / 5', 'a #1 / 5', 'c #3 / 5', 'd #4 / 5', 'e #5 / 5', 'v Unplaced', 'u Unplaced']);
    assert.doesNotMatch(app('list()'), /class=grip/);
    assert.equal(app('canReorder()'), false);
    app("ui.listSort = 'rank'; ui.diffFilter = ['Extreme Demon', 'Insane']");
    assert.deepEqual(cards(app('list()')), ['b #2 / 5', 'e #5 / 5', 'u Unplaced', 'v Unplaced']);
    assert.match(app('list()'), /<\/div><h2 class=grp>Unplaced<\/h2>/);
    assert.equal(app('canReorder()'), false);
    app("ui.diffFilter = []; ui.rateFilter = ['featured']");
    assert.deepEqual(cards(app('list()')), ['u Unplaced']);
    app("ui.rateFilter = ['legendary']");
    assert.match(app('list()'), /<p class=by>No levels match the search and filters<\/p>$/);
    assert.deepEqual(JSON.parse(JSON.stringify(app('profile.order'))), { classic: ['a', 'b', 'c', 'd', 'e'], platform: ['p'] });
    app("clearListView()");
    assert.equal(app('canReorder()'), true);
});

test('the filter dropdown offers only the difficulties and rates of the open list, in game order, with the choices checked', () => {
    const app = createApp();
    app("ui.diffFilter = ['Easy']; ui.rateFilter = ['epic']");
    const html = app('lcol()');
    const values = name => [...html.matchAll(new RegExp(`name=${name} value="([^"]+)"`, 'g'))].map(match => match[1]);
    assert.deepEqual(values('difff'), ['Easy', 'Insane', 'Hard Demon', 'Extreme Demon', 'unrated']);
    assert.deepEqual(values('ratef'), ['rated', 'featured', 'epic', 'mythic', 'unrated', 'unknown']);
    assert.deepEqual(values('tagf'), ['Fluked', 'Rebeated']);
    assert.match(html, /name=difff value="Easy" checked>/);
    assert.match(html, /name=ratef value="epic" checked>/);
    assert.doesNotMatch(html, /value="legendary"/, 'the other list\'s rate stays out');
    assert.match(html, /<legend>Difficulty<\/legend>[\s\S]*<legend>Rate type<\/legend>[\s\S]*<legend>Tags<\/legend>/);
    assert.match(html, /value="unknown"><img class=unk src="assets\/faces\/unrated\.webp"/);
    assert.match(html, /<span class=filter-label>Unknown<\/span>/);
    assert.match(html, /class=filter-label>Filters · 2<\/span>/);
    assert.match(html, /data-act=ct aria-label="Clear filters and order" title="Clear filters and order">/);
});

test('the order picker is labelled, shows the chosen order and the clear button appears for an order alone', () => {
    const app = createApp();
    let html = app('lcol()');
    assert.match(html, /<label class=list-sort><svg[\s\S]*?<\/svg><span class=visually-hidden>Sort by<\/span><select id=listsort>/);
    assert.match(html, /<option value=rank selected>My ranking<\/option><option value=name>Name \(A–Z\)<\/option><option value=diff>Difficulty<\/option><option value=rate>Rate type<\/option>/);
    assert.match(html, /data-act=ct[^>]* hidden>/);
    app("ui.listSort = 'diff'");
    html = app('lcol()');
    assert.match(html, /<option value=diff selected>/);
    assert.doesNotMatch(html, /data-act=ct[^>]* hidden>/);
    assert.match(html, /id=list-reorder-hint class=by role=status>/);
});

test('leaving the list resets the filters and the order', () => {
    const app = createApp();
    app("ui.diffFilter = ['Insane']; ui.rateFilter = ['epic']; ui.listSort = 'name'; resetListFilters()");
    assert.deepEqual(JSON.parse(JSON.stringify(app('[ui.diffFilter, ui.rateFilter, ui.listSort]'))), [[], [], 'rank']);
});
