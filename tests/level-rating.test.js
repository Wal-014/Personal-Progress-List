import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDurationFields, loadScripts } from './load-scripts.js';

const PARTS = ['gameplay', 'creativity', 'song', 'decoration'];
const scores = (...values) => Object.fromEntries(PARTS.map((part, index) => [part, values[index] ?? null]));
const plain = value => JSON.parse(JSON.stringify(value));

const createApp = () => {
    const nodes = {}, document = { body: {}, addEventListener() {}, querySelector: selector => nodes[selector] ?? null, querySelectorAll: () => [] };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/help-tip.js',
        'js/components/duration-input.js', 'js/components/deaths-input.js', 'js/components/search.js', 'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js',
        'js/components/rating-input.js', 'js/components/levels.js', 'js/events.js'], {
        document, localStorage: {}, clearTimeout, window: { addEventListener() {} }, matchWithAredl() {}, matchWithDemonlist() {}, closeModal() {}, scrollSel() {}, render() {}, focusLevelPanel() {},
        FormData: class extends URLSearchParams { constructor(form) { super(form.entries); } }
    });
    Object.assign(context, { render() {}, closeModal() {}, scrollSel() {}, focusLevelPanel() {} });
    app("ui.lang = 'en'; store = { cur: 'p', profs: { p: { data: emptyProfile() } } }; profile = store.profs.p.data");
    return { app, context, nodes, document };
};

test('a criterion is a score from 0 to 10 with one decimal, and an empty or invalid one is missing rather than zero', () => {
    const { app } = createApp();
    for (const [value, expected] of [[0, 0], ['0', 0], [10, 10], ['7.5', 7.5], [7.34, 7.3], [7.35, 7.4], [-1, 0], [10.4, 10], ['', null], [null, null], [undefined, null], ['abc', null], [NaN, null], [Infinity, null]])
        assert.equal(app('ratingScore')(value), expected, String(value));
});

test('the overall rating is the equal-weight mean of the four criteria, kept to its three exact decimals', () => {
    const { app } = createApp();
    for (const [values, expected] of [[[8.1, 8.1, 8.1, 8.2], 8.125], [[0.1, 0.2, 0.3, 0.1], 0.175], [[0, 0, 0, 0], 0], [[10, 10, 10, 10], 10], [[0, 10, 0, 10], 5], [[1, 2, 3, 4], 2.5], [[0.1, 0.1, 0.1, 0.2], 0.125], [[9.9, 9.9, 9.9, 10], 9.925]])
        assert.equal(app('overallRating')(scores(...values), {}), expected);
});

test('the mean is exact for every sum of tenths and never leaves the scale', () => {
    const { app } = createApp();
    for (let tenths = 0; tenths <= 400; tenths++) {
        const parts = [0, 1, 2, 3].map(index => Math.min(100, Math.max(0, tenths - index * 100)) / 10);
        const overall = app('overallRating')(scores(...parts), {});
        assert.equal(overall, Number((tenths / 40).toFixed(3)), `${tenths} tenths`);
        assert.ok(overall >= 0 && overall <= 10);
    }
});

test('an incomplete breakdown never gives a partial mean and keeps only a rating saved before the criteria existed', () => {
    const { app } = createApp(), overall = app('overallRating');
    for (const parts of [scores(), scores(8), scores(8, 8), scores(8, 8, 8), scores(0, 0, 0)]) {
        assert.equal(overall(parts, {}), null);
        assert.equal(overall(parts, { lik: null }), null);
        assert.equal(overall(parts, { lik: 7.5 }), 7.5);
        assert.equal(overall(parts, { lik: 0 }), 0);
        assert.equal(overall(parts, { lik: '' }), null);
        assert.equal(overall(parts, { ...scores(8, 8, 8, 8), lik: 8 }), null, 'a calculated rating goes away with its breakdown');
    }
    assert.equal(overall(scores(9, 9, 9, 9), { lik: 2 }), 9);
});

const entries = parts => [['name', 'Level'], ['kind', 'classic'], ['enj', '4.5'], ...PARTS.map(part => [part, parts[part] == null ? '' : String(parts[part])])];
const saveForm = (f, parts, id) => {
    f.app('saveLevel')({ dataset: { id }, elements: { ...emptyDurationFields(), pos: { value: '' }, notes: { setCustomValidity() {} } }, entries: entries(parts), reportValidity() {} });
    return plain(f.app('profile.levels.at(-1)'));
};

test('saving the form stores the criteria and their mean, and enjoyment stays its own value', () => {
    const f = createApp();
    const level = saveForm(f, scores(8.1, 8.1, 8.1, 8.2));
    assert.deepEqual(PARTS.map(part => level[part]), [8.1, 8.1, 8.1, 8.2]);
    assert.equal(level.lik, 8.125);
    assert.equal(level.enj, 4.5);
});

test('a legacy rating survives an incomplete breakdown, is replaced by a complete one and no criterion is made up', () => {
    const f = createApp();
    f.app("profile.levels = [{ id: 'old', name: 'Level', kind: 'classic', enj: 3, lik: 7.5, tags: [], deaths: {} }]");
    let level = saveForm(f, scores(), 'old');
    assert.deepEqual([level.lik, ...PARTS.map(part => level[part])], [7.5, null, null, null, null]);
    level = saveForm(f, scores(0, 9), 'old');
    assert.deepEqual([level.lik, ...PARTS.map(part => level[part])], [7.5, 0, 9, null, null]);
    level = saveForm(f, scores(0, 9, 9, 9), 'old');
    assert.equal(level.lik, 6.75);
    level = saveForm(f, scores(0, 9, 9), 'old');
    assert.equal(level.lik, null);
    assert.equal(f.app('profile.levels.length'), 1);
});

test('a new level without all four criteria has no overall rating', () => {
    assert.equal(saveForm(createApp(), scores(8, 8, 8)).lik, null);
});

test('the form groups four 0–10 one-decimal inputs under a read-only overall rating and leaves enjoyment as one input', () => {
    const { app } = createApp();
    for (const [lang, labels] of [['en', ['Gameplay', 'Creativity', 'Song', 'Decoration']], ['es', ['Jugabilidad', 'Creatividad', 'Canción', 'Decoración']]]) {
        app(`ui.lang = '${lang}'`);
        const html = app('levelForm')({ id: 'a', kind: 'classic', name: 'A', tags: [], deaths: {}, enj: 5, ...scores(8.1, 8.1, 8.1, 8.2), lik: 8.125 });
        PARTS.forEach((part, index) => {
            assert.match(html, new RegExp(`<label for=fm-${part}>${labels[index]}</label><div class=num>.*?<input id=fm-${part} name=${part} type=number min=0 max=10 step=0.1 inputmode=decimal data-rating-part=1 value="8\\.${index == 3 ? 2 : 1}">`));
        });
        assert.match(html, new RegExp(`<output id=fm-lik name=lik aria-labelledby=fm-rating-label data-saved="">8${lang == 'es' ? ',' : '.'}125</output><small id=fm-rating-state class=by></small>`));
        assert.doesNotMatch(html, /<input id=fm-lik/);
        assert.equal(html.match(/<input id=fm-enj /g).length, 1);
        assert.match(html, /popovertarget=help-lik/);
    }
});

test('the form shows a legacy rating with its progress, and an incomplete rating as unrated', () => {
    const { app } = createApp();
    const draw = fields => app('ratingInput')(fields).match(/<output[^>]*data-saved="([^"]*)">([^<]*)<\/output><small[^>]*>([^<]*)/).slice(1);
    assert.deepEqual(draw({ lik: 7.5 }), ['7.5', '7.5', 'Previous rating']);
    assert.deepEqual(draw({ lik: 7.5, ...scores(8, 0) }), ['7.5', '7.5', 'Previous rating · 2/4']);
    assert.deepEqual(draw(scores(8, 0)), ['', '—', 'Incomplete · 2/4']);
    assert.deepEqual(draw({}), ['', '—', '']);
    assert.deepEqual(draw({ lik: 0 }), ['0', '0', 'Previous rating']);
});

test('typing a criterion recalculates the overall rating at once and falls back to the legacy one while incomplete', () => {
    const { nodes, document } = createApp();
    const output = { value: '', dataset: { saved: '7.5' } }, state = nodes['#fm-rating-state'] = { textContent: '' };
    const form = { id: 'fm', elements: { lik: output, ...Object.fromEntries(PARTS.map(part => [part, { value: '' }])) } };
    const type = (part, value) => {
        form.elements[part].value = value;
        document.body.oninput({ target: { name: part, value, form, dataset: { ratingPart: '1' }, setCustomValidity() {} } });
    };
    type('gameplay', '8.1');
    assert.deepEqual([output.value, state.textContent], ['7.5', 'Previous rating · 1/4']);
    type('creativity', '8.1');
    type('song', '8.1');
    type('decoration', '8.2');
    assert.deepEqual([output.value, state.textContent], ['8.125', '']);
    type('song', '');
    assert.deepEqual([output.value, state.textContent], ['7.5', 'Previous rating · 3/4']);
    output.dataset.saved = '';
    type('song', 'x');
    assert.deepEqual([output.value, state.textContent], ['—', 'Incomplete · 3/4']);
    type('song', '0');
    assert.deepEqual([output.value, state.textContent], ['6.1', '']);
});

test('the details show the four criteria with the overall rating, and say when it is legacy or incomplete', () => {
    const { app } = createApp();
    const draw = fields => app('ratingDetail')(fields);
    const full = draw({ ...scores(8.1, 8.1, 8.1, 8.2), lik: 8.125 });
    assert.match(full, /<small>Level rating<\/small><div class=mh><b>8\.125<\/b><\/div><div class="meter g" data-pct="81.25">/);
    assert.match(full, /<dl><div><dt>Gameplay<\/dt><dd>8\.1<\/dd><\/div><div><dt>Creativity<\/dt><dd>8\.1<\/dd><\/div><div><dt>Song<\/dt><dd>8\.1<\/dd><\/div><div><dt>Decoration<\/dt><dd>8\.2<\/dd><\/div><\/dl>/);
    assert.doesNotMatch(full, /rating-state/);
    const legacy = draw({ lik: 7.5 });
    assert.match(legacy, /<b>7\.5<\/b>.*<small class=rating-state>Previous rating<\/small>/);
    assert.doesNotMatch(legacy, /<dl>/);
    const partial = draw(scores(0, 9));
    assert.match(partial, /<small>Level rating<\/small><b>—<\/b><small class=rating-state>Incomplete · 2\/4<\/small><dl><div><dt>Gameplay<\/dt><dd>0<\/dd>/);
    assert.match(partial, /<dt>Song<\/dt><dd>—<\/dd>/);
    assert.equal(draw({}), '');
    assert.equal(draw({ lik: '', ...scores() }), '');
});

test('activating a profile cleans hand-edited criteria, recalculates a complete rating and saves only when something changed', () => {
    const { app, context } = createApp();
    app(`store = { cur: 'p', profs: { p: { data: { ...emptyProfile(), levels: [
        { id: 'a', name: 'A', kind: 'classic', tags: [], lik: 2, gameplay: '8.14', creativity: 12, song: 8, decoration: 8 },
        { id: 'b', name: 'B', kind: 'classic', tags: [], lik: 7.5, gameplay: 'x', creativity: null, song: 0 },
        { id: 'c', name: 'C', kind: 'classic', tags: [], lik: 7.5 }
    ] } } } }; activateProfile('p')`);
    const levels = plain(app('profile.levels'));
    assert.deepEqual([levels[0].lik, ...PARTS.map(part => levels[0][part])], [8.525, 8.1, 10, 8, 8]);
    assert.deepEqual([levels[1].lik, levels[1].gameplay, levels[1].creativity, levels[1].song], [7.5, null, null, 0]);
    assert.equal('decoration' in levels[1], false);
    assert.deepEqual(levels[2], { id: 'c', name: 'C', kind: 'classic', tags: [], lik: 7.5, deaths: {} });
    assert.ok(context.localStorage.gdp);
    delete context.localStorage.gdp;
    app("activateProfile('p')");
    assert.equal(context.localStorage.gdp, undefined);
});
