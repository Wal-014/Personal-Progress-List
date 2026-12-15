import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const plain = value => JSON.parse(JSON.stringify(value));

function fixture() {
    let overlay = null;
    const focused = [];
    const element = (props = {}) => ({ attributes: {}, listeners: {}, dataset: {}, ...props,
        setAttribute(name, value) { this.attributes[name] = value; }, addEventListener(type, listener) { (this.listeners[type] ||= []).push(listener); },
        focus(options) { focused.push([this, options]); } });
    const document = {
        body: { append(node) { overlay = node; } }, addEventListener() {}, querySelectorAll: () => [],
        createElement: () => element({ open: false, showModal() { this.open = true; }, close() { this.open = false; }, remove() { overlay = null; }, querySelector: () => null }),
        querySelector: selector => selector == 'dialog.estimate-overlay' ? overlay : null
    };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/faces.js', 'js/components/help-tip.js',
        'js/components/duration-input.js', 'js/nlw.js', 'js/components/nlw-tier.js', 'js/components/list-view.js', 'js/components/rating-input.js', 'js/components/levels.js', 'js/components/search.js', 'js/components/rankings.js',
        'js/components/estimate-place.js', 'js/components/estimate-screen.js', 'js/components/estimate-form.js', 'js/components/dialogs.js'], {
        document, localStorage: {}, Event: class { constructor(type, init) { this.type = type; this.bubbles = init?.bubbles; } }, Node: {}
    });
    app(`profile = emptyProfile(); ui.lang = 'en';
        profile.levels = Array.from({ length: 10 }, (_, i) => ({ id: 'c' + i, name: 'Level ' + i, kind: 'classic', levelId: String(100 + i), attN: (i + 1) * 1000, tN: (i + 1) * 3600 }));
        profile.order = { classic: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], platform: [] }`);
    const form = (id, values) => {
        const node = element({ dataset: { id }, events: [] });
        const button = element();
        node.elements = { pos: element({ value: '', dispatchEvent(event) { node.events.push(event); } }) };
        node.querySelector = selector => selector == '[data-act=estimate-form]' ? button : null;
        node.values = values;
        node.button = button;
        return node;
    };
    // The form's FormData is a browser API; its values are what the fake form holds.
    context.levelFromForm = node => ({ ...node.values });
    return { app, context, focused, form, overlay: () => overlay };
}

test('Edit estimates the saved level from the form over it, and closing gives the Compare estimate back and focus to the button', () => {
    const f = fixture();
    f.app("ui.estimate = { ...emptyEstimate(), path: 'own', id: 'c2' }");
    const behind = plain(f.app('ui.estimate'));
    const edit = f.form('c3', { name: 'Level 3', kind: 'classic', levelId: '103', attN: 3500, tN: 14400 });
    f.app('openFormEstimate')(edit);
    const dialog = f.overlay();
    assert.equal(dialog.className, 'modal estimate-overlay');
    assert.equal(dialog.attributes['aria-labelledby'], 'estimate-overlay-title');
    assert.equal(dialog.open, true);
    assert.equal(f.app('ui.estimate.path'), 'own');
    assert.equal(f.app('ui.estimate.form'), edit);
    assert.match(dialog.innerHTML, /<h2 id=estimate-overlay-title>Estimate rank<\/h2>/);
    assert.match(dialog.innerHTML, /<span class=nm>Level 3<\/span><span class=by>Classic · #4 · ID 103<\/span>/);
    assert.match(dialog.innerHTML, /<dd>3,500<\/dd>/, "the form's figures, not the saved ones");
    assert.doesNotMatch(dialog.innerHTML, /data-act=estimate-clear|id=gdq|est-own-q/);
    assert.match(dialog.innerHTML, /<h3>Position for this level<\/h3>.*<button type=submit class=pri>Use this position<\/button>/s);
    assert.match(dialog.innerHTML, /data-act=estimate-close>Close<\/button>/);

    f.app('closeFormEstimate()');
    assert.equal(f.overlay(), null);
    assert.equal(dialog.open, false);
    assert.deepEqual(plain(f.app('ui.estimate')), behind);
    assert.equal(f.focused.at(-1)[0], edit.button);
    assert.equal(edit.elements.pos.value, '', 'closing changes nothing in the form');
    f.app('closeFormEstimate()');
    assert.deepEqual(plain(f.app('ui.estimate')), behind, 'closing twice is harmless');
});

test('Add estimates a level outside the lists from the form values, and using a position fills only the position field', () => {
    const f = fixture();
    const add = f.form('', { name: 'Brand new', kind: 'classic', levelId: '999', attN: 5000, tN: null });
    f.app('openFormEstimate')(add);
    assert.equal(f.app('ui.estimate.path'), 'scratch');
    assert.equal(f.app('estimateTarget().id'), null);
    const html = f.overlay().innerHTML;
    assert.match(html, /Brand new<\/span><span class=by>Classic · Not in your lists · ID 999/);
    assert.match(html, /Compared with 10 Classic levels that have attempts recorded\./, 'a level outside the lists leaves none of them out');
    assert.doesNotMatch(html, /name=attempts/, 'the attempts typed in the form are not asked again');
    assert.match(html, /id="fm-tT_h"/);

    f.app('placeEstimatedLevel')({ elements: { position: { value: '4' } }, reportValidity() {} });
    assert.equal(add.elements.pos.value, 4);
    assert.deepEqual(add.events.map(event => [event.type, event.bubbles]), [['input', true]]);
    assert.equal(f.overlay(), null);
    assert.equal(f.focused.at(-1)[0], add.elements.pos);
    assert.deepEqual(plain(f.app('ui.estimate')), plain(f.app('emptyEstimate()')));
    assert.equal(f.app('profile.levels.length'), 10);
    assert.deepEqual(plain(f.app('profile.order.classic')), ['c0', 'c1', 'c2', 'c3', 'c4', 'c5']);
});

test('a position outside the list is refused and the dialog stays', () => {
    const f = fixture();
    const add = f.form('', { name: 'Brand new', kind: 'classic', levelId: '999', attN: 5000, tN: 7200 });
    f.app('openFormEstimate')(add);
    let reported = 0;
    for (const value of ['0', '8', '2.5'])
        f.app('placeEstimatedLevel')({ elements: { position: { value } }, reportValidity() { reported++; } });
    assert.equal(reported, 3);
    assert.equal(add.elements.pos.value, '');
    assert.notEqual(f.overlay(), null);
});
