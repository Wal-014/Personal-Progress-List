/** Compare screen: the comparison stays in view above the levels of the mode, which scroll on their own. */

/** A level that can be compared, as a button that fills or empties a slot. */
function comparisonCard(level, rank, selectedLevels) {
    const slots = selectedLevels.flatMap((chosen, slotIndex) => chosen?.id == level.id ? [slotIndex] : []);
    const badges = slots.length ? `<span class=stat-badges>${slots.map(comparisonBadge).join('')}</span>` : '';
    const position = `${rank ? '#' + rank : `<span aria-label="${t('unplaced')}">—</span>`}${badges}`;
    return `<button type=button class="obj stat-card${slots.map(slotIndex => ' chosen-' + (slotIndex + 1)).join('')}" data-act=compare-pick data-id="${escapeHtml(level.id)}" aria-pressed=${!!slots.length}${statCardThumbnail(level)}>${statCardBody(level, position)}</button>`;
}

/** The levels of the mode in personal ranking order, followed by the unplaced ones by name. */
function comparisonCandidates() {
    const ranks = personalRanks(ui.comparison.kind);
    const last = ranks.size + 1;
    return comparisonModeLevels().map(level => [level, ranks.get(level.id)])
        .sort(([a, rankA = last], [b, rankB = last]) => rankA - rankB || a.name.localeCompare(b.name));
}

function comparisonList() {
    const candidates = comparisonCandidates(), selectedLevels = comparisonLevels();
    if (!candidates.length)
        return `<p class=by>${t('rankingEmptyMode')}</p>`;
    return `<ol class=stat-cards>${candidates.map(([level, rank]) => `<li>${comparisonCard(level, rank, selectedLevels)}</li>`).join('')}</ol>`;
}

function comparisonHtml() {
    return `<div class=compare-bar>${statsSegments('compare-kind', ui.comparison.kind, ['classic', 'platform'].map(kind => [kind, t(kind)]), t('kind'))}${helpTip('compare', t('compare'))}</div>${comparisonPanel()}<div class=compare-list role=region aria-label="${t('compareCandidates')}" tabindex=0>${comparisonList()}</div>`;
}

/** Redraws only the cards that were or are now in a slot: rebuilding a long list would lose the place in it. */
function redrawComparisonCards() {
    const selectedLevels = comparisonLevels(), ranks = personalRanks(ui.comparison.kind);
    for (const button of document.querySelectorAll('.compare-list [data-act=compare-pick]')) {
        const id = button.dataset.id;
        if (button.getAttribute('aria-pressed') == 'true' || selectedLevels.some(level => level?.id == id))
            button.outerHTML = comparisonCard(findLevel(id), ranks.get(id), selectedLevels);
    }
}

/** Shows the chosen levels, keeping the focus and the place in the list. */
function renderComparison() {
    const section = qs('.compare-panel');
    if (!section)
        return;
    const focused = controlSelector(document.activeElement);
    section.outerHTML = comparisonPanel();
    redrawComparisonCards();
    if (focused)
        qs(focused)?.focus({ preventScroll: true });
}

const COMPARE_VIEWS = [['lists', 'compareViewLists'], ['estimate', 'compareViewEstimate']];

/** Compare and Estimate are the screen's two views, so they read as its title: large text labels, not a filter. */
function compareViewSwitch() {
    const view = ([value, label]) => `<button type=button data-act=compare-view data-v=${value} aria-pressed=${ui.compareView == value}>${t(label)}</button>`;
    return `<div class=view-switch role=group aria-label="${t('compare')}">${COMPARE_VIEWS.map(view).join('')}</div>`;
}

function compareScreen() {
    if (!profile.levels.length)
        return canEdit() ? emptyList({ icon: ICONS.navCompare, title: t('emptyListTitle'), text: t('compareEmptyText'), action: 'add' }) : `<p class=by>${t('publicNoLevels')}</p>`;
    return `<div class=compare-screen><div class=compare-views>${compareViewSwitch()}</div>${ui.compareView == 'estimate' ? estimateScreen() : `<div class=compare-lists>${comparisonHtml()}</div>`}</div>`;
}

function setCompareView(view) {
    if (view == ui.compareView)
        return;
    ui.compareView = view;
    ui.comparison.target = null;
    render();
    if (view == 'estimate')
        revealEstimateChoice();
}
