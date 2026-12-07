const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require('../../../supabase/node_modules/@electric-sql/pglite');

test('context migration preserves rows, snapshots metadata atomically, and restricts RPC execution',async()=>{
  const db=new PGlite();
  const user='00000000-0000-4000-8000-000000000001';
  const track='00000000-0000-4000-8000-000000000002';
  try {
    // Minimal contracts for the two already-installed RPCs. Test only the new wrapper here.
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.app_users(id uuid primary key);
      create table public.tracks(id uuid primary key,play_count int default 0);
      create table public.listening_history(id bigserial primary key,user_id uuid references public.app_users,
        track_id uuid references public.tracks,listened_sec int,playback_id text,unique(user_id,playback_id));
      insert into public.app_users values('${user}');insert into public.tracks values('${track}',0);
      insert into public.listening_history(user_id,track_id,listened_sec,playback_id) values('${user}','${track}',8,'legacy-listen');
      create function public.record_listening_history(
        p_playback_id text,p_user_id uuid,p_track_id uuid,p_listened_sec integer,
        p_duration_sec double precision,p_end_reason text,p_played_at timestamptz,
        p_journey_id uuid,p_mood_id text,p_stage text
      ) returns jsonb language plpgsql security definer as $$declare v_id bigint;begin
        if p_listened_sec<5 then return jsonb_build_object('recorded',false);end if;
        insert into public.listening_history(user_id,track_id,listened_sec,playback_id)
          values(p_user_id,p_track_id,p_listened_sec,p_playback_id)
          on conflict(user_id,playback_id) do nothing returning id into v_id;
        if v_id is null then return jsonb_build_object('recorded',false,'reason','already_recorded');end if;
        update public.tracks set play_count=play_count+1 where id=p_track_id;
        return jsonb_build_object('recorded',true,'id',v_id);end;$$;
      create function public.record_backend_listening_history(
        p_playback_id text,p_user_id uuid,p_track_id uuid,p_listened_sec integer,
        p_duration_sec double precision,p_end_reason text,p_played_at timestamptz,
        p_journey_id uuid,p_mood_id text,p_stage text
      ) returns jsonb language sql security definer as $$
        select public.record_listening_history($1,$2,$3,$4,$5,$6,$7,$8,$9,$10);$$;
      revoke all on function public.record_backend_listening_history(text,uuid,uuid,integer,double precision,text,timestamptz,uuid,text,text) from public;
    `);
    const sql=fs.readFileSync(path.join(__dirname,'../../sql/listening-history-context.sql'),'utf8');
    await db.exec(sql);await db.exec(sql);
    const call=async(id,mood='heartbreak_healing',activity='meditation',seconds=8,rpc='record_backend_listening_history_with_context',actor=user)=>
      (await db.query(`select public.${rpc}($1,$2,$3,$4,100,'changed',now(),null,$5,null,$6) as result`,
        [id,actor,track,seconds,mood,activity])).rows[0].result;
    const legacy=(await db.query("select * from public.listening_history where playback_id='legacy-listen'")).rows[0];
    assert.equal(legacy.mood_id,null);assert.equal(legacy.activity_id,null);
    await db.exec('set role service_role');
    assert.equal((await call('session-1')).recorded,true);
    assert.equal((await call('session-1','deep_focus','deep_work')).reason,'already_recorded');
    assert.equal((await call('session-2','deep_focus','deep_work')).recorded,true);
    assert.equal((await call('session-3',null,null)).recorded,true);
    assert.equal((await call('short-listen',null,null,4)).recorded,false);
    await assert.rejects(call('invalid-mood','made_up'),/Invalid listening context/);
    await assert.rejects(call('invalid-activity',null,'made_up'),/Invalid listening context/);
    await db.exec('reset role');
    const rows=(await db.query("select mood_id,activity_id from public.listening_history where playback_id like 'session-%' order by playback_id")).rows;
    assert.deepEqual(rows,[
      {mood_id:'heartbreak_healing',activity_id:'meditation'},
      {mood_id:'deep_focus',activity_id:'deep_work'},
      {mood_id:null,activity_id:null},
    ]);
    assert.equal((await db.query('select play_count from public.tracks')).rows[0].play_count,3);

    await db.exec(`create function reject_context() returns trigger language plpgsql as $$begin
      if new.activity_id='workout' then raise exception 'Context failure';end if;return new;end;$$;
      create trigger reject_context before update on public.listening_history for each row execute function reject_context();`);
    await assert.rejects(call('must-rollback',null,'workout'),/Context failure/);
    assert.equal((await db.query("select count(*)::int as n from public.listening_history where playback_id='must-rollback'")).rows[0].n,0);
    assert.equal((await db.query('select play_count from public.tracks')).rows[0].play_count,3);

    await db.exec(`select set_config('request.jwt.claim.sub','${user}',false);set role authenticated;`);
    await assert.rejects(call('not-backend'),/permission denied/);
    assert.equal((await call('supabase-listen',null,'sleep',8,'record_listening_history_with_context')).recorded,true);
    await assert.rejects(call('wrong-user',null,null,8,'record_listening_history_with_context',track),/Authentication required/);
    await db.exec('reset role;set role anon');
    await assert.rejects(call('anon-listen',null,null,8,'record_listening_history_with_context'),/permission denied/);
  } finally {await db.close();}
});
