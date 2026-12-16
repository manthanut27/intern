import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { PrimaryButton } from '@/components/ui/PrimaryButton';

export type EmptyStateIcon = React.ComponentProps<typeof Ionicons>['name'];

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: EmptyStateIcon;
  actionLabel?: string;
  onActionPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Empty state placeholder with icon, title, description, and optional primary action.
 */
export function EmptyState({
  title,
  description,
  icon = 'document-text-outline',
  actionLabel,
  onActionPress,
  style,
  testID,
}: EmptyStateProps): React.ReactElement {
  return (
    <View testID={testID} style={[styles.container, style]}>
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={28} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {actionLabel && onActionPress ? (
        <View style={styles.actionWrap}>
          <PrimaryButton title={actionLabel} onPress={onActionPress} />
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
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  description: {
    ...typography.bodySmall,
    textAlign: 'center',
    maxWidth: 300,
  },
  actionWrap: {
    marginTop: spacing.xl,
  },
});
