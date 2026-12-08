/** Estimator view of the Compare screen: the choice of path, the level being estimated, its performance and the completed levels it resembles. */

/** The estimator's part of the page: the dialog over a level form while it is open, the Compare screen otherwise. */
const estimateNode = selector => (qs('dialog.estimate-overlay') || document).querySelector(selector);

/** A level saved in the profile: chosen by id, found again from a search result, or the one a level form is editing. */
const isOwnLevel = level => !!findLevel(level.id);

/** The level being estimated: the level form's current values, one of the profile by its id, or a search result, which becomes the profile's own level if it is there. */
function estimateTarget() {
    const { form, id, level } = ui.estimate;
    if (form)
        return formEstimateLevel(form);
    if (id != null)
        return findLevel(id) || null;
    return level && (findSameLevel(level, level.kind) || level);
}

/** Whole attempts typed by the user: null when there are none, NaN when the text is not a valid count. */
const typedAttempts = text => text.trim() === '' ? null : /^\d+$/.test(text.trim()) && +text <= 1000000000 ? +text : NaN;

/** Recorded metrics come first; what the user typed only fills the ones that are missing. */
function estimateMetrics(level) {
    const { attempts, seconds } = levelMetrics(level);
    return { attempts: attempts ?? typedAttempts(ui.estimate.attempts), seconds: seconds ?? ui.estimate.seconds };
}

/** Everything the results need, or the reason there are none. One metric is enough; the references need the same ones. */
function estimateResult() {
    const level = estimateTarget();
    if (!level)
        return { status: 'noTarget' };
    const values = estimateMetrics(level);
    if ([values.attempts, values.seconds].some(Number.isNaN))
        return { status: 'invalid' };
    const metrics = usedMetrics(values);
    if (!metrics.length)
        return { status: 'noMetrics' };
    const references = estimateReferences(profile.levels, level.kind, level.id, values);
    if (references.length < ESTIMATE_MIN_REFERENCES)
        return { status: 'tooFew', level, metrics, count: references.length };
    return { status: references.length < ESTIMATE_GOOD_REFERENCES ? 'low' : 'ready', level, metrics, count: references.length, groups: estimateGroups(references, values) };
}

const ESTIMATE_STATUS = { noMetrics: 'estNeedMetrics', invalid: 'estInvalid', tooFew: 'estTooFew', low: 'estLow', ready: 'estReady' };

/** The metrics the references were matched on, as the status sentence names them. */
const metricsLabel = metrics => t(metrics.length > 1 ? 'estWithBoth' : metrics[0] == 'attempts' ? 'estWithAttempts' : 'estWithSeconds');

function estimateStatusText({ status, level, count, metrics }) {
    const key = status == 'noTarget' ? ui.estimate.path == 'own' ? 'estPickOwn' : 'estPickTarget' : ESTIMATE_STATUS[status];
    return t(key).replace('{n}', count).replace('{min}', ESTIMATE_MIN_REFERENCES).replace('{kind}', level ? t(level.kind) : '').replace('{metrics}', metrics ? metricsLabel(metrics) : '');
}

const estimateRank = (id, ranks) => ranks.has(id) ? '#' + ranks.get(id) : t('unplaced');

function estimateMetricFacts({ attempts, seconds }) {
    const fact = (label, value) => `<div><dt>${t(label)}</dt><dd>${value}</dd></div>`;
    return fact('attT', attempts == null ? '—' : attempts.toLocaleString(ui.lang)) + fact('tT', seconds == null ? '—' : formatDuration(seconds));
}

/** A ranked reference also offers its place for the level being estimated. */
function estimateReference(reference, ranks) {
    const rank = ranks.get(reference.level.id);
    const use = rank && canEdit() ? `<button type=button class=xs-txt data-act=estimate-use data-v=${rank}>${t('estUse').replace('{n}', rank)}</button>` : '';
    return `<li class=estimate-reference><span class=estimate-rank>${estimateRank(reference.level.id, ranks)}</span><span class=nm title="${escapeHtml(reference.level.name)}">${escapeHtml(reference.level.name)}</span><dl>${estimateMetricFacts(reference)}</dl>${use}</li>`;
}

/** Moves through the references with lower or higher metrics, one group at a time. */
function estimateExplorer(groups) {
    const { page } = ui.estimate;
    const step = (target, label) => `<button type=button class=xs-txt data-act=estimate-page data-v=${target}${estimatePage(groups, target).length ? '' : ' disabled'}>${t(label)}</button>`;
    return `<div class=estimate-explorer role=group aria-label="${t('estExplore')}">${step(page - 1, 'estShowLower')}<button type=button class=xs-txt data-act=estimate-page data-v=0${page ? '' : ' disabled'}>${t('estShowClosest')}</button>${step(page + 1, 'estShowHigher')}</div>`;
}

function estimateResults(result = estimateResult()) {
    if (!result.groups)
        return '';
    const { page } = ui.estimate, ranks = personalRanks(result.level.kind);
    const title = t(page > 0 ? 'estHigher' : page < 0 ? 'estLower' : 'estClosest');
    return `<h3>${title}</h3><ol class=estimate-references>${estimatePage(result.groups, page).map(reference => estimateReference(reference, ranks)).join('')}</ol>${estimateExplorer(result.groups)}`;
}

/** Inputs for the metrics the level does not have recorded. They are used for the estimate only and never saved. */
function estimateInputs(level) {
    const { attempts, seconds } = levelMetrics(level);
    const inputs = (attempts == null ? `<div><label for=est-attempts>${t('attT')}</label><input id=est-attempts name=attempts type=number min=0 max=1000000000 step=1 inputmode=numeric value="${escapeHtml(ui.estimate.attempts)}"></div>` : '')
        + (seconds == null ? durationInput('tT', Number.isNaN(ui.estimate.seconds) ? null : ui.estimate.seconds) : '');
    return inputs ? `<form id=estimate-metrics class=estimate-metrics novalidate><p class=by>${t(isOwnLevel(level) ? 'estFillMissing' : 'estFillNew')}</p>${inputs}</form>` : '';
}

/** The level being estimated. On the Compare screen it can be swapped for another; over a level form it is the form's own level. */
function estimateTargetCard(level) {
    const own = isOwnLevel(level);
    const place = own ? estimateRank(level.id, personalRanks(level.kind)) : t('estNotAdded');
    const thumbnail = thumbUrl(level);
    const clear = ui.estimate.form ? '' : `<button type=button class=xs data-act=estimate-clear aria-label="${t('estClear')}" title="${t('estClear')}">×</button>`;
    return `<div class="obj estimate-target"${thumbnail ? ` data-th="${escapeHtml(thumbnail)}"` : ''}>${difficultyFace(level)}<div><span class=nm>${escapeHtml(level.name || t('estThisLevel'))}</span><span class=by>${t(level.kind)} · ${place}${level.levelId ? ` · ID ${escapeHtml(level.levelId)}` : ''}</span></div>${own ? `<dl>${estimateMetricFacts(levelMetrics(level))}</dl>` : ''}${clear}</div>${estimateInputs(level)}`;
}

function estimateBody() {
    const level = estimateTarget(), result = estimateResult();
    return `${level ? estimateTargetCard(level) : ''}<p id=estimate-status class=by role=status>${escapeHtml(estimateStatusText(result))}</p><div id=estimate-results>${estimateResults(result)}</div><div id=estimate-placing>${estimatePlace(result)}</div>`;
}

/** The two ways to estimate: a level from the online search with totals the user types, or a level already saved in a list. */
const ESTIMATE_PATHS = [['scratch', 'actionAdd', 'estScratch', 'estScratchText'], ['own', 'navLists', 'estOwnPath', 'estOwnPathText']];

function estimateStart() {
    const choice = ([path, icon, title, text]) => `<button type=button class=estimate-choice data-act=estimate-path data-v=${path}>${ICONS[icon]}<span><strong>${t(title)}</strong><span>${t(text)}</span></span></button>`;
    return `<h3 class=estimate-question id=estimate-question>${t('estStart')}</h3><div class=estimate-choices role=group aria-labelledby=estimate-question>${ESTIMATE_PATHS.map(choice).join('')}</div>`;
}

/** The own path searches only the saved levels of one list. */
function estimateOwnSearch() {
    return `<form id=estimate-search class=estimate-own-search>${statsSegments('estimate-kind', ui.estimate.ownKind, ['classic', 'platform'].map(kind => [kind, t(kind)]), t('kind'))}<label for=est-own-q>${t('estOwnSearch')}</label><input id=est-own-q type=search maxlength=40 autocomplete=off><div id=estimate-own class=estimate-own></div></form>`;
}

/** The chosen path: a way back to the choice before its name, its search, and the target with its results. */
function estimatePathView() {
    const own = ui.estimate.path == 'own';
    const search = own ? estimateOwnSearch() : `<form id=estimate-search>${levelSearchBox('estSearchHint')}</form>`;
    return `<div class=estimate-path><button type=button data-act=estimate-back>${ICONS.actionBack}<span>${t('back2')}</span></button><span class=estimate-step>${t(own ? 'estOwnPath' : 'estScratch')}</span></div>${search}<div class=estimate-body>${estimateBody()}</div>`;
}

const estimateFlow = () => ui.estimate.path ? estimatePathView() : estimateStart();

function estimateScreen() {
    return `<div class=estimate><p class="by estimate-note">${t('estNote')} ${helpTip('estimate', t('estimate'))}</p><div class=estimate-flow>${estimateFlow()}</div></div>`;
}

/** Redraws a part of the estimator where it is shown. On the Compare screen the focused control and the page's position stay. */
function redrawEstimatePart(selector, draw) {
    if (ui.estimate.form)
        estimateNode(selector).innerHTML = draw();
    else
        renderStatsWell(selector, draw);
}

/** Redraws the target and its results, keeping the search box as it is. */
const renderEstimate = () => redrawEstimatePart('.estimate-body', estimateBody);

/** Redraws only the results, so the metric being typed keeps its focus and its caret. */
function renderEstimateResults() {
    const result = estimateResult();
    estimateNode('#estimate-status').textContent = estimateStatusText(result);
    estimateNode('#estimate-results').innerHTML = estimateResults(result);
    estimateNode('#estimate-placing').innerHTML = estimatePlace(result);
}

/** Saved levels of the list being searched whose name or ID match the text, ranked or not. */
function estimateOwnMatches(query, kind) {
    const text = query.trim().toLowerCase();
    return !text ? [] : profile.levels.filter(level => level.kind == kind && (level.name.toLowerCase().includes(text) || String(level.levelId ?? '') === text)).slice(0, 8);
}

function renderEstimateOwnMatches(query) {
    const { ownKind } = ui.estimate, matches = estimateOwnMatches(query, ownKind), ranks = personalRanks(ownKind);
    const option = level => `<button type=button class=xs-txt data-act=estimate-own data-id="${escapeHtml(level.id)}">${escapeHtml(level.name)} · ${estimateRank(level.id, ranks)}</button>`;
    qs('#estimate-own').innerHTML = matches.length ? matches.map(option).join('') : query.trim() ? `<p class=by>${t('estOwnNone').replace('{kind}', t(ownKind))}</p>` : '';
}

/**
 * Moves to the chosen path, or back to the choice with null (Back), and puts the focus where the user goes next.
 * The comparison view keeps its own state either way.
 */
function showEstimatePath(path) {
    ui.estimate = { ...emptyEstimate(), path };
    renderStatsWell('.estimate-flow', estimateFlow);
    qs(path == 'own' ? '#est-own-q' : path ? '#gdq' : '.estimate-choice')?.focus({ preventScroll: true });
}

function setEstimateOwnKind(kind) {
    ui.estimate.ownKind = kind;
    document.querySelectorAll('[data-act=estimate-kind]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.v == kind)));
    renderEstimateOwnMatches(qs('#est-own-q').value);
}

/** A new target keeps the path and the list searched, and starts its figures, page and position over. */
function setEstimateTarget(target) {
    const { path, ownKind, form } = ui.estimate;
    ui.estimate = { ...emptyEstimate(), path, ownKind, form, ...target };
    renderEstimate();
}

/** A search result becomes the target; the search goes back to idle, keeping its filters. */
function chooseEstimateResult(form, level) {
    resetLevelSearch();
    setEstimateTarget({ level });
    qs('[data-act=estimate-clear]')?.focus({ preventScroll: true });
}

function chooseOwnEstimate(id) {
    qs('#est-own-q').value = '';
    renderEstimateOwnMatches('');
    setEstimateTarget({ id });
    qs('[data-act=estimate-clear]')?.focus({ preventScroll: true });
}

function clearEstimate() {
    setEstimateTarget({});
    qs(ui.estimate.path == 'own' ? '#est-own-q' : '#gdq')?.focus({ preventScroll: true });
}

/** New figures start again from the closest references. */
function setEstimateMetrics(form) {
    const { attempts } = form.elements;
    if (attempts)
        ui.estimate.attempts = attempts.validity?.badInput ? 'invalid' : attempts.value;
    if (form.elements.tT_h)
        ui.estimate.seconds = readDuration(form, 'tT');
    ui.estimate.page = 0;
    renderEstimateResults();
}

function setEstimatePage(page) {
    ui.estimate.page = page;
    redrawEstimatePart('#estimate-results', estimateResults);
    // The button that was used may be the one that ran out of references.
    if (document.activeElement == document.body)
        estimateNode('.estimate-explorer button:not(:disabled)')?.focus({ preventScroll: true });
}
