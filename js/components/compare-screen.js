/** Compare screen: the comparison stays in view above the levels of the mode, which scroll on their own. */

/** A level that can be compared, as a button that fills or empties a slot. */
function comparisonCard(level, rank, selectedLevels) {
    const slots = selectedLevels.flatMap((chosen, slotIndex) => chosen?.id == level.id ? [slotIndex] : []);
    const badges = slots.length ? `<span class=stat-badges>${slots.map(comparisonBadge).join('')}</span>` : '';
    const position = `${rank ? '#' + rank : `<span aria-label="${t('unplaced')}">—</span>`}${badges}`;
    return `<li><button type=button class="obj stat-card${slots.map(slotIndex => ' chosen-' + (slotIndex + 1)).join('')}" data-act=compare-pick data-id="${escapeHtml(level.id)}" aria-pressed=${!!slots.length}${statCardThumbnail(level)}>${statCardBody(level, position)}</button></li>`;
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
    return `<ol class=stat-cards>${candidates.map(([level, rank]) => comparisonCard(level, rank, selectedLevels)).join('')}</ol>`;
}

function comparisonHtml() {
    return `<div class=compare-bar>${statsSegments('compare-kind', ui.comparison.kind, ['classic', 'platform'].map(kind => [kind, t(kind)]), t('kind'))}${helpTip('compare', t('compare'))}</div>${comparisonPanel()}<div class=compare-list role=region aria-label="${t('compareCandidates')}" tabindex=0>${comparisonList()}</div>`;
}

/** Redraws the comparison, keeping the focus and the place in the list of levels. */
function renderComparison() {
    const scrollTop = qs('.compare-list')?.scrollTop;
    renderStatsWell('.compare-lists', comparisonHtml);
    if (scrollTop)
        qs('.compare-list').scrollTop = scrollTop;
}

function compareScreen() {
    if (!profile.levels.length)
        return canEdit() ? emptyList({ icon: ICONS.navCompare, title: t('emptyListTitle'), text: t('compareEmptyText'), action: 'add' }) : `<p class=by>${t('publicNoLevels')}</p>`;
    return `<div class=compare-screen><div class=compare-lists>${comparisonHtml()}</div></div>`;
}
