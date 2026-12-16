import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, radii, spacing, typography } from '@/constants/theme';

export type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface BottomNavItem {
  key: string;
  label: string;
  icon: IoniconName;
  activeIcon?: IoniconName;
  badgeCount?: number;
}

export interface BottomNavigationProps {
  items: BottomNavItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Shared Expo Router Tabs screenOptions helper matching the clinical design system.
 */
export function getTabBarScreenOptions(bottomInset = 0, activeTintColor?: string) {
  return {
    headerShown: false,
    tabBarActiveTintColor: activeTintColor ?? colors.primary,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarStyle: {
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      height: layout.tabBarHeight + bottomInset,
      paddingTop: spacing.xs,
      paddingBottom: Math.max(spacing.sm, bottomInset),
    },
    tabBarLabelStyle: {
      fontSize: 11,
      fontWeight: '600' as const,
      lineHeight: 14,
    },
  };
}

/**
 * Clean bottom navigation bar for custom tab layouts or Expo Router custom tabBar.
 */
export function BottomNavigation({
  items,
  activeKey,
  onSelect,
  style,
  testID,
}: BottomNavigationProps): React.ReactElement {
  const insets = useSafeAreaInsets();

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        { paddingBottom: Math.max(spacing.sm, insets.bottom) },
        style,
      ]}
    >
      {items.map((item) => {
        const isActive = item.key === activeKey;
        const iconName = isActive ? (item.activeIcon ?? item.icon) : item.icon;
        const badgeCount = item.badgeCount ?? 0;

        return (
          <Pressable
            key={item.key}
            onPress={() => onSelect(item.key)}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
          >
            <View style={styles.iconWrap}>
              <Ionicons
                name={iconName}
                size={22}
                color={isActive ? colors.primary : colors.textMuted}
              />
              {badgeCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {badgeCount > 99 ? '99+' : String(badgeCount)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[
                styles.label,
                { color: isActive ? colors.primary : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    minHeight: layout.tabBarHeight,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: layout.minTouchTarget,
    gap: 2,
  },
  tabPressed: {
    opacity: 0.75,
  },
  iconWrap: {
    position: 'relative',
    paddingHorizontal: spacing.xs,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: radii.full,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 11,
  },
  label: {
    ...typography.caption,
    fontSize: 11,
    lineHeight: 14,
  },
});
