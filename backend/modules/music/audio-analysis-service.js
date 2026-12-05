const fs = require('node:fs/promises');
const syncFs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const https = require('node:https');
const dns = require('node:dns');
const net = require('node:net');
const {execFile} = require('node:child_process');

const MAX_BYTES = 4 * 1024 * 1024;
const blocked = new net.BlockList();
for (const [address,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.168.0.0',16],['192.0.0.0',24],['192.0.2.0',24],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]]) blocked.addSubnet(address,bits,'ipv4');
function publicAddress(address) {
  if (address.startsWith('::ffff:')) return publicAddress(address.slice(7));
  return net.isIP(address) === 4 ? !blocked.check(address,'ipv4')
    : net.isIP(address) === 6 && /^[23]/i.test(address) && !/^2001:db8:/i.test(address);
}
function secureLookup(hostname,options,callback) {
  dns.lookup(hostname,{all:true},(error,addresses)=>{
    if (error) return callback(error);
    if (!addresses.length || addresses.some(entry=>!publicAddress(entry.address))) return callback(Error('Private media destination refused'));
    if (options.all) callback(null,addresses);
    else callback(null,addresses[0].address,addresses[0].family);
  });
}
function validateMediaUrl(value) {
  const url = new URL(value);
  const host = url.hostname.replace(/^\[|\]$/g,'');
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
      host === 'localhost' || (net.isIP(host) && !publicAddress(host))) throw Error('Unsafe media destination');
  return url;
}

// Resolve and validate the actual destination IP at connection time, including CDN redirects.
function downloadAudio(value,{request=https.get,signal=AbortSignal.timeout(45000),redirects=0}={}) {
  const url = validateMediaUrl(value);
  if (redirects > 5) return Promise.reject(Error('Too many media redirects'));
  return new Promise((resolve,reject)=>{
    const req = request(url,{lookup:secureLookup,signal,headers:{Range:`bytes=0-${MAX_BYTES-1}`}},response=>{
      if ([301,302,303,307,308].includes(response.statusCode) && response.headers.location) {
        response.resume();
        try {resolve(downloadAudio(new URL(response.headers.location,url),{request,signal,redirects:redirects+1}));}
        catch(error){reject(error);}
        return;
      }
      if (![200,206].includes(response.statusCode) || !/^(audio\/|application\/octet-stream)/i.test(response.headers['content-type'] || '')) {
        response.resume();reject(Error('Audius did not return playable audio'));return;
      }
      const chunks=[];let bytes=0;
      response.on('data',chunk=>{
        const part=Buffer.from(chunk).subarray(0,MAX_BYTES-bytes);
        chunks.push(part);bytes+=part.length;
        if (bytes===MAX_BYTES) {resolve(Buffer.concat(chunks));response.destroy();}
      });
      response.on('end',()=>bytes ? resolve(Buffer.concat(chunks)) : reject(Error('Empty audio')));
      response.on('error',reject);
    });
    req.on('error',reject);
  });
}

function workerPython(config) {
  if (config.AUDIO_ANALYSIS_PYTHON) return config.AUDIO_ANALYSIS_PYTHON;
  const local = path.resolve(__dirname,'../..','.venv-audio-analysis',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  return syncFs.existsSync(local) ? local : process.platform==='win32'?'python':'python3';
}
async function analyzeAudiusAudio({sourceId,apiUrl,config={},download=downloadAudio}) {
  const root = validateMediaUrl(apiUrl);
  if (!['api.audius.co','discoveryprovider.audius.co'].includes(root.hostname) || !/^[a-z0-9]{1,40}$/i.test(sourceId)) throw Error('Invalid Audius source');
  const folder = await fs.mkdtemp(path.join(os.tmpdir(),'moodflow-audio-'));
  const file = path.join(folder,'sample.mp3');
  try {
    const url = `${root.href.replace(/\/$/,'')}/tracks/${sourceId}/stream?app_name=MoodFlow`;
    await fs.writeFile(file,await download(url));
    const args = [path.join(__dirname,'audio-analysis','analyze.py'),'--input',file,
      '--ffmpeg',config.FFMPEG_PATH || 'ffmpeg'];
    if (config.AUDIO_ANALYSIS_MODELS_DIR) args.push('--models-dir',config.AUDIO_ANALYSIS_MODELS_DIR);
    return await new Promise((resolve,reject)=>execFile(workerPython(config),args,
      {windowsHide:true,timeout:120000,maxBuffer:1024*1024},(error,stdout)=>{
        let result;try {result=JSON.parse(stdout);} catch {return reject(Error('Audio analyzer unavailable. Run npm run setup:audio-analysis.'));}
        if (error || result.error) return reject(Error(result.error || 'Audio analysis failed'));
        resolve(result);
      }));
  } finally {
    await fs.rm(file,{force:true});
    await fs.rmdir(folder);
  }
}

const hasScore = value => Number.isFinite(value) && value >= 0 && value <= 100;
const complete = features => hasScore(features?.energy) && hasScore(features?.instrumentalness);
function createAudioAnalysisService({admin,apiUrl,config={},analyze=analyzeAudiusAudio,now=Date.now}) {
  const jobs=new Map(),pending=[];let running=false;
  const read = async id => {
    const {data,error}=await admin.from('track_features').select('energy,valence,instrumentalness,bpm,is_estimated').eq('track_id',id).maybeSingle();
    if(error) throw error;return data;
  };
  const publicStatus = job => ({state:job.state,message:job.message || null});
  async function drain() {
    if(running)return;running=true;
    try {
      while(pending.length) {
        const job=pending.shift();job.state='analyzing';
        try {
          if(!complete(await read(job.id))) {
            const features=await analyze({sourceId:job.sourceId,apiUrl,config});
            if(!['energy','instrumentalness','valence'].every(key=>Number.isInteger(features[key]) && hasScore(features[key]))) throw Error('Invalid analyzer output');
            const {error}=await admin.rpc('fill_audius_track_features',{
              p_track_id:job.id,p_energy:features.energy,p_instrumentalness:features.instrumentalness,p_valence:features.valence,
            });
            if(error) {
              if(error.code==='PGRST202' || error.code==='42501') throw Error('Run backend/sql/audius-analysis.sql in Supabase SQL Editor.');
              throw Error('Could not save audio features');
            }
          }
          job.state='ready';
        } catch(error) {
          job.state='failed';job.message=error.message;job.finishedAt=now();
          // No media URLs, tokens, or model subprocess output are written to logs.
          console.warn('[Audio analysis]',job.id,error.message);
        }
      }
    } finally {running=false;}
  }
  return {
    enqueue({id,sourceId}) {
      if(config.AUDIO_ANALYSIS_ENABLED==='false')return {state:'disabled',message:null};
      const previous=jobs.get(id);
      if(previous && (previous.state!=='failed' || now()-previous.finishedAt<60000))return publicStatus(previous);
      if(pending.length>=20)return {state:'busy',message:'Bộ phân tích đang bận. Phát lại bài sau để thử lại.'};
      // Retain bounded retry/status metadata; feature values themselves persist in the database.
      if(jobs.size>=200) for(const [key,job] of jobs) {if(!['queued','analyzing'].includes(job.state)){jobs.delete(key);break;}}
      const job={id,sourceId,state:'queued'};jobs.set(id,job);pending.push(job);
      setImmediate(()=>void drain());return publicStatus(job);
    },
    async status(id) {
      if(config.AUDIO_ANALYSIS_ENABLED==='false')return {state:'disabled',message:null};
      const features=await read(id);
      if(complete(features))return {state:'ready',features,message:null};
      const job=jobs.get(id);return job?publicStatus(job):{state:'idle',message:null};
    },
  };
}
module.exports={createAudioAnalysisService,analyzeAudiusAudio,downloadAudio,publicAddress,validateMediaUrl};
