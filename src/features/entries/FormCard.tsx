import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, View, type AccessibilityState } from 'react-native';

import { Icon, Text, type IconName } from '@/components/ui';
import { colors, radii, sizes, spacing, themed } from '@/theme';

// One white card holding a few settings of the coffee, a hairline between
// each, so the form reads as a handful of rows rather than a stack of boxes.
export function FormCard({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.card}>
      {rows.map((row, index) => (
        <Fragment key={row.key ?? index}>
          {index > 0 ? <FormRule /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

// The hairline between rows, for a field that brings more than one row.
export function FormRule() {
  return <View style={styles.rule} />;
}

type FormRowProps = {
  icon: IconName;
  label: string;
  // What it is set to, on the right. Muted while nothing is set.
  value?: string;
  muted?: boolean;
  // After the value: a switch, a clear button, a plus.
  trailing?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
};

export function FormRow({
  icon,
  label,
  value,
  muted = false,
  trailing,
  onPress,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
}: FormRowProps) {
  const body = (
    <>
      <Icon name={icon} size={20} color="textSecondary" />
      <Text variant="bodyStrong" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      {value ? (
        <Text variant="body" color={muted ? 'textMuted' : 'text'} numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : (
        <View style={styles.value} />
      )}
      {trailing}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}, ${value}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = themed(() => ({
  card: {
    borderRadius: radii.frame,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  rule: {
    height: sizes.hairline,
    backgroundColor: colors.border,
  },
  row: {
    minHeight: sizes.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    flexShrink: 0,
  },
  value: {
    flex: 1,
    textAlign: 'right',
  },
}));
