const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { PGlite } = require('../../../supabase/node_modules/@electric-sql/pglite');

const sql = readFileSync(path.resolve(__dirname, '../../../supabase/migrations/202612080001_moodflow_ai_recommendations.sql'), 'utf8');
const uuid = id => `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`;

for (const renamed of [false, true]) {
  test(`migration pages active approved songs and is service-only in the ${renamed ? 'renamed' : 'legacy'} schema`, async () => {
    const db = new PGlite();
    const [tracks, artists, features, moods, history, accounts] = renamed
      ? ['bai_hat', 'ca_si', 'dac_trung_bai_hat', 'diem_tam_trang_bai_hat', 'lich_su_nghe', 'tai_khoan']
      : ['tracks', 'artists', 'track_features', 'track_mood_scores', 'listening_history', 'app_users'];
    try {
      await db.exec(`
        create role anon; create role authenticated; create role service_role bypassrls;
        create table ${accounts}(id uuid primary key);
        create table ${artists}(id uuid primary key, name text, main_genres text[]);
        create table ${tracks}(id uuid primary key, artist_id uuid references ${artists}(id), title varchar(255), genre varchar(50),
          duration_sec int, cover_url text, audio_url text, play_count bigint, deleted_at timestamptz);
        create table ${features}(track_id uuid primary key references ${tracks}(id), bpm int, energy int, valence int,
          instrumentalness int, acousticness int, vocal_intensity int, is_estimated bool);
        create table ${moods}(track_id uuid references ${tracks}(id), mood_id text, score numeric, primary key(track_id,mood_id));
        create table ${history}(user_id uuid, played_at timestamptz);
        grant select on ${tracks}, ${artists}, ${features}, ${moods} to service_role;
        insert into ${accounts} values ('${uuid(8)}');
        insert into ${artists} values ('${uuid(9)}', 'Jack', array['Pop']);
        insert into ${tracks} (id, artist_id, title, genre, duration_sec, audio_url, deleted_at) values
          ('${uuid(1)}','${uuid(9)}','A','Pop',185,'https://public.test/a.mp3',null),
          ('${uuid(2)}','${uuid(9)}','B','Pop',190,'https://public.test/b.mp3',null),
          ('${uuid(3)}','${uuid(9)}','C','Pop',192,'https://public.test/c.mp3',now()),
          ('${uuid(4)}','${uuid(9)}','D','Pop',197,'https://public.test/d.mp3',null),
          ('${uuid(5)}','${uuid(9)}','E','Pop',199,'',null);
        insert into ${features} values ('${uuid(1)}',62,30,55,90,80,4,false);
        insert into ${moods} values ('${uuid(1)}','calm_unwind',88);
      `);
      await db.exec(sql);
      await db.exec(sql);
      await db.exec(`insert into public.moodflow_ai_track_metadata (track_id, play_allowed) values ('${uuid(2)}',false)`);
      const denied = await db.query(`select has_function_privilege('authenticated', 'public.moodflow_ai_catalog_page(uuid,integer,uuid[])', 'EXECUTE') as can_read,
        has_table_privilege('anon', 'public.moodflow_ai_track_feedback', 'SELECT') as can_read_feedback`);
      assert.deepEqual(denied.rows[0], { can_read: false, can_read_feedback: false });
      await db.exec('set role service_role');
      const first = (await db.query('select * from public.moodflow_ai_catalog_page(null, 1, null)')).rows[0];
      assert.equal(first.id, uuid(1));
      assert.equal(first.artists.name, 'Jack');
      assert.equal(first.track_features.bpm, 62);
      assert.deepEqual(first.mood_scores, [{ mood_id: 'calm_unwind', score: 88 }]);
      const next = (await db.query('select * from public.moodflow_ai_catalog_page($1, 500, null)', [uuid(1)])).rows;
      assert.deepEqual(next.map(track => track.id), [uuid(4)]);
      const selected = (await db.query('select * from public.moodflow_ai_catalog_page(null, 500, $1)', [[uuid(1), uuid(2), uuid(5)]])).rows;
      assert.deepEqual(selected.map(track => track.id), [uuid(1)]);
      await db.query('insert into public.moodflow_ai_track_feedback(user_id,track_id,reaction) values ($1,$2,$3)', [uuid(8), uuid(1), 'dislike']);
      await db.exec('reset role');
      await db.exec('set role authenticated');
      await assert.rejects(db.query('select * from public.moodflow_ai_track_feedback'), /permission denied/);
    } finally { await db.close(); }
  });
}
