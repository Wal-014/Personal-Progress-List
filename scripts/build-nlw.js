/**
 * Builds data/nlw.json, the NLW tier of each level on the Non-Listworthy Extreme Demons spreadsheet, from only its
 * Classic ("Tha Levles") and Platformer ("Tha Plevles") tabs. Run by the deploy jobs every day, or locally with `npm run nlw`.
 *
 * Each tab, as checked on 2026-11-29: a header row whose second cell is "Levle Names" and eighth is "HIDDEN ID COLUMN";
 * tier header rows whose second cell is "| <name> Tier" (or "| Fuck", the levels the sheet cannot rank); then level rows
 * with the name in the second cell, the creators in the third and the level ID in the eighth. The CSV export holds no
 * formatting, so each tier's color is read from the sheet's HTML view: the background its level names are painted with.
 *
 * Output: { classic: tab, platform: tab }, each tab { updated, tiers: [{ name, color }], levels: [[id or null, name, creators, tier index]] }.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseCsv } from './build-levels.js';

const SHEET = 'https://docs.google.com/spreadsheets/d/1YxUE2kkvhT2E6AjnkvTf-o8iu_shSLbuFkEFcZOvieA';
export const TABS = { classic: { gid: '0', minLevels: 800 }, platform: { gid: '339121001', minLevels: 80 } };
const OUT = 'data/nlw.json';
export const UNRANKABLE = 'Fuck';
const WHITE = '#ffffff';

const tierName = cell => {
    const name = cell.startsWith('| ') ? cell.slice(2).trim() : null;
    return name == UNRANKABLE ? name : name?.endsWith(' Tier') ? name.slice(0, -' Tier'.length) : null;
};
const isSection = cell => cell.startsWith('| ');

/** Tiers in sheet order and their levels. Rows outside a tier (shortcuts, links to other sheets) are skipped. An ID listed under two tiers is ambiguous and left out. */
export function parseTab(rows) {
    const header = rows[0] || [];
    if (header[1]?.trim() != 'Levle Names' || header[7]?.trim() != 'HIDDEN ID COLUMN')
        throw Error('Unexpected header row: ' + JSON.stringify(header.slice(0, 8)));
    const tiers = [], levels = [], tierById = new Map();
    let tier = -1;
    for (const row of rows.slice(1)) {
        const name = (row[1] || '').trim();
        if (isSection(name)) {
            const found = tierName(name);
            tier = found ? tiers.push(found) - 1 : -1;
            continue;
        }
        if (tier < 0 || !name)
            continue;
        const id = /^\d+$/.test((row[7] || '').trim()) ? Number(row[7].trim()) : null;
        if (id != null && tierById.has(id)) {
            if (tierById.get(id) != tier)
                tierById.set(id, -1);
            continue;
        }
        if (id != null)
            tierById.set(id, tier);
        levels.push([id, name, (row[2] || '').trim(), tier]);
    }
    return { tiers, levels: levels.filter(([id]) => id == null || tierById.get(id) >= 0) };
}

const textOf = cell => cell.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

/** Each tier's color: the most common background of its level-name cells in the sheet's HTML view, ignoring plain white cells. */
export function tierColors(html) {
    const classes = new Map([...html.matchAll(/\.(s\d+)\{([^}]*)\}/g)].map(([, name, rules]) => [name, rules.match(/(?:^|;)background-color:(#[0-9a-f]{6})/i)?.[1].toLowerCase()]));
    const counts = new Map();
    let tier = null;
    for (const [, row] of html.matchAll(/<tr>(.*?)<\/tr>/gs)) {
        const cells = [...row.matchAll(/<td class="(s\d+)"[^>]*>(.*?)<\/td>/gs)].map(([, name, content]) => ({ color: classes.get(name), text: textOf(content) }));
        if (cells.length < 2)
            continue;
        if (isSection(cells[1].text)) {
            tier = tierName(cells[1].text);
            continue;
        }
        const color = cells[1].color;
        if (tier && cells[1].text && color && color != WHITE) {
            const tally = counts.get(tier) || new Map();
            tally.set(color, (tally.get(color) || 0) + 1);
            counts.set(tier, tally);
        }
    }
    return new Map([...counts].map(([name, tally]) => [name, [...tally].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** Checks a parsed tab and attaches its colors; throws when the sheet changed so much that the old copy should stay. */
export function buildTab({ tiers, levels }, colors, minLevels, updated) {
    if (levels.length < minLevels)
        throw Error(`Only ${levels.length} levels; expected at least ${minLevels}`);
    const missing = tiers.filter(name => !colors.has(name));
    if (missing.length)
        throw Error('No color for ' + missing.join(', '));
    return { updated, tiers: tiers.map(name => ({ name, color: colors.get(name) })), levels };
}

async function download(url) {
    const res = await fetch(url);
    if (!res.ok)
        throw Error(`HTTP ${res.status} for ${url}`);
    return res.text();
}

/** Keeps the previous copy of each tab whose update failed, so one broken tab never clears the other mode; throws when a tab has neither. */
export function mergeTabs(fresh, previous) {
    const out = {};
    for (const [kind, result] of Object.entries(fresh)) {
        out[kind] = result instanceof Error ? previous[kind] : result;
        if (result instanceof Error)
            console.log(`::warning::NLW ${kind} tab not updated: ${result.message}${out[kind] ? '; keeping the copy from ' + out[kind].updated : ''}`);
        if (!out[kind])
            throw Error(`No NLW data for the ${kind} tab`);
    }
    return out;
}

async function main() {
    const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
    const pages = await Promise.all(Object.values(TABS).map(({ gid }) => download(`${SHEET}/htmlview/sheet?headers=false&gid=${gid}`).catch(() => '')));
    // Both tabs paint a tier the same way, so a tier one tab cannot color takes the other tab's color.
    const colors = new Map(pages.flatMap(page => [...tierColors(page)]).reverse());
    const fresh = {};
    for (const [kind, { gid, minLevels }] of Object.entries(TABS)) {
        fresh[kind] = await download(`${SHEET}/export?format=csv&gid=${gid}`)
            .then(csv => buildTab(parseTab(parseCsv(csv)), colors, minLevels, new Date().toISOString()))
            .catch(error => error);
    }
    const out = mergeTabs(fresh, previous);
    writeFileSync(OUT, JSON.stringify(out));
    for (const [kind, tab] of Object.entries(out))
        console.log(`${kind}: ${tab.levels.length} levels in ${tab.tiers.length} tiers, from ${tab.updated}`);
}

if (import.meta.url == pathToFileURL(process.argv[1]).href)
    await main();
