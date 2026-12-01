import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const createApp = ({ reducedMotion = false } = {}) => {
    const nodes = {}, scrolls = [], focused = [];
    const document = { body: {}, addEventListener() {}, querySelector: selector => nodes[selector] ?? null, querySelectorAll: () => [] };
    const window = { scrollY: 0, addEventListener() {}, scrollTo: options => scrolls.push(options) };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/components/shell.js'], {
        document, window, innerHeight: 800, localStorage: {}, matchMedia: () => ({ matches: reducedMotion })
    });
    const control = name => ({ focus: options => focused.push([name, options]) });
    return { app, context, nodes, window, scrolls, focused, control };
};

/** A list pane that scrolls on its own, as on desktop; its right edge is 300px away from the right of a 1440px window. */
const desktopPane = ({ nodes, context, scrolls }) => {
    context.innerWidth = 1440;
    context.getComputedStyle = () => ({ overflowY: 'auto' });
    const pane = nodes['.lcol'] = { scrollTop: 0, scrollTo: options => scrolls.push(['pane', options]), getBoundingClientRect: () => ({ right: 1140 }) };
    const styles = {};
    nodes['#back-top'] = { hidden: true, style: { setProperty: (name, value) => { styles[name] = value; } } };
    return { pane, styles };
};

test('on desktop the button follows the list pane: it shows once the controls are out of sight, in the corner of the pane', () => {
    const fixture = createApp();
    const { pane, styles } = desktopPane(fixture);
    for (const [scrollTop, hidden] of [[0, true], [239, true], [240, false], [4000, false], [10, true]]) {
        pane.scrollTop = scrollTop;
        fixture.app('syncBackToTop()');
        assert.equal(fixture.nodes['#back-top'].hidden, hidden, `at ${scrollTop}px`);
    }
    assert.deepEqual(styles, { '--back-top-inset': '300px' });
});

test('a pane that cannot scroll never shows the button, and the window position does not count while the pane scrolls', () => {
    const fixture = createApp();
    desktopPane(fixture);
    fixture.window.scrollY = 5000;
    fixture.app('syncBackToTop()');
    assert.equal(fixture.nodes['#back-top'].hidden, true);
});

test('on phones the list column lets the page scroll, so the page position decides and the page goes back to the start', () => {
    const fixture = createApp();
    const { pane } = desktopPane(fixture);
    fixture.context.document.scrollingElement = {};
    fixture.context.getComputedStyle = () => ({ overflowY: 'visible' });
    pane.scrollTop = 900;
    fixture.window.scrollY = 100;
    fixture.app('syncBackToTop()');
    assert.equal(fixture.nodes['#back-top'].hidden, true);
    fixture.window.scrollY = 900;
    fixture.app('syncBackToTop()');
    assert.equal(fixture.nodes['#back-top'].hidden, false);
    fixture.app('backToTop()');
    assert.deepEqual(JSON.parse(JSON.stringify(fixture.scrolls)), [{ top: 0, behavior: 'smooth' }]);
});

for (const [reducedMotion, behavior] of [[false, 'smooth'], [true, 'instant']])
    test(`on desktop Back to top scrolls the list pane (${behavior}) and focuses its search without moving the page`, () => {
        const fixture = createApp({ reducedMotion });
        desktopPane(fixture);
        fixture.nodes['#q'] = fixture.control('search');
        fixture.nodes['#screen-title'] = fixture.control('title');
        fixture.app('backToTop()');
        assert.deepEqual(JSON.parse(JSON.stringify(fixture.scrolls)), [['pane', { top: 0, behavior }]]);
        assert.deepEqual(JSON.parse(JSON.stringify(fixture.focused)), [['search', { preventScroll: true }]]);
    });

for (const layout of ['desktop', 'phone'])
    test(`a redraw while Back to top scrolls continues to the start, until it arrives or the user takes over (${layout})`, () => {
        const fixture = createApp();
        if (layout == 'desktop')
            desktopPane(fixture);
        const { app, nodes, window, scrolls } = fixture;
        const place = value => { (layout == 'desktop' ? nodes['.lcol'] : window)[layout == 'desktop' ? 'scrollTop' : 'scrollY'] = value; };
        nodes['#back-top'] ??= { hidden: true };
        place(3000);
        app('resumeBackToTop()');
        assert.equal(scrolls.length, 0, 'an ordinary redraw scrolls nothing');
        app('backToTop()');
        place(2800);
        app('syncBackToTop(); resumeBackToTop()');
        assert.equal(scrolls.length, 2);
        assert.deepEqual(scrolls[1], scrolls[0], 'it goes on in the same way');
        app('resumeBackToTop()');
        assert.equal(scrolls.length, 3, 'a second redraw does not stop it either');
        place(0);
        app('syncBackToTop(); resumeBackToTop()');
        assert.equal(scrolls.length, 3, 'nothing to continue once it arrived');
        place(3000);
        app('backToTop(); stopBackToTop(); resumeBackToTop()');
        assert.equal(scrolls.length, 4, 'the user took over');
    });

test('scrolling with the wheel, pressing a key or touching the screen takes over from Back to top, and a redraw resumes it', () => {
    const listeners = [], calls = [], root = { contains: () => false };
    const document = { body: {}, documentElement: { dataset: {} }, addEventListener: (...args) => listeners.push(args), querySelector: selector => selector == '#app' ? root : null, querySelectorAll: () => [] };
    const { app, context } = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/state.js', 'js/render.js', 'js/components/help-tip.js', 'js/events.js'], {
        document, localStorage: {}, window: { addEventListener() {} }
    });
    for (const name of ['captureView', 'currentScreen', 'sharedShell', 'syncDrawer', 'restoreScroll', 'resumeBackToTop', 'syncBackToTop', 'stopBackToTop', 'refreshScrollFades', 'initSort', 'initWishlistSort', 'renderTagSuggestions', 'rememberLevelForm', 'accountRendered'])
        context[name] = () => (calls.push(name), name == 'captureView' ? {} : '');
    for (const type of ['wheel', 'pointerdown', 'keydown']) {
        const before = calls.length;
        const [, handler, options] = listeners.find(([name, , settings]) => name == type && settings?.capture && settings.passive);
        handler({});
        assert.deepEqual(calls.slice(before), ['stopBackToTop'], type);
        assert.ok(options.passive);
    }
    app('render()');
    const order = ['restoreScroll', 'resumeBackToTop', 'syncBackToTop'].map(name => calls.indexOf(name));
    assert.ok(order.every(index => index > 0) && order[0] < order[1] && order[1] < order[2], `order ${order}`);
});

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
