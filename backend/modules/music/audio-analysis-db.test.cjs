const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require('../../../supabase/node_modules/@electric-sql/pglite');
test('analysis RPC fills unknown columns, preserves curated values/BPM, and only allows service_role',async()=>{
  const db=new PGlite();
  const ids=[1,2,3].map(n=>`00000000-0000-4000-8000-00000000000${n}`);
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create table tracks(id uuid primary key);
      create table track_features(track_id uuid primary key references tracks,bpm int,energy int,valence int,instrumentalness int,is_estimated boolean);
      insert into tracks values('${ids[0]}'),('${ids[1]}'),('${ids[2]}');
      insert into track_features values('${ids[0]}',132,null,null,null,true),('${ids[1]}',90,10,20,99,false);`);
    const sql=fs.readFileSync(path.join(__dirname,'../../sql/audius-analysis.sql'),'utf8');
    await db.exec(sql);await db.exec(sql);
    const call=async(id,energy=73)=>db.query('select fill_audius_track_features($1,$2,12,60)',[id,energy]);
    await db.exec('set role service_role');
    await call(ids[0]);await call(ids[1]);await call(ids[2]);
    await assert.rejects(call(ids[0],101),/Invalid audio analysis/);
    await db.exec('reset role');
    const rows=(await db.query('select * from track_features order by track_id')).rows;
    assert.deepEqual(rows[0],{track_id:ids[0],bpm:132,energy:73,valence:60,instrumentalness:12,is_estimated:true});
    assert.deepEqual(rows[1],{track_id:ids[1],bpm:90,energy:10,valence:20,instrumentalness:99,is_estimated:false});
    assert.equal(rows[2].energy,73);
    await db.exec('set role authenticated');await assert.rejects(call(ids[0]),/permission denied/);
  } finally {await db.close();}
});
