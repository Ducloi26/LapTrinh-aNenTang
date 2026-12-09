const {test}=require('node:test');const assert=require('node:assert/strict');
const register=require('./audius-search-route');
function fixture(payload, status=200){
  const handlers=new Map();const calls=[];register({get(p,h){handlers.set(p,h);}},{apiUrl:'https://discoveryprovider.audius.co/v1',siteUrl:'https://audius.co',apiKey:'test-private-key',fetchImpl:async(url,options)=>{
    calls.push({url:new URL(url),options});return {ok:status===200,status,json:async()=>typeof payload === 'function' ? payload(new URL(url)) : payload};
  }});
  return {calls,async request(query,route='/api/audius/search',params={}){const r={code:200,status(n){this.code=n;return this;},json(b){this.body=b;return this;}};await handlers.get(route)({query,params},r);return r;}};
}
test('maps public streamable tracks and keeps credentials out of returned URLs',async()=>{
  const f=fixture({data:[{id:'abc12',title:'Nhạc Việt',user:{name:'Artist'},duration:120,is_streamable:true,permalink:'/artist/song',artwork:{'480x480':'https://img.test/a.jpg'}}]});
  const r=await f.request({q:'Sơn Tùng & piano',offset:'20'});
  assert.equal(r.code,200);assert.equal(f.calls[0].url.searchParams.get('query'),'Sơn Tùng & piano');
  assert.equal(f.calls[0].options.headers['x-api-key'],'test-private-key');
  assert.equal(r.body.data[0].audioUrl,'https://discoveryprovider.audius.co/v1/tracks/abc12/stream?app_name=MoodFlow');
  assert.ok(!JSON.stringify(r.body).includes('test-private-key'));assert.equal(r.body.data[0].shareUrl,'https://audius.co/artist/song');
});
test('does not offer gated, unavailable or malformed tracks for playback',async()=>{
  const f=fixture({data:[{id:'a',is_streamable:false},{id:'b',is_streamable:true,is_stream_gated:true},{id:'../bad',is_streamable:true}]});
  assert.deepEqual((await f.request({q:'test'})).body.data,[]);
});
test('rejects invalid searches and reports API rate limits',async()=>{
  const f=fixture({},429);assert.equal((await f.request({q:''})).code,400);assert.equal(f.calls.length,0);
  assert.equal((await f.request({q:'test',offset:'-1'})).code,400);
  const r=await f.request({q:'test'});assert.equal(r.code,429);assert.match(r.body.error,/giới hạn/);
});

test('lists 25 supported genres and validates a requested genre before calling Audius', async () => {
  const f = fixture({ data: [] });
  const { body } = await f.request({}, '/api/audius/genres');
  assert.equal(new Set(body.data.map(genre => genre.id)).size, 25);
  assert.deepEqual(body.data.find(genre => genre.id === 'Classical'), { id: 'Classical', label: 'Cổ điển' });
  const result = await f.request({}, '/api/audius/genres/:genre', { genre: 'unknown' });
  assert.equal(result.code, 400);
  assert.equal(f.calls.length, 0);
});

test('offers up to 40 distinct public tracks in a selected genre', async () => {
  const tracks = Array.from({ length: 42 }, (_, i) => ({ id: `id${i}`, genre: 'Hip-Hop/Rap', is_streamable: true }));
  const f = fixture({ data: [
    { id: 'wrong', genre: 'Rock', is_streamable: true },
    { id: 'private', genre: 'Hip-Hop/Rap', is_streamable: true, is_stream_gated: true },
    tracks[0], ...tracks,
  ] });
  const result = await f.request({}, '/api/audius/genres/:genre', { genre: 'Hip-Hop/Rap' });
  assert.equal(f.calls[0].url.pathname, '/v1/tracks/trending');
  assert.equal(f.calls[0].url.searchParams.get('genre'), 'Hip-Hop/Rap');
  assert.deepEqual(result.body.data.map(track => track.sourceId), tracks.slice(0, 40).map(track => track.id));
  assert.ok(result.body.data.every(track => track.genre === 'Hip-Hop/Rap'));
  assert.equal(result.body.nextOffset, null);
});

test('exposes the ten groups and preserves overlapping Rap and Hip-hop metadata', async () => {
  const f = fixture({ data: [{ id: 'rap1', genre: 'Hip-Hop/Rap', is_streamable: true }] });
  const { body } = await f.request({}, '/api/audius/genre-groups');
  assert.deepEqual(body.data.map(group => group.id), [
    'pop', 'ballad', 'rap', 'rb', 'edm', 'hip_hop', 'bolero', 'rock', 'cach_mang', 'truyen_thong',
  ]);
  for (const group of ['rap', 'hip_hop']) {
    const result = await f.request({}, '/api/audius/genre-groups/:group', { group });
    assert.deepEqual(result.body.data[0].genreGroupIds, ['rap', 'hip_hop']);
    assert.equal(result.body.data[0].genre, 'Hip-Hop/Rap');
  }
  const invalid = await f.request({}, '/api/audius/genre-groups/:group', { group: 'unknown' });
  assert.equal(invalid.code, 400);
  assert.equal(f.calls.length, 1);
});

test('paginates across Audius subgenres and keeps unclassified tracks in all groups', async () => {
  const f = fixture(url => {
    const genre = url.searchParams.get('genre');
    if (!['House', 'Electronic', 'Classical'].includes(genre)) return { data: [] };
    return { data: Array.from({ length: 25 }, (_, index) => ({ id: `${genre}${index}`, genre, is_streamable: true })) };
  });
  const route = '/api/audius/genre-groups/:group';
  const first = await f.request({}, route, { group: 'edm' });
  const next = await f.request({ offset: '40' }, route, { group: 'edm' });
  assert.equal(first.body.total, 50);
  assert.deepEqual(first.body.data.slice(0, 2).map(song => song.sourceId), ['Electronic0', 'House0']);
  assert.equal(first.body.nextOffset, 40);
  assert.equal(next.body.nextOffset, null);
  assert.equal(new Set([...first.body.data, ...next.body.data].map(song => song.sourceId)).size, 50);
  const all = await f.request({}, route, { group: 'all' });
  assert.equal(all.body.total, 75);
  assert.deepEqual(all.body.data.find(song => song.genre === 'Classical').genreGroupIds, []);
});

test('filters by normalized genre tags without inferring a group from the song title', async () => {
  const f = fixture({ data: [
    { id: 'tagged', genre: 'World', tags: 'Việt Nam, NHẠC ĐỎ', is_streamable: true },
    { id: 'misleading', genre: 'Pop', title: 'Nhạc Đỏ', is_streamable: true },
  ] });
  const result = await f.request({ q: 'nhac', group: 'cach_mang' });
  assert.deepEqual(result.body.data.map(song => song.sourceId), ['tagged']);
});
