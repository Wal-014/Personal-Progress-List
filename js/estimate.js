/**
 * Personal difficulty estimate: which completed levels of a mode took a similar number of attempts and play time.
 *
 * Each metric is compared by ratio (the difference of its logarithms), so twice the attempts counts as much as twice the play time
 * whatever their units, and both weigh the same. A missing value is never read as zero: levels without both metrics are not references.
 */

/** Fewer references than this cannot support an estimate. */
const ESTIMATE_MIN_REFERENCES = 3;

/** Fewer references than this only support a low-confidence one. */
const ESTIMATE_GOOD_REFERENCES = 8;

/** References shown at once. */
const ESTIMATE_PAGE = 5;

const isMetric = value => Number.isFinite(value) && value >= 0;

const levelMetrics = level => ({ attempts: totalAttempts(level), seconds: totalSeconds(level) });

const hasBothMetrics = ({ attempts, seconds }) => isMetric(attempts) && isMetric(seconds);

const metricDistance = (a, b) => Math.hypot(Math.log1p(a.attempts) - Math.log1p(b.attempts), Math.log1p(a.seconds) - Math.log1p(b.seconds));

/** How demanding both metrics are together; it only tells higher references from lower ones. */
const metricSize = ({ attempts, seconds }) => Math.log1p(attempts) + Math.log1p(seconds);

/** Levels of the mode with both metrics recorded, without the level being estimated, closest to the target first. */
function estimateReferences(levels, kind, targetId, target) {
    return levels.filter(level => level.kind == kind && level.id !== targetId)
        .map(level => ({ level, ...levelMetrics(level) }))
        .filter(hasBothMetrics)
        .map(reference => ({ ...reference, distance: metricDistance(reference, target) }))
        .sort((a, b) => a.distance - b.distance || a.level.name.localeCompare(b.level.name));
}

/** The closest references and, apart from them, the rest with higher and with lower metrics, each group closest first. */
function estimateGroups(references, target) {
    const rest = references.slice(ESTIMATE_PAGE), size = metricSize(target);
    return {
        closest: references.slice(0, ESTIMATE_PAGE),
        higher: rest.filter(reference => metricSize(reference) >= size),
        lower: rest.filter(reference => metricSize(reference) < size)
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
