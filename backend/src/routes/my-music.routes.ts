import { Router, Request, Response, NextFunction } from 'express';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../db';

const router = Router();

const supabaseUrl =
  process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.SUPABASE_ANON_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

interface AuthenticatedRequest extends Request {
  userId: string;
  userDb: SupabaseClient;
}

function getAuthenticatedRequest(req: Request): AuthenticatedRequest {
  return req as AuthenticatedRequest;
}

function sendDatabaseError(
  res: Response,
  operation: string,
  error: { message: string }
) {
  console.error(`${operation}: ${error.message}`);
  return res.status(500).json({
    success: false,
    message: `Không thể ${operation.toLowerCase()}.`,
  });
}

router.use(async (req: Request, res: Response, next: NextFunction) => {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập để sử dụng Thư viện của tôi.',
    });
  }
  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(503).json({
      success: false,
      message: 'Backend chưa được cấu hình kết nối Supabase.',
    });
  }

  const token = authorization.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
    });
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      });
    }

    const userDb = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const authenticatedReq = getAuthenticatedRequest(req);
    authenticatedReq.userId = data.user.id;
    authenticatedReq.userDb = userDb;
    return next();
  } catch (error) {
    console.error('My Music authentication failed:', error);
    return res.status(503).json({
      success: false,
      message: 'Không thể xác thực phiên đăng nhập với Supabase.',
    });
  }
});

router.get('/journeys', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { data, error } = await userDb
    .from('journeys')
    .select(`
      id, user_id, title, mood_from, mood_to, activity,
      duration_min, is_public, created_at,
      journey_tracks (
        position, stage_key,
        tracks (
          id, title, genre, duration_sec, cover_url, audio_url,
          artist:artists (name)
        )
      )
    `)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) return sendDatabaseError(res, 'tải hành trình', error);
  return res.json({ success: true, data: data ?? [] });
});

router.patch('/journeys/:id', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const title =
    typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  if (!title) {
    return res.status(400).json({
      success: false,
      message: 'Tên hành trình không được để trống.',
    });
  }

  const { data, error } = await userDb
    .from('journeys')
    .update({ title })
    .eq('id', req.params.id)
    .eq('user_id', userId)
    .select('id, user_id, title, mood_from, mood_to, activity, duration_min, is_public, created_at')
    .maybeSingle();

  if (error) return sendDatabaseError(res, 'đổi tên hành trình', error);
  if (!data) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy hành trình của tài khoản này.',
    });
  }
  return res.json({ success: true, data });
});

router.delete('/journeys/:id', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { data, error } = await userDb
    .from('journeys')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) return sendDatabaseError(res, 'xóa hành trình', error);
  if (!data) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy hành trình của tài khoản này.',
    });
  }
  return res.json({ success: true, data: { id: data.id } });
});

router.patch('/journeys/:id/public', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  if (typeof req.body?.is_public !== 'boolean') {
    return res.status(400).json({
      success: false,
      message: 'is_public phải là true hoặc false.',
    });
  }

  const { data, error } = await userDb
    .from('journeys')
    .update({ is_public: req.body.is_public })
    .eq('id', req.params.id)
    .eq('user_id', userId)
    .select('id, user_id, title, mood_from, mood_to, activity, duration_min, is_public, created_at')
    .maybeSingle();

  if (error) return sendDatabaseError(res, 'cập nhật trạng thái chia sẻ', error);
  if (!data) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy hành trình của tài khoản này.',
    });
  }
  return res.json({ success: true, data });
});

router.get('/favorites', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { data, error } = await userDb
    .from('user_favorites')
    .select(`
      created_at,
      track:tracks (
        id, title, genre, duration_sec, cover_url, audio_url,
        artist:artists (name)
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) return sendDatabaseError(res, 'tải bài hát yêu thích', error);
  return res.json({ success: true, data: data ?? [] });
});

router.delete('/favorites/:trackId', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { error } = await userDb
    .from('user_favorites')
    .delete()
    .eq('user_id', userId)
    .eq('track_id', req.params.trackId);

  if (error) return sendDatabaseError(res, 'bỏ yêu thích bài hát', error);
  return res.json({ success: true, data: { track_id: req.params.trackId } });
});

router.post('/favorites/:trackId', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { error } = await userDb.from('user_favorites').upsert(
    { user_id: userId, track_id: req.params.trackId },
    { onConflict: 'user_id,track_id' }
  );

  if (error) return sendDatabaseError(res, 'thêm bài hát yêu thích', error);
  return res.status(201).json({
    success: true,
    data: { track_id: req.params.trackId },
  });
});

router.get('/history', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { data, error } = await userDb
    .from('listening_history')
    .select(`
      id, listened_sec, completed, played_at,
      track:tracks (
        id, title, genre, duration_sec, cover_url,
        artist:artists (name)
      )
    `)
    .eq('user_id', userId)
    .order('played_at', { ascending: false })
    .limit(50);

  if (error) return sendDatabaseError(res, 'tải lịch sử nghe', error);
  return res.json({ success: true, data: data ?? [] });
});

router.delete('/history', async (req, res) => {
  const { userDb, userId } = getAuthenticatedRequest(req);
  const { error } = await userDb
    .from('listening_history')
    .delete()
    .eq('user_id', userId);

  if (error) return sendDatabaseError(res, 'xóa lịch sử nghe', error);
  return res.json({ success: true, data: { cleared: true } });
});

router.get('/stats', async (req, res) => {
  const { userDb } = getAuthenticatedRequest(req);
  const { data, error } = await userDb.rpc('get_my_listening_summary');

  if (error) return sendDatabaseError(res, 'tải thống kê nghe nhạc', error);
  const summary = Array.isArray(data) ? data[0] : data;
  return res.json({
    success: true,
    data: {
      total_hours: Number(summary?.total_hours ?? 0),
      favorite_genre: summary?.favorite_genre ?? null,
      top_artist: summary?.top_artist ?? null,
      top_mood: summary?.top_mood ?? null,
    },
  });
});

router.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (res.headersSent) return next(error);
    console.error('My Music request failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Đã xảy ra lỗi khi truy cập dữ liệu Thư viện của tôi.',
    });
  }
);

export default router;
