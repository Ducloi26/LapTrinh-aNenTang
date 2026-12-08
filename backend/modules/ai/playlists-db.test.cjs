const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('../../../supabase/node_modules/@electric-sql/pglite');

test('playlist migration is service-only, idempotent and enforces the per-user limit', async () => {
  const db = new PGlite();
  const migration = fs.readFileSync(path.join(__dirname,'../../sql/20261208_moodflow_ai_playlists.sql'),'utf8');
  const user = '70000000-0000-4000-8000-000000000001';
  const track = '70000000-0000-4000-8000-000000000002';
  const call = 'select * from public.moodflow_ai_save_playlist($1::uuid,$2::text,$3::uuid[])';
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await db.exec(migration);
    await db.exec(migration);
    await db.exec('set role anon');
    await assert.rejects(db.query(call,[user,'Danh sách',[track]]),/permission denied/);
    await db.exec('reset role; set role service_role;');
    const save = await db.query(call,[user,'Danh sách',[track]]);
    assert.equal(save.rows[0].title,'Danh sách');
    await assert.rejects(db.query(call,[user,'Trùng bài',[track,track]]),/AI_PLAYLIST_INVALID/);
    await db.query(`insert into public.moodflow_ai_playlists (user_id,title,track_ids)
      select $1::uuid,'Playlist '||i,array[$2::uuid] from generate_series(1,49) as i`,[user,track]);
    await assert.rejects(db.query(call,[user,'Too Many',[track]]),/AI_PLAYLIST_LIMIT/);
  } finally { await db.close(); }
});
