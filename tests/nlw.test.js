import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScripts } from './load-scripts.js';

const TIERS = [{ name: 'Fuck', color: '#000000' }, { name: 'Beginner', color: '#4a86e8' }, { name: 'Insane', color: '#ff0000' }];
const SNAPSHOT = {
    classic: { updated: '2026-11-29T00:00:00.000Z', tiers: TIERS, levels: [
        [56916170, 'Bang Gang', 'DanZmeN', 0],
        [39641092, '8o X', 'Someone', 1],
        [122196131, 'ROCKBOTTOM', 'B', 2],
        [11111111, 'Twin', 'Alphirox & Meekah', 1],
        [22222222, 'Twin', 'Zeptoz & more', 2],
        [null, 'Unverified', 'Nobody', 2]
    ] },
    platform: { updated: '2026-11-29T00:00:00.000Z', tiers: TIERS, levels: [[124265112, '7 do not wait for 1', 'Ivelll', 1], [39641092, 'Same ID other tab', 'X', 2]] }
};

function createApp(responses = [SNAPSHOT]) {
    const requests = [];
    const fetch = async url => {
        requests.push(url);
        const next = responses.length > 1 ? responses.shift() : responses[0];
        if (next instanceof Error)
            throw next;
        return { ok: next != null, json: async () => next };
    };
    const { app } = loadScripts(['js/config.js', 'js/utils.js', 'js/level-rating.js', 'js/estimate.js', 'js/nlw.js'], { fetch });
    return { app, requests, tier: level => JSON.parse(JSON.stringify(app('nlwTier')(level) ?? 'none')) };
}

const extreme = fields => ({ kind: 'classic', diff: 'Extreme Demon', rating: 'epic', ...fields });

test('a level with an ID gets the tier of that ID on its own mode\'s tab only', async () => {
    const { app, tier } = createApp();
    assert.equal(await app('loadNlw()'), true);
    assert.deepEqual(tier(extreme({ levelId: '39641092' })), { name: 'Beginner', color: '#4a86e8' });
    assert.deepEqual(tier(extreme({ levelId: 39641092, kind: 'platform' })), { name: 'Insane', color: '#ff0000' });
    assert.deepEqual(tier(extreme({ levelId: '56916170' })), { name: 'Fuck', color: '#000000' });
    assert.equal(tier(extreme({ levelId: '124265112' })), 'none', 'a Platformer entry never tiers a Classic level');
});

test('an ID that is not on the tab gives no tier, even when an entry has the same name', async () => {
    const { app, tier } = createApp();
    await app('loadNlw()');
    assert.equal(tier(extreme({ levelId: '99999999', name: 'ROCKBOTTOM', creator: 'B' })), 'none');
});

test('without an ID only an unambiguous exact name matches, checked against the creator', async () => {
    const { app, tier } = createApp();
    await app('loadNlw()');
    assert.deepEqual(tier(extreme({ name: 'rockbottom' })), { name: 'Insane', color: '#ff0000' }, 'names compare normalized');
    assert.deepEqual(tier(extreme({ name: 'Unverified', creator: 'Nobody' })), { name: 'Insane', color: '#ff0000' });
    assert.equal(tier(extreme({ name: 'ROCKBOTTOM', creator: 'Someone else' })), 'none', 'a different creator is a different level');
    assert.equal(tier(extreme({ name: 'Twin' })), 'none', 'two entries share the name and nothing tells them apart');
    assert.deepEqual(tier(extreme({ name: 'Twin', creator: 'Meekah' })), { name: 'Beginner', color: '#4a86e8' });
    assert.deepEqual(tier(extreme({ name: 'Twin', creator: 'zeptoz' })), { name: 'Insane', color: '#ff0000' });
    assert.equal(tier(extreme({ name: 'ROCKBOT' })), 'none', 'no partial or fuzzy names');
});

test('only Insane and Extreme Demons, or levels whose difficulty is still unknown, are looked up', async () => {
    const { app, tier } = createApp();
    await app('loadNlw()');
    assert.deepEqual(tier(extreme({ levelId: '39641092', diff: 'Insane Demon' })), { name: 'Beginner', color: '#4a86e8' });
    for (const diff of ['Hard Demon', 'Medium Demon', 'Easy Demon', 'Insane', 'Harder', 'Hard', 'Normal', 'Easy', 'Auto'])
        assert.equal(app('nlwTier')(extreme({ levelId: '39641092', diff })), null, diff);
    assert.equal(app('nlwTier')(extreme({ levelId: '39641092', diff: null, rating: 'unrated' })), null);
    assert.deepEqual(tier(extreme({ levelId: '39641092', diff: null, rating: null })), { name: 'Beginner', color: '#4a86e8' });
});

test('an eligible level has no answer yet before the snapshot loads, and an ineligible one is settled at once', () => {
    const { app } = createApp();
    assert.equal(app('nlwTier')(extreme({ levelId: '39641092' })), undefined);
    assert.equal(app('nlwTier')(extreme({ levelId: '39641092', diff: 'Hard' })), null);
    assert.equal(app('nlwUnavailable()'), false);
});

test('the snapshot is downloaded once per visit', async () => {
    const { app, requests } = createApp();
    await Promise.all([app('loadNlw()'), app('loadNlw()')]);
    await app('loadNlw()');
    assert.deepEqual(requests, ['data/nlw.json']);
});

test('a failed or malformed download leaves tiers unknown, reports the source unavailable and is retried', async () => {
    const broken = { classic: SNAPSHOT.classic, platform: { tiers: [{ name: 'X', color: 'red' }], levels: [] } };
    const { app, requests, tier } = createApp([Error('offline'), null, broken, SNAPSHOT]);
    for (let attempt = 0; attempt < 3; attempt++) {
        assert.equal(await app('loadNlw()'), false);
        assert.equal(app('nlwUnavailable()'), true);
        assert.equal(app('nlwTier')(extreme({ levelId: '39641092' })), undefined);
    }
    assert.equal(await app('loadNlw()'), true);
    assert.equal(app('nlwUnavailable()'), false);
    assert.deepEqual(tier(extreme({ levelId: '39641092' })), { name: 'Beginner', color: '#4a86e8' });
    assert.equal(requests.length, 4);
});
