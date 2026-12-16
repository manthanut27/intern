import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing, typography } from '@/constants/theme';

export type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export type KnownStatus =
  // Pre-auth lifecycle statuses
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'QUERY_RAISED'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'ENHANCEMENT_REQUESTED'
  | 'SETTLED'
  | 'CANCELLED'
  | 'EXPIRED'
  // SLA urgency levels
  | 'SLA_ON_TRACK'
  | 'SLA_WARNING'
  | 'SLA_CRITICAL'
  | 'SLA_BREACHED'
  | 'GREEN'
  | 'AMBER'
  | 'RED'
  // Offline sync statuses
  | 'OFFLINE_PENDING'
  | 'SYNCING'
  | 'SYNC_FAILED'
  | 'SYNCED';

export interface StatusBadgeProps {
  status: KnownStatus | (string & {});
  label?: string;
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  showDot?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface StatusMeta {
  label: string;
  tone: BadgeTone;
}

const STATUS_MAP: Record<string, StatusMeta> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SUBMITTED: { label: 'Submitted', tone: 'info' },
  UNDER_REVIEW: { label: 'Under Review', tone: 'info' },
  QUERY_RAISED: { label: 'Query Raised', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
  PARTIALLY_APPROVED: { label: 'Partially Approved', tone: 'warning' },
  REJECTED: { label: 'Rejected', tone: 'error' },
  ENHANCEMENT_REQUESTED: { label: 'Enhancement', tone: 'info' },
  SETTLED: { label: 'Settled', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },

  SLA_ON_TRACK: { label: 'On Track', tone: 'success' },
  SLA_WARNING: { label: 'SLA Warning', tone: 'warning' },
  SLA_CRITICAL: { label: 'SLA Critical', tone: 'error' },
  SLA_BREACHED: { label: 'SLA Breached', tone: 'error' },
  GREEN: { label: 'On Track', tone: 'success' },
  AMBER: { label: 'Due Soon', tone: 'warning' },
  RED: { label: 'Urgent', tone: 'error' },

  OFFLINE_PENDING: { label: 'Pending Sync', tone: 'warning' },
  SYNCING: { label: 'Syncing', tone: 'info' },
  SYNC_FAILED: { label: 'Sync Failed', tone: 'error' },
  SYNCED: { label: 'Synced', tone: 'success' },
};

const TONE_COLORS: Record<BadgeTone, { bg: string; fg: string; dot: string }> = {
  success: { bg: colors.successBg, fg: colors.success, dot: colors.success },
  warning: { bg: colors.warningBg, fg: colors.warning, dot: colors.warning },
  error: { bg: colors.errorBg, fg: colors.error, dot: colors.error },
  info: { bg: colors.infoBg, fg: colors.info, dot: colors.info },
  neutral: { bg: colors.neutralBg, fg: colors.neutral, dot: colors.neutral },
};

function formatFallbackLabel(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const PULSING_STATUSES = new Set([
  'SUBMITTED',
  'UNDER_REVIEW',
  'SLA_CRITICAL',
  'SLA_BREACHED',
  'RED',
  'SYNCING',
  'OFFLINE_PENDING',
  'ENHANCEMENT_REQUESTED',
]);

/**
 * Pill status badge with colored dot (subtle pulse on live/urgent states) supporting pre-auth statuses, SLA urgency, and offline sync states.
 */
export function StatusBadge({
  status,
  label,
  tone,
  size = 'md',
  showDot = true,
  style,
  testID,
}: StatusBadgeProps): React.ReactElement {
  const normalized = status.toUpperCase();
  const mapped = STATUS_MAP[normalized];
  const resolvedTone = tone ?? mapped?.tone ?? 'neutral';
  const resolvedLabel = label ?? mapped?.label ?? formatFallbackLabel(status);
  const palette = TONE_COLORS[resolvedTone];
  const shouldPulse = showDot && PULSING_STATUSES.has(normalized);

  const [pulseOpacity] = useState(() => new Animated.Value(1));
  const [pulseScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!shouldPulse || process.env.JEST_WORKER_ID) {
      pulseOpacity.setValue(1);
      pulseScale.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseOpacity, {
            toValue: 0.35,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseScale, {
            toValue: 1.25,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseOpacity, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseScale, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [shouldPulse, pulseOpacity, pulseScale]);

  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={resolvedLabel}
      style={[
        styles.pill,
        size === 'sm' ? styles.pillSm : styles.pillMd,
        { backgroundColor: palette.bg },
        style,
      ]}
    >
      {showDot ? (
        <Animated.View
          style={[
            styles.dot,
            {
              backgroundColor: palette.dot,
              opacity: pulseOpacity,
              transform: [{ scale: pulseScale }],
            },
          ]}
        />
      ) : null}
      <Text
        style={[
          styles.text,
          size === 'sm' ? styles.textSm : styles.textMd,
          { color: palette.fg },
        ]}
        numberOfLines={1}
      >
        {resolvedLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radii.full,
  },
  pillSm: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  pillMd: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radii.full,
    marginRight: 6,
  },
  text: {
    ...typography.caption,
  },
  textSm: {
    fontSize: 11,
    lineHeight: 15,
  },
  textMd: {
    fontSize: 12,
    lineHeight: 16,
  },
});
