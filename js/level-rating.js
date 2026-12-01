/** Level rating: four scored criteria and the overall rating they produce. */

const RATING_PARTS = ['gameplay', 'creativity', 'song', 'decoration'];

/** A score from 0 to 10 with one decimal, or null when there is none. 0 is a real score. */
function ratingScore(value) {
    const score = value == null || value === '' ? NaN : Number(value);
    return Number.isFinite(score) ? Math.round(Math.max(0, Math.min(10, score)) * 10) / 10 : null;
}

const ratedParts = parts => RATING_PARTS.filter(part => parts[part] != null);
const ratingComplete = parts => ratedParts(parts).length == RATING_PARTS.length;

/** The equal-weight mean. Adding whole tenths keeps binary rounding out of the result. */
const ratingMean = parts => RATING_PARTS.reduce((sum, part) => sum + Math.round(parts[part] * 10), 0) / (10 * RATING_PARTS.length);

/**
 * The overall rating that goes with the criteria: their mean once all four are scored, never a partial one.
 * A rating saved before the criteria existed stays until then; one calculated from them goes away when they stop being complete.
 */
function overallRating(parts, saved) {
    if (ratingComplete(parts))
        return ratingMean(parts);
    return ratingComplete(saved) || typeof saved.lik != 'number' ? null : saved.lik;
}

/** Cleans the criteria of saved, imported or synced data and keeps a complete breakdown and its overall rating in agreement. True when the level changed. */
function cleanLevelRating(level) {
    const clean = Object.fromEntries(RATING_PARTS.filter(part => level[part] !== undefined).map(part => [part, ratingScore(level[part])]));
    if (ratingComplete(clean))
        clean.lik = ratingMean(clean);
    const changed = Object.keys(clean).filter(field => level[field] !== clean[field]);
    Object.assign(level, clean);
    return changed.length > 0;
}
