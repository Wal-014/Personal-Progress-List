import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');

test('visually hidden live regions add no scrollable overflow', () => {
    const rule = css.match(/^\.visually-hidden\s*\{([^}]+)\}/m)?.[1] ?? '';
    assert.match(rule, /(?:^|;)\s*margin:\s*-1px\s*(?:;|$)/);
});

test('the body fits the visible viewport when mobile browser controls are shown', () => {
    const rule = css.match(/^body\s*\{([^}]+)\}/m)?.[1] ?? '';
    assert.match(rule, /(?:^|;)\s*min-height:\s*100dvh\s*(?:;|$)/);
    assert.doesNotMatch(rule, /\b100vh\b/);
});

const blocks = [];
const ancestors = [];
let start = 0;
for (const token of css.matchAll(/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[{};]/g)) {
    const statement = css.slice(start, token.index).trim();
    if (token[0] === '{') {
        const block = { selector: statement, parents: [...ancestors], declarations: [] };
        blocks.push(block);
        ancestors.push(block);
    }
    else if (token[0] === '}' || token[0] === ';') {
        if (statement)
            ancestors.at(-1)?.declarations.push(statement);
        if (token[0] === '}')
            ancestors.pop();
    }
    else {
        continue;
    }
    start = token.index + 1;
}

test('wishlist cards keep their content height at every viewport size, so the list scrolls instead', () => {
    const card = blocks.find(({ selector, parents }) => selector === '.wl > .wi' && !parents.length);
    assert.ok(card?.declarations.includes('flex: none'));
});

test('phones and short screens scroll the page instead of the panes, so the headers can leave the viewport', () => {
    const pageMode = ({ parents }) => parents.some(parent => parent.selector === '@media (max-width: 900px), (max-height: 500px)');
    const rule = selector => blocks.find(block => block.selector === selector && pageMode(block));
    assert.ok(rule('.shell-content:has(.list-surface, .legacy-surface)')?.declarations.includes('height: auto'));
    assert.ok(rule('.shell-main > .legacy-surface, .list-surface .lcol, .list-surface .rcol, .legacy-surface > .wl')?.declarations.includes('overflow: visible'));
    assert.ok(rule('.list-surface .split')?.declarations.includes('height: auto'));
    assert.ok(rule('html:has(.list-surface .rcol .level-action-bar)')?.declarations.some(value => value.startsWith('scroll-padding-block-end: calc(var(--level-action-height)')));
});

test('on desktop the list controls and cards scroll together as one pane', () => {
    const rule = selector => blocks.find(block => block.selector === selector && !block.parents.length)?.declarations ?? [];
    assert.ok(rule('.shell-main > .legacy-surface, .list-surface .lcol, .list-surface .rcol, .legacy-surface > .wl').includes('overflow: auto'));
    for (const { selector, declarations } of blocks)
        if (/(?:^|[\s,])#lw\s*(?:,|$)/.test(selector))
            assert.ok(!declarations.some(value => /^(?:overflow|max-height)/.test(value)), `${selector} must not scroll on its own`);
});

test('the Back to top button floats in every layout and steps aside for dialogs, the drawer and level actions', () => {
    const base = selector => blocks.find(block => block.selector === selector && !block.parents.length);
    const inMedia = (media, selector) => blocks.find(block => block.selector === selector && block.parents.some(parent => parent.selector === media));
    const inPageMode = selector => inMedia('@media (max-width: 900px), (max-height: 500px)', selector);
    assert.ok(base('.back-top')?.declarations.includes('display: none'));
    const shown = base('.back-top:not([hidden])');
    assert.ok(shown?.declarations.includes('position: fixed') && shown.declarations.includes('width: 44px') && shown.declarations.includes('height: 44px'));
    assert.ok(base('body:has(dialog[open], .shell-sidebar[data-open=true]) .back-top')?.declarations.includes('display: none'));
    const desktop = '@media (width > 900px) and (height > 500px)';
    assert.ok(inMedia(desktop, '.back-top:not([hidden])')?.declarations.some(value => /^right:.*--back-top-inset/.test(value)));
    assert.ok(inMedia(desktop, '#lw')?.declarations.some(value => /^padding-block-end: calc\(44px/.test(value)), 'the last card must scroll clear of the button');
    assert.ok(inPageMode('body:has(.rcol.has .level-action-bar) .back-top')?.declarations.some(value => value.includes('var(--level-action-height)')));
});

test('level actions stick to the bottom of the panel scrollport', () => {
    const bar = blocks.find(({ selector }) => selector === '.level-action-bar');
    assert.ok(bar);
    assert.ok(bar.declarations.includes('position: sticky'));
    assert.ok(bar.declarations.includes('inset-block-end: 0'));
});

test('a page heading followed by an action keeps its natural width, so the action wraps instead of squeezing it', () => {
    const heading = blocks.find(({ selector, parents }) => selector === '.page-title > h2:has(+ button)' && !parents.length);
    assert.ok(heading?.declarations.includes('flex-basis: auto'));
});

test('the responsive drawer header stays transparent and only its button catches clicks', () => {
    const header = blocks.find(({ selector }) => selector === '.shell-drawer-header');
    const button = blocks.find(({ selector }) => selector === '.shell-drawer-header > button');
    assert.ok(header?.declarations.includes('background: transparent'));
    assert.ok(header.declarations.includes('position: sticky'));
    assert.ok(header.declarations.includes('pointer-events: none'));
    assert.ok(button?.declarations.includes('pointer-events: auto'));
});

test('the first-visit guide spans its own Home row instead of sharing one with the lists', () => {
    const intro = blocks.find(({ selector, parents }) => selector === '.hintro' && !parents.length);
    assert.ok(intro?.declarations.includes('grid-column: 1 / -1'));
});

test('Home text links underline only their label on hover, so the arrow stays clean', () => {
    const hovered = blocks.filter(({ selector, parents }) => selector === '&.htext' && parents.some(parent => parent.selector.includes(':hover')));
    assert.equal(hovered.length, 1);
    assert.ok(!hovered[0].declarations.some(value => value.startsWith('text-decoration')));
    const label = blocks.find(({ selector, parents }) => selector === '& > .htext-label' && parents.includes(hovered[0]));
    assert.ok(label?.declarations.includes('text-decoration: underline'));
});

test('generic dialog and panel button styles leave the small help buttons alone', () => {
    const exclusions = blocks.flatMap(({ selector }) => [...selector.matchAll(/(?:\.modal|\.rcol\)) button:where\(:not\(([^)]*)\)\)/g)].map(match => match[1]));
    assert.ok(exclusions.length >= 2);
    for (const list of exclusions)
        assert.match(list, /\.help-tip/);
    assert.ok(blocks.some(({ selector }) => selector === '.deaths-input button:not(.help-tip)'));
});

test('a help button keeps clear of the field under its label', () => {
    const head = blocks.find(({ selector }) => selector === '.field-head');
    const ring = blocks.find(({ selector }) => selector === '.help-tip::after');
    const [vertical] = ring.declarations.find(value => value.startsWith('inset:')).match(/-?\d+px/g).map(parseFloat);
    assert.ok(head.declarations.includes('margin-bottom: var(--space-4)'));
    assert.ok(-vertical < 4, 'the hit ring must stay inside the 4px gap');
});

test('external rank fields size to their label and help button, so a long label does not wrap away from its ?', () => {
    const rule = selector => blocks.find(block => block.selector === selector && !block.parents.length)?.declarations ?? [];
    assert.ok(rule('#fm .level-ranks').includes('display: flex') && rule('#fm .level-ranks').includes('flex-wrap: wrap'));
    assert.ok(rule('.level-ranks > div').includes('flex: 1 1 auto'));
    assert.ok(rule('#fm .level-ranks output:not(#fm-nlw)').includes('contain: inline-size'));
});

test('the level details follow the width of their panel, with a compact thumbnail and a capped 16:9 video', () => {
    const base = selector => blocks.find(block => block.selector === selector && !block.parents.length)?.declarations ?? [];
    const inPanel = (minimum, selector) => blocks.find(block => block.selector === selector && block.parents.some(parent => parent.selector === `@container level-panel (width >= ${minimum})`))?.declarations ?? [];
    assert.ok(blocks.some(({ selector, parents, declarations }) => selector === '.rcol' && !parents.length && declarations.includes('container: level-panel / inline-size')));
    assert.ok(base('.box .hero').includes('height: clamp(100px, 30cqi, 120px)'));
    assert.ok(inPanel('28rem', '.level-detail > .hero').includes('aspect-ratio: 16 / 9'));
    assert.ok(inPanel('34rem', '.level-detail > .dgrid:has(> .level-section ~ .level-section)').includes('grid-template-columns: repeat(2, minmax(0, 1fr))'));
    assert.ok(inPanel('34rem', '.level-detail .level-section.wide, .level-detail .level-section:nth-child(odd of :not(.wide)):nth-last-child(1 of :not(.wide))').includes('grid-column: 1 / -1'));
    assert.ok(base('.yt').includes('max-width: 18rem'));
    assert.ok(base('.yt img').includes('aspect-ratio: 16 / 9') && base('.yt img').includes('object-fit: cover'));
});

test('dropdown panels float over the form in every context instead of pushing it down', () => {
    const positioned = blocks.filter(({ selector, declarations }) => /\.msp\b/.test(selector) && declarations.some(value => value.startsWith('position:')));
    assert.ok(positioned.length);
    for (const { selector, declarations } of positioned)
        assert.ok(declarations.includes('position: absolute'), selector);
});

test('buttons have no global brightness filter on hover', () => {
    for (const { selector, declarations } of blocks) {
        if (/(?:^|,)\s*button:hover\s*(?:,|$)/.test(selector))
            assert.ok(!declarations.some(value => /^filter\s*:.*\bbrightness\(/.test(value)), selector);
    }
});

test('metallic rim angles interpolate and reach the inner reflection', () => {
    const angle = blocks.find(({ selector }) => selector === '@property --rim-angle');
    assert.ok(angle, 'Expected a registered --rim-angle');
    assert.ok(angle.declarations.some(value => /^syntax:\s*(['"])<angle>\1$/.test(value)));
    assert.ok(angle.declarations.includes('inherits: true'));
    assert.ok(blocks.some(({ selector, declarations }) => !/:hover\b/.test(selector) &&
        declarations.some(value => /^transition\s*:[\s\S]*--rim-angle\s+var\(--hover-motion\)/.test(value))));
});

test('hover paint and transitions respect input and motion preferences', () => {
    for (const { selector, parents, declarations } of blocks) {
        const insideMedia = feature => parents.some(parent => parent.selector.startsWith('@media') && parent.selector.includes(feature));
        if (/:hover\b/.test(selector)) {
            assert.ok(insideMedia('(hover: hover)'), selector);
            assert.ok(insideMedia('(forced-colors: none)'), selector);
        }
        if (declarations.some(value => /^transition(?:-[\w-]+)?\s*:/.test(value) && !/^transition\s*:\s*none\b/.test(value)))
            assert.ok(insideMedia('(prefers-reduced-motion: no-preference)'), selector);
    }
});

test('controls flush with the screen pane keep their whole focus ring inside its scroll clip, without moving', () => {
    const pane = blocks.find(({ selector, parents }) => selector === '.shell-main > .legacy-surface' && !parents.length)?.declarations ?? [];
    assert.ok(pane.includes('--focus-gutter: calc(2 * var(--size-focus))'), 'the gutter covers the ring width and its offset');
    assert.ok(pane.includes('padding: var(--focus-gutter)'));
    assert.ok(pane.includes('margin: calc(-1 * var(--focus-gutter))'));
});

test('text fields fade their focus ring in and out without overriding any focus rule or forced colors', () => {
    const fields = blocks.filter(({ selector }) => /^:where\(input:not\(\[type=checkbox\]/.test(selector));
    assert.equal(fields.length, 1);
    const [{ selector, parents, declarations }] = fields;
    assert.match(selector, /\btextarea\)$/, 'the whole selector sits inside :where, so its specificity is zero');
    assert.ok(parents.some(parent => parent.selector === '@media (prefers-reduced-motion: no-preference) and (forced-colors: none)'));
    assert.ok(declarations.includes('outline: var(--size-focus) solid transparent'));
    assert.ok(declarations.some(value => /^transition:.*outline-color var\(--motion-selection\).*outline-offset var\(--motion-selection\)/.test(value)));
    for (const type of ['checkbox', 'radio', 'range', 'color'])
        assert.ok(selector.includes(`[type=${type}]`), `${type} inputs keep their own focus style`);
});
