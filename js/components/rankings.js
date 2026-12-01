/** Shared level metrics and the per-mode rankings. */
const LEVEL_METRICS = {
    att: {
        label: 'sa', read: totalAttempts, format: value => value.toLocaleString(ui.lang),
        timelineLabel: 'timelineAttempts', step: 10000, short: value => value.toLocaleString(ui.lang),
        tooltip: value => `${value.toLocaleString(ui.lang)} ${t('att')}`
    },
    time: {
        label: 'sT', read: totalSeconds, format: formatDuration,
        timelineLabel: 'timelinePlaytime', step: 36000, short: value => `${Math.round(value / 360) / 10}h`,
        tooltip: formatDuration
    },
    enj: {
        label: 'enj', read: level => level.enj ?? null,
        format: formatRating, formatGap: formatRating, range: [0, 10]
    }
};

const levelMetricText = (metric, value) => value == null ? '-' : metric.format(value);

/** Levels of the mode that the rankings show. */
const rankingModeLevels = () => profile.levels.filter(level => level.kind == ui.rankingMode);

function rankingData() {
    const modeLevels = rankingModeLevels();
    const metric = LEVEL_METRICS[ui.rankingMetric];
    const ranked = modeLevels.filter(level => metric.read(level) != null).sort((a, b) =>
        (metric.read(a) - metric.read(b)) * (ui.rankingDirection == 'asc' ? 1 : -1) || a.name.localeCompare(b.name));
    const missing = ui.rankingAll ? modeLevels.filter(level => metric.read(level) == null).sort((a, b) => a.name.localeCompare(b.name)) : [];
    return { modeLevels, ranked: ui.rankingAll ? ranked : ranked.slice(0, 10), missing };
}

function statLevelIdentity(level) {
    return `<span class=stat-identity><span class=nm title="${escapeHtml(level.name)}">${escapeHtml(level.name)}</span>${level.levelId != null ? `<span class=by>ID ${escapeHtml(level.levelId)}</span>` : ''}</span>`;
}

/** A level card's position, identity, metrics and face; `highlighted` is the metric the list is ordered by, if any. */
function statCardBody(level, position, highlighted) {
    const value = ([key, metric]) => `<span${key == highlighted ? ' class=ranked-metric' : ''}><small>${t(metric.label)}</small><b>${escapeHtml(levelMetricText(metric, metric.read(level)))}</b></span>`;
    return `<span class=stat-position>${position}</span>${statLevelIdentity(level)}<span class=stat-values>${Object.entries(LEVEL_METRICS).map(value).join('')}</span>${difficultyFace(level)}`;
}

function statCardThumbnail(level) {
    const thumbnail = thumbUrl(level);
    return thumbnail ? ` data-th="${escapeHtml(thumbnail)}"` : '';
}

function statCard(level, position) {
    return `<li><div class="obj stat-card"${statCardThumbnail(level)}>${statCardBody(level, position == null ? '—' : '#' + position, ui.rankingMetric)}</div></li>`;
}

function rankingControls(modeCount) {
    return `<div class=ranking-controls>${statsSegments('ranking-mode', ui.rankingMode, ['classic', 'platform'].map(kind => [kind, t(kind)]), t('kind'))}${statsSegments('ranking-metric', ui.rankingMetric, Object.entries(LEVEL_METRICS).map(([key, metric]) => [key, t(metric.label)]), t('rankingMetric'))}<div class=ranking-order role=group aria-label="${t('rankingOrder')}"><button type=button class=xs-txt data-act=ranking-order>${t(ui.rankingDirection == 'asc' ? 'lowestFirst' : 'highestFirst')}</button><button type=button class=xs-txt data-act=ranking-all>${ui.rankingAll ? t('topTen') : t('viewAll').replace('{n}', modeCount)}</button></div></div>`;
}

function rankingsHtml() {
    const data = rankingData();

    const emptyMessage = !data.modeLevels.length ? t('rankingEmptyMode') : !data.ranked.length ? t('rankingEmptyMetric') : '';
    return `<h2>${t('rankings')}</h2>${rankingControls(data.modeLevels.length)}<div class=ranking-list>${emptyMessage ? `<p class=by>${emptyMessage}</p>` : ''}<ol class=stat-cards>${data.ranked.map((level, index) => statCard(level, index + 1)).join('')}</ol>${data.missing.length ? `<h3 class=grp>${escapeHtml(t('metricNotRecorded').replace('{metric}', t(LEVEL_METRICS[ui.rankingMetric].label)))}</h3><ol class=stat-cards>${data.missing.map(level => statCard(level, null)).join('')}</ol>` : ''}</div>`;
}

function renderRankings() {
    renderStatsWell('#rankings-well', rankingsHtml);
}

function setRankingMode(kind) {
    ui.rankingMode = kind;
    renderRankings();
}

function setRankingMetric(key) {
    ui.rankingMetric = key;
    renderRankings();
}

function setRankingOrder() {
    ui.rankingDirection = ui.rankingDirection == 'desc' ? 'asc' : 'desc';
    renderRankings();
}

function setRankingAll() {
    ui.rankingAll = !ui.rankingAll;
    renderRankings();
}
