const fs = require('node:fs/promises');
const path = require('node:path');

const defaultMetadataPath = path.resolve(__dirname, '../../../docs/moodflow-catalog/catalog.jsonl');
const defaultEvidencePath = path.join(__dirname, 'catalog-topic-evidence.jsonl');
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function rank(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function date(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? value : null;
}

function metadataFromManifest(row) {
  if (!UUID.test(row?.supabase_track_id || '') || row.ingestion_status !== 'published' || row.playback_verified !== true) return null;
  const tiktokRanks = Object.values(row.tiktok_vietnam_ranks || {}).map(rank).filter(value => value !== null);
  return {
    track_id: row.supabase_track_id,
    tags: Array.isArray(row.tags) ? row.tags.filter(tag => typeof tag === 'string').slice(0, 30) : [],
    version: typeof row.version === 'string' ? row.version : null,
    release_year: Number.isInteger(row.release_year) ? row.release_year : null,
    tiktok_rank: tiktokRanks.length ? Math.min(...tiktokRanks) : null,
    tiktok_chart_date: date(row.tiktok_chart_date),
    chart_rank: rank(row.spotify_week_rank),
    chart_date: date(row.spotify_chart_date),
    manifest_audio_url: typeof row.audio_url === 'string' && row.rights_status === 'user_confirmed' ? row.audio_url : null,
  };
}

function metadataFromEvidence(row) {
  if (!UUID.test(row?.track_id || '') || !row.title || !row.artist) return null;
  return {
    track_id: row.track_id,
    tags: Array.isArray(row.tags) ? row.tags.filter(tag => typeof tag === 'string' && tag.length <= 80).slice(0, 30) : [],
    ...(typeof row.version === 'string' && row.version.length <= 100 ? { version: row.version } : {}),
    ...(Number.isInteger(row.release_year) && row.release_year >= 1900 && row.release_year <= 2099
      ? { release_year: row.release_year } : {}),
    ...chart(row, 'tiktok_chart_date', 'tiktok_rank'),
    ...chart(row, 'chart_date', 'chart_rank'),
    ...chart(row, 'historical_tiktok_date', 'historical_tiktok_rank'),
  };
}

function chart(row, dateKey, rankKey) {
  const chartDate = date(row[dateKey]);
  const chartRank = rank(row[rankKey]);
  return chartDate && chartRank ? { [dateKey]: chartDate, [rankKey]: chartRank } : {};
}

function createCatalogMetadataReader(filename = defaultMetadataPath, evidencePath = defaultEvidencePath) {
  let cached;
  const sources = [[filename, metadataFromManifest], [evidencePath, metadataFromEvidence]].filter(([file]) => file);
  return async () => {
    const files = await Promise.all(sources.map(async ([file, parse]) => {
      try {
        const info = await fs.stat(file);
        if (!info.isFile() || info.size > 128 * 1024 * 1024) throw new Error('Không thể đọc dữ liệu bổ sung của kho nhạc.');
        return { file, parse, info };
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    }));
    const signature = JSON.stringify(files.map(entry => entry && [entry.file, entry.info.mtimeMs, entry.info.size]));
    if (cached?.signature === signature) return cached.data;
    const data = new Map();
    for (const { file, parse } of files.filter(Boolean)) {
      const lines = (await fs.readFile(file, 'utf8')).split(/\r?\n/);
      for (const line of lines.filter(line => line.trim())) {
        const metadata = parse(JSON.parse(line));
        if (!metadata) continue;
        const prior = data.get(metadata.track_id) || {};
        const merged = { ...prior, ...metadata, tags: [...new Set([...(metadata.tags || []), ...(prior.tags || [])])].slice(0, 30) };
        for (const [dateKey, rankKey] of [['chart_date','chart_rank'], ['tiktok_chart_date','tiktok_rank']]) {
          if (prior[dateKey] > (metadata[dateKey] || '')) Object.assign(merged, chart(prior, dateKey, rankKey));
        }
        data.set(metadata.track_id, merged);
      }
    }
    cached = { signature, data };
    return data;
  };
}

module.exports = { createCatalogMetadataReader, metadataFromManifest, metadataFromEvidence };
