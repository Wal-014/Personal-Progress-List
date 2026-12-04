import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const FULL = 'https://levelthumbs.prevter.me/thumbnail/4125776';
const SMALL = FULL + '/small';

function fixture() {
    const opened = [], focused = [], listeners = {};
    const image = { src: FULL, getAttribute: () => image.src, addEventListener: (type, listener) => { listeners[type] = listener; } };
    const env = loadScripts(['js/config.js', 'js/i18n.js', 'js/utils.js', 'js/data-styles.js', 'js/components/thumbnail-viewer.js'], {
        document: { documentElement: { nodeType: 1, getAttribute: () => null, querySelectorAll: () => [] }, querySelector: selector => selector == '#md .thumb-viewer img' ? image : null },
        MutationObserver: class { observe() {} },
        openModal: html => opened.push(html),
        selectedListLevel: () => ({ name: 'Bloodbath' }),
        ui: { lang: 'en' }
    });
    const trigger = dataset => ({ dataset, focus: options => focused.push(options) });
    return { ...env, opened, focused, image, listeners, trigger };
}

test('the detail thumbnail is a named button that keeps the full image and its small fallback', () => {
    const { app } = fixture();
    for (const [lang, label] of [['es', 'Ampliar la miniatura de '], ['en', 'Enlarge the thumbnail of ']]) {
        app(`ui.lang = '${lang}'`);
        const html = app('thumbnailTrigger')(FULL, SMALL, 'A "$&" <b>level</b>');
        assert.match(html, /^<button type=button class=hero data-act=thumbview /);
        assert.ok(html.includes(`data-th="${FULL}" data-th-small="${SMALL}"`));
        assert.ok(html.includes(`aria-label="${label}A &quot;$&amp;&quot; &lt;b&gt;level&lt;/b&gt;"`));
        assert.ok(html.includes('aria-haspopup=dialog'));
        assert.equal(html.includes('<b>'), false);
    }
});

test('the viewer shows the same full image over its small copy, named for the level, with a close button', () => {
    const { app } = fixture();
    const html = app('thumbnailViewerUI')(FULL, SMALL, 'Level <x>');
    assert.ok(html.includes(`<img src="${FULL}" data-th-small="${SMALL}" alt="Thumbnail of Level &lt;x&gt;"`));
    assert.ok(html.includes('<h2 class=visually-hidden>Level &lt;x&gt;</h2>'));
    assert.match(html, /<button type=button class=thumb-close data-act=close aria-label="Close">/);
});

test('opening focuses the trigger first, so closing returns to it, and shows the level the panel shows', () => {
    const { app, opened, focused, trigger } = fixture();
    app('openThumbnailViewer')(trigger({ th: FULL, thSmall: SMALL }));
    assert.deepEqual(focused.map(options => ({ ...options })), [{ preventScroll: true }]);
    assert.equal(opened.length, 1);
    assert.ok(opened[0].includes(`<img src="${FULL}"`));
    assert.ok(opened[0].includes('alt="Thumbnail of Bloodbath"'));
});

test('a thumbnail address outside the thumbnail service opens nothing', () => {
    const { app, opened, trigger } = fixture();
    for (const th of ['https://example.com/thumbnail/1', 'javascript:alert(1)', undefined])
        app('openThumbnailViewer')(trigger({ th, thSmall: SMALL }));
    assert.equal(opened.length, 0);
});

test('a full image that fails falls back to the small copy once, and never to an unchecked address', () => {
    const { app, image, listeners, trigger } = fixture();
    app('openThumbnailViewer')(trigger({ th: FULL, thSmall: SMALL }));
    listeners.error();
    assert.equal(image.src, SMALL);
    image.src = 'unchanged';
    image.getAttribute = () => SMALL;
    listeners.error();
    assert.equal(image.src, 'unchanged');

    const unsafe = fixture();
    unsafe.app('openThumbnailViewer')(unsafe.trigger({ th: FULL, thSmall: 'https://example.com/x.png' }));
    unsafe.listeners.error();
    assert.equal(unsafe.image.src, FULL);
});
