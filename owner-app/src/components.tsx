import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Typography';
import { colors, space } from './theme';

type ButtonTone = 'primary' | 'quiet' | 'outline' | 'danger';

export function ActionButton({
  label,
  onPress,
  icon,
  tone = 'primary',
  disabled = false,
  loading = false
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: ButtonTone;
  disabled?: boolean;
  loading?: boolean;
}) {
  const isPrimary = tone === 'primary';
  const isDanger = tone === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        isPrimary && styles.actionPrimary,
        tone === 'outline' && styles.actionOutline,
        isDanger && styles.actionDanger,
        tone === 'quiet' && styles.actionQuiet,
        (disabled || loading) && styles.actionDisabled,
        pressed && !disabled && !loading && styles.actionPressed
      ]}
    >
      {loading ? <ActivityIndicator color={isPrimary || isDanger ? colors.white : colors.ink} /> : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={isPrimary || isDanger ? colors.white : colors.ink} /> : null}
          <Text style={[styles.actionLabel, (isPrimary || isDanger) && styles.actionLabelOnColor]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  label,
  icon,
  onPress
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
    >
      <Ionicons name={icon} size={20} color={colors.ink} />
    </Pressable>
  );
}

export function SectionTitle({ title, trailing }: { title: string; trailing?: ReactNode }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {trailing}
    </View>
  );
}

export function StatusLabel({ state, label }: { state: 'available' | 'occupied' | 'blocked' | 'cancelled'; label?: string }) {
  const colorSet = state === 'available'
    ? { backgroundColor: colors.sage, color: colors.forest }
    : state === 'occupied'
      ? { backgroundColor: colors.blueSoft, color: colors.blue }
      : state === 'blocked'
        ? { backgroundColor: colors.amberSoft, color: colors.amber }
        : { backgroundColor: colors.redSoft, color: colors.red };
  const defaultLabel = state === 'available' ? 'Available' : state === 'occupied' ? 'Occupied' : state === 'blocked' ? 'Blocked' : 'Cancelled';
  return (
    <View style={[styles.status, { backgroundColor: colorSet.backgroundColor }]}>
      <View style={[styles.statusDot, { backgroundColor: colorSet.color }]} />
      <Text style={[styles.statusText, { color: colorSet.color }]}>{label ?? defaultLabel}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, detail }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string }) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={22} color={colors.ink} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDetail}>{detail}</Text>
    </View>
  );
}

export function InlineNotice({ message, tone = 'error' }: { message: string; tone?: 'error' | 'success' | 'info' }) {
  if (!message) return null;
  const palette = tone === 'success'
    ? { backgroundColor: colors.sage, color: colors.ink }
    : tone === 'info'
      ? { backgroundColor: colors.blueSoft, color: colors.blue }
      : { backgroundColor: colors.redSoft, color: colors.red };
  return (
    <View accessibilityRole={tone === 'error' ? 'alert' : 'text'} style={[styles.notice, { backgroundColor: palette.backgroundColor }]}>
      <Text style={[styles.noticeText, { color: palette.color }]}>{message}</Text>
    </View>
  );
}

export function SheetFrame({ title, subtitle, onClose, children }: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.sheet}>
      <View style={styles.sheetHandle} />
      <View style={styles.sheetHeader}>
        <View style={styles.sheetHeading}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Text style={styles.sheetSubtitle}>{subtitle}</Text>
        </View>
        <IconButton label="Close" icon="close" onPress={onClose} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 48, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, borderRadius: 99 },
  actionPrimary: { backgroundColor: colors.ink },
  actionOutline: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  actionDanger: { backgroundColor: colors.red },
  actionQuiet: { backgroundColor: 'transparent' },
  actionDisabled: { opacity: 0.48 },
  actionPressed: { opacity: 0.76 },
  actionLabel: { flexShrink: 1, textAlign: 'center', color: colors.ink, fontSize: 15, fontWeight: '700' },
  actionLabelOnColor: { color: colors.white },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSoft },
  iconPressed: { opacity: 0.7 },
  sectionTitleRow: { minHeight: 32, marginTop: space.lg, marginBottom: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.ink, fontSize: 22, fontWeight: '600', letterSpacing: -0.8 },
  status: { minHeight: 28, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, borderRadius: 99 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },
  emptyState: { padding: space.lg, backgroundColor: colors.surface, borderRadius: 20, alignItems: 'center', gap: space.xs },
  emptyIcon: { width: 48, height: 48, marginBottom: space.xs, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.sage },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  emptyDetail: { maxWidth: 280, color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  notice: { marginVertical: space.sm, padding: space.md, borderRadius: 12 },
  noticeText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  sheet: { maxHeight: '92%', paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.canvas },
  sheetHandle: { width: 40, height: 4, alignSelf: 'center', marginBottom: space.md, borderRadius: 2, backgroundColor: colors.line },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md, marginBottom: space.md },
  sheetHeading: { flex: 1, gap: 4, paddingTop: 3 },
  sheetTitle: { color: colors.ink, fontSize: 24, letterSpacing: -0.8, fontWeight: '600' },
  sheetSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 19 },
});

