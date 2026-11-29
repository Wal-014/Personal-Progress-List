import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTab, tierColors, buildTab, mergeTabs, TABS, UNRANKABLE } from '../scripts/build-nlw.js';

const HEADER = ['👁️', ' Levle Names', 'Creator(s)', 'Length', 'Skillsets/Info', 'Enj.', 'Description/Notes', 'HIDDEN ID COLUMN'];
const section = (count, name) => [count, '| ' + name, 'Tier description', '', '', '', '', name.replace(' Tier', '')];
const level = (name, creator, id, marker = '▶️') => [marker, name, creator, '1:00', 'Skills', '70', 'Notes', id];

const rows = [
    HEADER,
    ['⭐', '| Shortcuts', 'Clicks on the tier names to skip to them.'],
    ['', 'Beginner', 'Relentless'],
    section('2', UNRANKABLE),
    level('Bang Gang', 'DanZmeN', '56916170'),
    section('5', 'Beginner Tier'),
    level('8o X', 'Someone', '39641092', '🔒'),
    level('aether', 'A', '77570274'),
    level('Duplication', 'Zeptoz & more', '88577065'),
    level('Duplication', 'Zeptoz & more', '88577065'),
    level('No ID yet', 'Nobody', ''),
    section('2', 'Insane Tier'),
    level('aether', 'A', '77570274'),
    level('ROCKBOTTOM', 'B', '122196131', '🪨'),
    ['?', '| Not enough levels for you?', ''],
    ['🔗', 'Pending Levels', 'link', '', '', '', '', '']
];

test('a tab keeps its tiers in sheet order, every level row whatever its marker, and IDs as numbers', () => {
    const { tiers, levels } = parseTab(rows);
    assert.deepEqual(tiers, [UNRANKABLE, 'Beginner', 'Insane']);
    assert.deepEqual(levels, [
        [56916170, 'Bang Gang', 'DanZmeN', 0],
        [39641092, '8o X', 'Someone', 1],
        [88577065, 'Duplication', 'Zeptoz & more', 1],
        [null, 'No ID yet', 'Nobody', 1],
        [122196131, 'ROCKBOTTOM', 'B', 2]
    ]);
});

test('an ID listed under two tiers is ambiguous and left out, while a repeat in the same tier counts once', () => {
    const { levels } = parseTab(rows);
    assert.equal(levels.filter(([id]) => id == 77570274).length, 0);
    assert.equal(levels.filter(([id]) => id == 88577065).length, 1);
});

test('sections that are not tiers, such as shortcuts and links to other sheets, add no levels', () => {
    const { levels } = parseTab(rows);
    assert.ok(!levels.some(([, name]) => ['Beginner', 'Pending Levels', 'Fuck'].includes(name)));
});

test('a tab whose header row changed is rejected instead of being read with the wrong columns', () => {
    assert.throws(() => parseTab([['👁️', 'Name', 'Creator', '', '', '', '', 'ID'], ...rows.slice(1)]), /Unexpected header row/);
    assert.throws(() => parseTab([[...HEADER.slice(0, 7), 'Level ID'], ...rows.slice(1)]), /Unexpected header row/, 'the ID column moved');
    assert.throws(() => parseTab([]), /Unexpected header row/);
});

const html = `<style>.s2{background-color:#ffffff;color:#000000;}.s27{background-color:#000000;color:#ff0000;}.s40{background-color:#4A86E8;color:#000000;}
.s41{background-color:#ffffff;color:#000000;}.s50{background-color:#ff0000;color:#000000;}.s51{background-color:#ea9999;}</style><table>
<tr><th>1</th><td class="s2">21</td><td class="s2">| <span style="font-family:Pacifico">Fuck</span></td><td class="freezebar-cell"></td></tr>
<tr><th>2</th><td class="s2"><a href="#">▶️</a></td><td class="s27">Bang Gang</td><td class="freezebar-cell"></td><td class="s2">DanZmeN</td></tr>
<tr><th>3</th><td class="s2">285</td><td class="s2">| Beginner Tier</td></tr>
<tr><th>4</th><td class="s2">▶️</td><td class="s40">8o X</td></tr>
<tr><th>5</th><td class="s2">▶️</td><td class="s40">Duplication</td></tr>
<tr><th>6</th><td class="s2">▶️</td><td class="s41">Placeholder</td></tr>
<tr><th>6</th><td class="s2">▶️</td><td class="s41">Placeholder 2</td></tr>
<tr><th>6</th><td class="s2">▶️</td><td class="s41">Placeholder 3</td></tr>
<tr><th>7</th><td class="s2">91</td><td class="s2">| Insane Tier</td></tr>
<tr><th>8</th><td class="s2">▶️</td><td class="s50">ROCKBOTTOM</td></tr>
<tr><th>9</th><td class="s2">▶️</td><td class="s51">Odd one</td></tr>
<tr><th>10</th><td class="s2">▶️</td><td class="s50">Another</td></tr>
<tr><th>11</th><td class="s2">?</td><td class="s2">| Not enough levels for you?</td></tr>
<tr><th>12</th><td class="s2">🔗</td><td class="s51">Pending Levels</td></tr></table>`;

test('each tier takes the color most of its level names are painted with, ignoring white and non-tier sections', () => {
    assert.deepEqual([...tierColors(html)], [[UNRANKABLE, '#000000'], ['Beginner', '#4a86e8'], ['Insane', '#ff0000']]);
    assert.deepEqual([...tierColors('')], []);
});

test('a built tab carries its update time, colored tiers and levels', () => {
    const tab = buildTab(parseTab(rows), tierColors(html), 3, '2026-11-29T00:00:00.000Z');
    assert.equal(tab.updated, '2026-11-29T00:00:00.000Z');
    assert.deepEqual(tab.tiers, [{ name: UNRANKABLE, color: '#000000' }, { name: 'Beginner', color: '#4a86e8' }, { name: 'Insane', color: '#ff0000' }]);
    assert.equal(tab.levels.length, 5);
});

test('a tab with too few levels or a tier without a color is rejected', () => {
    assert.throws(() => buildTab(parseTab(rows), tierColors(html), 6, 'now'), /Only 5 levels; expected at least 6/);
    const colors = tierColors(html);
    colors.delete('Insane');
    assert.throws(() => buildTab(parseTab(rows), colors, 1, 'now'), /No color for Insane/);
});

test('a failed tab keeps its previous copy without touching the other, and a tab with no copy at all fails the build', () => {
    const fresh = { updated: 'new' }, old = { classic: { updated: 'old classic' }, platform: { updated: 'old platform' } };
    assert.deepEqual(mergeTabs({ classic: fresh, platform: Error('HTTP 500') }, old), { classic: fresh, platform: old.platform });
    assert.deepEqual(mergeTabs({ classic: Error('changed'), platform: fresh }, old), { classic: old.classic, platform: fresh });
    assert.throws(() => mergeTabs({ classic: fresh, platform: Error('HTTP 500') }, {}), /No NLW data for the platform tab/);
});

test('only the Classic and Platformer tabs are read', () => {
    assert.deepEqual(Object.fromEntries(Object.entries(TABS).map(([kind, tab]) => [kind, tab.gid])), { classic: '0', platform: '339121001' });
});
