import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadScripts } from './load-scripts.js';

const { app } = loadScripts(['js/config.js']);
const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const marks = {
    'the header mark': app('ICONS.app'),
    'the Classic icon': app('ICONS.classic'),
    'the Platformer icon': app('ICONS.platform'),
    'the app icon': file('icon.svg'),
    'the favicon source': file('docs/brand/favicon.svg')
};

test('the application mark and the mode icons draw the cube as one plain square, without a face', () => {
    for (const [name, svg] of Object.entries(marks)) {
        const shapes = (svg.match(/<rect\b[^>]*>/g) || []).filter(rect => !rect.startsWith('<rect width="512"'));
        assert.ok(shapes.length, `${name} lost the square`);
        assert.ok(shapes.every(rect => /x="?9"? y="?6"? width="?20"? height="?20"? rx="?2"?/.test(rect)), `${name} draws more than the square: ${shapes}`);
        assert.doesNotMatch(svg, /<path d="M12\.5/, `${name} still has the face`);
    }
});
