const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const { loadConfig } = require('../../config');
const { metadataFromEvidence } = require('./catalog-metadata.cjs');

async function main() {
  const config = loadConfig();
  const url = config.SUPABASE_URL || config.EXPO_PUBLIC_SUPABASE_URL;
  const key = config.SUPABASE_SECRET_KEY || config.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Thiếu cấu hình Supabase dành cho backend.');
  const data = await readFile(path.join(__dirname, 'catalog-topic-evidence.jsonl'), 'utf8');
  const records = data.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const row = JSON.parse(line);
    const metadata = metadataFromEvidence(row);
    if (!metadata) throw new Error('Có dòng metadata kho nhạc không hợp lệ.');
    return { ...metadata, title: row.title,
      sources: Array.isArray(row.sources) ? row.sources.filter(source => typeof source === 'string' && source.startsWith('https://')).slice(0, 12) : [] };
  });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let saved = 0;
  for (let start = 0; start < records.length; start += 100) {
    const { data: count, error } = await db.rpc('moodflow_merge_catalog_evidence', { p_items: records.slice(start, start + 100) });
    if (error?.code === 'PGRST202') throw new Error('Chưa có migration moodflow_catalog_evidence trên Supabase.');
    if (error) throw new Error(`Supabase từ chối lưu metadata (${error.code || 'lỗi kết nối'}).`);
    saved += count;
  }
  console.log(`Đã đồng bộ ${saved}/${records.length} bản thu khớp tên và ID với kho đang hoạt động.`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
