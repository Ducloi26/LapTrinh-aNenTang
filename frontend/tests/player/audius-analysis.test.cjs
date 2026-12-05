const assert=require('node:assert/strict');
const {test}=require('node:test');
const {loadModule}=require('./test-support.cjs');
const tick=()=>new Promise(setImmediate);
function fixture(responses) {
  const timers=new Map(),calls=[],statuses=[];let next=0;
  const {watchAudiusAnalysis}=loadModule('services/audius-analysis-service.ts',{}, {
    localStorage:{getItem:key=>key==='moodflow_token'?'token':JSON.stringify({id:'account'})},
    fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({success:true,data:responses.shift()})};},
    setTimeout(callback,delay){const id=++next;timers.set(id,{callback,delay});return id;},
    clearTimeout:id=>timers.delete(id),
  });
  return {calls,statuses,timers,watch:()=>watchAudiusAnalysis('lvBQl',status=>statuses.push(status))};
}
test('analysis polling authenticates, reports progress and stops after database features are ready',async()=>{
  const f=fixture([{state:'analyzing'},{state:'ready',features:{energy:62,instrumentalness:10}}]);
  const stop=f.watch();await tick();assert.equal(f.statuses[0].state,'analyzing');
  assert.equal(f.calls[0].options.headers.Authorization,'Bearer token');
  const [id,timer]=[...f.timers].find(([,value])=>value.delay===3000);f.timers.delete(id);timer.callback();
  await tick();assert.equal(f.statuses.at(-1).features.energy,62);
  assert.equal([...f.timers.values()].some(timer=>timer.delay===3000),false);
  stop();
});
test('leaving a track cancels analysis status polling and ignores stale results',async()=>{
  const f=fixture([{state:'ready',features:{energy:62,instrumentalness:10}}]);
  const stop=f.watch();stop();await tick();
  assert.equal(f.statuses.length,0);assert.equal(f.calls[0].options.signal.aborted,true);
});
test('analysis failure stops polling without affecting music playback',async()=>{
  const f=fixture([{state:'failed',message:'setup required'}]);
  const stop=f.watch();await tick();
  assert.equal(f.statuses.at(-1).state,'failed');assert.equal(f.timers.size,0);stop();
});
