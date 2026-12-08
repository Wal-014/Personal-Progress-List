import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const plain = value => JSON.parse(JSON.stringify(value));
const { app } = loadScripts(['js/wishlist-runs.js']);
const runs = (...ranges) => ranges.map(([from, to, count = 1]) => ({ from, to, count }));
/** The bar as [start, end, the run's own range or 'base'] triples. */
const bar = (pct, list) => plain(app('coverageSegments')(pct, list).map(({ from, to, run }) => [from, to, run ? `${run.from}-${run.to}` : 'base']));

test('example A: two runs complete each other after the progress from 0%, without counting overlaps twice', () => {
    assert.deepEqual(bar(43, runs([29, 80], [64, 100])), [[0, 43, 'base'], [43, 80, '29-80'], [80, 100, '64-100']]);
});

test('example B: the chain follows the furthest runs, and stronger runs replace weaker ones in the bar only', () => {
    const history = runs([22, 27], [25, 70], [69, 76], [75, 98], [90, 100]);
    assert.deepEqual(bar(23, history), [[0, 23, 'base'], [23, 27, '22-27'], [27, 70, '25-70'], [70, 76, '69-76'], [76, 98, '75-98'], [98, 100, '90-100']]);
    history.push(...runs([21, 42]));
    assert.deepEqual(bar(23, history), [[0, 23, 'base'], [23, 42, '21-42'], [42, 70, '25-70'], [70, 76, '69-76'], [76, 98, '75-98'], [98, 100, '90-100']]);
    history.push(...runs([69, 97]));
    assert.deepEqual(bar(23, history), [[0, 23, 'base'], [23, 42, '21-42'], [42, 70, '25-70'], [70, 97, '69-97'], [97, 100, '90-100']]);
    assert.equal(history.length, 7, 'the bar never drops a run from the history');
});

test('example C: a gap stays uncovered, a run after it starts its own stretch, and nothing is implied past the last run', () => {
    assert.deepEqual(bar(27, runs([30, 40])), [[0, 27, 'base'], [30, 40, '30-40']]);
    assert.deepEqual(bar(10, runs([50, 60], [20, 30], [55, 90])), [[0, 10, 'base'], [20, 30, '20-30'], [50, 60, '50-60'], [60, 90, '55-90']]);
});

test('contained, non-extending and 0% runs stay out of the bar; equal ends prefer the earlier start', () => {
    assert.deepEqual(bar(50, runs([10, 40], [20, 50], [0, 30], [0, 70])), [[0, 50, 'base']]);
    assert.deepEqual(bar(0, runs([30, 60], [10, 60])), [[10, 60, '10-60']]);
    assert.deepEqual(bar(20, runs([15, 60], [5, 60])), [[0, 20, 'base'], [20, 60, '5-60']]);
    assert.deepEqual(bar(undefined, []), []);
    assert.deepEqual(bar(null, undefined), []);
    assert.deepEqual(bar(100, runs([40, 100])), [[0, 100, 'base']]);
});

test('a run that starts exactly where the coverage ends continues it, and runs from 0% never draw over the progress from 0%', () => {
    assert.deepEqual(bar(43, runs([43, 80], [80, 90])), [[0, 43, 'base'], [43, 80, '43-80'], [80, 90, '80-90']]);
    assert.deepEqual(bar(40, runs([0, 70])), [[0, 40, 'base']], 'a longer run from 0% than the progress is drawn only through the progress');
    assert.deepEqual(bar(0, runs([0, 70], [60, 80])), [[60, 80, '60-80']]);
});

test('changing the progress from 0% recalculates the chain', () => {
    const history = runs([29, 80], [64, 100], [85, 95]);
    assert.deepEqual(bar(20, history), [[0, 20, 'base'], [29, 80, '29-80'], [80, 100, '64-100']]);
    assert.deepEqual(bar(70, history), [[0, 70, 'base'], [70, 100, '64-100']]);
    assert.deepEqual(bar(90, history), [[0, 90, 'base'], [90, 100, '64-100']]);
});

test('recording the same range again counts it; a different start or end is another record', () => {
    const item = { pct: 10 };
    for (const [from, to] of [[29, 80], [29, 80], [29, 81], [30, 80], [29, 80]])
        assert.equal(app('recordRun')(item, from, to), true);
    assert.deepEqual(plain(item.runs), runs([29, 80, 3], [29, 81], [30, 80]));
    assert.equal(item.pct, 10);
});

test('a run from 0% raises the progress from 0% only when it goes further, and stays in the history', () => {
    const item = { pct: 43 };
    app('recordRun')(item, 0, 30);
    assert.equal(item.pct, 43);
    app('recordRun')(item, 0, 60);
    assert.equal(item.pct, 60);
    app('recordRun')(item, 0, 60);
    assert.deepEqual(plain(item.runs), runs([0, 30], [0, 60, 2]));
    const fresh = {};
    app('recordRun')(fresh, 0, 100);
    assert.equal(fresh.pct, 100, 'a run from 0% to 100% is still not a completion; only the progress moves');
    assert.equal(fresh.status, undefined);
    app('recordRun')(fresh, 0, 1);
    assert.equal(fresh.pct, 100);
});

test('removing takes back one run or the whole range and leaves the others and the progress alone', () => {
    const item = { pct: 50, runs: runs([0, 50, 2], [29, 80, 3], [40, 90]) };
    app('removeRun')(item, 29, 80);
    assert.deepEqual(plain(item.runs), runs([0, 50, 2], [29, 80, 2], [40, 90]));
    app('removeRun')(item, 29, 80, true);
    assert.deepEqual(plain(item.runs), runs([0, 50, 2], [40, 90]));
    app('removeRun')(item, 40, 90);
    app('removeRun')(item, 0, 50);
    app('removeRun')(item, 1, 2);
    assert.deepEqual(plain(item.runs), runs([0, 50]));
    assert.equal(item.pct, 50);
});

test('the number of distinct ranges is bounded, while a known range can still be counted', () => {
    const item = { runs: Array.from({ length: 200 }, (_, i) => ({ from: i % 50, to: 51 + Math.floor(i / 50), count: 1 })) };
    assert.equal(app('recordRun')(item, 0, 1), false);
    assert.equal(item.runs.length, 200);
    assert.equal(app('recordRun')(item, 5, 51), true);
    assert.equal(item.runs.find(run => run.from == 5 && run.to == 51).count, 2);
    const full = { runs: [{ from: 1, to: 2, count: 1000000 }] };
    app('recordRun')(full, 1, 2);
    assert.equal(full.runs[0].count, 1000000);
});

test('loading keeps valid runs, merges repeated ranges and drops anything else without touching the rest', () => {
    const clean = list => plain(app('cleanRuns')(list));
    assert.deepEqual(clean(undefined), []);
    assert.deepEqual(clean('29-80'), []);
    assert.deepEqual(clean([{ from: 0, to: 100, count: 1 }, { from: 29, to: 80, count: 2 }, { from: 29, to: 80, count: 3 }]), runs([0, 100], [29, 80, 5]));
    const invalid = [null, 5, [], { from: 30, to: 30, count: 1 }, { from: 40, to: 30, count: 1 }, { from: -1, to: 30, count: 1 }, { from: 0, to: 101, count: 1 },
        { from: 1.5, to: 30, count: 1 }, { from: '1', to: 30, count: 1 }, { from: 1, to: 30, count: 0 }, { from: 1, to: 30, count: 2.5 }, { from: 1, to: 30 }, { from: 1, to: 30, count: 1000001 }];
    assert.deepEqual(clean([...invalid, { from: 1, to: 30, count: 1, extra: true }]), runs([1, 30]));
    assert.deepEqual(clean([{ from: 1, to: 2, count: 999999 }, { from: 1, to: 2, count: 5 }]), runs([1, 2, 1000000]));
    for (const run of invalid)
        assert.deepEqual(clean([run]), [], JSON.stringify(run));
    assert.equal(clean(Array.from({ length: 250 }, (_, i) => ({ from: i % 50, to: 50 + Math.floor(i / 50), count: 1 }))).length, 200);
});

test('a count can be set on a recorded range only, to a whole number in bounds, without touching the range or the progress', () => {
    const item = { pct: 10, runs: runs([0, 40, 2], [29, 80, 3]) };
    assert.equal(app('setRunCount')(item, 29, 80, 7), true);
    assert.equal(app('setRunCount')(item, 0, 40, app('RUN_COUNT_MAX')), true);
    assert.deepEqual(plain(item), { pct: 10, runs: runs([0, 40, app('RUN_COUNT_MAX')], [29, 80, 7]) }, 'a count from 0% leaves the progress alone');
    for (const [from, to, count] of [[29, 81, 4], [29, 80, 0], [29, 80, -1], [29, 80, 1.5], [29, 80, app('RUN_COUNT_MAX') + 1], [29, 80, NaN], [29, 80, '5']])
        assert.equal(app('setRunCount')(item, from, to, count), false, `${from}-${to} ×${count}`);
    assert.deepEqual(plain(item.runs), runs([0, 40, app('RUN_COUNT_MAX')], [29, 80, 7]));
    assert.equal(app('setRunCount')({}, 29, 80, 2), false, 'an item without runs has nothing to count');
});

const slotsOf = list => {
    const slots = app('runColorSlots')(list);
    return list.map(run => slots.get(run));
};

test('each run keeps a colour slot of its own: up to eight runs never share one, and recording another never recolours the rest', () => {
    const list = runs([29, 80], [64, 100], [50, 60], [12, 35], [0, 20], [30, 40], [1, 2], [3, 4]);
    const slots = slotsOf(list);
    assert.equal(new Set(slots).size, 8);
    assert.ok(slots.every(slot => Number.isInteger(slot) && slot >= 0 && slot < app('RUN_COLORS')));
    for (let count = 1; count < list.length; count++)
        assert.deepEqual(slotsOf(list.slice(0, count)), slots.slice(0, count), `${count} runs`);
    assert.equal(slotsOf(runs([29, 80]))[0], 3, 'a run starts from the slot its range picks');
    assert.deepEqual(slotsOf(runs([29, 80], [1, 100], [9, 100])), [3, 4, 5], 'ranges that pick a taken slot move on to the next free one');
    assert.deepEqual(plain(slotsOf(runs([29, 80]))), plain(slotsOf(runs([29, 80]))), 'the same range always gets the same colour');
});

test('past eight runs colours repeat but stay valid, and no runs need no colours', () => {
    const many = runs(...Array.from({ length: 12 }, (_, i) => [i, 50 + i]));
    const slots = slotsOf(many);
    assert.equal(new Set(slots.slice(0, 8)).size, 8);
    assert.ok(slots.every(slot => slot >= 0 && slot < 8));
    assert.equal(app('runColorSlots')(undefined).size, 0);
});
