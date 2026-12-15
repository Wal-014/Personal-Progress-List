/**
 * Runs of an in-progress wishlist card: the segmented progress bar, where a run can be hovered, clicked or tapped to show its whole range,
 * and the runs dialog where they are recorded or taken back. The card keeps a single line for runs, however many there are.
 */

const runRange = run => `${run.from}% → ${run.to}%`;

const runKey = run => run.from + '-' + run.to;

const runByKey = (item, key) => {
    const [from, to] = String(key).split('-').map(Number);
    return findRun(item, from, to);
};

/** The run picked on a bar, as { id, key }: it stays highlighted across redraws until it is picked again, another run is, or Escape. */
let pickedRun = null;

const pickedRunOf = item => pickedRun?.id == String(item.id) ? runByKey(item, pickedRun.key) : null;

/** What the bar shows, in words: the progress from 0% and each run's stretch with its own range. */
function runBarLabel(segments) {
    const parts = segments.map(({ from, to, run }) => run ? `${from}–${to}% (${runRange(run)})` : t('runLegendBase') + ` 0–${to}%`);
    return parts.length ? parts.join(', ') : t('runBarEmpty');
}

/** Each run's colour class, kept for its range wherever the run is drawn. */
const runColors = item => {
    const slots = runColorSlots(item.runs);
    return run => 'run-c' + slots.get(run);
};

/** The progress from 0% and the part each run adds, in the run's colour, at their places; what nothing covers stays as empty track. */
function runBar(segments, colorOf) {
    const drawn = segments.map(({ from, to, run }) => `<i class=${run ? `"run-segment ${colorOf(run)}"` : 'run-base'} data-from="${from}" data-pct="${to - from}"></i>`).join('');
    return `<div class="pb run-bar" role=img aria-label="${escapeHtml(runBarLabel(segments))}">${drawn}</div>`;
}

/** A run's whole range over the bar in its colour, across whatever other runs already cover, with its start and end written at its edges. */
function runMark(item, run) {
    const marks = run ? `<span class="run-mark ${runColors(item)(run)}" data-from="${run.from}" data-pct="${run.to - run.from}"></span><b class=run-mark-from data-from="${run.from}">${run.from}%</b><b class=run-mark-to data-pct="${run.to}">${run.to}%</b>` : '';
    return `<span class=run-pick aria-hidden=true>${marks}</span>`;
}

const runPickAttributes = (item, run) => `data-act=wrunpick data-id="${escapeHtml(item.id)}" data-v="${runKey(run)}" aria-pressed=${pickedRunOf(item) === run}`;

/** A button over each run's part of the bar, as tall as the row around it, so even a thin part is easy to hover or tap. */
function runHits(item, segments) {
    const hits = segments.filter(({ run }) => run).map(({ from, to, run }) => `<button type=button class=run-hit ${runPickAttributes(item, run)} data-from="${from}" data-pct="${to - from}" aria-label="${escapeHtml(t('runShow').replace('{range}', runRange(run)).replace('{n}', run.count))}"></button>`).join('');
    return hits ? `<div class=run-hits role=group aria-label="${escapeHtml(t('runPickGroup'))}">${hits}</div>` : '';
}

function runTrack(item) {
    const segments = coverageSegments(item.pct ?? 0, item.runs);
    return `<div class=run-track data-id="${escapeHtml(item.id)}">${runBar(segments, runColors(item))}${runMark(item, pickedRunOf(item))}${runHits(item, segments)}</div>`;
}

const runMoreButton = (item, run, text) => `<button type=button class=xs-txt data-act=wrunmore data-id="${escapeHtml(item.id)}" data-v="${runKey(run)}" aria-label="${escapeHtml(t('runMore').replace('{range}', runRange(run)))}">${text}</button>`;

const runSwatch = (item, run) => `<i class="run-swatch ${runColors(item)(run)}" aria-hidden=true></i>`;

/** The highlighted run in words, with a way to count the picked one again, or how to highlight one. */
function runReadoutText(item, run) {
    if (!run)
        return (item.runs || []).length ? `<span class=run-readout-text>${t('runPickHint')}</span>` : '';
    const more = canEdit() && run === pickedRunOf(item) ? runMoreButton(item, run, '+1') : '';
    return `${runSwatch(item, run)}<span class=run-readout-text><b>${runRange(run)}</b> · ×${run.count}</span>${more}`;
}

const runReadout = item => `<span class=run-readout data-id="${escapeHtml(item.id)}">${runReadoutText(item, pickedRunOf(item))}</span>`;

/** The card's one line for runs: the button that opens them and the highlighted run. Visitors only see it when there are runs. */
function runStrip(item) {
    const count = (item.runs || []).length;
    if (!canEdit() && !count)
        return '';
    return `<div class=wruns><button type=button class=xs-txt data-act=wruns data-id="${escapeHtml(item.id)}" aria-haspopup=dialog>${t('runs')} · ${count}</button>${runReadout(item)}</div>`;
}

/** The times a range was reached: typed, or one less or more at a time; the range itself stays as it is. Visitors only read it. */
function runCount(item, run) {
    if (!canEdit())
        return `<span class=run-count>×${run.count}</span>`;
    const range = runRange(run), id = escapeHtml(item.id), key = runKey(run);
    const less = `<button type=button class=xs-txt data-act=wrunless data-id="${id}" data-v="${key}" aria-label="${escapeHtml(t('runLess').replace('{range}', range))}"${run.count > 1 ? '' : ' disabled'}>−</button>`;
    const typed = `<input type=number min=1 max=${RUN_COUNT_MAX} step=1 inputmode=numeric data-run-count data-id="${id}" data-v="${key}" value="${run.count}" aria-label="${escapeHtml(t('runCount').replace('{range}', range))}">`;
    return `<span class=run-stepper>${less}${typed}${runMoreButton(item, run, '+')}</span>`;
}

function runRow(item, run, shown) {
    const id = escapeHtml(item.id), key = runKey(run);
    const remove = canEdit() ? `<button type=button class="xs dg run-delete" data-act=wrundel data-id="${id}" data-v="${key}" aria-label="${escapeHtml(t('runDelete').replace('{range}', runRange(run)))}">${ICONS.listClear}</button>` : '';
    return `<li${shown ? ' class=run-shown' : ''}>${runSwatch(item, run)}<button type=button class=run-range ${runPickAttributes(item, run)}>${runRange(run)}</button>${runCount(item, run)}${shown ? `<span class=run-flag>${t('runInBar')}</span>` : ''}${remove}</li>`;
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

/** The bar and every range, including those the bar leaves out, with what the bar's colours mean. Visitors only read them. */
function runsPanel(item) {
    const legend = `<p class=run-legend>${RUN_LEGEND.map(([key, label]) => `<span><i class=${key} aria-hidden=true></i>${t(label)}</span>`).join('')}</p>`;
    return `<div class=runs-panel>${runTrack(item)}${runReadout(item)}${legend}${canEdit() ? runInputs(item) : ''}${runList(item)}</div>`;
}

/** It opens on Close: focus on a run's button would preview that run instead of the picked one, and a field would raise the phone keyboard. */
const runsDialog = item => `<div class="box runs-box"><h2>${t('runs')} · ${escapeHtml(item.name)}</h2>${runsPanel(item)}<p class=dgb><button type=button data-act=close autofocus>${t('close')}</button></p></div>`;

const runItem = id => {
    const item = currentWishlist()?.items.find(entry => entry.id == id);
    return item?.status == 'prog' ? item : null;
};

const editableRunItem = id => canEdit() ? runItem(id) : null;

function openRunsDialog(button) {
    const item = runItem(button.dataset.id);
    if (item)
        openModal(runsDialog(item));
}

/** What each readout shows. Pressing its +1 takes the focus off a run's button; redrawing the same text then would replace the button mid-click. */
const shownReadouts = new WeakMap();

/** Draws a run's range on every bar of the item, the card's and the dialog's, while the buttons keep saying which run is picked. */
function showRunPick(id, shown) {
    const item = runItem(id);
    if (!item)
        return;
    const picked = pickedRunOf(item), run = shown || picked, ofItem = `[data-id="${CSS.escape(id)}"]`;
    document.querySelectorAll(`.run-track${ofItem} > .run-pick`).forEach(node => { node.outerHTML = runMark(item, run); });
    const readout = runReadoutText(item, run);
    document.querySelectorAll(`.run-readout${ofItem}`).forEach(node => {
        if (shownReadouts.get(node) !== readout) {
            node.innerHTML = readout;
            shownReadouts.set(node, readout);
        }
    });
    document.querySelectorAll(`[data-act=wrunpick]${ofItem}`).forEach(node => node.setAttribute('aria-pressed', String(!!picked && node.dataset.v == runKey(picked))));
}

/** Picking the highlighted run again lets it go; any other run takes its place. */
function pickWishlistRun(button) {
    const { id, v: key } = button.dataset;
    pickedRun = pickedRun?.id == id && pickedRun.key == key ? null : { id, key };
    showRunPick(id);
}

/** Hovering or focusing a run's button previews its range; leaving it brings the picked run back. */
function previewWishlistRun(event) {
    const button = event.target.closest?.('[data-act=wrunpick]');
    if (!button)
        return;
    const item = runItem(button.dataset.id), entering = event.type == 'pointerover' || event.type == 'focusin';
    showRunPick(button.dataset.id, entering && item ? runByKey(item, button.dataset.v) : null);
}

/** Escape on a run's button lets the picked run go. Returns whether there was one. */
function dismissRunPick() {
    if (!pickedRun)
        return false;
    const { id } = pickedRun;
    pickedRun = null;
    showRunPick(id);
    return true;
}

/** The reason a typed run cannot be recorded, or '' when it can. */
function runRangeError(fromText, toText) {
    const whole = text => /^\d{1,3}$/.test(text.trim()) && +text <= 100;
    if (!whole(fromText) || !whole(toText))
        return t('runErrWhole');
    return +fromText < +toText ? '' : t('runErrOrder');
}

/**
 * Redraws the wishlist and the open runs dialog, then returns to the control matching focus in the dialog, or on the card when no
 * dialog is open: the start field by default, so several runs can be typed in a row.
 */
function showRunChange(item, text, focus = '[data-run=from]') {
    save();
    render();
    const openPanel = qs('#md .runs-panel');
    if (openPanel)
        openPanel.outerHTML = runsPanel(item);
    qs(`${openPanel ? '#md' : `.wi[data-id="${CSS.escape(item.id)}"]`} ${focus}`)?.focus({ preventScroll: true });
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

/** Takes back one run of a range, staying on its count, or the whole range. */
function takeBackWishlistRun(button, all) {
    const item = editableRunItem(button.dataset.id), [from, to] = button.dataset.v.split('-').map(Number);
    if (!item)
        return;
    removeRun(item, from, to, all);
    showRunChange(item, '', all ? undefined : `[data-run-count][data-v="${button.dataset.v}"]`);
}

/** Counts a recorded range once more, from the dialog or the card's picked run, staying on the same button. */
function countWishlistRun(button) {
    const item = editableRunItem(button.dataset.id), run = item && runByKey(item, button.dataset.v);
    if (!run)
        return;
    recordRun(item, run.from, run.to);
    showRunChange(item, '', `[data-act=wrunmore][data-v="${button.dataset.v}"]`);
}

/** A typed count replaces the range's count; anything but a whole number in bounds is explained and changes nothing. */
function setWishlistRunCount(input) {
    const item = editableRunItem(input.dataset.id), run = item && runByKey(item, input.dataset.v);
    if (!run)
        return;
    const valid = /^\d+$/.test(input.value.trim()) && setRunCount(item, run.from, run.to, +input.value);
    input.setCustomValidity(valid ? '' : t('runErrCount').replace('{n}', RUN_COUNT_MAX));
    if (!valid)
        return input.reportValidity();
    showRunChange(item, '', `[data-run-count][data-v="${input.dataset.v}"]`);
}

/**
 * The bar follows a new progress from 0% at once. The rest of the card is left alone: the percentage changes when its field
 * loses the focus, often to a control the user is about to use.
 */
function redrawRuns(wishlistNode, item) {
    wishlistNode.querySelector('.run-track').outerHTML = runTrack(item);
}
