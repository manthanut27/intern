import React, { useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors, layout, radii, spacing, typography } from '@/constants/theme';

export type PrimaryButtonVariant = 'primary' | 'danger' | 'success';

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  variant?: PrimaryButtonVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

const VARIANT_BG: Record<PrimaryButtonVariant, { default: string; pressed: string }> = {
  primary: { default: colors.primary, pressed: colors.primaryDark },
  danger: { default: colors.error, pressed: '#B91C1C' },
  success: { default: colors.success, pressed: '#047857' },
};

/**
 * Primary call-to-action button with 48px touch target, loading spinner, and disabled state.
 */
export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  fullWidth = false,
  variant = 'primary',
  icon,
  style,
  textStyle,
  testID,
}: PrimaryButtonProps): React.ReactElement {
  const isDisabled = disabled || loading;
  const palette = VARIANT_BG[variant];
  const [scale] = useState(() => new Animated.Value(1));

  const handlePressIn = () => {
    if (!isDisabled) {
      Animated.spring(scale, {
        toValue: 0.98,
        speed: 45,
        bounciness: 0,
        useNativeDriver: true,
      }).start();
    }
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      speed: 45,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[fullWidth && styles.fullWidth, { transform: [{ scale }] }]}>
      <Pressable
        testID={testID}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={({ pressed }) => [
          styles.base,
          fullWidth && styles.fullWidth,
          {
            backgroundColor: isDisabled
              ? colors.disabled
              : pressed
                ? palette.pressed
                : palette.default,
          },
          style,
        ]}
      >
      {loading ? (
        <ActivityIndicator size="small" color={isDisabled ? colors.disabledText : colors.white} />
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
    </Animated.View>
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
    color: colors.white,
  },
  labelDisabled: {
    color: colors.disabledText,
  },
});
