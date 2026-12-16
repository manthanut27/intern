import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import {
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  MoneyText,
  ScreenContainer,
  SearchInput,
  StatusBadge,
  type BadgeTone,
} from '@/components';
import { colors, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { searchMembers } from '@/services/member.service';
import { useAuthStore } from '@/store/auth.store';
import type { Member, PolicyStatus } from '@/types/api';

function getPolicyTone(status: PolicyStatus): BadgeTone {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'LAPSED':
    case 'SUSPENDED':
      return 'warning';
    case 'EXPIRED':
      return 'error';
  }
}

export default function HospitalMemberSearchScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [isOnline, setIsOnline] = useState(true);
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const runSearch = useCallback(async (searchText: string, isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const results = await searchMembers(searchText);
      setMembers(Array.isArray(results) ? results : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch(query, false);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, runSearch]);

  const header = (
    <AppHeader
      title="Member Lookup"
      subtitle={user?.hospitalName || undefined}
      isOffline={!isOnline}
      onNotificationPress={() => router.push('/notifications' as never)}
    />
  );

  return (
    <ScreenContainer
      header={header}
      refreshing={refreshing}
      onRefresh={() => void runSearch(query, true)}
    >
      <SearchInput
        value={query}
        onChangeText={setQuery}
        onSubmit={() => void runSearch(query, false)}
        onClear={() => void runSearch('', false)}
        placeholder="Search by policy no, member ID, name, or mobile"
        style={styles.searchBox}
      />

      {loading && !refreshing ? (
        <LoadingState message="Searching members..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void runSearch(query, false)} />
      ) : members.length === 0 ? (
        <EmptyState
          title="No matching members"
          description={
            query.trim()
              ? `No results for "${query.trim()}".`
              : 'No members found.'
          }
          icon="people-outline"
        />
      ) : (
        <View style={styles.list}>
          {members.map((member) => (
            <AppCard
              key={member.id}
              onPress={() => router.push(`/(hospital)/members/${member.id}`)}
            >
              <View style={styles.cardTop}>
                <View style={styles.titleBlock}>
                  <Text style={styles.name}>{member.name}</Text>
                  <Text style={styles.memberNo}>
                    {member.memberNo} • Policy {member.policyNumber}
                  </Text>
                </View>
                <StatusBadge
                  status={member.policyStatus}
                  label={member.policyStatus}
                  tone={getPolicyTone(member.policyStatus)}
                  size="sm"
                />
              </View>

              <View style={styles.cardBottom}>
                <View>
                  <Text style={styles.metaLabel}>Mobile</Text>
                  <Text style={styles.metaValue}>{member.mobile ?? '—'}</Text>
                </View>
                <View style={styles.balanceBlock}>
                  <Text style={styles.metaLabel}>Available Cover</Text>
                  <MoneyText
                    amount={member.cover?.availableBalance ?? '0.00'}
                    variant="label"
                    color={colors.primary}
                  />
                </View>
              </View>
            </AppCard>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    marginBottom: spacing.md,
  },
  list: {
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  memberNo: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metaValue: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  balanceBlock: {
    alignItems: 'flex-end',
  },
});
