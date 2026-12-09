import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { COLORS, isMoodId, moodById } from '@/constants/moodflow';
import SectionTitle from '@/components/moodflow/shared/SectionTitle';
import HourlyAreaChart from '@/components/moodflow/statistics/HourlyAreaChart';
import WeeklyBarChart from '@/components/moodflow/statistics/WeeklyBarChart';
import DonutChart from '@/components/moodflow/music-dna/DonutChart';
import { fmtMin } from '@/services/journey-generator';
import { getJourneyStatistics, type JourneyStatistics } from '@/services/journey-service';

interface StatisticsPageProps {
  userId: string;
  feedbackRevision: number;
}

const DONUT_COLORS = ['#22D3EE', '#8B5CF6', '#F43F5E', '#F59E0B', '#10B981'];

export default function StatisticsPage({ userId, feedbackRevision }: StatisticsPageProps) {
  const { width } = useWindowDimensions();
  const compact = width < 700;
  const [stats, setStats] = useState<JourneyStatistics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    setStats(null);
    void getJourneyStatistics(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setStats(data); })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Không tải được thống kê.');
        }
      });
    return () => controller.abort();
  }, [userId, feedbackRevision, retry]);

  return (
    <View style={styles.container}>
      <SectionTitle title="Thống kê phiên nghe" />

      {error && (
        <View style={styles.loadingBox}>
          <Text style={{ color: COLORS.danger }}>{error}</Text>
          <Pressable onPress={() => setRetry(value => value + 1)}>
            <Text style={{ color: COLORS.text }}>Thử lại</Text>
          </Pressable>
        </View>
      )}

      {!stats && !error && (
        <View style={styles.loadingBox}>
          <ActivityIndicator color="#22D3EE" />
          <Text style={styles.loadingText}>Đang tải thống kê…</Text>
        </View>
      )}

      {stats && (
        <>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Thời gian nghe đã đánh giá</Text>
              <Text style={styles.statVal}>{fmtMin(stats.totalListenedSeconds / 60)}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Đánh giá trung bình</Text>
              <Text style={styles.statVal}>{stats.avgRating ? stats.avgRating + ' / 5' : '—'}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Phiên đã đánh giá</Text>
              <Text style={styles.statVal}>{stats.evaluationCount}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Hành trình đã lưu</Text>
              <Text style={styles.statVal}>{stats.savedJourneyCount}</Text>
            </View>
          </View>

          <View style={[styles.chartsRow, compact && styles.chartsRowCompact]}>
            <View style={[styles.chartCard, !compact && styles.chartColumn, !compact && styles.hourlyChart]}>
              <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>Thời gian nghe theo khung giờ</Text>
                <Text style={styles.chartSubtitle}>Số phút theo giờ bắt đầu phiên (UTC)</Text>
              </View>
              {stats.hourlyActivity.some(({ v }) => v > 0)
                ? <HourlyAreaChart data={stats.hourlyActivity} />
                : <Text style={styles.chartSubtitle}>Chưa có phiên được đo thời lượng.</Text>}
            </View>
            <View style={[styles.chartCard, !compact && styles.chartColumn]}>
              <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>Tâm trạng sau khi nghe</Text>
              </View>
              {stats.moodDistribution.length
                ? <DonutChart data={stats.moodDistribution} colors={DONUT_COLORS} />
                : <Text style={styles.chartSubtitle}>Chưa có đánh giá.</Text>}
            </View>
          </View>

          <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <Text style={styles.chartTitle}>Thời gian nghe trong 7 ngày gần đây</Text>
              <Text style={styles.chartSubtitle}>Số phút theo ngày bắt đầu phiên (UTC)</Text>
            </View>
            {stats.weeklyListening.some(({ v }) => v > 0)
              ? <WeeklyBarChart data={stats.weeklyListening} />
              : <Text style={styles.chartSubtitle}>Chưa có phiên được đo thời lượng trong 7 ngày qua.</Text>}
          </View>

          {stats.recentEvaluations.length > 0 && (
            <View style={styles.evalSectionCard}>
              <View style={styles.evalHeaderRow}>
                <Text style={styles.evalSectionTitle}>Đánh giá gần đây</Text>
              </View>
              <View style={styles.evalList}>
                {stats.recentEvaluations.map((evaluation) => {
                  const before = isMoodId(evaluation.mood_before) ? moodById(evaluation.mood_before) : null;
                  const after = moodById(evaluation.mood_after);
                  const duration = evaluation.listened_seconds
                    ? 'Đã nghe ' + fmtMin(evaluation.listened_seconds / 60)
                    : evaluation.duration_minutes ? 'Kế hoạch ' + fmtMin(evaluation.duration_minutes) : null;
                  return (
                    <View key={evaluation.id} style={styles.evalItem}>
                      <View style={styles.evalTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.evalJourneyTitle}>{evaluation.journey_title}</Text>
                          <View style={styles.evalMoodTransition}>
                            {before && (
                              <Text style={styles.moodTagText}>Trước: {before.emoji} {before.label}</Text>
                            )}
                            <Text style={styles.moodTagText}>Sau: {after.emoji} {after.label}</Text>
                          </View>
                        </View>
                        <View style={styles.evalRatingBadge}>
                          <Text style={styles.evalRatingText}>{evaluation.rating} / 5 ⭐</Text>
                          {duration && <Text style={styles.evalDurationText}>{duration}</Text>}
                        </View>
                      </View>
                      {!!evaluation.feedback_note && (
                        <Text style={styles.evalNoteText}>“{evaluation.feedback_note}”</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 980,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 70,
  },
  loadingBox: {
    padding: 40,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 13,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 22,
    marginTop: 8,
  },
  statCard: {
    flex: 1,
    minWidth: 180,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 18,
  },
  statLabel: {
    fontSize: 12.5,
    color: COLORS.faint,
    marginBottom: 8,
    fontWeight: '600',
  },
  statVal: {
    fontSize: 26,
    color: COLORS.text,
    fontWeight: '800',
  },
  chartsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
    marginBottom: 18,
  },
  chartsRowCompact: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  chartColumn: {
    minWidth: 320,
    flex: 1,
  },
  hourlyChart: { flex: 1.3 },
  chartCard: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 20,
    marginBottom: 18,
  },
  chartHeader: {
    marginBottom: 14,
  },
  chartTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: 0.5,
  },
  chartSubtitle: {
    fontSize: 11.5,
    color: COLORS.faint,
    marginTop: 3,
  },
  evalSectionCard: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    padding: 20,
    marginTop: 8,
  },
  evalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  evalSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  evalList: {
    gap: 12,
  },
  evalItem: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    padding: 14,
  },
  evalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  evalJourneyTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  evalMoodTransition: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  moodTagText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  arrowText: {
    fontSize: 12,
    color: '#22D3EE',
    fontWeight: '800',
  },
  moodAfterText: {
    color: '#10B981',
    fontWeight: '700',
  },
  evalRatingBadge: {
    alignItems: 'flex-end',
  },
  evalRatingText: {
    fontSize: 13,
  },
  evalDurationText: {
    fontSize: 11,
    color: COLORS.faint,
    marginTop: 2,
  },
  evalNoteText: {
    fontSize: 12.5,
    color: COLORS.muted,
    fontStyle: 'italic',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.04)',
  },
});
