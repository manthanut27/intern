import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radii, shadows, spacing, typography } from '@/constants/theme';
import { AppIcon } from '../ui/AppIcon';
import { LoadingState } from '../feedback/LoadingState';
import { SearchInput } from './SearchInput';

export interface SearchableDropdownOption {
  value: string;
  label: string;
  badges?: string[];
  keywords?: string;
}

export interface SearchableDropdownProps {
  label: string;
  required?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  value: string;
  options: SearchableDropdownOption[];
  onSelect: (value: string) => void;
  loading?: boolean;
  loadingText?: string;
  emptyText?: string;
  error?: string;
  disabled?: boolean;
  testID?: string;
}

/**
 * Inline searchable dropdown selector for clinical codes and catalog items.
 */
export function SearchableDropdown({
  label,
  required = false,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  value,
  options,
  onSelect,
  loading = false,
  loadingText = 'Loading options...',
  emptyText = 'No matching options found.',
  error,
  disabled = false,
  testID,
}: SearchableDropdownProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = `${opt.value} ${opt.label} ${opt.keywords ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, search]);

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      if (prev) setSearch('');
      return !prev;
    });
  };

  const handleSelect = (optionValue: string) => {
    onSelect(optionValue);
    setSearch('');
    setOpen(false);
  };

  return (
    <View style={styles.container} testID={testID}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>

      <Pressable
        onPress={handleToggle}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled }}
        style={[
          styles.trigger,
          open && styles.triggerOpen,
          error ? styles.triggerError : null,
          disabled && styles.triggerDisabled,
        ]}
      >
        <View style={styles.triggerContent}>
          {selectedOption ? (
            <View style={styles.selectedWrap}>
              <Text style={styles.selectedText} numberOfLines={1}>
                {selectedOption.label}
              </Text>
              {selectedOption.badges && selectedOption.badges.length > 0 ? (
                <View style={styles.badgeRow}>
                  {selectedOption.badges.map((badge) => (
                    <View key={badge} style={styles.badge}>
                      <Text style={styles.badgeText}>{badge}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : value ? (
            <Text style={styles.selectedText} numberOfLines={1}>
              {value}
            </Text>
          ) : (
            <Text style={styles.placeholderText} numberOfLines={1}>
              {loading ? loadingText : placeholder}
            </Text>
          )}
        </View>
        <AppIcon
          name={open ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={open ? colors.primary : colors.textSecondary}
          animation="none"
        />
      </Pressable>

      {open ? (
        <View style={styles.dropdownPanel}>
          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder={searchPlaceholder}
            autoFocus
            style={styles.searchInput}
          />
          {loading ? (
            <View style={styles.stateWrap}>
              <LoadingState message={loadingText} />
            </View>
          ) : filteredOptions.length === 0 ? (
            <View style={styles.stateWrap}>
              <Text style={styles.emptyText}>{emptyText}</Text>
            </View>
          ) : (
            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={styles.optionsList}
              contentContainerStyle={styles.optionsContent}
            >
              {filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => handleSelect(opt.value)}
                    style={({ pressed }) => [
                      styles.optionRow,
                      isSelected && styles.optionRowSelected,
                      pressed && styles.optionRowPressed,
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <Text
                        style={[
                          styles.optionLabel,
                          isSelected && styles.optionLabelSelected,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {opt.badges && opt.badges.length > 0 ? (
                        <View style={styles.badgeRow}>
                          {opt.badges.map((badge) => (
                            <View key={badge} style={styles.badge}>
                              <Text style={styles.badgeText}>{badge}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                    {isSelected ? (
                      <AppIcon
                        name="checkmark-circle"
                        size={18}
                        color={colors.primary}
                        animation="pop"
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : null}

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    ...typography.label,
    color: colors.textPrimary,
  },
  required: {
    color: colors.error,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 46,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  triggerOpen: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  triggerError: {
    borderColor: colors.error,
  },
  triggerDisabled: {
    opacity: 0.6,
  },
  triggerContent: {
    flex: 1,
  },
  selectedWrap: {
    gap: 4,
  },
  selectedText: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  placeholderText: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
  dropdownPanel: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    padding: spacing.sm,
    gap: spacing.sm,
    ...shadows.md,
  },
  searchInput: {
    marginBottom: 0,
  },
  optionsList: {
    maxHeight: 220,
  },
  optionsContent: {
    gap: spacing.xs,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionRowSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  optionRowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  optionLeft: {
    flex: 1,
    gap: 4,
  },
  optionLabel: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  optionLabelSelected: {
    color: colors.primaryDark,
    fontWeight: '600',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  badge: {
    backgroundColor: colors.primaryLight,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  stateWrap: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
});
