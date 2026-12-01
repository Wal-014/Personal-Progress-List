/**
 * View-only filters and display orders of the Classic and Platformer lists. They change what the list shows, never the saved ranking or the levels.
 */

/** Rate type of a level; a level whose rate was never looked up is unknown. */
const rateBucket = level => ['unrated', ...RATING_TIERS].includes(level.rating) ? level.rating : 'unknown';
const rateBucketLabel = bucket => bucket == 'unrated' ? t('diffUnrated') : bucket == 'unknown' ? t('rateUnknown') : t('r_' + bucket);

/** Display orders besides the ranking. Sorting is stable, so levels that tie keep their ranking order. */
const LIST_ORDERS = {
    name: (a, b) => a.name.localeCompare(b.name, ui.lang),
    diff: (a, b) => DIFFICULTIES.indexOf(b.diff) - DIFFICULTIES.indexOf(a.diff),
    rate: (a, b) => ['unrated', ...RATING_TIERS].indexOf(b.rating) - ['unrated', ...RATING_TIERS].indexOf(a.rating)
};
const LIST_SORTS = ['rank', ...Object.keys(LIST_ORDERS)];

const sortListLevels = (levels, order) => LIST_ORDERS[order] ? [...levels].sort(LIST_ORDERS[order]) : levels;

/** The chosen name text, tags, difficulties and rate types. */
const listFilters = () => ({ q: ui.q, tags: ui.tagFilter, diffs: ui.diffFilter, rates: ui.rateFilter });

/** A level matches any value chosen within a group and every group together. */
function matchesListFilters(level, { q = '', tags = [], diffs = [], rates = [] }) {
    const anyOf = (chosen, values) => !chosen.length || values.some(value => chosen.includes(value));
    return level.name.toLowerCase().includes(q) && anyOf(tags, level.tags || []) && anyOf(diffs, [difficultyBucket(level)]) && anyOf(rates, [rateBucket(level)]);
}

/** Tags of a list for its dropdown. Selected tags stay listed after their last level loses them, so an active filter can always be unchecked. */
function listTagOptions(levels, selectedTags) {
    return [...new Set([...levels.flatMap(level => level.tags || []), ...selectedTags])].sort((a, b) => a.localeCompare(b));
}

/** Values of a group present in the list or already chosen, in the group's order. */
const listFilterOptions = (values, chosen, order) => order.filter(value => values.includes(value) || chosen.includes(value));

/** True when a filter group or an order other than the ranking is chosen. The name search has its own clear button. */
const listViewChanged = () => !!(ui.tagFilter.length || ui.diffFilter.length || ui.rateFilter.length) || ui.listSort != 'rank';
const listFiltersActive = () => !!ui.q || listViewChanged();

function clearListView() {
    ui.tagFilter = [];
    ui.diffFilter = [];
    ui.rateFilter = [];
    ui.listSort = 'rank';
}

/** «Filters», the only chosen value, or «Filters · n» when several are chosen. */
function listFilterSummary() {
    const chosen = [...ui.diffFilter.map(difficultyBucketLabel), ...ui.rateFilter.map(rateBucketLabel), ...ui.tagFilter];
    return !chosen.length ? t('listFilters') : t('listFilters') + ' · ' + (chosen.length == 1 ? chosen[0] : chosen.length);
}

function listFilterGroup(legend, options) {
    return `<fieldset class=list-filter-group><legend>${legend}</legend><div class=list-filter-options>${options.join('') || `<span class=by>${t('noListTags')}</span>`}</div></fieldset>`;
}

function listFilterOption(name, value, chosen, label, icon) {
    return `<label><input type=checkbox name=${name} value="${escapeHtml(value)}"${chosen.includes(value) ? ' checked' : ''}>${icon}<span class=filter-label>${escapeHtml(label)}</span></label>`;
}

const filterFace = (file, unknown) => `<img${unknown ? ' class=unk' : ''} src="assets/faces/${file}.webp" alt="" width=32 height=32 decoding=async>`;

/** Filter dropdown with difficulty, rate and tag groups, the display order and the button that clears both. */
function listViewControls() {
    const levels = profile.levels.filter(level => level.kind == ui.tab);
    const diffs = listFilterOptions(levels.map(difficultyBucket), ui.diffFilter, [...DIFFICULTIES, 'unrated', 'unknown'])
        .map(bucket => listFilterOption('difff', bucket, ui.diffFilter, difficultyBucketLabel(bucket), filterFace(FACES[DIFFICULTIES.indexOf(bucket)] || 'unrated', bucket == 'unknown')));
    const rates = listFilterOptions(levels.map(rateBucket), ui.rateFilter, [...RATING_TIERS, 'unrated', 'unknown'])
        .map(bucket => listFilterOption('ratef', bucket, ui.rateFilter, rateBucketLabel(bucket), filterFace(RATING_TIERS.includes(bucket) ? 'hard' + (bucket == 'rated' ? '' : '-' + bucket) : 'unrated', bucket == 'unknown')));
    const tags = listTagOptions(levels, ui.tagFilter).map(name => listFilterOption('tagf', name, ui.tagFilter, name, `<i class=tag-dot aria-hidden=true ${tagColorAttr(name)}></i>`));
    const groups = (diffs.length ? listFilterGroup(t('diff'), diffs) : '') + (rates.length ? listFilterGroup(t('rateType'), rates) : '') + listFilterGroup(t('tags'), tags);
    const sorts = LIST_SORTS.map(order => `<option value=${order}${ui.listSort == order ? ' selected' : ''}>${t('sort_' + order)}</option>`).join('');
    return `<details class=ms><summary>${ICONS.listFilter}<span class=filter-label>${escapeHtml(listFilterSummary())}</span>${ICONS.chevronDown}</summary><div class=msp>${groups}</div></details><label class=list-sort>${ICONS.listSort}<span class=visually-hidden>${t('listSort')}</span><select id=listsort>${sorts}</select></label><button type=button class=list-clear data-act=ct aria-label="${t('clearListView')}" title="${t('clearListView')}"${listViewChanged() ? '' : ' hidden'}>${ICONS.listClear}</button>`;
}

/** Updates the dropdown, the order and the clear button in place, so an open dropdown keeps its state and focus. */
function renderListFilters() {
    const dropdown = qs('.lh .ms');
    if (!dropdown)
        return;
    const chosen = { tagf: ui.tagFilter, difff: ui.diffFilter, ratef: ui.rateFilter };
    dropdown.querySelectorAll('input').forEach(input => input.checked = chosen[input.name].includes(input.value));
    dropdown.querySelector('.filter-label').textContent = listFilterSummary();
    qs('#listsort').value = ui.listSort;
    qs('.lh [data-act=ct]').hidden = !listViewChanged();
}

function setListFilters() {
    const checked = name => Array.from(document.querySelectorAll(`.lh input[name=${name}]:checked`), checkbox => checkbox.value);
    ui.tagFilter = checked('tagf');
    ui.diffFilter = checked('difff');
    ui.rateFilter = checked('ratef');
    renderListFilters();
    renderList();
}

function setListSort(order) {
    ui.listSort = LIST_SORTS.includes(order) ? order : 'rank';
    renderListFilters();
    renderList();
}
