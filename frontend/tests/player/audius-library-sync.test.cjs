const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadModule}=require('./test-support.cjs');

test('concurrent plays share an import and cached replay restores the canonical track ID',async()=>{
  let finish;let calls=0;const imported=[];
  const {AudiusLibrarySync}=loadModule('services/audius-library-sync.ts',{
    './audius-search-service':{prepareAudiusTrack(track){calls++;return new Promise(resolve=>{finish=()=>resolve({...track,id:'database-id'});});}},
  });
  const sync=new AudiusLibrarySync(track=>imported.push(track),()=>{});
  const track={audiusSourceId:'abc'};
  const first=sync.sync(track);const second=sync.sync(track);assert.equal(calls,1);
  finish();await Promise.all([first,second]);assert.equal(imported.length,1);
  await sync.sync(track);assert.equal(calls,1);assert.equal(imported.at(-1).id,'database-id');
});
