/**
 * Stored profiles, interface state and access helpers.
 */

/** True when the saved data could not be read at startup and was moved to localStorage.gdpBroken. */
let storeWasUnreadable = false;

/** Reads the saved profiles. If they cannot be read, keeps a copy aside so the app can still start. */
function loadStore() {
    const raw = localStorage.gdp;
    if (!raw)
        return null;
    try {
        const s = JSON.parse(raw), ids = Object.keys(s.profs || {}).filter(id => s.profs[id]?.data);
        if (ids.length) {
            if (!ids.includes(s.cur))
                s.cur = ids[0];
            return s;
        }
    }
    catch {
    }
    localStorage.gdpBroken = raw;
    storeWasUnreadable = true;
    return null;
}

/** Profile store: { cur: active profile id, profs: { id: { name, color, secondaryColor, data } } }. */
let store = loadStore();

/** Active profile data: levels, order, wishlists and tags. */
let profile = store && store.profs[store.cur].data;

let cloudUser = null;
let viewing = null;

const canEdit = () => !viewing;

/**
 * The estimator's state. `path` is the user's choice, 'scratch' or 'own', or null before it; `ownKind` is the list searched on the own path.
 * `form` is the level form that opened the estimator over itself, or null on the Compare screen.
 */
const emptyEstimate = () => ({ path: null, ownKind: 'classic', form: null, id: null, level: null, attempts: '', seconds: null, page: 0, position: '' });

/** Interface state: screen, selection, search, statistics views (rankings, comparison, timeline), theme and language. */
let ui = {
    tab: 'home', listsExpanded: false, wl: null, wishFx: null, q: '', tagFilter: [], diffFilter: [], rateFilter: [], listSort: 'rank', z: 28, lang: localStorage.gl || 'es', theme: themeOf(localStorage.gt), background: backgroundOf(localStorage.gbg),
    rankingMode: 'classic', rankingMetric: 'att', rankingDirection: 'desc', rankingAll: false,
    comparison: { kind: 'classic', slots: [null, null], target: null, queries: ['', ''] }, timelineMetric: 'att',
    compareView: 'lists', estimate: emptyEstimate()
};

const isListTab = () => ['classic', 'platform'].includes(ui.tab);

/** Clears the name search, the filters and the display order, so the next list opens unfiltered in ranking order. */
function resetListFilters() {
    ui.levelSelection = null;
    ui.q = '';
    ui.tagFilter = [];
    ui.diffFilter = [];
    ui.rateFilter = [];
    ui.listSort = 'rank';
}

const emptyProfile = () => ({ ratingScale: 10, firstStepsRetired: true, levels: [], order: { classic: [], platform: [] }, wishlists: [], tags: [] });

const save = () => {
    if (!canEdit())
        return;
    return cloudUser ? saveCloud() : localStorage.gdp = JSON.stringify(store);
};

/** Migrates profile colours by their original position, saving only when needed. */
function ensureProfileColors() {
    let changed = false;
    Object.keys(store.profs).forEach((id, i) => {
        if (!isHexColor(store.profs[id].color)) {
            store.profs[id].color = PROFILE_COLORS[i % PROFILE_COLORS.length];
            changed = true;
        }
        if (!isHexColor(store.profs[id].secondaryColor)) {
            store.profs[id].secondaryColor = DEFAULT_SECONDARY_COLOR;
            changed = true;
        }
    });
    if (changed)
        save();
}

/** First unused preset, or the next position colour when every preset is used. */
function nextProfileColor() {
    const profiles = Object.values(store.profs), used = new Set(profiles.map(p => isHexColor(p.color) ? p.color.toLowerCase() : ''));
    return PROFILE_COLORS.find(color => !used.has(color)) || PROFILE_COLORS[profiles.length % PROFILE_COLORS.length];
}

const findLevel = id => profile.levels.find(l => l.id == id);

/** The saved level of a mode that a search result or wishlist entry refers to: by Geometry Dash ID, or by name when either has none. */
const findSameLevel = (item, kind) => profile.levels.find(l => l.kind == kind && (item.levelId && l.levelId ? String(l.levelId) == String(item.levelId) : l.name.toLowerCase() == item.name.toLowerCase()));

function activateProfile(id) {
    ui.levelSelection = null;
    store.cur = id;
    profile = store.profs[id].data;
    ensureProfileDefaults();
}

function removeFromOrder(id) {
    for (const kind in profile.order)
        profile.order[kind] = profile.order[kind].filter(x => x != id);
}

/** Checks an imported profile's shape and the fields the screens treat as text, so a hand-edited file cannot stop them from drawing. */
function isValidProfileData(d) {
    const isObj = v => v != null && typeof v == 'object', isList = (a, check = isObj) => Array.isArray(a) && a.every(check);
    const isText = v => typeof v == 'string', isNamed = x => isObj(x) && isText(x.name);
    const isLevel = l => isNamed(l) && (l.date == null || isText(l.date)) && (l.tags == null || isList(l.tags, isText));
    return isObj(d)
        && isList(d.levels, isLevel)
        && isObj(d.order) && Array.isArray(d.order.classic) && Array.isArray(d.order.platform)
        && (d.wishlists == null || isList(d.wishlists, w => isObj(w) && isList(w.items, isNamed)))
        && (d.tags == null || isList(d.tags, isNamed));
}

/** Deaths per percent kept from saved or imported data: whole percentages from 0 to 100 with a count of zero or more. */
const cleanDeaths = d => Object.fromEntries(Object.entries(d && typeof d == 'object' ? d : {}).filter(([k, v]) => /^(100|[1-9]?\d)$/.test(k) && Number.isInteger(v) && v >= 0));

/** The marker also distinguishes new server rows from legacy local backups. */
function migrateRatingScale(data) {
    if (data.ratingScale === 10)
        return false;
    for (const level of data.levels) {
        for (const field of ['enj', 'lik']) {
            if (level[field] != null)
                level[field] = Number.isFinite(Number(level[field])) ? (Number(level[field]) + 10) / 2 : null;
        }
    }
    data.ratingScale = 10;
    return true;
}

const TAG_PALETTE = ['#ff2bd6', '#00e5ff', '#ffd400', '#7cff6b', '#ff7a3d', '#9d7bff'];

/** Colour for the next tag added to the catalog, cycling through the palette. */
const nextTagColor = () => TAG_PALETTE[profile.tags.length % TAG_PALETTE.length];

const RETIRED_FIRST_STEPS_TAG = 'Pre-Extremes';

/**
 * Levels tagged "Pre-Extremes" used to be listed apart under "First steps". Older profiles drop that tag once and those levels
 * become unplaced; the marker lets a tag created later with the same name stay an ordinary tag.
 */
function retireFirstStepsTag(data) {
    if (data.firstStepsRetired)
        return false;
    const retiredLevels = data.levels.filter(level => (level.tags || []).includes(RETIRED_FIRST_STEPS_TAG));
    const retired = new Set(retiredLevels.map(level => level.id));
    retiredLevels.forEach(level => level.tags = level.tags.filter(name => name != RETIRED_FIRST_STEPS_TAG));
    data.tags = (data.tags || []).filter(tag => tag.name != RETIRED_FIRST_STEPS_TAG);
    for (const kind in data.order)
        data.order[kind] = data.order[kind].filter(id => !retired.has(id));
    data.firstStepsRetired = true;
    return true;
}

/**
 * Fills missing fields in older or imported profiles.
 * Imported files are only checked for their shape, so statuses and deaths are cleaned here before any template renders them.
 */
function ensureProfileDefaults() {
    const ratingsChanged = migrateRatingScale(profile), firstStepsChanged = retireFirstStepsTag(profile);
    profile.wishlists = profile.wishlists || [];
    fixIds(profile.levels, 'n');
    profile.levels.forEach(l => l.deaths = cleanDeaths(l.deaths));
    const scoresChanged = profile.levels.filter(cleanLevelRating).length > 0;
    fixIds(profile.wishlists, 'w');
    profile.wishlists.forEach(w => {
        fixIds(w.items, 'i');
        w.items.forEach(i => {
            i.status = ['todo', 'prog', 'done'].includes(i.status) ? i.status : i.done ? 'done' : 'todo';
            if (!['classic', 'platform'].includes(i.kind))
                delete i.kind;
            if (!Number.isInteger(i.pct) || i.pct < 0 || i.pct > 100)
                delete i.pct;
            const runs = cleanRuns(i.runs);
            if (runs.length)
                i.runs = runs;
            else
                delete i.runs;
        });
    });
    let tagsChanged = !profile.tags;
    profile.tags = profile.tags || [];
    const names = new Set(profile.tags.map(tag => tag.name));
    for (const level of profile.levels) {
        const tags = [...new Set(level.tags || [])];
        if (tags.length != (level.tags || []).length) {
            level.tags = tags;
            tagsChanged = true;
        }
        for (const name of tags) {
            if (!names.has(name)) {
                profile.tags.push({ name, color: nextTagColor() });
                names.add(name);
                tagsChanged = true;
            }
        }
    }
    if (tagsChanged || ratingsChanged || scoresChanged || firstStepsChanged)
        save();
}

/** Gives a new id to every entry that has none or repeats an earlier one. */
function fixIds(entries, prefix) {
    const seen = new Set();
    entries.forEach(x => {
        if (!x.id || seen.has(x.id))
            x.id = newId(prefix);
        seen.add(x.id);
    });
}
