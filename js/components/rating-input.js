/** The level rating in the level form and the level details: its four criteria and the read-only overall rating. */

/** The mean of four one-decimal scores has up to three decimals. */
const formatOverallRating = value => value.toLocaleString(ui.lang, { maximumFractionDigits: 3 });

/** Says when the overall rating is not calculated from the criteria: it was saved before they existed, or some are missing. */
function ratingState(parts, overall) {
    const rated = ratedParts(parts).length;
    if (ratingComplete(parts) || (!rated && overall == null))
        return '';
    const state = t(overall == null ? 'ratingIncomplete' : 'ratingLegacy');
    return rated ? `${state} · ${rated}/${RATING_PARTS.length}` : state;
}

const overallRatingText = overall => overall == null ? '—' : formatOverallRating(overall);

/** The saved overall rating travels with the form only while it is not calculated, so an incomplete breakdown can fall back to it. */
function ratingInput(level) {
    const saved = overallRating({}, level);
    const overall = overallRating(level, level);
    const inputs = RATING_PARTS.map(part => formField(part, level[part], 'number', 'min=0 max=10 step=0.1 inputmode=decimal data-rating-part=1')).join('');
    return `<div class=rating-input role=group aria-labelledby=fm-rating-label><div class=rating-head><div class=field-head><span class=lab id=fm-rating-label>${t('lik')}</span>${helpTip('lik', t('lik'))}</div><output id=fm-lik name=lik aria-labelledby=fm-rating-label data-saved="${escapeHtml(saved)}">${overallRatingText(overall)}</output><small id=fm-rating-state class=by>${ratingState(level, overall)}</small></div><div class=rating-fields>${inputs}</div></div>`;
}

const formRatingParts = form => Object.fromEntries(RATING_PARTS.map(part => [part, ratingScore(form.elements[part].value)]));

/** Recalculates the overall rating while the criteria are being typed. */
function updateOverallRating(form) {
    const parts = formRatingParts(form), output = form.elements.lik;
    const overall = overallRating(parts, { lik: output.dataset.saved === '' ? null : Number(output.dataset.saved) });
    output.value = overallRatingText(overall);
    qs('#fm-rating-state').textContent = ratingState(parts, overall);
}

/** The rating tile of the level details, or nothing when no score was recorded. */
function ratingDetail(level) {
    const overall = typeof level.lik == 'number' ? level.lik : null;
    if (overall == null && !ratedParts(level).length)
        return '';
    const state = ratingState(level, overall);
    const score = overall == null ? `<b>${overallRatingText(overall)}</b>` : meter(overall, formatOverallRating);
    const criterion = part => `<div><dt>${t(part)}</dt><dd>${level[part] == null ? '—' : escapeHtml(formatRating(level[part]))}</dd></div>`;
    return `<div class="st rating-detail"><small>${t('lik')}</small>${score}${state ? `<small class=rating-state>${state}</small>` : ''}${ratedParts(level).length ? `<dl>${RATING_PARTS.map(criterion).join('')}</dl>` : ''}</div>`;
}
