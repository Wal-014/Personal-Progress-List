/** Same-mode comparison: the levels of both slots, their search, the metrics and the cards that fill them. */

/** Levels of the mode being compared. */
const comparisonModeLevels = () => profile.levels.filter(level => level.kind == ui.comparison.kind);
const comparisonLevels = () => ui.comparison.slots.map(id => comparisonModeLevels().find(level => level.id == id) || null);
const comparisonOption = level => level.name + (level.levelId != null ? ` · ID ${level.levelId}` : '');

/** A comparison is always between levels of one mode, so changing the mode empties both slots. */
function setComparisonKind(kind) {
    if (kind != ui.comparison.kind)
        ui.comparison = { kind, slots: [null, null], target: null, queries: ['', ''] };
    renderStatsWell('.compare-lists', comparisonHtml);
}

/** A level card toggles off when already chosen; otherwise it fills the slot whose search was last focused, or the first empty one, or Level 2. */
function pickComparisonLevel(id) {
    if (!comparisonModeLevels().some(level => level.id == id))
        return;
    const slots = comparisonLevels().map(level => level?.id ?? null);
    const chosenIndex = slots.indexOf(id);
    if (chosenIndex != -1)
        slots[chosenIndex] = null;
    else
        slots[ui.comparison.target ?? (slots[0] == null ? 0 : 1)] = id;
    ui.comparison.slots = slots;
    renderComparison();
}

/** Focusing a slot's search makes it the destination of the next card click. The panel is not redrawn, so typed text and focus stay. */
function setComparisonTarget(slotIndex) {
    ui.comparison.target = slotIndex;
    document.querySelectorAll('.compare-slot').forEach((slot, index) => slot.classList.toggle('is-target', index == slotIndex));
}

/** The typed text is kept, so a redraw caused by a background update does not erase a search in progress. */
function setComparisonSearch(input) {
    ui.comparison.queries[input.dataset.compareSlot] = input.value;
    const selected = comparisonModeLevels().find(level => comparisonOption(level) === input.value);
    if (!selected) {
        if (input.nextElementSibling)
            input.nextElementSibling.innerHTML = comparisonOptions(input.value, +input.dataset.compareSlot);
        return;
    }
    selectComparisonSlot(+input.dataset.compareSlot, selected.id);
}

function selectComparisonSlot(slotIndex, id) {
    ui.comparison.slots[slotIndex] = id;
    ui.comparison.queries[slotIndex] = '';
    if (ui.comparison.slots[1 - slotIndex] == id)
        ui.comparison.slots[1 - slotIndex] = null;
    renderComparison();
}

function clearComparisonSlot(slotIndex) {
    ui.comparison.slots[slotIndex] = null;
    ui.comparison.queries[slotIndex] = '';
    renderComparison();
    qs('#compare-search-' + slotIndex)?.focus({ preventScroll: true });
}

function comparisonMetric(metric, firstLevel, secondLevel) {
    const values = [metric.read(firstLevel), metric.read(secondLevel)];
    const maximum = Math.max(1, ...values.filter(value => value != null));
    const shares = values.map(value => value == null ? null : metric.range
        ? (value - metric.range[0]) / (metric.range[1] - metric.range[0]) * 100
        : value / maximum * 100);
    const complete = values.every(value => value != null);
    return {
        values, shares,
        difference: !complete ? null : values[0] == values[1] ? '' : (metric.formatGap || metric.format)(Math.abs(values[0] - values[1])),
        arrow: !complete ? null : values[0] == values[1] ? '=' : values[0] > values[1] ? '←' : '→'
    };
}

/** Suggestions appear only once something is typed, so focusing an empty search does not list every level. */
function comparisonOptions(query, slotIndex) {
    const text = query.trim().toLowerCase();
    if (!text)
        return '';
    const matches = comparisonModeLevels().filter(level => comparisonOption(level).toLowerCase().includes(text));
    return matches.length
        ? matches.map(level => `<button type=button data-act=compare-option data-id="${escapeHtml(level.id)}" data-v=${slotIndex}>${escapeHtml(comparisonOption(level))}</button>`).join('')
        : `<p class=compare-empty role=status>${t('noMatch')}</p>`;
}

function comparisonSlotHtml(level, slotIndex) {
    const label = t(slotIndex == 0 ? 'compareLevelOne' : 'compareLevelTwo');
    const target = ui.comparison.target == slotIndex, query = ui.comparison.queries[slotIndex];
    return `<div class="compare-slot compare-${slotIndex + 1}${target ? ' is-target' : ''}"><label for=compare-search-${slotIndex}>${comparisonBadge(slotIndex)} ${label}<small class=compare-target>${t('compareTarget')}</small></label><div class=compare-picker><input autocomplete=off id=compare-search-${slotIndex} type=search data-compare-slot=${slotIndex} placeholder="${t('compareSearch')}" value="${escapeHtml(query)}"><div class=compare-options>${comparisonOptions(query, slotIndex)}</div></div>${level ? `<div class=compare-selection>${difficultyFace(level)}${statLevelIdentity(level)}<button type=button class=xs data-act=compare-clear data-v=${slotIndex} aria-label="${escapeHtml(t('compareClear').replace('{level}', label))}">×</button></div>` : ''}</div>`;
}

function comparisonMetricHtml(metric, firstLevel, secondLevel) {
    const result = comparisonMetric(metric, firstLevel, secondLevel);
    const difference = result.difference == null ? '' : `<small class=compare-gap>${result.arrow}${result.difference ? ' ' + escapeHtml(result.difference) : ''}</small>`;
    return `<div class=compare-row><div class=compare-numbers><span class=compare-value>${escapeHtml(levelMetricText(metric, result.values[0]))}</span><span>${t(metric.label)}${difference}</span><span class=compare-value>${escapeHtml(levelMetricText(metric, result.values[1]))}</span></div><div class=compare-bars>${result.shares.map((share, slotIndex) => `<span class="compare-track compare-${slotIndex + 1}">${share == null ? '' : `<i data-pct="${escapeHtml(share)}"></i>`}</span>`).join('')}</div></div>`;
}

const comparisonBadge = slotIndex => `<span class="compare-badge compare-${slotIndex + 1}">${slotIndex + 1}</span>`;

/** Both searches with their levels and, once both are chosen, how they compare. */
function comparisonPanel() {
    const selected = comparisonLevels();
    const selectedCount = selected.filter(Boolean).length;
    return `<section class=compare-panel aria-labelledby=compare-title><h3 id=compare-title class=visually-hidden>${t('compare')} · ${t(ui.comparison.kind)}</h3><div class=compare-body><div class=compare-slots>${selected.map(comparisonSlotHtml).join('')}</div>${selectedCount < 2 ? `<p class=by role=status>${t(selectedCount ? 'compareWaiting' : 'compareHint')}</p>` : `<div class=compare-results>${Object.values(LEVEL_METRICS).map(metric => comparisonMetricHtml(metric, ...selected)).join('')}<div class=compare-difficulty>${selected.map(level => `<div>${difficultyFace(level)}<span>${escapeHtml(difficultyLabel(level))}</span></div>`).join(`<span>${t('diff')}</span>`)}</div></div>`}</div></section>`;
}
