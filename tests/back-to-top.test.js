import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const createApp = ({ reducedMotion = false } = {}) => {
    const nodes = {}, scrolls = [], focused = [];
    const document = { body: {}, addEventListener() {}, querySelector: selector => nodes[selector] ?? null, querySelectorAll: () => [] };
    const window = { scrollY: 0, addEventListener() {}, scrollTo: options => scrolls.push(options) };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/state.js', 'js/components/shell.js'], {
        document, window, innerHeight: 800, localStorage: {}, matchMedia: () => ({ matches: reducedMotion })
    });
    const control = name => ({ focus: options => focused.push([name, options]) });
    return { app, context, nodes, window, scrolls, focused, control };
};

test('the Back to top button shows only once the page has scrolled past one screen', () => {
    const { app, nodes, window } = createApp();
    const button = nodes['#back-top'] = { hidden: true };
    for (const [scrollY, hidden] of [[0, true], [799, true], [800, false], [4000, false], [120, true]]) {
        window.scrollY = scrollY;
        app('syncBackToTop()');
        assert.equal(button.hidden, hidden, `at ${scrollY}px`);
    }
});

test('the button is only written when its visibility changes, so scrolling does not churn the DOM', () => {
    const { app, nodes, window } = createApp();
    let writes = 0, hidden = true;
    nodes['#back-top'] = { get hidden() { return hidden; }, set hidden(value) { writes++; hidden = value; } };
    window.scrollY = 2000;
    app('syncBackToTop(); syncBackToTop(); syncBackToTop()');
    assert.equal(writes, 1);
});

test('Back to top scrolls the page smoothly to the start and focuses the page heading, or the menu on Home', () => {
    const { app, nodes, scrolls, focused, control } = createApp();
    nodes['#screen-title'] = control('title');
    nodes['#shell-menu'] = control('menu');
    app('backToTop()');
    assert.deepEqual(JSON.parse(JSON.stringify(scrolls)), [{ top: 0, behavior: 'smooth' }]);
    assert.deepEqual(JSON.parse(JSON.stringify(focused)), [['title', { preventScroll: true }]]);
    delete nodes['#screen-title'];
    app('backToTop()');
    assert.equal(focused.at(-1)[0], 'menu');
});

test('with reduced motion Back to top jumps without animating', () => {
    const { app, scrolls } = createApp({ reducedMotion: true });
    app('backToTop()');
    assert.deepEqual(JSON.parse(JSON.stringify(scrolls)), [{ top: 0, behavior: 'instant' }]);
});

test('scrollerOf uses the pane itself unless the pane lets the page scroll for it', () => {
    const { app, context } = createApp();
    const pane = {}, page = context.document.scrollingElement = {};
    context.getComputedStyle = () => ({ overflowY: 'auto' });
    assert.equal(app('scrollerOf')(pane), pane);
    context.getComputedStyle = () => ({ overflowY: 'visible' });
    assert.equal(app('scrollerOf')(pane), page);
    assert.equal(app('scrollerOf')(null), null);
});
