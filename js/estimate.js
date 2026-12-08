/**
 * Personal difficulty estimate: which completed levels of a mode took a similar number of attempts and play time.
 *
 * Each metric is compared by ratio (the difference of its logarithms), so twice the attempts counts as much as twice the play time
 * whatever their units, and both weigh the same. The estimate uses the metrics the target has, one or both. A missing value is
 * never read as zero: a level without one of those metrics is not a reference.
 */

/** Fewer references than this cannot support an estimate. */
const ESTIMATE_MIN_REFERENCES = 3;

/** Fewer references than this only support a low-confidence one. */
const ESTIMATE_GOOD_REFERENCES = 8;

/** The most similar references: the suggestion and the shortcuts into the ranking come from them. */
const ESTIMATE_CLOSEST = 5;

const METRICS = ['attempts', 'seconds'];

const isMetric = value => Number.isFinite(value) && value >= 0;

const levelMetrics = level => ({ attempts: totalAttempts(level), seconds: totalSeconds(level) });

/** The metrics an estimate of the target can use: those it has. */
const usedMetrics = target => METRICS.filter(metric => isMetric(target[metric]));

const metricDistance = (a, b, metrics = METRICS) => Math.hypot(...metrics.map(metric => Math.log1p(a[metric]) - Math.log1p(b[metric])));

/** Levels of the mode with the target's metrics recorded, without the level being estimated, closest to the target first. */
function estimateReferences(levels, kind, targetId, target) {
    const metrics = usedMetrics(target);
    return levels.filter(level => level.kind == kind && level.id !== targetId)
        .map(level => ({ level, ...levelMetrics(level) }))
        .filter(reference => metrics.every(metric => isMetric(reference[metric])))
        .map(reference => ({ ...reference, distance: metricDistance(reference, target, metrics) }))
        .sort((a, b) => a.distance - b.distance || a.level.name.localeCompare(b.level.name));
}

/** The ranks of the closest references: the span they cover and the one of the most similar level, or null when none is ranked. */
function suggestedPosition(closest, ranks) {
    const found = closest.map(({ level }) => ranks.get(level.id)).filter(Boolean);
    return found.length ? { position: found[0], from: Math.min(...found), to: Math.max(...found) } : null;
}

/** Jump points to the closest ranked references in rank order. References on consecutive ranks sit together in the list, so they share one. */
function estimateShortcuts(closest, ranks) {
    const ranked = closest.filter(({ level }) => ranks.has(level.id)).map(({ level }) => ({ rank: ranks.get(level.id), level })).sort((a, b) => a.rank - b.rank);
    return ranked.reduce((shortcuts, { rank, level }) => {
        const last = shortcuts.at(-1);
        if (last?.to == rank - 1) {
            last.to = rank;
            last.levels.push(level);
        }
        else
            shortcuts.push({ from: rank, to: rank, levels: [level] });
        return shortcuts;
    }, []);
}

/** The ranked levels that a level placed at the position ends up between, once it has left its own place. */
function placementNeighbours(ids, targetId, position) {
    const others = ids.filter(id => id !== targetId);
    return { above: others[position - 2] ?? null, below: others[position - 1] ?? null };
}
