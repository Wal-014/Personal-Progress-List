/** Placing the estimated level: its whole ranking as the reference, the position the user chooses in it and the way to its list. */

/** The position the user typed or picked, or the suggested one until then. It stays while the ranking is browsed. */
function estimatePosition(suggestion, maximum) {
    const { position } = ui.estimate;
    return position !== '' ? position : suggestion ? String(Math.min(suggestion.position, maximum)) : '';
}

/** The chosen position as a place of the target's list, or null while the field holds anything else. */
function chosenEstimatePosition(level, closest) {
    const maximum = maxRankPosition(level.kind, level.id);
    const position = Number(estimatePosition(suggestedPosition(closest, personalRanks(level.kind)), maximum));
    return Number.isInteger(position) && position >= 1 && position <= maximum ? position : null;
}

function estimateSuggestionText(suggestion) {
    if (!suggestion)
        return t('estNoRanks');
    return t(suggestion.from == suggestion.to ? 'estRankOne' : 'estRankRange').replace('{from}', suggestion.from).replace('{to}', suggestion.to);
}

/** Where the position puts the level, named by the levels it ends up between, so the insertion is never ambiguous. */
function estimatePlacementText(level, position) {
    if (position == null)
        return '';
    const { above, below } = placementNeighbours(rankedIds(level.kind), level.id, position);
    const key = above && below ? 'estGoesBetween' : below ? 'estGoesFirst' : above ? 'estGoesLast' : 'estGoesOnly';
    return t(key).replace('{n}', position).replace('{above}', () => above && findLevel(above).name).replace('{below}', () => below && findLevel(below).name);
}

/** Shortcuts to the most similar ranked levels, and the similar ones that have no place to jump to. */
function estimateShortcutBar(closest, ranks) {
    const shortcuts = estimateShortcuts(closest, ranks), unplaced = closest.filter(reference => !ranks.has(reference.level.id));
    const label = ({ from, to }) => from == to ? '#' + from : `#${from}–${to}`;
    const jump = shortcut => `<button type=button class=xs-txt data-act=estimate-jump data-v=${shortcut.from} data-to=${shortcut.to}><b>${label(shortcut)}</b><span class=nm>${escapeHtml(shortcut.levels.map(reference => reference.name).join(', '))}</span></button>`;
    const jumps = shortcuts.length ? `<div class=estimate-shortcuts role=group aria-labelledby=est-jump-label><span id=est-jump-label class=by>${t('estJumpTo')}</span>${shortcuts.map(jump).join('')}</div>` : '';
    return jumps + (unplaced.length ? `<p class=by>${t('estSimilarUnplaced').replace('{names}', () => unplaced.map(reference => escapeHtml(reference.level.name)).join(', '))}</p>` : '');
}

/** A ranked level of the target's list. Picking it gives the target its position; the target itself and read-only profiles only show it. */
function estimateRankingCard(level, rank, { target, similar, chosen }) {
    const classes = `obj stat-card estimate-card${similar ? ' is-similar' : ''}${target ? ' is-target' : ''}${chosen ? ' is-chosen' : ''}`;
    const note = target ? t('estThisMark') : similar ? t('estSimilarMark') : '';
    const body = statCardBody(level, '#' + rank) + (note ? `<span class=estimate-note>${note}</span>` : '');
    const shown = target || !canEdit() ? `<div class="${classes}"${statCardThumbnail(level)}>${body}</div>`
        : `<button type=button class="${classes}" data-act=estimate-use data-v=${rank} aria-pressed=${chosen}${statCardThumbnail(level)}>${body}</button>`;
    return `<li data-rank=${rank}>${shown}</li>`;
}

/** A level outside the ranking can also go after its last level, where there is no card to pick. */
const estimateEndSlot = (position, chosen) => `<li data-rank=${position}><button type=button class="estimate-end${chosen ? ' is-chosen' : ''}" data-act=estimate-use data-v=${position} aria-pressed=${chosen}>${t('estAtEnd').replace('{n}', position)}</button></li>`;

/** The whole ranking of the target's mode in its own order, with the most similar levels marked and the chosen position picked. */
function estimateRanking({ level, closest }) {
    const ids = rankedIds(level.kind), maximum = maxRankPosition(level.kind, level.id), similar = new Set(closest.map(reference => reference.level.id));
    const chosen = canEdit() ? chosenEstimatePosition(level, closest) : null;
    const cards = ids.map((id, index) => estimateRankingCard(findLevel(id), index + 1, { target: id === level.id, similar: similar.has(id), chosen: index + 1 === chosen }));
    if (canEdit() && maximum > ids.length)
        cards.push(estimateEndSlot(maximum, chosen === maximum));
    const title = t('estRanking').replace('{kind}', t(level.kind));
    const ranking = cards.length ? `<ol class=stat-cards>${cards.join('')}</ol>` : `<p class=by>${t('estNoRanked').replace('{kind}', t(level.kind))}</p>`;
    return `<h3>${title}</h3>${estimateShortcutBar(closest, personalRanks(level.kind))}<div class=estimate-ranking role=region aria-label="${escapeHtml(title)}" tabindex=0>${ranking}</div>`;
}

/** What placing does: over a level form it fills the form's position; a saved level moves or is placed; a new one is offered to its list. */
function estimatePlaceCopy(level, ranks) {
    if (ui.estimate.form)
        return { title: t('estFormPlace'), action: t('estDoUse') };
    if (isOwnLevel(level))
        return { title: t('estPlace'), action: t(ranks.has(level.id) ? 'estDoMove' : 'estDoPlace') };
    return { title: t('estAddAsk').replace('{kind}', t(level.kind)), note: t('estAddText'), action: t('estDoAdd') };
}

/** Position field, where it puts the level and the action, for a level with references. Read-only profiles have none. */
function estimatePlace({ level, closest }) {
    if (!closest || !canEdit())
        return '';
    const ranks = personalRanks(level.kind), maximum = maxRankPosition(level.kind, level.id);
    const suggestion = suggestedPosition(closest, ranks), { title, note, action } = estimatePlaceCopy(level, ranks);
    return `<form id=estimate-place class=estimate-place><h3>${title}</h3>${note ? `<p class=by>${note}</p>` : ''}<p class=by>${estimateSuggestionText(suggestion)} ${t('estPickHint')}</p><div><label for=est-position>${t('pos')}</label><input id=est-position name=position type=number min=1 max=${maximum} step=1 required inputmode=numeric aria-describedby="est-position-hint est-position-place" value="${escapeHtml(estimatePosition(suggestion, maximum))}"><small id=est-position-hint class=by>${rankPositionHint(maximum)}</small></div><p id=est-position-place class=estimate-placement>${escapeHtml(estimatePlacementText(level, chosenEstimatePosition(level, closest)))}</p><button type=submit class=pri>${action}</button></form>`;
}

const estimateScrollBehavior = () => prefersReducedMotion() ? 'instant' : 'smooth';

/** Scrolls the ranking, and only the ranking, so the card of the rank sits in its middle. */
function scrollEstimateRanking(rank, behavior) {
    const pane = estimateNode('.estimate-ranking'), row = pane?.querySelector(`[data-rank="${rank}"]`);
    if (row)
        pane.scrollTo({ top: row.offsetTop - (pane.clientHeight - row.offsetHeight) / 2, behavior });
}

/** Marks the card of the chosen position and says where it puts the level, without rebuilding the ranking or losing its scroll. */
function syncEstimateChoice() {
    const result = estimateResult();
    if (!result.closest || !canEdit())
        return null;
    const position = chosenEstimatePosition(result.level, result.closest);
    for (const pick of estimateNode('.estimate-ranking')?.querySelectorAll('.estimate-card, .estimate-end') ?? []) {
        const chosen = Number(pick.parentElement.dataset.rank) === position;
        pick.classList.toggle('is-chosen', chosen);
        if (pick.matches('button'))
            pick.setAttribute('aria-pressed', String(chosen));
    }
    const placement = estimateNode('#est-position-place');
    if (placement)
        placement.textContent = estimatePlacementText(result.level, position);
    return position;
}

/** Brings the chosen position into view after the ranking is drawn again. */
function revealEstimateChoice() {
    const position = syncEstimateChoice();
    if (position)
        scrollEstimateRanking(position, 'instant');
}

/** A card or the end slot was picked: its position goes into the field, and the focus stays in the ranking for more browsing. */
function useEstimatePosition(rank) {
    ui.estimate.position = String(rank);
    estimateNode('#est-position').value = rank;
    syncEstimateChoice();
}

/** A typed position picks its card and brings it into view. */
function setEstimatePosition(value) {
    ui.estimate.position = value;
    const position = syncEstimateChoice();
    if (position)
        scrollEstimateRanking(position, estimateScrollBehavior());
}

/** A shortcut shows its levels in the middle of the ranking and marks them for a moment; it stays marked as the one in view. */
function jumpToEstimateRank(shortcut) {
    const from = Number(shortcut.dataset.v), to = Number(shortcut.dataset.to);
    for (const button of estimateNode('.estimate-shortcuts').querySelectorAll('[data-act=estimate-jump]'))
        button === shortcut ? button.setAttribute('aria-current', 'true') : button.removeAttribute('aria-current');
    scrollEstimateRanking(Math.round((from + to) / 2), estimateScrollBehavior());
    for (const row of estimateNode('.estimate-ranking').querySelectorAll('[data-rank]')) {
        const shown = row.firstElementChild, rank = Number(row.dataset.rank);
        shown.classList.remove('is-flash');
        if (rank >= from && rank <= to) {
            // Reading the layout restarts the animation on a card that was already marked.
            void shown.offsetWidth;
            shown.classList.add('is-flash');
        }
    }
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
