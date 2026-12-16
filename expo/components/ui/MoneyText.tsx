import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { typography } from '@/constants/theme';

export type MoneyTextVariant = keyof typeof typography;

export interface MoneyTextProps {
  amount: string | number | null | undefined;
  currencySymbol?: string;
  showDecimals?: boolean;
  fallback?: string;
  variant?: MoneyTextVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

const inrWithDecimals = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWhole = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats an INR monetary amount safely for display without performing business math.
 */
export function formatINRDisplay(
  amount: string | number | null | undefined,
  options?: { currencySymbol?: string; showDecimals?: boolean; fallback?: string },
): string {
  const symbol = options?.currencySymbol ?? '₹';
  const showDecimals = options?.showDecimals ?? true;
  const fallback = options?.fallback ?? `${symbol} 0.00`;

  if (amount === null || amount === undefined || amount === '') {
    return fallback;
  }

  const numeric =
    typeof amount === 'number'
      ? amount
      : Number(amount.replace(/[,\s₹]/g, ''));

  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  const isNegative = numeric < 0;
  const formatted = (showDecimals ? inrWithDecimals : inrWhole).format(Math.abs(numeric));
  return isNegative ? `-${symbol} ${formatted}` : `${symbol} ${formatted}`;
}

/**
 * Tabular-aligned INR currency text component.
 */
export function MoneyText({
  amount,
  currencySymbol = '₹',
  showDecimals = true,
  fallback,
  variant = 'body',
  color,
  style,
  testID,
}: MoneyTextProps): React.ReactElement {
  const formatted = formatINRDisplay(amount, {
    currencySymbol,
    showDecimals,
    fallback,
  });

  return (
    <Text
      testID={testID}
      style={[
        typography[variant],
        styles.tabular,
        color ? { color } : undefined,
        style,
      ]}
    >
      {formatted}
    </Text>
  );
}

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
