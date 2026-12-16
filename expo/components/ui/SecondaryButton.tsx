import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors, layout, radii, spacing, typography } from '@/constants/theme';

export type SecondaryButtonVariant = 'outlined' | 'ghost';

export interface SecondaryButtonProps {
  title: string;
  onPress: () => void;
  variant?: SecondaryButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

/**
 * Secondary button supporting outlined and ghost variants with 48px minimum height.
 */
export function SecondaryButton({
  title,
  onPress,
  variant = 'outlined',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  style,
  textStyle,
  testID,
}: SecondaryButtonProps): React.ReactElement {
  const isDisabled = disabled || loading;
  const isOutlined = variant === 'outlined';

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        isOutlined ? styles.outlined : styles.ghost,
        fullWidth && styles.fullWidth,
        pressed && !isDisabled && styles.pressed,
        isDisabled && (isOutlined ? styles.outlinedDisabled : styles.ghostDisabled),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={isDisabled ? colors.disabledText : colors.primary}
        />
      ) : (
        <View style={styles.content}>
          {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
          <Text
            style={[
              styles.label,
              isDisabled && styles.labelDisabled,
              textStyle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.buttonHeight,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  outlined: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  pressed: {
    backgroundColor: colors.primaryLight,
  },
  outlinedDisabled: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  ghostDisabled: {
    opacity: 0.5,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    marginRight: spacing.sm,
  },
  label: {
    ...typography.label,
    fontSize: 15,
    color: colors.primary,
  },
  labelDisabled: {
    color: colors.disabledText,
  },
});
