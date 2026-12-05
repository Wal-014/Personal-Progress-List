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

/** References shown at once. */
const ESTIMATE_PAGE = 5;

const METRICS = ['attempts', 'seconds'];

const isMetric = value => Number.isFinite(value) && value >= 0;

const levelMetrics = level => ({ attempts: totalAttempts(level), seconds: totalSeconds(level) });

/** The metrics an estimate of the target can use: those it has. */
const usedMetrics = target => METRICS.filter(metric => isMetric(target[metric]));

const metricDistance = (a, b, metrics = METRICS) => Math.hypot(...metrics.map(metric => Math.log1p(a[metric]) - Math.log1p(b[metric])));

/** How demanding the metrics are together; it only tells higher references from lower ones. */
const metricSize = (values, metrics = METRICS) => metrics.reduce((size, metric) => size + Math.log1p(values[metric]), 0);

/** Levels of the mode with the target's metrics recorded, without the level being estimated, closest to the target first. */
function estimateReferences(levels, kind, targetId, target) {
    const metrics = usedMetrics(target);
    return levels.filter(level => level.kind == kind && level.id !== targetId)
        .map(level => ({ level, ...levelMetrics(level) }))
        .filter(reference => metrics.every(metric => isMetric(reference[metric])))
        .map(reference => ({ ...reference, distance: metricDistance(reference, target, metrics) }))
        .sort((a, b) => a.distance - b.distance || a.level.name.localeCompare(b.level.name));
}

/** The closest references and, apart from them, the rest with higher and with lower metrics, each group closest first. */
function estimateGroups(references, target) {
    const metrics = usedMetrics(target), size = metricSize(target, metrics), rest = references.slice(ESTIMATE_PAGE);
    return {
        closest: references.slice(0, ESTIMATE_PAGE),
        higher: rest.filter(reference => metricSize(reference, metrics) >= size),
        lower: rest.filter(reference => metricSize(reference, metrics) < size)
    };
}

/** The ranks of the closest references: the span they cover and the one of the most similar level, or null when none is ranked. */
function suggestedPosition(closest, ranks) {
    const found = closest.map(({ level }) => ranks.get(level.id)).filter(Boolean);
    return found.length ? { position: found[0], from: Math.min(...found), to: Math.max(...found) } : null;
}

/** Page 0 holds the closest references, positive pages go through the higher ones and negative pages through the lower ones. */
function estimatePage(groups, page) {
    if (!page)
        return groups.closest;
    const start = (Math.abs(page) - 1) * ESTIMATE_PAGE;
    return (page > 0 ? groups.higher : groups.lower).slice(start, start + ESTIMATE_PAGE);
}
