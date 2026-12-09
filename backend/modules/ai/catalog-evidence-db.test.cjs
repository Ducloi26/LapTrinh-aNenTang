const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { PGlite } = require('../../../supabase/node_modules/@electric-sql/pglite');
const { createCatalogMetadataReader } = require('./catalog-metadata.cjs');

const migrations = path.resolve(__dirname, '../../../supabase/migrations');
const id = '00000000-0000-4000-8000-000000000041';
const otherId = '00000000-0000-4000-8000-000000000042';

test('evidence migration merges topic tags, keeps newer chart data and rejects unrelated tracks', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.tracks(
        id uuid primary key, title text, deleted_at timestamptz, artist_id uuid, genre text,
        cover_url text, audio_url text, duration_sec integer, play_count bigint
      );
      create table public.artists(id uuid primary key, name text);
      create table public.track_features(track_id uuid primary key, bpm int, energy int, valence int, instrumentalness int);
      grant select on public.tracks to service_role;
      insert into public.tracks (id, title, audio_url) values
        ('${id}', 'Bài Tết', 'https://example.test/tet.mp3'),
        ('${otherId}', 'Bài đã đổi tên', 'https://example.test/other.mp3');
    `);
    for (const file of ['202612080001_moodflow_ai_recommendations.sql', '202612080002_moodflow_catalog_evidence.sql']) {
      await db.exec(readFileSync(path.join(migrations, file), 'utf8'));
    }
    const batch = [{
      track_id: id, title: 'Bài Tết', tags: ['Tết Nguyên Đán'], sources: ['https://example.test/source'],
      tiktok_rank: 4, tiktok_chart_date: '2026-12-08', historical_tiktok_rank: 8, historical_tiktok_date: '2021-12-06',
    }, { track_id: otherId, title: 'Sai tên', tags: ['Chúc Tết'] }];
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.moodflow_merge_catalog_evidence($1::jsonb)', [JSON.stringify(batch)]), /permission denied/);
    await db.exec('reset role; set role service_role');
    const write = async records => (await db.query('select public.moodflow_merge_catalog_evidence($1::jsonb) as saved',
      [JSON.stringify(records)])).rows[0].saved;
    assert.equal(await write(batch), 1);
    assert.equal(await write([{ ...batch[0], tags: ['Đoàn viên'], tiktok_rank: 10, tiktok_chart_date: '2026-12-01' }]), 1);
    const { rows } = await db.query(`
      select tags, sources, tiktok_rank, historical_tiktok_rank from public.moodflow_ai_track_metadata
    `);
    assert.deepEqual(rows, [{
      tags: ['Tết Nguyên Đán', 'Đoàn viên'], sources: ['https://example.test/source'],
      tiktok_rank: 4, historical_tiktok_rank: 8,
    }]);
  } finally {
    await db.close();
  }
});

test('published track evidence is available to the local catalogue without private source files', async () => {
  const metadata = await createCatalogMetadataReader(null)();
  assert.ok([...metadata.values()].some(row => row.tags.includes('Tết Nguyên Đán')));
  assert.ok([...metadata.values()].some(row => row.tags.includes('TikTok đời đầu')));
});
