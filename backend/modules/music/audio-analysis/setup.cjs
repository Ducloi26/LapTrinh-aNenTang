const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '../../..');
const config = require('../../../config').loadConfig();
const localPython = path.join(root, '.venv-audio-analysis', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const python = config.AUDIO_ANALYSIS_PYTHON || localPython;
const run = (command,args) => execFileSync(command,args,{stdio:'inherit',windowsHide:true});

(async()=>{
  if (!fs.existsSync(python) && !config.AUDIO_ANALYSIS_PYTHON) {
    if(process.argv.includes('--check'))throw Error('Run npm run setup:audio-analysis first.');
    run(process.platform === 'win32' ? 'python' : 'python3',['-m','venv',path.dirname(path.dirname(python))]);
  }
  if (!process.argv.includes('--check')) {
    try {execFileSync(python,['-c','import numpy, tensorflow'],{stdio:'ignore',windowsHide:true});}
    catch {
      if(config.AUDIO_ANALYSIS_PYTHON)throw Error('Install modules/music/audio-analysis/requirements.txt in the configured Python environment.');
      run(python,['-m','pip','install','-r',path.join(__dirname,'requirements.txt')]);
    }
    const folder = config.AUDIO_ANALYSIS_MODELS_DIR || path.join(__dirname,'models');
    fs.mkdirSync(folder,{recursive:true});
    for (const [name,entry] of Object.entries(require('./models.json'))) {
      const file = path.join(folder,name);
      const valid = () => fs.existsSync(file) && crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') === entry.sha256;
      if (valid()) continue;
      const temporary = `${file}.download`;
      try {
        if (process.platform === 'win32') {
          // .NET uses the Windows certificate chain builder. Certificate checks stay enabled.
          const quote = value => `'${value.replace(/'/g,"''")}'`;
          run('powershell.exe',['-NoProfile','-NonInteractive','-Command',`$ErrorActionPreference='Stop'; Invoke-WebRequest -Uri ${quote(entry.url)} -OutFile ${quote(temporary)} -UseBasicParsing -TimeoutSec 90`]);
        } else {
          const response = await fetch(entry.url,{signal:AbortSignal.timeout(90000)});
          if (!response.ok) throw Error('Model download failed');
          fs.writeFileSync(temporary,Buffer.from(await response.arrayBuffer()));
        }
        const hash = crypto.createHash('sha256').update(fs.readFileSync(temporary)).digest('hex');
        if (hash !== entry.sha256) throw Error('Model checksum mismatch');
        fs.renameSync(temporary,file);
      } finally {fs.rmSync(temporary,{force:true});}
    }
  }
  const args=[path.join(__dirname,'analyze.py'),'--check','--ffmpeg',config.FFMPEG_PATH || 'ffmpeg'];
  if(config.AUDIO_ANALYSIS_MODELS_DIR)args.push('--models-dir',config.AUDIO_ANALYSIS_MODELS_DIR);
  run(python,args);
})().catch(error=>{console.error('Audio analysis setup failed:',error.message);process.exitCode=1;});
