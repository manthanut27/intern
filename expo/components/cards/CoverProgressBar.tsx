import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { MoneyText } from '@/components/ui/MoneyText';

export interface CoverProgressBarProps {
  totalSumInsured: string | number;
  usedAmount: string | number;
  heldAmount: string | number;
  availableAmount?: string | number;
  showLegend?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function toSafeNumber(value: string | number | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[,\s₹]/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  return 0;
}

/**
 * Stacked horizontal progress bar visualizing Used, Held, and Available Sum Insured.
 */
export function CoverProgressBar({
  totalSumInsured,
  usedAmount,
  heldAmount,
  availableAmount,
  showLegend = true,
  height = 10,
  style,
  testID,
}: CoverProgressBarProps): React.ReactElement {
  const total = toSafeNumber(totalSumInsured);
  const used = toSafeNumber(usedAmount);
  const held = toSafeNumber(heldAmount);
  const available =
    availableAmount !== undefined
      ? toSafeNumber(availableAmount)
      : Math.max(0, total - used - held);

  const denominator = total > 0 ? total : used + held + available;
  const usedPct = denominator > 0 ? Math.min(100, (used / denominator) * 100) : 0;
  const heldPct =
    denominator > 0 ? Math.min(100 - usedPct, (held / denominator) * 100) : 0;
  const availablePct =
    denominator > 0 ? Math.max(0, 100 - usedPct - heldPct) : 0;

  const [usedAnim] = useState(() => new Animated.Value(0));
  const [heldAnim] = useState(() => new Animated.Value(0));
  const [availAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(usedAnim, {
        toValue: usedPct,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(heldAnim, {
        toValue: heldPct,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(availAnim, {
        toValue: availablePct,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [usedPct, heldPct, availablePct, usedAnim, heldAnim, availAnim]);

  return (
    <View testID={testID} style={[styles.container, style]}>
      <View
        style={[styles.track, { height }]}
        accessibilityRole="progressbar"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(usedPct + heldPct),
        }}
      >
        {usedPct > 0 ? (
          <Animated.View
            style={[
              styles.segment,
              { flex: usedAnim, backgroundColor: colors.neutral },
            ]}
          />
        ) : null}
        {heldPct > 0 ? (
          <Animated.View
            style={[
              styles.segment,
              { flex: heldAnim, backgroundColor: colors.warning },
            ]}
          />
        ) : null}
        {availablePct > 0 ? (
          <Animated.View
            style={[
              styles.segment,
              { flex: availAnim, backgroundColor: colors.success },
            ]}
          />
        ) : null}
      </View>

      {showLegend ? (
        <View style={styles.legend}>
          <LegendItem label="Used" color={colors.neutral} amount={usedAmount} />
          <LegendItem label="Held" color={colors.warning} amount={heldAmount} />
          <LegendItem
            label="Available"
            color={colors.success}
            amount={availableAmount ?? available}
          />
        </View>
      ) : null}
    </View>
  );
}

interface LegendItemProps {
  label: string;
  color: string;
  amount: string | number;
}

function LegendItem({ label, color, amount }: LegendItemProps): React.ReactElement {
  return (
    <View style={styles.legendItem}>
      <View style={styles.legendHeader}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.legendLabel}>{label}</Text>
      </View>
      <MoneyText amount={amount} variant="label" showDecimals={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  track: {
    width: '100%',
    backgroundColor: '#e2e8f0',
    borderRadius: radii.full,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  segment: {
    height: '100%',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  legendItem: {
    flex: 1,
    gap: 2,
  },
  legendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
  },
  legendLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
