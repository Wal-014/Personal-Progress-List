/**
 * Level search used by the level and wishlist forms: search box, filters, result cards and the read-only fields they fill.
 */

/** Search of the open form: text, filters, coordinator state, results, pagination, coverage, status and suggestions. */
let levelSearch = {};

const emptyLevelSearch = () => ({ q: '', search: null, results: [], more: false, coverage: 'complete', status: 'idle', similar: [] });

/** Bumped by every search so an answer that arrives after a newer search is dropped. */
let levelSearchRun = 0;

let levelSearchTimer = null;

function cancelLevelSearchTimer() {
    clearTimeout(levelSearchTimer);
    levelSearchTimer = null;
}

/** Search box, filters and results panel, with a hint on what picking a result does. Drawing it resets the search for the open form. */
function levelSearchBox(hint = 'gdHint') {
    cancelLevelSearchTimer();
    levelSearchRun++;
    levelSearch = { ...emptyLevelSearch(), f: { rated: 'all', rates: [], diffs: [] } };
    const opt = v => `<button type=button class=xs-txt data-act=gdrated data-v=${v} aria-pressed=${v == 'all'}>${t('f_' + v)}</button>`;
    const check = (name, value, face, label) => `<label><input type=checkbox name=${name} value="${value}"><img src="assets/faces/${face}.webp" alt="" width=32 height=32 decoding=async><span>${label}</span></label>`;
    const rates = RATING_TIERS.map(r => check('gdrate', r, 'hard' + (r == 'rated' ? '' : '-' + r), t('r_' + r))).join('');
    const diffs = ['NA', ...DIFFICULTIES].map(d => check('gddiff', d, d == 'NA' ? 'unrated' : FACES[DIFFICULTIES.indexOf(d)], d)).join('');
    return `<fieldset class=gds tabindex=-1><legend>${t('gdS')}${helpTip('gdS', t('gdS'))}</legend><label for=gdq>${t('gdQ')}</label><div class=gdq><input id=gdq type=search maxlength=40 autocomplete=off aria-describedby=gdh><button type=button class=blue data-act=gdgo>${t('gdGo')}</button></div>
<div class=gdf><div class=gdseg role=group aria-label="${t('f_rating')}">${['all', 'rated', 'unrated'].map(opt).join('')}</div><details class=ms name=gdms data-filter=rates hidden><summary>${t('f_rates')} · ${t('f_all')}</summary><div class=msp>${rates}</div></details><details class=ms name=gdms data-filter=diffs><summary>${t('diff')} · ${t('f_all')}</summary><div class=msp>${diffs}</div></details><button type=button class="xs dg gdclr" data-act=gdclear aria-label="${t('gdClear')}" title="${t('gdClear')}" hidden>${ICONS.del}</button>${helpTip('filters', t('filters'))}</div>
<p id=gdm class=gdm role=status aria-atomic=true></p><div id=gdr class=gdr hidden></div><small id=gdh class=by>${t(hint)}</small></fieldset>`;
}

/** Quietly searches after typing pauses; clearing the box also discards any answer still in flight. */
function scheduleLevelSearch() {
    const box = qs('#gdq'), q = cleanQuery(box.value);
    box.setCustomValidity('');
    cancelLevelSearchTimer();
    if (!q) {
        levelSearchRun++;
        Object.assign(levelSearch, emptyLevelSearch());
        renderLevelSearch();
    }
    else if (q.length >= 3 && q != levelSearch.q)
        levelSearchTimer = setTimeout(() => {
            levelSearchTimer = null;
            if (qs('#gdq') == box)
                runLevelSearch();
        }, 400);
}

/** Updates filter controls in place, preserving open dropdowns and checkbox focus. */
function renderLevelFilters() {
    const f = levelSearch.f;
    qs('.gdclr').hidden = f.rated == 'all' && !f.rates.length && !f.diffs.length;
    document.querySelectorAll('[data-act=gdrated]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v == f.rated));
    document.querySelectorAll('.gdf .ms').forEach(d => {
        const rates = d.dataset.filter == 'rates', selected = f[d.dataset.filter];
        d.hidden = rates ? f.rated != 'rated' : f.rated == 'unrated';
        if (d.hidden)
            d.open = false;
        const count = rates ? selected.length : effectiveFilters(f).diffs.length;
        d.querySelector('summary').textContent = t(rates ? 'f_rates' : 'diff') + ' · ' + (count || t('f_all'));
        d.querySelectorAll('input').forEach(i => {
            i.checked = selected.includes(i.value);
            i.closest('label').hidden = i.value == 'NA' && f.rated == 'rated';
        });
    });
}

/** Redraws changed filters and searches again when the box has text. */
function changeLevelFilters() {
    renderLevelFilters();
    if (qs('#gdq').value.trim())
        runLevelSearch();
    else
        renderLevelSearch();
}

function setLevelFilter(input) {
    const key = input.name == 'gdrate' ? 'rates' : 'diffs';
    levelSearch.f[key] = Array.from(document.querySelectorAll(`input[name=${input.name}]:checked`), x => x.value);
    changeLevelFilters();
}

/** A result: the whole card picks the level. The thumbnail fills its background, black when there is none. */
function resultCard(l, i) {
    const u = thumbUrl(l), mode = ['classic', 'platform'].includes(l.kind) ? `<span class="gdmode ${escapeHtml(l.kind)}">${t('gdMode_' + l.kind)}</span>` : '';
    return `<button type=button class=gdc data-act=gdpick data-i=${i}${u ? ` data-th="${escapeHtml(u)}"` : ''}><span class=info><span class=nm>${escapeHtml(l.name)}</span><span class=by><span class=credit>ID ${escapeHtml(l.levelId)} · ${t('by')} ${escapeHtml(orDash(l.creator))}</span>${mode}</span></span>${difficultyFace(l)}</button>`;
}

/** Status text and warning for the sources this search could cover. */
function levelSearchMessage(s) {
    if (s.status == 'busy')
        return { text: t('gdBusy'), warn: false };
    if (s.status == 'none') {
        const key = { complete: 'gdNone', partial: 'gdNoneRated', unavailable: 'gdNoUnrated', error: 'gdDown' }[s.coverage];
        return { text: t(key) + (s.similar.length ? ' ' + t('didYouMean') : ''), warn: s.coverage != 'complete' };
    }
    const count = s.results.length, partial = count > 0 && s.coverage == 'partial';
    return { text: (count ? t(count == 1 ? 'gdN1' : 'gdN').replace('{n}', count) : '') + (partial ? ' ' + t('gdPartial') : ''), warn: partial };
}

/** Draws results and suggestions, announcing the search outcome as one message. */
function renderLevelSearch() {
    const box = qs('#gdr'), s = levelSearch;
    if (!box)
        return;
    const tryName = n => `<button type=button class=xs-txt data-act=gdtry data-v="${escapeHtml(n)}">${escapeHtml(n)}</button>`;
    const message = qs('#gdm'), { text, warn } = levelSearchMessage(s);
    message.textContent = text;
    message.classList.toggle('warn', warn);
    box.innerHTML = s.status == 'none' ? (s.similar.length ? `<p class=gdsim>${s.similar.map(tryName).join('')}</p>` : '')
        : s.results.map(resultCard).join('') + (s.more && s.status == 'idle' ? `<button type=button class="xs-txt gdmore" data-act=gdmore>${t('gdMore')}</button>` : '');
    box.hidden = !box.innerHTML;
    renderLevelFilters();
}

/** Runs a search or its next page with cumulative coverage. Invalid text is reported without a request. */
async function runLevelSearch(next) {
    cancelLevelSearchTimer();
    const s = levelSearch, box = qs('#gdq');
    if (!next) {
        const q = cleanQuery(box.value);
        if (!q) {
            box.setCustomValidity(t('gdBad'));
            return box.reportValidity();
        }
        Object.assign(s, emptyLevelSearch(), { q });
    }
    const run = ++levelSearchRun, firstNew = s.results.length;
    s.status = 'busy';
    renderLevelSearch();
    if (!s.search) {
        const search = await startLevelSearch(s.q, s.f);
        if (run != levelSearchRun)
            return;
        s.search = search;
    }
    // A page can lose all its levels to the filters, so a few more pages are tried before giving up
    do {
        const { levels, more, coverage } = await nextLevelSearchPage(s.search);
        if (run != levelSearchRun)
            return;
        s.results.push(...levels.filter(l => !s.results.some(r => r.levelId == l.levelId)));
        s.more = more;
        s.coverage = coverage;
    } while (!s.results.length && s.more && s.search.page < 5);
    s.status = s.results.length ? 'idle' : 'none';
    // Known names would mislead when the requested category could not be searched, and would retry a failed sheet download
    if (!s.results.length && ['complete', 'partial'].includes(s.coverage)) {
        const similar = await similarLevelNames(s.q);
        if (run != levelSearchRun)
            return;
        s.similar = similar;
    }
    if (run == levelSearchRun) {
        renderLevelSearch();
        if (next)
            (qs(`[data-act=gdpick][data-i="${firstNew}"]`) || box).focus();
    }
}

/** Fills the form's read-only level fields with a picked result. Picking another result replaces them; searching again leaves them as they are. */
function pickLevel(f, l) {
    const set = (k, v) => {
        if (f.elements[k])
            f.elements[k].value = v ?? '';
        if (f.elements[k + 'Display'])
            f.elements[k + 'Display'].value = v ?? '';
    };
    set('name', l.name);
    set('lid', l.levelId);
    set('creator', l.creator);
    set('diff', l.diff);
    set('rating', l.rating);
    set('kind', l.kind);
    qs('#lf-face').outerHTML = difficultyFace(l, 'lf-face');
    qs('#lf-diffT').textContent = difficultyLabel(l);
    set('kindT', t(l.kind));
    qs('#gdq').setCustomValidity('');
    if (f.id == 'fm') {
        updateRankPositionRange(f);
        fillAredlPosition(f);
        fillDemonlistPosition(f);
        fillNlwTier(f);
    }
}

/** Empties the search box and its results, keeping the filters. */
function resetLevelSearch() {
    cancelLevelSearchTimer();
    levelSearchRun++;
    levelSearch = { ...emptyLevelSearch(), f: levelSearch.f };
    qs('#gdq').value = '';
    renderLevelSearch();
}

/** Picks a result and returns the search to idle. A pointer pick leaves the text box unfocused so phones keep their keyboard closed. */
function chooseLevelResult(form, level, fromKeyboard) {
    pickLevel(form, level);
    resetLevelSearch();
    if (fromKeyboard)
        qs('#gdq').focus();
    else
        qs('fieldset.gds').focus({ preventScroll: true });
}

/** Read-only level fields filled by the search: name, ID, creator, difficulty and, in the level form, the list. */
function levelFields(o, withKind) {
    const ro = (k, label, v) => `<div><label for=lf-${k}>${t(label)}</label><output id=lf-${k} name=${k}Display class=level-info-value>${escapeHtml(v)}</output><input type=hidden name=${k} value="${escapeHtml(v)}"></div>`;
    return ro('name', 'name', o.name) + ro('lid', 'lid', o.levelId) + ro('creator', 'creator', o.creator)
        + `<div><span class=lab>${t('diff')}</span><div class=fdiff>${difficultyFace(o, 'lf-face')}<span id=lf-diffT>${o.levelId || o.name ? escapeHtml(difficultyLabel(o)) : ''}</span></div></div>`
        + `<input type=hidden name=diff value="${escapeHtml(o.diff)}"><input type=hidden name=rating value="${escapeHtml(o.rating)}">`
        + (withKind ? ro('kindT', 'kind', t(o.kind)) + `<input type=hidden name=kind value="${escapeHtml(o.kind)}">` : '');
}
