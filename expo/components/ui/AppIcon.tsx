import React, { useEffect, useState } from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { colors } from '@/constants/theme';

export type IconAnimation = 'none' | 'pulse' | 'pop' | 'tremor' | 'spin';

export type AppIconName =
  | 'shield-pulse'
  | 'medkit'
  | 'medkit-outline'
  | 'heart-pulse'
  | 'bell'
  | 'notifications-outline'
  | 'notifications-off-outline'
  | 'home'
  | 'home-outline'
  | 'grid-outline'
  | 'users'
  | 'people-outline'
  | 'file-text'
  | 'document-text-outline'
  | 'user'
  | 'person-outline'
  | 'lock'
  | 'lock-closed-outline'
  | 'search'
  | 'check-circle'
  | 'checkmark-circle-outline'
  | 'checkmark'
  | 'alert-circle'
  | 'alert-circle-outline'
  | 'warning-outline'
  | 'clock'
  | 'time-outline'
  | 'qr-code'
  | 'qr-code-outline'
  | 'card'
  | 'card-outline'
  | 'wallet-outline'
  | 'cash-outline'
  | 'business-outline'
  | 'chevron-forward'
  | 'chevron-back'
  | 'chevron-down'
  | 'chevron-up'
  | 'arrow-back'
  | 'eye-outline'
  | 'eye-off-outline'
  | 'refresh'
  | 'sync'
  | 'log-out-outline'
  | 'close'
  | 'close-circle'
  | 'add-circle-outline'
  | 'cloud-offline-outline'
  | 'information-circle-outline'
  | 'shield-checkmark-outline'
  | 'flash-outline'
  | 'receipt-outline'
  | 'chatbubble-outline'
  | 'attach-outline';

export interface AppIconProps {
  name: AppIconName | (string & {});
  size?: number;
  color?: string;
  strokeWidth?: number;
  animation?: IconAnimation;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * 21st.dev-inspired Lucide-style animated SVG icon pack built on react-native-svg + Animated.
 */
export function AppIcon({
  name,
  size = 20,
  color = colors.textPrimary,
  strokeWidth = 2,
  animation = 'none',
  style,
  testID,
}: AppIconProps): React.ReactElement {
  const [scale] = useState(() => new Animated.Value(animation === 'pop' ? 0.82 : 1));
  const [opacity] = useState(() => new Animated.Value(1));
  const [rotate] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const isTest = Boolean(process.env.JEST_WORKER_ID);

    if (animation === 'none') {
      scale.setValue(1);
      opacity.setValue(1);
      rotate.setValue(0);
      return;
    }

    if (animation === 'pop') {
      scale.setValue(0.82);
      const anim = Animated.spring(scale, {
        toValue: 1,
        speed: 28,
        bounciness: 10,
        useNativeDriver: true,
      });
      anim.start();
      return () => anim.stop();
    }

    if (isTest) {
      return;
    }

    if (animation === 'pulse') {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(scale, {
              toValue: 1.08,
              duration: 950,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              toValue: 0.78,
              duration: 950,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(scale, {
              toValue: 1,
              duration: 950,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              toValue: 1,
              duration: 950,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ]),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }

    if (animation === 'tremor') {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(rotate, {
            toValue: 1,
            duration: 90,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.timing(rotate, {
            toValue: -1,
            duration: 160,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.timing(rotate, {
            toValue: 0,
            duration: 90,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.delay(2200),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }

    if (animation === 'spin') {
      rotate.setValue(0);
      const loop = Animated.loop(
        Animated.timing(rotate, {
          toValue: 1,
          duration: 1100,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loop.start();
      return () => loop.stop();
    }
  }, [animation, scale, opacity, rotate]);

  const spinInterpolate = rotate.interpolate({
    inputRange: [-1, 0, 1],
    outputRange:
      animation === 'spin' ? ['-360deg', '0deg', '360deg'] : ['-12deg', '0deg', '12deg'],
  });

  return (
    <Animated.View
      testID={testID}
      style={[
        {
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          opacity,
          transform: [{ scale }, { rotate: spinInterpolate }],
        },
        style,
      ]}
    >
      <View style={{ width: size, height: size }}>
        <Svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {renderIconPaths(name)}
        </Svg>
      </View>
    </Animated.View>
  );
}

function renderIconPaths(name: string): React.ReactNode {
  switch (name) {
    case 'shield-pulse':
    case 'medkit':
    case 'medkit-outline':
    case 'shield-checkmark-outline':
      return (
        <>
          <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <Polyline points="8 12 10.5 12 12 9 13.5 15 15 12 16.5 12" />
        </>
      );
    case 'heart-pulse':
      return (
        <>
          <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          <Polyline points="7 11 9.5 11 11 8.5 12.5 13.5 14 11 17 11" />
        </>
      );
    case 'bell':
    case 'notifications-outline':
    case 'notifications-off-outline':
      return (
        <>
          <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </>
      );
    case 'home':
    case 'home-outline':
      return (
        <>
          <Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <Polyline points="9 22 9 12 15 12 15 22" />
        </>
      );
    case 'grid-outline':
      return (
        <>
          <Rect x="3" y="3" width="7" height="7" rx="1" />
          <Rect x="14" y="3" width="7" height="7" rx="1" />
          <Rect x="14" y="14" width="7" height="7" rx="1" />
          <Rect x="3" y="14" width="7" height="7" rx="1" />
        </>
      );
    case 'users':
    case 'people-outline':
      return (
        <>
          <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <Circle cx="9" cy="7" r="4" />
          <Path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      );
    case 'user':
    case 'person-outline':
      return (
        <>
          <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <Circle cx="12" cy="7" r="4" />
        </>
      );
    case 'file-text':
    case 'document-text-outline':
    case 'receipt-outline':
      return (
        <>
          <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <Polyline points="14 2 14 8 20 8" />
          <Line x1="16" y1="13" x2="8" y2="13" />
          <Line x1="16" y1="17" x2="8" y2="17" />
          <Polyline points="10 9 9 9 8 9" />
        </>
      );
    case 'lock':
    case 'lock-closed-outline':
      return (
        <>
          <Rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <Path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </>
      );
    case 'search':
      return (
        <>
          <Circle cx="11" cy="11" r="8" />
          <Line x1="21" y1="21" x2="16.65" y2="16.65" />
        </>
      );
    case 'check-circle':
    case 'checkmark-circle-outline':
      return (
        <>
          <Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <Polyline points="22 4 12 14.01 9 11.01" />
        </>
      );
    case 'checkmark':
      return <Polyline points="20 6 9 17 4 12" />;
    case 'alert-circle':
    case 'alert-circle-outline':
    case 'warning-outline':
      return (
        <>
          <Circle cx="12" cy="12" r="10" />
          <Line x1="12" y1="8" x2="12" y2="12" />
          <Line x1="12" y1="16" x2="12.01" y2="16" />
        </>
      );
    case 'clock':
    case 'time-outline':
      return (
        <>
          <Circle cx="12" cy="12" r="10" />
          <Polyline points="12 6 12 12 16 14" />
        </>
      );
    case 'qr-code':
    case 'qr-code-outline':
      return (
        <>
          <Rect x="3" y="3" width="7" height="7" rx="1" />
          <Rect x="14" y="3" width="7" height="7" rx="1" />
          <Rect x="3" y="14" width="7" height="7" rx="1" />
          <Path d="M14 14h3v3h-3z" />
          <Path d="M17 17h4v4h-4z" />
        </>
      );
    case 'card':
    case 'card-outline':
    case 'wallet-outline':
    case 'cash-outline':
      return (
        <>
          <Rect x="2" y="5" width="20" height="14" rx="2" />
          <Line x1="2" y1="10" x2="22" y2="10" />
        </>
      );
    case 'business-outline':
      return (
        <>
          <Path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
          <Path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
          <Path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <Path d="M10 6h4" />
          <Path d="M10 10h4" />
          <Path d="M10 14h4" />
          <Path d="M10 18h4" />
        </>
      );
    case 'chevron-forward':
      return <Polyline points="9 18 15 12 9 6" />;
    case 'chevron-back':
    case 'arrow-back':
      return <Polyline points="15 18 9 12 15 6" />;
    case 'chevron-down':
      return <Polyline points="6 9 12 15 18 9" />;
    case 'chevron-up':
      return <Polyline points="18 15 12 9 6 15" />;
    case 'eye-outline':
      return (
        <>
          <Path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <Circle cx="12" cy="12" r="3" />
        </>
      );
    case 'eye-off-outline':
      return (
        <>
          <Path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <Path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <Path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <Line x1="2" y1="2" x2="22" y2="22" />
        </>
      );
    case 'refresh':
    case 'sync':
      return (
        <>
          <Polyline points="23 4 23 10 17 10" />
          <Polyline points="1 20 1 14 7 14" />
          <Path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </>
      );
    case 'log-out-outline':
      return (
        <>
          <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <Polyline points="16 17 21 12 16 7" />
          <Line x1="21" y1="12" x2="9" y2="12" />
        </>
      );
    case 'close':
    case 'close-circle':
      return (
        <>
          <Line x1="18" y1="6" x2="6" y2="18" />
          <Line x1="6" y1="6" x2="18" y2="18" />
        </>
      );
    case 'add-circle-outline':
      return (
        <>
          <Circle cx="12" cy="12" r="10" />
          <Line x1="12" y1="8" x2="12" y2="16" />
          <Line x1="8" y1="12" x2="16" y2="12" />
        </>
      );
    case 'cloud-offline-outline':
      return (
        <>
          <Path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3" />
          <Line x1="1" y1="1" x2="23" y2="23" />
        </>
      );
    case 'information-circle-outline':
      return (
        <>
          <Circle cx="12" cy="12" r="10" />
          <Line x1="12" y1="16" x2="12" y2="12" />
          <Line x1="12" y1="8" x2="12.01" y2="8" />
        </>
      );
    case 'flash-outline':
      return <Polyline points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />;
    case 'chatbubble-outline':
      return <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />;
    case 'attach-outline':
      return <Path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />;
    default:
      return <Circle cx="12" cy="12" r="9" />;
  }
}
