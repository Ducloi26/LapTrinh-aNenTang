const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PassThrough}=require('node:stream');
const {EventEmitter}=require('node:events');
const {createAudioAnalysisService,downloadAudio,publicAddress,validateMediaUrl}=require('./audio-analysis-service');

const predicted={energy:73,instrumentalness:12,valence:60};
function fixture(initial=null,analyze=async()=>predicted) {
  const data=new Map(),calls=[];
  const admin={from(){let id;return {select(){return this;},eq(_key,value){id=value;return this;},async maybeSingle(){return {data:data.get(id)??initial,error:null};}};},
    async rpc(name,args){calls.push({name,args});data.set(args.p_track_id,{energy:args.p_energy,instrumentalness:args.p_instrumentalness,valence:args.p_valence});return {error:null};}};
  return {service:createAudioAnalysisService({admin,apiUrl:'https://api.audius.co/v1',analyze}),calls};
}
async function settled(service,id='track') {
  for(let i=0;i<30;i++) {await new Promise(setImmediate);const status=await service.status(id);if(!['queued','analyzing'].includes(status.state))return status;}
  throw Error('job did not settle');
}
test('background analysis deduplicates work and stores only validated model estimates',async()=>{
  let count=0;const f=fixture(null,async()=>{count++;return predicted;});
  assert.equal(f.service.enqueue({id:'track',sourceId:'source'}).state,'queued');
  f.service.enqueue({id:'track',sourceId:'source'});
  assert.equal((await settled(f.service)).state,'ready');assert.equal(count,1);
  assert.equal(f.calls[0].name,'fill_audius_track_features');
  assert.deepEqual(f.calls[0].args,{p_track_id:'track',p_energy:73,p_instrumentalness:12,p_valence:60});
});
test('existing complete features are reused without analysis or writes',async()=>{
  const f=fixture(predicted,async()=>{throw Error('must not analyze');});
  f.service.enqueue({id:'track',sourceId:'source'});await settled(f.service);
  assert.equal(f.calls.length,0);
});
test('invalid predictions and analysis failures never become DNA scores',async()=>{
  for(const result of [{...predicted,energy:NaN},{...predicted,instrumentalness:101},{...predicted,energy:1.5}]) {
    const f=fixture(null,async()=>result);f.service.enqueue({id:'track',sourceId:'source'});
    assert.equal((await settled(f.service)).state,'failed');assert.equal(f.calls.length,0);
  }
  const f=fixture(null,async()=>{throw Error('decoder failed');});
  f.service.enqueue({id:'track',sourceId:'source'});assert.equal((await settled(f.service)).state,'failed');
  assert.equal(f.service.enqueue({id:'track',sourceId:'source'}).state,'failed');
});
test('only one expensive analysis runs at a time',async()=>{
  let concurrent=0,max=0;
  const f=fixture(null,async()=>{concurrent++;max=Math.max(max,concurrent);await new Promise(setImmediate);concurrent--;return predicted;});
  for(const id of ['a','b','c'])f.service.enqueue({id,sourceId:id});
  await settled(f.service,'c');assert.equal(max,1);assert.equal(f.calls.length,3);
});
test('media requests reject private, credentialed and non-HTTPS destinations',()=>{
  for(const address of ['127.0.0.1','10.1.2.3','169.254.169.254','192.168.1.1','::1','::ffff:127.0.0.1','fc00::1'])assert.equal(Boolean(publicAddress(address)),false);
  assert.equal(publicAddress('8.8.8.8'),true);
  for(const url of ['http://api.audius.co/a','https://127.0.0.1/a','https://user:pass@api.audius.co/a','https://api.audius.co:8080/a'])assert.throws(()=>validateMediaUrl(url));
});
function fakeRequest(responses,calls) {
  return (url,options,callback)=>{
    calls.push({url,options});const req=new EventEmitter();
    setImmediate(()=>{
      const item=responses.shift(),response=new PassThrough();response.statusCode=item.status;response.headers=item.headers;
      callback(response);response.end(item.body || '');
    });return req;
  };
}
test('media download follows HTTPS CDN redirects without forwarding API credentials',async()=>{
  const calls=[];
  const bytes=await downloadAudio('https://api.audius.co/v1/tracks/abc/stream',{request:fakeRequest([
    {status:302,headers:{location:'https://public-cdn.test/audio'}},
    {status:206,headers:{'content-type':'audio/mpeg'},body:Buffer.from('audio sample')},
  ],calls)});
  assert.equal(bytes.toString(),'audio sample');assert.equal(calls.length,2);
  assert.equal(calls[1].options.headers.Authorization,undefined);assert.equal(calls[1].options.headers['x-api-key'],undefined);
  await assert.rejects(downloadAudio('https://api.audius.co/a',{request:fakeRequest([
    {status:302,headers:{location:'https://127.0.0.1/private'}},
  ],[])}),/Unsafe/);
});
test('HTML errors and empty audio do not reach the decoder',async()=>{
  for(const response of [
    {status:403,headers:{'content-type':'text/html'},body:'denied'},
    {status:200,headers:{'content-type':'audio/mpeg'},body:''},
  ])await assert.rejects(downloadAudio('https://api.audius.co/a',{request:fakeRequest([response],[])}));
});
