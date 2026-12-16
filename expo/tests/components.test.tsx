import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { MoneyText } from '@/components/ui/MoneyText';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { StatusBadge } from '@/components/ui/StatusBadge';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

describe('MoneyText', () => {
  it('renders INR formatted amounts with decimals and whole-number option', async () => {
    const { rerender } = await render(<MoneyText amount="125000.00" />);
    expect(screen.getByText('₹ 1,25,000.00')).toBeTruthy();

    await rerender(<MoneyText amount={500000} showDecimals={false} />);
    expect(screen.getByText('₹ 5,00,000')).toBeTruthy();

    await rerender(<MoneyText amount={null} fallback="N/A" />);
    expect(screen.getByText('N/A')).toBeTruthy();
  });
});

describe('StatusBadge', () => {
  it('renders mapped labels for known statuses and formats unknown statuses', async () => {
    const { rerender } = await render(<StatusBadge status="APPROVED" />);
    expect(screen.getByText('Approved')).toBeTruthy();

    await rerender(<StatusBadge status="QUERY_RAISED" />);
    expect(screen.getByText('Query Raised')).toBeTruthy();

    await rerender(<StatusBadge status="SLA_BREACHED" />);
    expect(screen.getByText('SLA Breached')).toBeTruthy();

    await rerender(<StatusBadge status="CUSTOM_STATUS" />);
    expect(screen.getByText('Custom Status')).toBeTruthy();

    await rerender(<StatusBadge status="APPROVED" label="Verified" />);
    expect(screen.getByText('Verified')).toBeTruthy();
  });
});

describe('PrimaryButton', () => {
  it('invokes onPress when enabled and blocks presses when disabled or loading', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(
      <PrimaryButton title="Submit Pre-Auth" onPress={onPress} />,
    );

    await fireEvent.press(screen.getByText('Submit Pre-Auth'));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<PrimaryButton title="Submit Pre-Auth" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);

    await rerender(<PrimaryButton title="Submit Pre-Auth" onPress={onPress} loading />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ErrorState', () => {
  it('renders error message and optional retry button', async () => {
    const onRetry = jest.fn();
    const { rerender } = await render(
      <ErrorState title="Load Failed" message="Network timeout occurred." onRetry={onRetry} />,
    );

    expect(screen.getByText('Load Failed')).toBeTruthy();
    expect(screen.getByText('Network timeout occurred.')).toBeTruthy();

    await fireEvent.press(screen.getByText('Try Again'));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await rerender(<ErrorState message="Fatal error." />);
    expect(screen.queryByText('Try Again')).toBeNull();
  });
});

describe('EmptyState', () => {
  it('renders title, description, and optional action button', async () => {
    const onAction = jest.fn();
    const { rerender } = await render(
      <EmptyState
        title="No Pre-Auths"
        description="Create a new pre-authorization request."
        actionLabel="Create Request"
        onActionPress={onAction}
      />,
    );

    expect(screen.getByText('No Pre-Auths')).toBeTruthy();
    expect(screen.getByText('Create a new pre-authorization request.')).toBeTruthy();

    await fireEvent.press(screen.getByText('Create Request'));
    expect(onAction).toHaveBeenCalledTimes(1);

    await rerender(<EmptyState title="Nothing here" />);
    expect(screen.queryByText('Create Request')).toBeNull();
  });
});
