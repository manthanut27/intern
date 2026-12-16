import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radii, shadows, spacing } from '@/constants/theme';

export interface AppCardProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  padded?: boolean;
  elevated?: boolean;
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Clean bordered white surface card with restrained entrance and pressable spring micro-interaction.
 */
export function AppCard({
  children,
  onPress,
  disabled = false,
  padded = true,
  elevated = false,
  animated = true,
  style,
  testID,
}: AppCardProps): React.ReactElement {
  const [opacity] = useState(() => new Animated.Value(animated ? 0 : 1));
  const [translateY] = useState(() => new Animated.Value(animated ? 8 : 0));
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!animated) {
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [animated, opacity, translateY]);

  const handlePressIn = () => {
    if (!disabled) {
      Animated.spring(scale, {
        toValue: 0.985,
        speed: 40,
        bounciness: 0,
        useNativeDriver: true,
      }).start();
    }
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      speed: 40,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };

  const cardStyles = [
    styles.card,
    padded && styles.padded,
    elevated ? shadows.sm : shadows.none,
    style,
  ];

  const animatedStyle = {
    opacity,
    transform: [{ translateY }, { scale }],
  };

  if (onPress) {
    return (
      <Animated.View style={animatedStyle}>
        <Pressable
          testID={testID}
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={disabled}
          accessibilityRole="button"
          style={({ pressed }) => [
            ...cardStyles,
            pressed && !disabled && styles.pressed,
            disabled && styles.disabled,
          ]}
        >
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View testID={testID} style={[...cardStyles, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  padded: {
    padding: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  disabled: {
    opacity: 0.6,
  },
});
