import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '@/constants/moodflow';
import {
  AI_PROVIDER_LABELS, getAiAdminStatus, probeAiProvider, updateAiAdminSettings,
  type AiAdminStatus, type AiProvider,
} from '@/services/hybrid-ai';

const STATES: Record<string, string> = {
  disabled: 'Đang tắt', not_configured: 'Chưa cấu hình', free_policy_blocked: 'Chưa đủ điều kiện miễn phí',
  budget_exhausted: 'Hết hạn mức', busy: 'Đang xử lý', cooldown: 'Đang tạm dừng', available: 'Sẵn sàng',
};

const viNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const usd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
const unknown = 'Chưa xác định';
const count = (value: number | null) => typeof value === 'number' ? viNumber.format(value) : unknown;
const latency = (value: number | null) => typeof value === 'number' ? `${viNumber.format(value)} ms` : unknown;
const readableState = (value: string) => STATES[value] || unknown;

function AdminAction({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.button, disabled && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}

export default function AiAdminPanel() {
  const [status, setStatus] = useState<AiAdminStatus>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const scope = useRef<AbortController | null>(null);
  const running = useRef(false);

  const run = useCallback(async (operation: (signal: AbortSignal) => Promise<{ status: AiAdminStatus; message?: string }>) => {
    const signal = scope.current?.signal;
    if (!signal || signal.aborted || running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await operation(signal);
      if (signal.aborted) return;
      setStatus(result.status);
      if (result.message) setMessage(result.message);
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Không tải được thông tin quản trị AI.');
    } finally {
      if (!signal.aborted) {
        running.current = false;
        setBusy(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    scope.current = controller;
    running.current = false;
    void run(async signal => ({ status: await getAiAdminStatus(signal) }));
    return () => controller.abort();
  }, [run]);

  const order = status?.order.filter(id => id !== 'rule_based') ?? [];
  const otherProviders = status?.providers.filter(item => item.id !== 'rule_based' && !status.order.includes(item.id))
    .map(item => item.id) ?? [];
  const providers = status && [...order, ...otherProviders, 'rule_based' as const]
    .flatMap(id => status.providers.filter(provider => provider.id === id));
  const stats = status?.stats;

  const move = (id: AiProvider, direction: -1 | 1) => {
    if (id === 'rule_based') return;
    const next = [...order];
    const index = next.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    void run(async signal => ({ status: await updateAiAdminSettings({ order: [...next, 'rule_based'] }, signal),
      message: 'Đã cập nhật thứ tự ưu tiên.' }));
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.heading}>Quản trị MoodFlow AI</Text>
        <AdminAction label="Làm mới" disabled={busy}
          onPress={() => void run(async signal => ({ status: await getAiAdminStatus(signal) }))} />
      </View>
      {status && <Text style={styles.muted}>{status.enabled ? 'Hybrid AI đang bật' : 'Hybrid AI đang tắt'}
        {status.freeOnly ? ' · Chỉ dùng gói miễn phí' : ''}</Text>}
      {status && <Text style={styles.muted}>Bộ đếm tính theo ngày UTC. Thứ tự và trạng thái bật tắt áp dụng cho tiến trình máy chủ hiện tại.</Text>}
      {stats && (
        <View style={styles.metrics}>
          {[
            ['Yêu cầu hôm nay', count(stats.requests)], ['Lượt gọi provider', count(stats.calls)],
            ['Lượt theo quy tắc', count(stats.ruleBased)], ['Lần chuyển dự phòng', count(stats.fallbacks)],
            ['Lỗi API', count(stats.errors)], ['Phản hồi trung bình', latency(stats.averageLatencyMs)],
            ['Cache hit', stats.requests && typeof stats.cacheHitRate === 'number' ? `${viNumber.format(stats.cacheHitRate * 100)}%` : unknown],
            ['Token đã ghi nhận', stats.tokenReports ? count(stats.inputTokens + stats.outputTokens) : unknown],
            ['Chi phí ước tính', typeof stats.estimatedCostUSD === 'number' ? usd.format(stats.estimatedCostUSD) : unknown],
          ].map(([label, value]) => (
            <View key={label} style={styles.metric}>
              <Text style={styles.muted}>{label}</Text><Text style={styles.metricValue}>{value}</Text>
            </View>
          ))}
        </View>
      )}

      {providers && providers.map(provider => {
        const id = provider.id;
        const position = id === 'rule_based' ? -1 : order.indexOf(id);
        return <View key={id} style={styles.provider}>
          <Text style={styles.title}>{AI_PROVIDER_LABELS[id]}</Text>
          <Text style={styles.muted}>{readableState(provider.status)}{provider.model ? ` · ${provider.model}` : ''}</Text>
          {id !== 'rule_based' && (
            <>
              <Text style={styles.muted}>Hạn mức còn lại theo nhà cung cấp · {count(provider.quotaRemaining)}</Text>
              <Text style={styles.muted}>Ngân sách lượt gọi trong MoodFlow · {count(provider.localRequestsRemaining)}</Text>
              <Text style={styles.muted}>{count(provider.calls)} lượt gọi · {count(provider.errors)} lỗi · {latency(provider.averageLatencyMs)}</Text>
              <View style={styles.actions}>
                <AdminAction label={provider.enabled ? 'Tắt' : 'Bật'} disabled={busy || !status?.enabled} onPress={() => void run(async signal => ({
                  status: await updateAiAdminSettings({ enabled: { [id]: !provider.enabled },
                    order: position < 0 ? [...order, id, 'rule_based'] : undefined }, signal), message: 'Đã lưu trạng thái provider.',
                }))} />
                <AdminAction label="Tăng ưu tiên" disabled={busy || position <= 0} onPress={() => move(id, -1)} />
                <AdminAction label="Giảm ưu tiên" disabled={busy || position < 0 || position >= order.length - 1} onPress={() => move(id, 1)} />
                <AdminAction label="Kiểm tra kết nối" disabled={busy || !provider.configured || provider.status !== 'available'}
                  onPress={() => void run(async signal => {
                    const result = await probeAiProvider(id, signal);
                    return { status: await getAiAdminStatus(signal), message: result.ok
                      ? `${AI_PROVIDER_LABELS[id]} đã trả lời.`
                      : `${AI_PROVIDER_LABELS[id]} chưa sẵn sàng (${readableState(result.status)}).` };
                  })} />
              </View>
            </>
          )}
        </View>;
      })}

      {!!status?.recentErrors.length && (
        <View style={styles.provider}>
          <Text style={styles.title}>Lỗi gần đây</Text>
          {status.recentErrors.slice(0, 8).map((entry, index) => (
            <Text key={`${entry.at}-${index}`} style={styles.muted}>
              {new Date(entry.at).toLocaleString('vi-VN')} · {AI_PROVIDER_LABELS[entry.provider]} · {entry.kind}
            </Text>
          ))}
        </View>
      )}
      {busy && <ActivityIndicator color={COLORS.ok} accessibilityLabel="Đang tải quản trị AI" />}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.buttonText}>{message}</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 20, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  heading: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  muted: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  metric: { minWidth: 120, flexGrow: 1, padding: 8, borderRadius: 8, backgroundColor: COLORS.surface2 },
  metricValue: { color: COLORS.text, fontSize: 14, fontWeight: '600', marginTop: 2 },
  provider: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10, gap: 4 },
  title: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 3 },
  button: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  buttonText: { color: COLORS.ok, fontSize: 12 },
  disabled: { opacity: 0.5 },
  error: { color: COLORS.danger, fontSize: 13 },
});
