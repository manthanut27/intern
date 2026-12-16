import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { SecondaryButton } from '@/components/ui/SecondaryButton';

export interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Error feedback state with icon, message, and optional retry button.
 */
export function ErrorState({
  title = 'Something went wrong',
  message,
  retryLabel = 'Try Again',
  onRetry,
  style,
  testID,
}: ErrorStateProps): React.ReactElement {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[styles.container, style]}
    >
      <View style={styles.iconCircle}>
        <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? (
        <View style={styles.retryWrap}>
          <SecondaryButton
            title={retryLabel}
            onPress={onRetry}
            icon={<Ionicons name="refresh-outline" size={18} color={colors.primary} />}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.full,
    backgroundColor: colors.errorBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  message: {
    ...typography.bodySmall,
    textAlign: 'center',
    maxWidth: 320,
  },
  retryWrap: {
    marginTop: spacing.xl,
  },
});
