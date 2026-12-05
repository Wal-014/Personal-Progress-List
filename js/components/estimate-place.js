/** Placing the estimated level: the position the user chooses in their ranking and the way to its list. */

/** The position the user typed or picked, or the suggested one until then. It stays while other references are explored. */
function estimatePosition(suggestion, maximum) {
    const { position } = ui.estimate;
    return position !== '' ? position : suggestion ? String(Math.min(suggestion.position, maximum)) : '';
}

function estimateSuggestionText(suggestion) {
    if (!suggestion)
        return t('estNoRanks');
    return t(suggestion.from == suggestion.to ? 'estRankOne' : 'estRankRange').replace('{from}', suggestion.from).replace('{to}', suggestion.to);
}

/** What placing does: over a level form it fills the form's position; a saved level moves or is placed; a new one is offered to its list. */
function estimatePlaceCopy(level, ranks) {
    if (ui.estimate.form)
        return { title: t('estFormPlace'), action: t('estDoUse') };
    if (isOwnLevel(level))
        return { title: t('estPlace'), action: t(ranks.has(level.id) ? 'estDoMove' : 'estDoPlace') };
    return { title: t('estAddAsk').replace('{kind}', t(level.kind)), note: t('estAddText'), action: t('estDoAdd') };
}

/** Position field and action for a level with references. Read-only profiles have none. */
function estimatePlace({ level, groups }) {
    if (!groups || !canEdit())
        return '';
    const ranks = personalRanks(level.kind), maximum = maxRankPosition(level.kind, level.id);
    const suggestion = suggestedPosition(groups.closest, ranks), { title, note, action } = estimatePlaceCopy(level, ranks);
    return `<form id=estimate-place class=estimate-place><h3>${title}</h3>${note ? `<p class=by>${note}</p>` : ''}<p class=by>${estimateSuggestionText(suggestion)}</p><div><label for=est-position>${t('pos')}</label><input id=est-position name=position type=number min=1 max=${maximum} step=1 required inputmode=numeric aria-describedby=est-position-hint value="${escapeHtml(estimatePosition(suggestion, maximum))}"><small id=est-position-hint class=by>${rankPositionHint(maximum)}</small></div><button type=submit class=pri>${action}</button></form>`;
}

function useEstimatePosition(rank) {
    ui.estimate.position = String(rank);
    const input = estimateNode('#est-position');
    input.value = rank;
    input.focus();
}

/** Opens the level's list with the level in view and marked. Phones show the list instead of the level's details, so the new place is visible. */
function revealPlacedLevel(level) {
    closeModal();
    ui.tab = level.kind;
    resetListFilters();
    ui.sel = innerWidth > 900 ? level.id : null;
    ui.edit = 0;
    render();
    const placed = qs(`.lv[data-id="${CSS.escape(level.id)}"]`);
    placed?.classList.add('sel');
    placed?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
    placed?.focus({ preventScroll: true });
    showToast(t('estPlaced').replace('{name}', () => level.name).replace('{n}', rankedIds(level.kind).indexOf(level.id) + 1));
}

/** Moving a level that already has a rank asks first; placing an unplaced one does not change any recorded place of its own. */
async function placeOwnLevel(level, position) {
    const owner = profile, from = personalRanks(level.kind).get(level.id);
    if (from && from != position) {
        const title = t('estMoveConfirm').replace('{name}', () => level.name).replace('{from}', from).replace('{to}', position);
        if (!await showDialog({ title, ok: t('estDoMove') }) || profile !== owner || !canEdit() || !findLevel(level.id))
            return;
    }
    if (from != position) {
        placeInOrder(level, position);
        save();
    }
    revealPlacedLevel(level);
}

/**
 * Opens the normal Add form on the level's list with its details and the chosen position. Attempts and times are left to the user:
 * the totals typed for the estimate say nothing about how they are split.
 */
function addEstimatedLevel(level, position) {
    ui.tab = level.kind;
    resetListFilters();
    ui.sel = null;
    render();
    ACTIONS.add();
    const form = qs('#fm');
    form.dataset.fromEstimate = '1';
    pickLevel(form, level);
    form.elements.pos.value = position;
    form.elements.attN.focus();
}

/** The target is looked up again when the form is sent, so a level added meanwhile is placed instead of duplicated. */
function placeEstimatedLevel(form) {
    const level = estimateTarget();
    if (!canEdit() || !level)
        return;
    const position = Number(form.elements.position.value);
    if (!Number.isInteger(position) || position < 1 || position > maxRankPosition(level.kind, level.id))
        return form.reportValidity();
    if (ui.estimate.form)
        return useFormEstimatePosition(position);
    return isOwnLevel(level) ? placeOwnLevel(level, position) : addEstimatedLevel(level, position);
}
