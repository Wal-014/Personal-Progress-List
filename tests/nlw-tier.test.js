import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const SNAPSHOT = {
    classic: { updated: 'now', tiers: [{ name: 'Fuck', color: '#000000' }, { name: 'Beginner', color: '#4a86e8' }, { name: 'Very <Hard>', color: '#ff9900' }],
        levels: [[1, 'Bang Gang', 'DanZmeN', 0], [2, 'Easy one', 'A', 1], [3, 'Odd', 'B', 2]] },
    platform: { updated: 'now', tiers: [{ name: 'Insane', color: '#ff0000' }], levels: [[4, 'Plat', 'C', 0]] }
};

function createApp({ answer = SNAPSHOT, lang = 'en' } = {}) {
    const nodes = {}, requests = [];
    let respond;
    const fetch = url => {
        requests.push(url);
        return new Promise(resolve => { respond = () => resolve(answer instanceof Error ? Promise.reject(answer) : { ok: true, json: async () => answer }); });
    };
    const document = { body: {}, addEventListener() {}, querySelector: selector => nodes[selector] ?? null, querySelectorAll: () => [] };
    const { app } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/help-tip.js', 'js/components/duration-input.js', 'js/components/deaths-input.js', 'js/components/search.js',
        'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/thumbnail-viewer.js'], { fetch, document, clearTimeout, localStorage: {}, window: { addEventListener() {} } });
    app(`profile = emptyProfile(); ui.lang = '${lang}'; ui.tab = 'classic'`);
    const answered = async () => { respond(); await new Promise(setImmediate); };
    return { app, nodes, requests, answered };
}

const demon = fields => ({ kind: 'classic', diff: 'Extreme Demon', rating: 'epic', ...fields });

test('before the snapshot answers a readout says it is loading, and every readout shares one request', () => {
    const { app, requests } = createApp();
    assert.equal(app('nlwReadout')(demon({ levelId: '2' })), '<span class=nlw-state>Loading…</span>');
    app('nlwReadout')(demon({ levelId: '3' }));
    assert.deepEqual(requests, ['data/nlw.json']);
});

test('a matched level shows its tier written out in a chip carrying the sheet color, escaped', async () => {
    const { app, answered } = createApp();
    app('nlwReadout')(demon({ levelId: '2' }));
    await answered();
    assert.equal(app('nlwReadout')(demon({ levelId: '2' })), '<span class=nlw-tier data-tier-color="#4a86e8">Beginner</span>');
    assert.equal(app('nlwReadout')(demon({ levelId: '3' })), '<span class=nlw-tier data-tier-color="#ff9900">Very &lt;Hard&gt;</span>');
    assert.equal(app('nlwReadout')(demon({ levelId: '4', kind: 'platform' })), '<span class=nlw-tier data-tier-color="#ff0000">Insane</span>');
});

test('the levels the sheet cannot rank read as Unrankable in each language', async () => {
    for (const [lang, label] of [['en', 'Unrankable'], ['es', 'Inclasificable']]) {
        const { app, answered } = createApp({ lang });
        app('nlwReadout')(demon({ levelId: '1' }));
        await answered();
        assert.equal(app('nlwReadout')(demon({ levelId: '1' })), `<span class=nlw-tier data-tier-color="#000000">${label}</span>`);
    }
});

test('a level that is not on its tab, cannot be, or has nothing to look up shows only a dash, without a request', () => {
    const { app, requests } = createApp();
    for (const level of [demon({ levelId: '2', diff: 'Hard Demon' }), demon({ diff: null, rating: 'unrated', levelId: '2' }), { kind: 'classic' }, demon({ levelId: '', name: '' })])
        assert.equal(app('nlwReadout')(level), '—');
    assert.deepEqual(requests, []);
});

test('once loaded, a level missing from its tab shows a dash; a failed download says the tier is unavailable instead', async () => {
    const loaded = createApp();
    loaded.app('nlwReadout')(demon({ levelId: '99' }));
    await loaded.answered();
    assert.equal(loaded.app('nlwReadout')(demon({ levelId: '99' })), '—');
    assert.equal(loaded.app('nlwReadout')(demon({ levelId: '2', kind: 'platform' })), '—', 'a Classic entry never tiers a Platformer level');

    const offline = createApp({ answer: Error('offline') });
    offline.app('nlwReadout')(demon({ levelId: '2' }));
    await offline.answered();
    assert.equal(offline.app('nlwReadout')(demon({ levelId: '2' })), '<span class=nlw-state>Unavailable</span>');
    assert.equal(offline.requests.length, 1, 'redrawing the unavailable readout does not ask again');
});

test('when the snapshot answers, the open level\'s detail and the level form repaint in place', async () => {
    const { app, nodes, answered } = createApp();
    app("profile.levels = [{ id: 'l', kind: 'classic', name: 'Easy one', levelId: '2', diff: 'Extreme Demon', rating: 'epic' }]; ui.sel = 'l'");
    const value = text => ({ value: text });
    const form = { elements: { lid: value('3'), name: value('Odd'), creator: value('B'), diff: value('Insane Demon'), rating: value('rated'), kind: value('classic'), nlw: {} } };
    nodes['#nlw-detail'] = { innerHTML: '' };
    nodes['#fm-nlw'] = { form };
    app('nlwReadout')(demon({ levelId: '2' }));
    await answered();
    assert.equal(nodes['#nlw-detail'].innerHTML, '<span class=nlw-tier data-tier-color="#4a86e8">Beginner</span>');
    assert.equal(form.elements.nlw.innerHTML, '<span class=nlw-tier data-tier-color="#ff9900">Very &lt;Hard&gt;</span>');
});

test('the detail and the form show the NLW tier beside the other external ranks in both modes', () => {
    const { app } = createApp();
    for (const kind of ['classic', 'platform']) {
        const level = { id: 'l', name: 'Level', kind, levelId: '2', diff: 'Extreme Demon', ar: { s: 'n' }, tags: [] };
        const detail = app('detail')(level);
        assert.match(detail, /<dl class=detail-ranks>.*<div><dt>NLW<\/dt><dd id=nlw-detail><span class=nlw-state>Loading…<\/span><\/dd><\/div><\/dl>/s);
        assert.match(detail, new RegExp(`<dt>${kind == 'platform' ? 'AREPL' : 'AREDL'}</dt><dd>—</dd>`), 'not on the AREDL reads as a dash');
        const form = app('levelForm')(level);
        assert.match(form, /<div class=level-ranks>.*<label for=fm-nlw>NLW tier<\/label><button[^>]*class="?help-tip[\s\S]*?<output id=fm-nlw name=nlw><span class=nlw-state>Loading…<\/span><\/output><\/div><\/div>/s);
    }
});
