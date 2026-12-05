import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createTestContext, enabled, ok } from './helpers.js';

const context = enabled ? createTestContext() : null;
after(async () => context?.cleanup());

const invalid = [
    ['profiles', 'cube_id', 0], ['profiles', 'cube_id', 486],
    ['profiles', 'username', 'Ab'], ['profiles', 'username', 'ABC'],
    ['profiles', 'username', 'a'.repeat(21)], ['profiles', 'username', 'abc-'],
    ['profiles', 'display_name', ''], ['profiles', 'display_name', 'x'.repeat(41)],
    ['profiles', 'display_name', ' Name '], ['profiles', 'display_name', 'A\nB'],
    ['profiles', 'color', 'red'], ['profiles', 'secondary_color', '#12345g'],
    ['profiles', 'bio', 'x'.repeat(301)], ['profiles', 'country', 'esp'],
    ['profiles', 'is_public', true],
    ['user_settings', 'lang', 'fr'], ['user_settings', 'theme', 'light'], ['user_settings', 'background', 'unknown'],
    ['levels', 'id', ''], ['levels', 'id', 'x'.repeat(41)], ['levels', 'id', 'bad id'],
    ['levels', 'kind', 'unknown'], ['levels', 'name', ''],
    ['levels', 'name', 'x'.repeat(101)], ['levels', 'name', 'A\nB'],
    ['levels', 'level_id', 0], ['levels', 'level_id', -1],
    ['levels', 'creator', 'x'.repeat(101)], ['levels', 'creator', 'A\tB'],
    ['levels', 'difficulty', 'unknown'], ['levels', 'rating', 'unknown'],
    ['levels', 'aredl_status', 'unknown'], ['levels', 'aredl_position', 0], ['levels', 'aredl_position', 100001],
    ['levels', 'gdl_position', 0], ['levels', 'gdl_position', 100001],
    ['levels', 'video_url', 'javascript:alert(1)'], ['levels', 'video_url', `https://${'x'.repeat(493)}`],
    ['levels', 'enjoyment', -0.1], ['levels', 'enjoyment', 10.1],
    ['levels', 'liking', -0.1], ['levels', 'liking', 10.1], ['levels', 'liking', 10.001],
    ...['gameplay', 'creativity', 'song', 'decoration'].flatMap(part => [['levels', 'rating_' + part, -0.1], ['levels', 'rating_' + part, 10.1]]),
    ['levels', 'deaths', []], ['levels', 'deaths', 1], ['levels', 'deaths', null],
    ['levels', 'deaths', { 101: 1 }], ['levels', 'deaths', { '05': 1 }],
    ['levels', 'deaths', { 5: -1 }], ['levels', 'deaths', { 5: 1.5 }],
    ['levels', 'deaths', { 5: 10000001 }], ['levels', 'deaths', { 5: '1' }],
    ['levels', 'deaths', { 5: null }], ['levels', 'deaths', { 5: {} }],
    ['level_notes', 'level_id', 'bad id'], ['level_notes', 'notes', ''], ['level_notes', 'notes', 'x'.repeat(5001)],
    ['level_tags', 'position', -1], ['level_tags', 'position', 50],
    ['list_orders', 'kind', 'unknown'], ['list_orders', 'level_ids', Array(5001).fill('level')],
    ['list_orders', 'level_ids', ['bad id']], ['list_orders', 'level_ids', ['x'.repeat(41)]], ['list_orders', 'level_ids', [null]],
    ['wishlists', 'id', 'bad id'], ['wishlists', 'id', 'x'.repeat(41)],
    ['wishlists', 'name', ''], ['wishlists', 'name', 'x'.repeat(101)], ['wishlists', 'name', 'A\nB'],
    ['wishlists', 'position', -1], ['wishlists', 'item_ids', Array(5001).fill('item')],
    ['wishlists', 'item_ids', ['bad id']], ['wishlists', 'item_ids', ['x'.repeat(41)]],
    ['wishlist_items', 'id', 'bad id'], ['wishlist_items', 'id', 'x'.repeat(41)],
    ['wishlist_items', 'wishlist_id', 'bad id'],
    ['wishlist_items', 'name', ''], ['wishlist_items', 'name', 'x'.repeat(101)], ['wishlist_items', 'name', 'A\nB'],
    ['wishlist_items', 'level_id', 0], ['wishlist_items', 'level_id', -1],
    ['wishlist_items', 'creator', 'x'.repeat(101)], ['wishlist_items', 'creator', 'A\tB'],
    ['wishlist_items', 'difficulty', 'unknown'], ['wishlist_items', 'rating', 'unknown'],
    ['wishlist_items', 'kind', 'unknown'], ['wishlist_items', 'status', 'unknown'],
    ['wishlist_items', 'progress', -1], ['wishlist_items', 'progress', 101],
    ['wishlist_items', 'runs', null], ['wishlist_items', 'runs', {}], ['wishlist_items', 'runs', 'x'], ['wishlist_items', 'runs', [1]], ['wishlist_items', 'runs', [[]]],
    ['wishlist_items', 'runs', [{ from: 30, to: 30, count: 1 }]], ['wishlist_items', 'runs', [{ from: 40, to: 30, count: 1 }]],
    ['wishlist_items', 'runs', [{ from: -1, to: 30, count: 1 }]], ['wishlist_items', 'runs', [{ from: 0, to: 101, count: 1 }]],
    ['wishlist_items', 'runs', [{ from: 1.5, to: 30, count: 1 }]], ['wishlist_items', 'runs', [{ from: '1', to: 30, count: 1 }]],
    ['wishlist_items', 'runs', [{ from: 1, to: 30, count: 0 }]], ['wishlist_items', 'runs', [{ from: 1, to: 30, count: 1.5 }]],
    ['wishlist_items', 'runs', [{ from: 1, to: 30, count: 1000001 }]], ['wishlist_items', 'runs', [{ from: 1, to: 30 }]],
    ['wishlist_items', 'runs', [{ from: 1, to: 30, count: 1, extra: 1 }]], ['wishlist_items', 'runs', [{ from: 1, to: 30, count: null }]],
    ['wishlist_items', 'runs', [{ from: 1, to: 30, count: 1 }, { from: 1, to: 30, count: 2 }]],
    ['wishlist_items', 'runs', Array.from({ length: 201 }, (_, i) => ({ from: Math.floor(i / 3), to: 100 - i % 3, count: 1 }))],
    ['tags', 'name', ''], ['tags', 'name', 'x'.repeat(41)],
    ['tags', 'name', ' Tag '], ['tags', 'name', 'A\nB'],
    ['tags', 'color', '#12345g'], ['tags', 'position', -1]
];
for (const field of ['attempts_normal', 'attempts_copy', 'time_normal', 'time_practice', 'time_practice_copy']) {
    invalid.push(['levels', field, -1], ['levels', field, 1000000001]);
}

describe('database constraints through the Data API', { skip: !enabled }, () => {
    let client;
    let userId;

    before(async () => {
        ({ id: userId, client } = await context.createUser());
        for (const [table, row] of [
            ['user_settings', { lang: 'en', theme: 'nebula', background: 'grid' }],
            ['levels', { id: 'level', kind: 'classic', name: 'Level' }],
            ['level_notes', { level_id: 'level', notes: 'Notes' }],
            ['list_orders', { kind: 'classic' }],
            ['wishlists', { id: 'wishlist', name: 'Wishlist' }],
            ['wishlist_items', { id: 'item', wishlist_id: 'wishlist', name: 'Item' }],
            ['tags', { name: 'Tag', color: '#abcdef' }],
            ['level_tags', { level_id: 'level', tag_name: 'Tag' }]
        ]) ok(await client.from(table).insert(row));
    });

    test('invalid field values are rejected without changing the row', async t => {
        for (const [index, [table, field, value]] of invalid.entries()) {
            await t.test(`${table}.${field} rejects case ${index + 1}`, async () => {
                const original = ok(await client.from(table).select('*').eq(table === 'profiles' ? 'id' : 'user_id', userId).single());
                const result = await client.from(table).update({ [field]: value }).eq(table === 'profiles' ? 'id' : 'user_id', original[table === 'profiles' ? 'id' : 'user_id']);
                assert.equal(result.error?.code, value === null ? '23502' : '23514', result.error?.message);
                assert.deepEqual(ok(await client.from(table).select('*').eq(table === 'profiles' ? 'id' : 'user_id', userId).single()), original);
            });
        }
    });

    test('valid boundary values and optional null fields are accepted', async () => {
        const deaths = Object.fromEntries(Array.from({ length: 101 }, (_, percent) => [percent, percent === 100 ? 10000000 : 0]));
        ok(await client.from('profiles').update({ username: 'player_123', is_public: true, display_name: 'x'.repeat(40), bio: 'x'.repeat(300), country: 'CR' }).not('id', 'is', null));
        const level = ok(await client.from('levels').update({
            name: 'x'.repeat(100), level_id: 123456789012, creator: 'x'.repeat(100), difficulty: 'Extreme Demon',
            rating: 'mythic', aredl_status: 'r', aredl_position: 100000, gdl_position: 100000, attempts_normal: 1000000000, attempts_copy: 0,
            time_normal: 0, time_practice: 1000000000, time_practice_copy: 0, completed_on: '2026-11-11',
            video_url: 'HTTPS://example.test/video', enjoyment: 0, liking: 10, deaths
        }).eq('id', 'level').select().single());
        assert.deepEqual(level.deaths, deaths);
        assert.equal(level.level_id, 123456789012);
        assert.equal(typeof level.level_id, 'number');
        ok(await client.from('levels').update({ gdl_position: null, deaths: {}, difficulty: null, rating: null, video_url: null }).eq('id', 'level'));
        ok(await client.from('level_notes').update({ notes: 'x'.repeat(5000) }).eq('level_id', 'level'));
        ok(await client.from('list_orders').update({ level_ids: Array(5000).fill('level') }).eq('kind', 'classic'));
        ok(await client.from('wishlists').update({ item_ids: Array(5000).fill('item') }).eq('id', 'wishlist'));
        const item = ok(await client.from('wishlist_items').update({ level_id: 123456789012, progress: 100, kind: null, status: 'done' }).eq('id', 'item').select().single());
        assert.equal(item.level_id, 123456789012);
        assert.equal(typeof item.level_id, 'number');
        for (const position of [0, 49]) {
            assert.equal(ok(await client.from('level_tags').update({ position }).eq('level_id', 'level').select().single()).position, position);
        }
        ok(await client.from('tags').update({ name: 'x'.repeat(40), color: '#ABCDEF' }).eq('name', 'Tag'));
        const anonymous = ok(await context.anon.from('levels').select('*').eq('user_id', userId));
        assert.deepEqual(anonymous, ok(await client.from('levels').select('*').eq('user_id', userId)));
        assert.equal(anonymous.length, 1);
    });

    test('profile cubes start unset and accept both catalog boundaries and null', async () => {
        const { id, client: owner } = await context.createUser();
        const profile = ok(await owner.from('profiles').select('cube_id').eq('id', id).single());
        assert.equal(profile.cube_id, null);
        for (const cubeId of [1, 485, null]) {
            const row = ok(await owner.from('profiles').update({ cube_id: cubeId }).eq('id', id).select('cube_id').single());
            assert.equal(row.cube_id, cubeId);
        }
    });

    test('ratings accept boundaries, decimals and null as JSON numbers', async () => {
        for (const value of [0, 10, 2.5, null]) {
            const row = ok(await client.from('levels').update({ enjoyment: value, liking: value }).eq('id', 'level').select().single());
            assert.equal(row.enjoyment, value);
            assert.equal(row.liking, value);
            const pulled = ok(await client.rpc('sync_pull'));
            const synced = pulled.levels.find(entry => entry.id === 'level');
            assert.equal(synced.enjoyment, value);
            assert.equal(synced.liking, value);
        }
    });

    test('rating criteria keep one decimal, the overall rating keeps three, and both sync and reach public profiles', async () => {
        const parts = { rating_gameplay: 8.1, rating_creativity: 8.1, rating_song: 8.1, rating_decoration: 8.2 };
        const empty = Object.fromEntries(Object.keys(parts).map(part => [part, null]));
        const read = ['rating_gameplay', 'rating_creativity', 'rating_song', 'rating_decoration', 'liking'];
        for (const [fields, expected] of [[{ ...parts, liking: 8.125 }, [8.1, 8.1, 8.1, 8.2, 8.125]], [{ ...parts, rating_song: 0, liking: 6.1 }, [8.1, 8.1, 0, 8.2, 6.1]], [{ ...empty, liking: 10 }, [null, null, null, null, 10]]]) {
            const { version } = ok(await client.from('levels').select('version').eq('user_id', userId).eq('id', 'level').single());
            const pushed = ok(await client.rpc('sync_push', { changes: [{ table: 'levels', key: { id: 'level' }, version, row: { id: 'level', ...fields } }] }));
            assert.equal(pushed.applied.length, 1, JSON.stringify(pushed));
            const synced = ok(await client.rpc('sync_pull')).levels.find(entry => entry.id === 'level');
            assert.deepEqual(read.map(column => synced[column]), expected);
            const seen = ok(await context.anon.from('levels').select('*').eq('user_id', userId).eq('id', 'level').single());
            assert.deepEqual(read.map(column => seen[column]), expected);
        }
    });

    test('wishlist runs start empty, keep up to 200 distinct ranges at the boundaries, and sync and reach public profiles', async () => {
        assert.deepEqual(ok(await client.from('wishlist_items').select('runs').eq('user_id', userId).eq('id', 'item').single()).runs, []);
        const most = Array.from({ length: 200 }, (_, i) => ({ from: i % 50, to: 51 + Math.floor(i / 50), count: i ? 1 : 1000000 }));
        for (const runs of [[{ from: 0, to: 100, count: 1 }, { from: 29, to: 80, count: 3 }], most, []]) {
            const { version } = ok(await client.from('wishlist_items').select('version').eq('user_id', userId).eq('id', 'item').single());
            const pushed = ok(await client.rpc('sync_push', { changes: [{ table: 'wishlist_items', key: { id: 'item' }, version, row: { id: 'item', wishlist_id: 'wishlist', name: 'Item', runs } }] }));
            assert.equal(pushed.applied.length, 1, JSON.stringify(pushed));
            assert.deepEqual(ok(await client.rpc('sync_pull')).wishlist_items.find(entry => entry.id === 'item').runs, runs);
            assert.deepEqual(ok(await context.anon.from('wishlist_items').select('runs').eq('user_id', userId).eq('id', 'item').single()).runs, runs);
        }
    });

    test('nonnumeric Geometry Dash IDs are rejected on both tables without changing the row', async () => {
        for (const table of ['levels', 'wishlist_items']) {
            const original = ok(await client.from(table).select('*').eq('user_id', userId).single());
            const result = await client.from(table).update({ level_id: 'abc' }).eq('id', original.id);
            assert.equal(result.error?.code, '22P02');
            assert.deepEqual(ok(await client.from(table).select('*').eq('user_id', userId).single()), original);
        }
    });

    test('level tags require both parents from the same account', async () => {
        const owner = await context.createUser();
        const other = await context.createUser();
        ok(await owner.client.from('levels').insert({ id: 'owner-level', kind: 'classic', name: 'Owner level' }));
        ok(await owner.client.from('tags').insert({ name: 'Owner tag', color: '#abcdef' }));
        ok(await other.client.from('levels').insert({ id: 'other-level', kind: 'classic', name: 'Other level' }));
        ok(await other.client.from('tags').insert({ name: 'Other tag', color: '#abcdef' }));
        for (const row of [
            { level_id: 'missing', tag_name: 'Owner tag' },
            { level_id: 'owner-level', tag_name: 'Missing tag' },
            { level_id: 'other-level', tag_name: 'Owner tag' },
            { level_id: 'owner-level', tag_name: 'Other tag' }
        ]) {
            const result = await owner.client.from('level_tags').insert(row);
            assert.equal(result.error?.code, '23503', result.error?.message);
            assert.deepEqual(ok(await owner.client.from('level_tags').select('*').eq('user_id', owner.id)), []);
        }
    });

    test('renaming tags moves their level tags and deleting either parent cascades', async () => {
        const { id: ownerId, client: owner } = await context.createUser();
        ok(await owner.from('levels').insert([
            { id: 'first', kind: 'classic', name: 'First' },
            { id: 'second', kind: 'classic', name: 'Second' }
        ]));
        ok(await owner.from('tags').insert({ name: 'Before', color: '#abcdef' }));
        ok(await owner.from('level_tags').insert([
            { level_id: 'first', tag_name: 'Before', position: 0 },
            { level_id: 'second', tag_name: 'Before', position: 49 }
        ]));
        ok(await owner.from('tags').update({ name: 'After' }).eq('name', 'Before'));
        assert.deepEqual(ok(await owner.from('level_tags').select('level_id,tag_name,position').eq('user_id', ownerId).order('level_id')), [
            { level_id: 'first', tag_name: 'After', position: 0 },
            { level_id: 'second', tag_name: 'After', position: 49 }
        ]);
        ok(await owner.from('levels').delete().eq('id', 'first'));
        assert.deepEqual(ok(await owner.from('level_tags').select('level_id').eq('user_id', ownerId)), [{ level_id: 'second' }]);
        ok(await owner.from('tags').delete().eq('name', 'After'));
        assert.deepEqual(ok(await owner.from('level_tags').select('*').eq('user_id', ownerId)), []);
        assert.equal(ok(await owner.from('levels').select('id').eq('user_id', ownerId).single()).id, 'second');
    });
});
