
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({
  path: path.resolve(__dirname, '../.env'),
});

const supabaseUrl =
  process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_ANON_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl) {
  throw new Error(
    'SUPABASE_URL hoặc EXPO_PUBLIC_SUPABASE_URL chưa được cấu hình trong backend/.env',
  );
}

if (!supabaseKey) {
  throw new Error(
    'SUPABASE_ANON_KEY hoặc EXPO_PUBLIC_SUPABASE_ANON_KEY chưa được cấu hình trong backend/.env',
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey);
