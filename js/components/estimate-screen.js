/** Estimator view of the Compare screen: the level being estimated, its performance and the completed levels it resembles. */


/** The level being estimated: one of the profile by its id, or a search result, which becomes the profile's own level if it is there. */
function estimateTarget() {
    const { id, level } = ui.estimate;
    if (id != null)
        return findLevel(id) || null;
    return level && (findSameLevel(level, level.kind) || level);
}

const isOwnLevel = level => profile.levels.includes(level);

/** Whole attempts typed by the user: null when there are none, NaN when the text is not a valid count. */
const typedAttempts = text => text.trim() === '' ? null : /^\d+$/.test(text.trim()) && +text <= 1000000000 ? +text : NaN;

/** Recorded metrics come first; what the user typed only fills the ones that are missing. */
function estimateMetrics(level) {
    const { attempts, seconds } = levelMetrics(level);
    return { attempts: attempts ?? typedAttempts(ui.estimate.attempts), seconds: seconds ?? ui.estimate.seconds };
}

/** Everything the results need, or the reason there are none. */
function estimateResult() {
    const level = estimateTarget();
    if (!level)
        return { status: 'noTarget' };
    const metrics = estimateMetrics(level);
    if (!hasBothMetrics(metrics))
        return { status: [metrics.attempts, metrics.seconds].some(Number.isNaN) ? 'invalid' : 'noMetrics' };
    const references = estimateReferences(profile.levels, level.kind, level.id, metrics);
    if (references.length < ESTIMATE_MIN_REFERENCES)
        return { status: 'tooFew', level, count: references.length };
    return { status: references.length < ESTIMATE_GOOD_REFERENCES ? 'low' : 'ready', level, count: references.length, groups: estimateGroups(references, metrics) };
}

function estimateStatusText({ status, level, count }) {
    const text = t({ noTarget: 'estPickTarget', noMetrics: 'estNeedMetrics', invalid: 'estInvalid', tooFew: 'estTooFew', low: 'estLow', ready: 'estReady' }[status]);
    return text.replace('{n}', count).replace('{min}', ESTIMATE_MIN_REFERENCES).replace('{kind}', level ? t(level.kind) : '');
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

function estimateTargetCard(level) {
    const own = isOwnLevel(level);
    const place = own ? estimateRank(level.id, personalRanks(level.kind)) : t('estNotAdded');
    const thumbnail = thumbUrl(level);
    return `<div class="obj estimate-target"${thumbnail ? ` data-th="${escapeHtml(thumbnail)}"` : ''}>${difficultyFace(level)}<div><span class=nm>${escapeHtml(level.name)}</span><span class=by>${t(level.kind)} · ${place}${level.levelId ? ` · ID ${escapeHtml(level.levelId)}` : ''}</span></div>${own ? `<dl>${estimateMetricFacts(levelMetrics(level))}</dl>` : ''}<button type=button class=xs data-act=estimate-clear aria-label="${t('estClear')}" title="${t('estClear')}">×</button></div>${estimateInputs(level)}`;
}

function estimateBody() {
    const level = estimateTarget(), result = estimateResult();
    return `${level ? estimateTargetCard(level) : ''}<p id=estimate-status class=by role=status>${escapeHtml(estimateStatusText(result))}</p><div id=estimate-results>${estimateResults(result)}</div><div id=estimate-placing>${estimatePlace(result)}</div>`;
}

function estimateScreen() {
    return `<div class=estimate><p class="by estimate-note">${t('estNote')} ${helpTip('estimate', t('estimate'))}</p><form id=estimate-search>${levelSearchBox('estSearchHint')}<div id=estimate-own class=estimate-own></div></form><div class=estimate-body>${estimateBody()}</div></div>`;
}

/** Redraws the target and its results, keeping the search box as it is. */
function renderEstimate() {
    renderStatsWell('.estimate-body', estimateBody);
}

/** Redraws only the results, so the metric being typed keeps its focus and its caret. */
function renderEstimateResults() {
    const result = estimateResult();
    qs('#estimate-status').textContent = estimateStatusText(result);
    qs('#estimate-results').innerHTML = estimateResults(result);
    qs('#estimate-placing').innerHTML = estimatePlace(result);
}

/** Levels of the profile that match the search text, ranked or not, shown while the online search is still running or finds nothing. */
function estimateOwnMatches(query) {
    const text = query.trim().toLowerCase();
    return !text ? [] : profile.levels.filter(level => level.name.toLowerCase().includes(text) || String(level.levelId ?? '') === text).slice(0, 6);
}

function renderEstimateOwnMatches(query) {
    const matches = estimateOwnMatches(query);
    const option = level => `<button type=button class=xs-txt data-act=estimate-own data-id="${escapeHtml(level.id)}">${escapeHtml(level.name)} · ${t(level.kind)} · ${estimateRank(level.id, personalRanks(level.kind))}</button>`;
    qs('#estimate-own').innerHTML = matches.length ? `<p class=by>${t('estOwn')}</p>${matches.map(option).join('')}` : '';
}

function setEstimateTarget(target) {
    ui.estimate = { ...emptyEstimate(), ...target };
    renderEstimate();
}

/** A search result becomes the target; the search goes back to idle, keeping its filters. */
function chooseEstimateResult(form, level) {
    resetLevelSearch();
    renderEstimateOwnMatches('');
    setEstimateTarget({ level });
    qs('[data-act=estimate-clear]')?.focus({ preventScroll: true });
}

function chooseOwnEstimate(id) {
    resetLevelSearch();
    renderEstimateOwnMatches('');
    setEstimateTarget({ id });
    qs('[data-act=estimate-clear]')?.focus({ preventScroll: true });
}

function clearEstimate() {
    setEstimateTarget({});
    qs('#gdq')?.focus({ preventScroll: true });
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
    renderStatsWell('#estimate-results', estimateResults);
    // The button that was used may be the one that ran out of references.
    if (document.activeElement == document.body)
        qs('.estimate-explorer button:not(:disabled)')?.focus({ preventScroll: true });
}
