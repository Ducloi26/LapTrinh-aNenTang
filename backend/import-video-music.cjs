const { execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createReadStream, readFileSync, existsSync } = require('node:fs');
const { mkdir, mkdtemp, readFile, stat, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { parseArgs, promisify } = require('node:util');
const { parse } = require('dotenv');
const { createClient } = require('@supabase/supabase-js');

const exec = promisify(execFile);
const projectRoot = path.resolve(__dirname, '..');
const dataDir = path.join(__dirname, 'data');
const audioType = 'audio/mpeg';
const coverType = 'image/webp';
const r2UploadLimit = 300_000_000;
const importerAgent = 'MoodFlowMusicImporter/1.0 (+https://github.com/ducloi26/laptrinh-anentang)';

function readConfig() {
  const config = {};
  for (const file of [path.join(projectRoot, '.env'), path.join(__dirname, '.env')]) {
    if (existsSync(file)) Object.assign(config, parse(readFileSync(file)));
  }
  return { ...config, ...process.env };
}

function mediaTool(name, config) {
  const executable = path.join(dataDir, 'media-tools', `${name}.exe`);
  return config[`${name.toUpperCase()}_PATH`] ||
    (process.platform === 'win32' && existsSync(executable) ? executable : name);
}

async function mediaCommand(tool, args, { network, maxBuffer = 1024 * 1024 } = {}) {
  try {
    return await exec(tool, args, { windowsHide: true, encoding: 'buffer', maxBuffer });
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Không tìm thấy ${tool}. Cần FFmpeg và FFprobe.`);
    if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') throw new Error('Tệp sau chuyển đổi vượt giới hạn xử lý.');
    if (network) throw new Error('FFmpeg không đọc được tệp. Kiểm tra link tải trực tiếp và quyền truy cập.');
    throw new Error(error.stderr?.toString().trim() || `Lệnh ${tool} thất bại.`);
  }
}

function metadata(value, max, field) {
  const result = typeof value === 'string' && value.trim().normalize('NFC');
  if (!result || [...result].length > max || /[\u0000-\u001f\u007f]/.test(result)) {
    throw new Error(`${field} phải có từ 1 đến ${max} ký tự và nằm trên một dòng.`);
  }
  return result;
}

function httpsUrl(value, field) {
  const url = typeof value === 'string' && URL.canParse(value) ? new URL(value) : null;
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${field} cần là URL HTTPS trực tiếp và không chứa thông tin đăng nhập.`);
  }
  return url.href;
}

async function loadManifest(file) {
  const raw = file === '-' ? readFileSync(0, 'utf8') : await readFile(file, 'utf8');
  let manifest;
  try {
    manifest = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Danh sách nhạc phải là JSON hợp lệ.');
  }
  if (!Array.isArray(manifest) || !manifest.length) throw new Error('Danh sách nhạc phải là một mảng JSON có ít nhất một bài.');
  return manifest.map((entry, index) => {
    try {
      const localFile = typeof entry?.file === 'string' && entry.file.trim();
      const remoteUrl = typeof entry?.url === 'string' && entry.url.trim();
      if (Boolean(localFile) === Boolean(remoteUrl)) throw new Error('Cần đúng một đường dẫn file hoặc URL tải âm thanh hay video.');
      if (entry.trackId !== undefined && (typeof entry.trackId !== 'string' ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(entry.trackId))) {
        throw new Error('trackId phải là UUID của bài hát trong Supabase.');
      }
      return {
        source: remoteUrl ? httpsUrl(remoteUrl, 'Nguồn nhạc') : path.resolve(file === '-' ? projectRoot : path.dirname(file), localFile),
        network: Boolean(remoteUrl),
        coverUrl: entry.coverUrl === undefined ? undefined : httpsUrl(entry.coverUrl, 'Ảnh bìa'),
        sourceUrl: entry.sourceUrl === undefined ? undefined : httpsUrl(entry.sourceUrl, 'Trang nguồn'),
        trackId: entry.trackId?.toLowerCase(),
        title: metadata(entry.title ?? entry.trackId, 255, 'title'),
        artist: entry.trackId ? undefined : metadata(entry.artist, 150, 'artist'),
        genre: metadata(entry.genre ?? 'Chưa phân loại', 50, 'genre'),
      };
    } catch (error) {
      throw new Error(`Bài số ${index + 1}. ${error.message}`);
    }
  });
}

function uuidFromHash(hex) {
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function mediaId({ source, network }) {
  let stream;
  if (network) {
    const response = await fetch(source, {
      headers: { 'User-Agent': importerAgent },
      signal: AbortSignal.timeout(600_000),
    });
    if (!response.ok || !response.body || !response.url.startsWith('https://') ||
      response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) {
      await response.body?.cancel();
      throw new Error(`Cần link tải trực tiếp tới tệp âm thanh hoặc video HTTPS (HTTP ${response.status}).`);
    }
    stream = response.body;
  } else {
    if (!(await stat(source)).isFile()) throw new Error('Đường dẫn nguồn phải là một tệp trên máy.');
    stream = createReadStream(source);
  }
  const hash = createHash('sha256').update('moodflow:video:');
  for await (const chunk of stream) hash.update(chunk);
  return uuidFromHash(hash.digest('hex'));
}

function inputOptions(network) {
  return network
    ? ['-user_agent', importerAgent, '-protocol_whitelist', 'https,tls,tcp', '-tls_verify', '1', '-rw_timeout', '15000000']
    : ['-protocol_whitelist', 'file'];
}

async function convert({ source, network, coverUrl, sourceUrl, title, artist }, config) {
  const ffmpeg = mediaTool('ffmpeg', config);
  const ffprobe = mediaTool('ffprobe', config);
  const sourceOptions = inputOptions(network);
  const { stdout: probe } = await mediaCommand(ffprobe, [
    '-v', 'error', ...sourceOptions, '-show_streams', '-show_format', '-of', 'json', source,
  ], { network });
  const { streams, format } = JSON.parse(probe.toString());
  const video = streams.find((stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic) ||
    streams.find((stream) => stream.codec_type === 'video');
  const audio = streams.find((stream) => stream.codec_type === 'audio' && stream.disposition?.default) ||
    streams.find((stream) => stream.codec_type === 'audio');
  if (!audio) throw new Error('Tệp nguồn cần có âm thanh.');

  const input = ['-hide_banner', '-loglevel', 'error', '-nostdin', ...sourceOptions, '-i', source];
  let cover;
  if (coverUrl || video) {
    const coverInput = coverUrl
      ? ['-hide_banner', '-loglevel', 'error', '-nostdin', ...inputOptions(true), '-i', coverUrl]
      : input;
    const coverNetwork = Boolean(coverUrl) || network;
    const frame = [
      '-map', coverUrl ? '0:v:0' : `0:${video.index}`, '-map_metadata', '-1', '-frames:v', '1',
      '-vf', "scale=w='min(640,iw)':h='min(640,ih)':force_original_aspect_ratio=decrease,setsar=1",
      '-c:v', 'libwebp', '-quality', '75', '-f', 'webp', 'pipe:1',
    ];
    const frameTime = coverUrl || video.disposition?.attached_pic
      ? 0 : Math.min(10, (Number(video.duration) || Number(format.duration) || 0) / 4);
    const offset = frameTime > 0 ? ['-ss', String(frameTime)] : [];
    ({ stdout: cover } = await mediaCommand(ffmpeg, [...coverInput, ...offset, ...frame], { network: coverNetwork }));
    // A short video stream can end before the requested timestamp while its audio continues.
    if (!cover.length && offset.length) {
      ({ stdout: cover } = await mediaCommand(ffmpeg, [...coverInput, ...frame], { network: coverNetwork }));
    }
    if (!cover.length) throw new Error('Ảnh bìa sau khi chuyển đổi không hợp lệ.');
  }
  const attribution = sourceUrl
    ? ['-metadata', `title=${title}`, '-metadata', `comment=Nguồn bản ghi: ${sourceUrl} (chuyển sang MP3)`]
    : [];
  if (sourceUrl && artist) attribution.push('-metadata', `artist=${artist}`);
  const { stdout: music, stderr: progress } = await mediaCommand(ffmpeg, [
    ...input, '-progress', 'pipe:2', '-map', `0:${audio.index}`, '-map_metadata', '-1',
    ...attribution,
    '-c:a', 'libmp3lame', '-ar', '44100', '-ac', '2', '-b:a', '96k', '-f', 'mp3', 'pipe:1',
  ], { network, maxBuffer: r2UploadLimit });
  const duration = Number([...progress.toString().matchAll(/^out_time_us=(\d+)$/gm)].at(-1)?.[1]) / 1_000_000;
  if (!music.length || !Number.isFinite(duration) || duration <= 0) {
    throw new Error('Âm thanh sau khi chuyển đổi không hợp lệ.');
  }
  return { cover, music, seconds: Math.max(1, Math.round(duration)) };
}

async function cloudflareToken(config) {
  if (config.CLOUDFLARE_API_TOKEN) return config.CLOUDFLARE_API_TOKEN;
  try {
    const { stdout } = await exec(process.execPath, [process.env.npm_execpath, 'exec',
      '--yes', '--package=wrangler@4.162.0', '--', 'wrangler', 'auth', 'token', '--json', '--cwd', dataDir], {
      windowsHide: true, timeout: 30000, env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    });
    const { token } = JSON.parse(stdout);
    if (typeof token === 'string' && token) return token;
  } catch {
    // Wrangler output may contain credentials.
  }
  throw new Error('Cần đăng nhập Wrangler (npx wrangler login) hoặc cấu hình CLOUDFLARE_API_TOKEN trong backend/.env.');
}

async function createPublisher(config) {
  const key = config.SUPABASE_SECRET_KEY || config.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = config.SUPABASE_URL || config.EXPO_PUBLIC_SUPABASE_URL;
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_PUBLIC_URL } = config;
  const required = {
    SUPABASE_URL: supabaseUrl, 'SUPABASE_SECRET_KEY hoặc SUPABASE_SERVICE_ROLE_KEY': key,
    R2_ACCOUNT_ID, R2_BUCKET, R2_PUBLIC_URL,
  };
  const missing = Object.keys(required).filter((name) => !required[name]);
  if (missing.length) {
    throw new Error(`Cần bổ sung ${missing.join(', ')} trong backend/.env để đưa nhạc lên kho.`);
  }
  if (!/^[a-f\d]{32}$/i.test(R2_ACCOUNT_ID)) throw new Error('R2_ACCOUNT_ID không hợp lệ.');
  const publicUrl = new URL(R2_PUBLIC_URL);
  if (publicUrl.protocol !== 'https:' || publicUrl.username || publicUrl.password ||
    publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash || publicUrl.hostname.endsWith('.r2.cloudflarestorage.com')) {
    throw new Error('R2_PUBLIC_URL cần là địa chỉ HTTPS công khai của bucket.');
  }
  const token = await cloudflareToken(config);
  const r2Objects = `https://api.cloudflare.com/client/v4/accounts/${R2_ACCOUNT_ID}/r2/buckets/${encodeURIComponent(R2_BUCKET)}/objects`;
  const db = createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  async function upload(id, body, file, contentType) {
    const digest = createHash('sha256').update(body).digest('hex');
    const object = `tracks/${id}/${digest}-${file}`;
    const uploadResponse = await fetch(`${r2Objects}/${object}`, {
      method: 'PUT', body, redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable' },
    });
    const uploaded = await uploadResponse.json().catch(() => null);
    if (!uploadResponse.ok || uploaded?.success !== true) {
      throw new Error(`R2 từ chối tải lên ${file} (${uploadResponse.status}).`);
    }
    const url = new URL(object, publicUrl).href;
    const response = await fetch(url, {
      headers: contentType === audioType ? { Range: 'bytes=0-0' } : {},
      method: contentType === audioType ? 'GET' : 'HEAD',
      redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    await response.body?.cancel();
    const expectedStatus = contentType === audioType ? 206 : 200;
    if (response.status !== expectedStatus || response.headers.get('content-type')?.split(';')[0] !== contentType) {
      throw new Error(`R2 chưa phát được tệp ${file} qua đường dẫn công khai (${response.status}).`);
    }
    return url;
  }

  return async (entry, id, media) => {
    if (entry.trackId) {
      const { data: track, error: lookupError } = await db.from('bai_hat').select('audio_url, cover_url')
        .eq('id', id).is('deleted_at', null).maybeSingle();
      if (lookupError || !track) throw new Error('Không tìm thấy bài còn hoạt động với trackId này.');

      const coverUrl = media.cover ? await upload(id, media.cover, 'cover.webp', coverType) : track.cover_url;
      const audioUrl = await upload(id, media.music, 'audio.mp3', audioType);
      const { data: updated, error } = await db.from('bai_hat')
        .update({ cover_url: coverUrl, audio_url: audioUrl, duration_sec: media.seconds })
        .eq('id', id).eq('audio_url', track.audio_url).eq('cover_url', track.cover_url)
        .is('deleted_at', null).select('id').maybeSingle();
      if (error) throw new Error(`Không cập nhật được bai_hat (${error.code || 'Supabase'}).`);
      if (!updated) throw new Error('Bài hát đã thay đổi trong lúc tải lên. Kiểm tra lại trước khi chạy lại.');
      return;
    }

    const { data: existingArtist, error: lookupError } = await db.from('ca_si').select('id')
      .eq('name', entry.artist).is('deleted_at', null).order('id').limit(1).maybeSingle();
    if (lookupError) throw new Error(`Không đọc được ca_si (${lookupError.code || 'Supabase'}).`);

    const coverUrl = media.cover ? await upload(id, media.cover, 'cover.webp', coverType) : '';
    const audioUrl = await upload(id, media.music, 'audio.mp3', audioType);
    const artistId = existingArtist?.id || uuidFromHash(createHash('sha256')
      .update(`moodflow:video-artist:${entry.artist}`).digest('hex'));
    if (!existingArtist) {
      const { error } = await db.from('ca_si').upsert({ id: artistId, name: entry.artist },
        { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw new Error(`Không lưu được ca_si (${error.code || 'Supabase'}).`);
    }
    const { error } = await db.from('bai_hat').upsert({
      id, artist_id: artistId, title: entry.title, genre: entry.genre, duration_sec: media.seconds,
      cover_url: coverUrl, audio_url: audioUrl,
      ...(entry.sourceUrl ? { source_url: entry.sourceUrl } : {}),
    }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw new Error(`Không lưu được bai_hat (${error.code || 'Supabase'}).`);
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { publish: { type: 'boolean' }, help: { type: 'boolean' } },
    allowPositionals: true,
  });
  if (values.help) {
    console.log('npm run import:music -- <danh-sach.json|-> [--publish]');
    return;
  }
  if (positionals.length !== 1) throw new Error('Cần truyền một tệp JSON. Dùng --help để xem lệnh.');
  const manifest = positionals[0];
  const entries = await loadManifest(manifest === '-' ? manifest : path.resolve(projectRoot, manifest));
  const config = readConfig();
  const publish = values.publish ? await createPublisher(config) : null;
  const outputRoot = path.join(dataDir, 'imported-music');
  if (!publish) await mkdir(outputRoot, { recursive: true });
  const seen = new Set();
  let succeeded = 0;
  let duplicates = 0;
  for (const entry of entries) {
    try {
      const id = entry.trackId || await mediaId(entry);
      if (seen.has(id)) {
        duplicates += 1;
        console.log(`Trùng bài trong danh sách. Bỏ qua “${entry.title}”.`);
        continue;
      }
      const media = await convert(entry, config);
      let result = `Đã lưu bai_hat ${id}`;
      if (publish) {
        await publish(entry, id, media);
      } else {
        const output = await mkdtemp(path.join(outputRoot, 'bai-'));
        const writes = [writeFile(path.join(output, 'audio.mp3'), media.music)];
        if (media.cover) writes.push(writeFile(path.join(output, 'cover.webp'), media.cover));
        await Promise.all(writes);
        result = path.relative(projectRoot, output);
      }
      seen.add(id);
      succeeded += 1;
      const label = entry.artist ? `${entry.title} — ${entry.artist}` : entry.title;
      const image = media.cover ? `WebP ${(media.cover.length / 1024).toFixed(1)} KiB` : 'Ảnh mặc định';
      console.log(`${label} | ${media.seconds} giây | ` +
        `${image} | MP3 ${(media.music.length / 1024).toFixed(1)} KiB | ${result}`);
    } catch (error) {
      console.error(`Lỗi ở bài “${entry.title}”. ${error.message}`);
      process.exitCode = 1;
    }
  }
  console.log(`${publish ? 'Đã đưa lên kho' : 'Đã chuyển đổi'} ${succeeded}/${entries.length} bài. Bỏ qua ${duplicates} bản trùng.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { createPublisher, mediaTool, readConfig, uuidFromHash };
