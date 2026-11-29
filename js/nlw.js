/**
 * NLW tiers from the daily snapshot of the Non-Listworthy Extreme Demons sheet (data/nlw.json, scripts/build-nlw.js).
 * A tier is looked up whenever it is shown and never saved, so a new snapshot updates every level at once.
 */

/** In-game difficulties found on the NLW tabs (Insane Demons sit mostly in its lowest tiers). */
const NLW_DIFFICULTIES = ['Insane Demon', 'Extreme Demon'];

/** Both tabs indexed by level ID and by normalized name, once the snapshot has loaded. */
let nlwTabs = null;
let nlwLoad = null;
let nlwFailed = false;

const validNlwTab = tab => Array.isArray(tab?.levels) && Array.isArray(tab.tiers)
    && tab.tiers.every(tier => typeof tier?.name == 'string' && /^#[0-9a-f]{6}$/i.test(tier.color));

function indexNlwTab(tab) {
    const byId = new Map(), byName = new Map();
    for (const entry of tab.levels) {
        if (entry[0] != null)
            byId.set(String(entry[0]), entry);
        const name = normalizeName(entry[1]);
        byName.set(name, [...byName.get(name) || [], entry]);
    }
    return { tiers: tab.tiers, byId, byName };
}

/** Loads the snapshot once per visit and reports success; a failed load is tried again on the next call. */
function loadNlw() {
    nlwLoad ||= fetch('data/nlw.json').then(r => r.ok ? r.json() : null).catch(() => null).then(data => {
        nlwFailed = !(validNlwTab(data?.classic) && validNlwTab(data?.platform));
        if (nlwFailed) {
            nlwLoad = null;
            return false;
        }
        nlwTabs = { classic: indexNlwTab(data.classic), platform: indexNlwTab(data.platform) };
        return true;
    });
    return nlwLoad;
}

/** True when the snapshot could not be loaded, so a missing tier means "unknown", not "not on the sheet". */
const nlwUnavailable = () => !nlwTabs && nlwFailed;

/** Only Insane and Extreme Demons can be on the sheet; a level whose difficulty is not known yet is still looked up. */
const nlwEligible = level => NLW_DIFFICULTIES.includes(level.diff) || (!DIFFICULTIES.includes(level.diff) && level.rating != 'unrated');

/** Creators as the sheet lists them, such as «Alphirox & Meekah» or «Zeptoz & more». */
const sheetCreators = text => String(text).split(/\s*(?:&|,|\band\b)\s*/i).map(normalizeName).filter(Boolean);

/** The one entry with the same normalized name, narrowed by creator when the level has one; none when it stays ambiguous. */
function nlwNameMatch(tab, level) {
    const named = tab.byName.get(normalizeName(level.name)) || [];
    const candidates = level.creator ? named.filter(entry => sheetCreators(entry[2]).includes(normalizeName(level.creator))) : named;
    return candidates.length == 1 ? candidates[0] : null;
}

/**
 * The level's tier { name, color } on its own mode's tab: null when it is not there or cannot be, undefined until the snapshot loads.
 * A level with an ID matches only by that ID, so a same-name entry never lends it a tier.
 */
function nlwTier(level) {
    const id = String(level.levelId ?? '');
    if (!nlwEligible(level) || (!/^\d+$/.test(id) && !level.name))
        return null;
    if (!nlwTabs)
        return undefined;
    const tab = nlwTabs[level.kind == 'platform' ? 'platform' : 'classic'];
    const entry = /^\d+$/.test(id) ? tab.byId.get(id) : nlwNameMatch(tab, level);
    return entry ? tab.tiers[entry[3]] : null;
}
