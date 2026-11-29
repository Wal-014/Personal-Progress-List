/**
 * NLW tier readouts in the level form and the level details: a chip in the tier's sheet color with the tier written out,
 * a dash when the level is not on its mode's tab, and a status while the snapshot is loading or could not be loaded.
 */

/** The snapshot is requested once per visit, when a readout first needs it; the readouts on screen repaint when it answers. */
let nlwRequested = false;

function requestNlwTiers() {
    if (nlwRequested)
        return;
    nlwRequested = true;
    loadNlw().then(paintNlwReadouts);
}

function nlwReadout(level) {
    const tier = nlwTier(level);
    if (tier === undefined) {
        requestNlwTiers();
        return `<span class=nlw-state>${t(nlwUnavailable() ? 'nlwUnavailable' : 'nlwLoading')}</span>`;
    }
    if (!tier)
        return '—';
    // The sheet's own name for the levels it cannot rank is not shown as a label.
    const name = tier.name == 'Fuck' ? t('nlwUnrankable') : tier.name;
    return `<span class=nlw-tier data-tier-color="${escapeHtml(tier.color)}">${escapeHtml(name)}</span>`;
}

/** The level a form describes, from the fields the level search fills in. */
const nlwFormLevel = form => ({ levelId: form.elements.lid.value, name: form.elements.name.value, creator: form.elements.creator.value || null,
    diff: form.elements.diff.value || null, rating: form.elements.rating.value || null, kind: form.elements.kind.value });

function fillNlwTier(form) {
    form.elements.nlw.innerHTML = nlwReadout(nlwFormLevel(form));
}

function paintNlwReadouts() {
    const detailValue = qs('#nlw-detail'), level = selectedListLevel(), output = qs('#fm-nlw');
    if (detailValue && level)
        detailValue.innerHTML = nlwReadout(level);
    if (output)
        fillNlwTier(output.form);
}
