/**
 * Runs of an in-progress wishlist level: attempts that went from one percentage to another, kept as distinct ranges with a count.
 * The progress bar shows the runs that extend the best coverage of the level, after the progress from 0% (the item's pct).
 */

/** Distinct ranges a level can keep; the database enforces the same bound. */
const RUNS_LIMIT = 200;

/** Highest count of one range. */
const RUN_COUNT_MAX = 1000000;

const isRunPercent = value => Number.isInteger(value) && value >= 0 && value <= 100;

const isValidRun = run => !!run && typeof run == 'object' && isRunPercent(run.from) && isRunPercent(run.to) && run.from < run.to
    && Number.isInteger(run.count) && run.count >= 1 && run.count <= RUN_COUNT_MAX;

/** Valid runs only, one record per range (repeated ranges add their counts), within the limit; anything else is dropped. */
function cleanRuns(runs) {
    if (!Array.isArray(runs))
        return [];
    const byRange = new Map();
    for (const run of runs.filter(isValidRun)) {
        const key = run.from + '-' + run.to, kept = byRange.get(key);
        if (kept)
            kept.count = Math.min(RUN_COUNT_MAX, kept.count + run.count);
        else if (byRange.size < RUNS_LIMIT)
            byRange.set(key, { from: run.from, to: run.to, count: run.count });
    }
    return [...byRange.values()];
}

const findRun = (item, from, to) => (item.runs || []).find(run => run.from == from && run.to == to);

/**
 * Records one run: the same range again counts once more, a new range is added while there is room.
 * A run from 0% raises the progress from 0% when it goes further, and never lowers it. Returns false when the limit leaves no room.
 */
function recordRun(item, from, to) {
    const run = findRun(item, from, to);
    if (run)
        run.count = Math.min(RUN_COUNT_MAX, run.count + 1);
    else if ((item.runs || []).length >= RUNS_LIMIT)
        return false;
    else
        item.runs = [...(item.runs || []), { from, to, count: 1 }];
    if (from == 0 && to > (item.pct ?? 0))
        item.pct = to;
    return true;
}

/** Takes back one run of a range, or the whole range; other ranges and the progress from 0% stay as they are. */
function removeRun(item, from, to, all) {
    const run = findRun(item, from, to);
    if (!run)
        return;
    if (all || run.count == 1)
        item.runs = item.runs.filter(entry => entry !== run);
    else
        run.count--;
}

/** Among the runs that can extend the coverage, the one that reaches furthest; equal ends prefer the earlier start. */
const furthestRun = runs => runs.reduce((best, run) => !best || run.to > best.to || (run.to == best.to && run.from < best.from) ? run : best, null);

/**
 * The bar's segments, left to right: the progress from 0%, then each run that extends the covered stretch the furthest from its end.
 * When no run reaches the end, a gap stays and a new stretch starts at the earliest run after it. A run shows only the part it adds.
 * Runs from 0% are drawn by the progress from 0%; runs that add nothing are left out of the bar but stay in the history.
 */
function coverageSegments(pct, runs) {
    const segments = [], rest = (runs || []).filter(run => run.from > 0);
    let end = pct ?? 0;
    if (end > 0)
        segments.push({ from: 0, to: end, run: null });
    for (;;) {
        const extending = furthestRun(rest.filter(run => run.from <= end && run.to > end));
        const next = extending || rest.filter(run => run.from > end).sort((a, b) => a.from - b.from || b.to - a.to)[0];
        if (!next)
            return segments;
        segments.push({ from: Math.max(next.from, end), to: next.to, run: next });
        end = next.to;
    }
}

/** Sets how many times a recorded range was reached; its start, its end and the progress from 0% stay. False for an unknown range or a count out of bounds. */
function setRunCount(item, from, to, count) {
    const run = findRun(item, from, to);
    if (!run || !Number.isInteger(count) || count < 1 || count > RUN_COUNT_MAX)
        return false;
    run.count = count;
    return true;
}

/** Colours the bar tells runs apart with; the stylesheet defines one per slot. */
const RUN_COLORS = 8;

/**
 * A colour slot per run that stays with its range. In recording order each run takes the first free slot from one its start and end
 * pick, so a new run never recolours the others and up to RUN_COLORS runs never share one; past that, colours repeat.
 */
function runColorSlots(runs) {
    const slots = new Map(), used = new Set();
    for (const run of runs || []) {
        const start = (run.from * 31 + run.to) % RUN_COLORS;
        const free = Array.from({ length: RUN_COLORS }, (_, step) => (start + step) % RUN_COLORS).find(slot => !used.has(slot));
        slots.set(run, free ?? start);
        used.add(free ?? start);
    }
    return slots;
}
