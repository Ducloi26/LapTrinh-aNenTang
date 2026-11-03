// Render the production synth with Chromium's real Web Audio nodes, then measure PCM.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'moodflow-signal-'));
const compile = (file) => ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const presets = compile('services/audio-presets.ts');
const synth = compile('services/audio-service.ts');
const html = `<body><pre id="result">pending</pre><script>
const presetsModule = {exports:{}};
new Function('exports', ${JSON.stringify(presets)})(presetsModule.exports);
const results = [];
let offline;
// Use real browser oscillators, panners and gains; replace only the realtime clock.
window.AudioContext = function() {
  offline = new OfflineAudioContext(2, 48000 * 4, 48000);
  return {
    get state(){return 'running'}, get currentTime(){return offline.currentTime},
    get destination(){return offline.destination},
    createGain:()=>offline.createGain(), createOscillator:()=>offline.createOscillator(),
    createStereoPanner:()=>offline.createStereoPanner(), resume:async()=>{},
  };
};
function amplitude(data, frequency) {
  let re=0, im=0;
  const start=48000*3, count=48000;
  for(let i=0;i<count;i++) {
    const angle=2*Math.PI*frequency*i/48000;
    re+=data[start+i]*Math.cos(angle); im+=data[start+i]*Math.sin(angle);
  }
  return 2*Math.hypot(re,im)/count;
}
function peak(data, base) {
  let best=0, hz=0;
  for(let f=base-5;f<=base+40;f++) {
    const a=amplitude(data,f); if(a>best){best=a;hz=f;}
  }
  return {hz, amplitude:Number(best.toFixed(5))};
}
window.verification=(async()=>{
  for(const preset of Object.values(presetsModule.exports.SYNTH_PRESETS)) {
    const module={exports:{}};
    new Function('exports','require','setTimeout','clearTimeout',${JSON.stringify(synth)})(
      module.exports, id=>id==='react-native'?{Platform:{OS:'web'}}:presetsModule.exports,
      ()=>1, ()=>{});
    await module.exports.audioSynth.setReferenceTuning(440);
    await module.exports.audioSynth.play(preset.id);
    const buffer=await offline.startRendering();
    const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
    const l=peak(left,preset.baseFrequency),r=peak(right,preset.baseFrequency);
    results.push({preset:preset.id,left:l,right:r,delta:r.hz-l.hz,
      wrongChannelAmplitude:Number(amplitude(left,preset.baseFrequency+preset.beatDifference).toFixed(6)),
      passed:l.hz===preset.baseFrequency && r.hz===preset.baseFrequency+preset.beatDifference && l.amplitude>0.05 && r.amplitude>0.05});
  }
  document.getElementById('result').textContent=JSON.stringify(results);
})().catch(e=>document.getElementById('result').textContent=JSON.stringify({error:String(e),stack:e.stack}));
</script>`;
const file = path.join(temp, 'signal.html');
fs.writeFileSync(file, html);
const browser = process.env.SYNTH_TEST_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const child = spawn(browser, ['--headless', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${path.join(temp, 'profile')}`, '--remote-debugging-pipe'],
  {stdio:['ignore','ignore','ignore','pipe','pipe']});
let seq=0, pending='', waiting=new Map();
child.stdio[4].on('data', chunk=>{
  pending+=chunk;
  let end;
  while((end=pending.indexOf('\0'))>=0){
    const message=JSON.parse(pending.slice(0,end));pending=pending.slice(end+1);
    if(message.id){waiting.get(message.id)?.(message);waiting.delete(message.id);}
  }
});
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq;waiting.set(id,m=>m.error?reject(m.error):resolve(m.result));
  child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
});
const timeout=setTimeout(()=>{console.error('Browser measurement timed out');child.kill();process.exitCode=1;},45000);
(async()=>{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  await send('Runtime.enable',{},sessionId);
  await send('Page.enable',{},sessionId);
  await send('Page.navigate',{url:'file:///'+file.replaceAll('\\','/')},sessionId);
  let value;
  for(let i=0;i<100;i++){
    const r=await send('Runtime.evaluate',{expression:'window.verification ? window.verification.then(()=>document.getElementById("result").textContent) : null',awaitPromise:true,returnByValue:true},sessionId);
    value=r.result?.value;if(value)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  console.log(value);
  const measurements=JSON.parse(value);
  if(!Array.isArray(measurements)||measurements.length!==5||measurements.some(x=>!x.passed))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{clearTimeout(timeout);child.kill();});
