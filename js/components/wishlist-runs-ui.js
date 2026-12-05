/**
 * Runs on an in-progress wishlist card: the segmented progress bar, its legend, and the history where runs are recorded or taken back.
 */

const runRange = run => `${run.from}% → ${run.to}%`;

/** Cards whose run history the user opened, so a redraw keeps it open. */
const openRunHistories = new Set();

function rememberRunHistory(details) {
    const id = details.closest('.wi')?.dataset.id;
    if (id == null)
        return;
    if (details.open)
        openRunHistories.add(id);
    else
        openRunHistories.delete(id);
}

/** What the bar shows, in words: the progress from 0% and each run's stretch with its own range. */
function runBarLabel(segments) {
    const parts = segments.map(({ from, to, run }) => run ? `${from}–${to}% (${runRange(run)})` : t('runLegendBase') + ` 0–${to}%`);
    return parts.length ? parts.join(', ') : t('runBarEmpty');
}

/** The progress from 0% and the runs that extend the coverage, each at its place; what nothing covers stays as empty track. */
function runBar(item) {
    const segments = coverageSegments(item.pct ?? 0, item.runs);
    const drawn = segments.map(({ from, to, run }) => {
        const title = run ? `${runRange(run)} · ×${run.count}` : `${t('runLegendBase')} · ${to}%`;
        return `<i class=${run ? 'run-segment' : 'run-base'} data-from="${from}" data-pct="${to - from}" title="${escapeHtml(title)}"></i>`;
    }).join('');
    return `<div class="pb run-bar" role=img aria-label="${escapeHtml(runBarLabel(segments))}">${drawn}</div>`;
}

const runKey = run => run.from + '-' + run.to;

function runRow(item, run, shown) {
    const range = runRange(run), id = escapeHtml(item.id), key = runKey(run);
    const actions = canEdit() ? `<span class=run-actions>${run.count > 1 ? `<button type=button class=xs-txt data-act=wrunless data-id="${id}" data-v="${key}" aria-label="${escapeHtml(t('runLess').replace('{range}', range))}">−1</button>` : ''}<button type=button class="xs dg" data-act=wrundel data-id="${id}" data-v="${key}" aria-label="${escapeHtml(t('runDelete').replace('{range}', range))}">${ICONS.listClear}</button></span>` : '';
    return `<li${shown ? ' class=run-shown' : ''}><span class=run-range>${range}</span><span class=run-count>×${run.count}</span>${shown ? `<span class=run-flag>${t('runInBar')}</span>` : ''}${actions}</li>`;
}

/** Start and end of a new run, typed as whole percentages. */
function runInputs(item) {
    const id = escapeHtml(item.id), field = (part, min, max) => `<label class=run-field><span>${t(part == 'from' ? 'runFrom' : 'runTo')}</span><input type=number min=${min} max=${max} step=1 inputmode=numeric data-run=${part} data-id="${id}"></label>`;
    return `<div class=run-add>${field('from', 0, 99)}${field('to', 1, 100)}<button type=button class=xs-txt data-act=wrunadd data-id="${id}">${ICONS.actionAdd} ${t('runAdd')}</button></div>`;
}

const RUN_LEGEND = [['run-key-base', 'runLegendBase'], ['run-key-run', 'runLegendRuns'], ['run-key-gap', 'runLegendGap']];

/** Every recorded range, in order, marking those the bar shows for the current progress from 0%. */
function runList(item) {
    const shown = new Set(coverageSegments(item.pct ?? 0, item.runs).map(({ run }) => run).filter(Boolean));
    const rows = [...(item.runs || [])].sort((a, b) => a.from - b.from || a.to - b.to).map(run => runRow(item, run, shown.has(run))).join('');
    return rows ? `<ol class=run-list>${rows}</ol>` : `<p class=by>${t('runNone')}</p>`;
}

/** The ranges, including those the bar leaves out, with what the bar's colours mean. Read-only views only list them. */
function runHistory(item) {
    const count = (item.runs || []).length;
    if (!canEdit() && !count)
        return '';
    const legend = `<p class=run-legend>${RUN_LEGEND.map(([key, label]) => `<span><i class=${key} aria-hidden=true></i>${t(label)}</span>`).join('')}</p>`;
    const open = openRunHistories.has(String(item.id)) ? ' open' : '';
    return `<details class=wruns${open}><summary>${t('runs')} · ${count}</summary>${legend}${canEdit() ? runInputs(item) : ''}${runList(item)}</details>`;
}

/** The reason a typed run cannot be recorded, or '' when it can. */
function runRangeError(fromText, toText) {
    const whole = text => /^\d{1,3}$/.test(text.trim()) && +text <= 100;
    if (!whole(fromText) || !whole(toText))
        return t('runErrWhole');
    return +fromText < +toText ? '' : t('runErrOrder');
}

const editableRunItem = id => {
    const item = canEdit() ? currentWishlist()?.items.find(entry => entry.id == id) : null;
    return item?.status == 'prog' ? item : null;
};

/** Redraws the wishlist and returns to the card's run inputs, so several runs can be typed in a row. */
function showRunChange(item, text) {
    openRunHistories.add(String(item.id));
    save();
    render();
    qs(`.wi[data-id="${CSS.escape(item.id)}"] [data-run=from]`)?.focus({ preventScroll: true });
    if (text)
        showToast(text);
}

function addWishlistRun(button) {
    const item = editableRunItem(button.dataset.id), box = button.closest('.run-add');
    if (!item || !box)
        return;
    const from = box.querySelector('[data-run=from]'), to = box.querySelector('[data-run=to]');
    const error = runRangeError(from.value, to.value) || (recordRun(item, +from.value, +to.value) ? '' : t('runErrFull').replace('{n}', RUNS_LIMIT));
    to.setCustomValidity(error);
    if (error)
        return to.reportValidity();
    const run = item.runs.find(entry => entry.from == +from.value && entry.to == +to.value);
    showRunChange(item, t('runAdded').replace('{range}', runRange(run)).replace('{n}', run.count));
}

/** Takes back one run of a range, or the whole range. */
function takeBackWishlistRun(button, all) {
    const item = editableRunItem(button.dataset.id), [from, to] = button.dataset.v.split('-').map(Number);
    if (!item)
        return;
    removeRun(item, from, to, all);
    showRunChange(item);
}

/**
 * The bar and the history's marks follow a new progress from 0% at once. The run inputs are left alone: the percentage
 * changes when its field loses the focus, often to a run field the user is about to type in.
 */
function redrawRuns(wishlistNode, item) {
    wishlistNode.querySelector('.wprog .pb').outerHTML = runBar(item);
    const ranges = wishlistNode.querySelector('.run-list');
    if (ranges)
        ranges.outerHTML = runList(item);
}
