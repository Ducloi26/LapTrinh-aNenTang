const assert=require('node:assert/strict');
const {test}=require('node:test');
const {loadModule}=require('./test-support.cjs');

function fixture(initial = {}) {
  const storage=new Map(Object.entries(initial));
  const browserListeners=new Set();
  const globals={
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    window:{addEventListener:(_event,listener)=>browserListeners.add(listener),removeEventListener:(_event,listener)=>browserListeners.delete(listener)},
  };
  const cache=new Map();
  const session=loadModule('services/backend-session.ts',{},globals,cache);
  const {bindListeningAccount}=loadModule('services/listening-account.ts',{},globals,cache);
  let resolveSession, callback;
  const auth={
    getSession:()=>new Promise(resolve=>{resolveSession=resolve;}),
    onAuthStateChange:listener=>{callback=listener;return {data:{subscription:{unsubscribe(){callback=null;}}}};},
  };
  return {session,storage,browserListeners,bind:(account,flush=async()=>{})=>bindListeningAccount(auth,account,flush),
    restore:user=>resolveSession({data:{session:user?{user:{id:user}}:null}}),
    authEvent:user=>callback?.('SIGNED_IN',user?{user:{id:user}}:null),
    storageEvent:key=>browserListeners.forEach(listener=>listener({key})),
  };
}

test('backend login immediately enables history and updates the Music DNA profile without playing a song',()=>{
  const f=fixture(),accounts=[],profiles=[];
  const off=f.bind(id=>accounts.push(id));
  const offProfile=f.session.onBackendSessionChange(()=>profiles.push(f.session.getBackendProfile()));
  assert.equal(accounts.at(-1),null);
  f.session.saveBackendSession('token-a',{id:'account-a',displayName:'Diep',role:'user'});
  assert.equal(accounts.at(-1),'account-a');
  assert.equal(Boolean(accounts.at(-1)),true);
  assert.equal(profiles.at(-1).userId,'account-a');
  assert.equal(profiles.at(-1).userName,'Diep');
  f.session.clearBackendSession();
  assert.equal(accounts.at(-1),null);assert.equal(profiles.at(-1),null);
  off();offProfile();
});

test('restored backend accounts take priority over Supabase guest events and late session restoration',async()=>{
  const f=fixture({moodflow_token:'token-a',moodflow_user:JSON.stringify({id:'account-a'})}),accounts=[];
  const off=f.bind(id=>accounts.push(id));
  assert.equal(accounts.at(-1),'account-a');
  f.authEvent('supabase-guest');
  f.restore('older-guest');await Promise.resolve();
  assert.equal(accounts.at(-1),'account-a');
  f.session.clearBackendSession();
  assert.equal(accounts.at(-1),'supabase-guest');
  f.authEvent(null);assert.equal(accounts.at(-1),null);
  off();
});

test('a stale Supabase getSession cannot undo a newer sign-out',async()=>{
  const f=fixture(),accounts=[];
  const off=f.bind(id=>accounts.push(id));
  f.authEvent('supabase-user');f.authEvent(null);
  f.restore('supabase-user');await Promise.resolve();
  assert.equal(accounts.at(-1),null);
  off();
});

test('account changes in another tab synchronize the player, and disposal removes listeners',()=>{
  const f=fixture(),accounts=[];
  const off=f.bind(id=>accounts.push(id));
  f.storage.set('moodflow_token','token-b');
  f.storage.set('moodflow_user',JSON.stringify({id:'account-b'}));
  f.storageEvent('moodflow_user');assert.equal(accounts.at(-1),'account-b');
  off();const count=accounts.length;
  f.session.saveBackendSession('token-c',{id:'account-c'});
  f.storageEvent('moodflow_user');f.authEvent('guest');
  assert.equal(accounts.length,count);assert.equal(f.browserListeners.size,0);
});

test('playback after login records the signed-in account, and account switching does not reassign old seconds',()=>{
  const f=fixture();let now=0;const records=[];
  const {ListeningHistoryTracker}=loadModule('services/listening-history-tracker.ts');
  const tracker=new ListeningHistoryTracker(row=>records.push(row),()=>now*1000);
  const off=f.bind(id=>tracker.setUser(id));
  const progress=position=>{now=position;tracker.update({position,duration:100,isPlaying:true,isBuffering:false});};
  tracker.begin('track');progress(0);progress(10); // Anonymous seconds must stay anonymous.
  f.session.saveBackendSession('token-a',{id:'account-a'});
  progress(10);progress(16);
  f.session.saveBackendSession('token-b',{id:'account-b'});
  progress(16);progress(23);tracker.finish('stopped');
  assert.equal(records.length,2);
  assert.equal(records[0].userId,'account-a');assert.equal(records[0].listenedSec,6);
  assert.equal(records[1].userId,'account-b');assert.equal(records[1].listenedSec,7);
  off();
});

test('malformed login responses cannot replace an existing backend account',()=>{
  const f=fixture();
  f.session.saveBackendSession('valid',{id:'account-a'});
  assert.throws(()=>f.session.saveBackendSession(undefined,{id:'account-b'}),/đăng nhập/);
  assert.equal(f.session.getBackendSession().userId,'account-a');
});
