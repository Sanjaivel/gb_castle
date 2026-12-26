import { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, EmptyState, IconButton, StatusLabel } from '../components';
import { ScreenHeading } from '../ScreenHeading';
import { TabTrack } from '../TabTrack';
import { Text, TextInput } from '../Typography';
import { colors, space } from '../theme';
import type { Booking, ManagementData } from '../types';
import { displayDate, propertyDate } from '../lib/data';

const filters = ['upcoming', 'past', 'all'] as const;
type BookingFilter = typeof filters[number];

export function BookingsScreen({ data }: { data: ManagementData }) {
  const [filter, setFilter] = useState<BookingFilter>('upcoming');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Booking | null>(null);
  const today = propertyDate();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 380;

  const rows = useMemo(() => data.bookings
    .filter((booking) => {
      const future = booking.status === 'confirmed' && booking.check_out > today;
      if (filter === 'upcoming' && !future) return false;
      if (filter === 'past' && future) return false;
      const query = search.trim().toLowerCase();
      return !query || booking.guest_name.toLowerCase().includes(query) || booking.floors.some((floor) => floor.toLowerCase().includes(query));
    })
    .sort((a, b) => filter === 'past'
      ? b.check_in.localeCompare(a.check_in)
      : a.check_in.localeCompare(b.check_in)), [data.bookings, filter, search, today]);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ScreenHeading title="Bookings" detail={`${data.bookings.length} records · tap a stay for guest details`} />
      <View style={styles.filters}>
        <TabTrack index={filters.indexOf(filter)} count={filters.length}>
          {filters.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === option }}
              onPress={() => setFilter(option)}
              style={({ pressed }) => [styles.filterTab, pressed && { opacity: 0.78 }]}
            >
              <Text style={[styles.filterText, filter === option && styles.filterTextSelected]}>
                {option[0].toUpperCase() + option.slice(1)}
              </Text>
            </Pressable>
          ))}
        </TabTrack>
      </View>
      <View style={styles.searchShell}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <SearchInput value={search} onChange={setSearch} />
      </View>

      {rows.length ? (
        <View style={styles.list}>
          {rows.map((booking) => {
            const future = booking.status === 'confirmed' && booking.check_out > today;
            const status = (
              <StatusLabel
                state={booking.status === 'cancelled' ? 'cancelled' : future ? 'occupied' : 'available'}
                label={booking.status === 'cancelled' ? 'Cancelled' : future ? 'Confirmed' : 'Completed'}
              />
            );
            return (
              <Pressable
                key={booking.id}
                accessibilityRole="button"
                accessibilityLabel={`Booking for ${booking.guest_name}, ${displayDate(booking.check_in)} to ${displayDate(booking.check_out)}`}
                onPress={() => setSelected(booking)}
                style={({ pressed }) => [styles.bookingRow, pressed && styles.bookingPressed]}
              >
                <View style={styles.dateBlock}>
                  <Text style={styles.dateDay}>{new Date(booking.check_in + 'T12:00:00').getDate()}</Text>
                  <Text style={styles.dateMonth}>{new Date(booking.check_in + 'T12:00:00').toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</Text>
                </View>
                <View style={styles.bookingDetails}>
                  <Text style={styles.guestName} numberOfLines={1}>{booking.guest_name}</Text>
                  <Text style={styles.bookingMeta} numberOfLines={2}>{displayDate(booking.check_in)} – {displayDate(booking.check_out)} · {booking.guests} {booking.guests === 1 ? 'guest' : 'guests'}</Text>
                  <Text style={styles.floorList} numberOfLines={2}>{booking.floors.join(', ') || 'Room details unavailable'}</Text>
                  {compact && status}
                </View>
                <View style={styles.bookingState}>
                  {!compact && status}
                  <Ionicons name="chevron-forward" size={17} color={colors.muted} />
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState icon="calendar-outline" title="No bookings here" detail={search ? 'Try another guest name or room.' : 'Confirmed reservations will appear here.'} />
      )}
      <BookingDetails booking={selected} onClose={() => setSelected(null)} />
    </ScrollView>
  );
}

function SearchInput({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return <TextInput value={value} onChangeText={onChange} placeholder="Search guest or floor" placeholderTextColor={colors.muted} style={styles.searchInput} accessibilityLabel="Search bookings" returnKeyType="search" />;
}

export function BookingDetails({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  if (!booking) return null;
  const nights = Math.max(0, (Date.parse(booking.check_out) - Date.parse(booking.check_in)) / 86400000);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.modalScrim}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close booking details" onPress={onClose} />
        <View style={[styles.modalSheet, { paddingBottom: Math.max(space.xl, insets.bottom + space.md) }]}>
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>{booking.guest_name}</Text>
              <Text style={styles.modalSubtitle}>{booking.guests} {booking.guests === 1 ? 'guest' : 'guests'} · {nights} {nights === 1 ? 'night' : 'nights'}</Text>
            </View>
            <IconButton label="Close booking details" icon="close" onPress={onClose} />
          </View>
          <ScrollView style={{ flexShrink: 1 }}>
          <View style={styles.detailRows}>
            {booking.child_ages != null && (
              <>
                <Detail label="Adults" value={String(booking.guests - booking.child_ages.length)} />
                <Detail label="Children" value={String(booking.child_ages.length)} />
                {booking.child_ages.length > 0 && (
                  <Detail label="Child ages" value={booking.child_ages.map(age => age === 0 ? 'Under 1' : String(age)).join(', ')} />
                )}
              </>
            )}
            <Detail label="Stay" value={`${displayDate(booking.check_in, { month: 'long', day: 'numeric', year: 'numeric' })} – ${displayDate(booking.check_out, { month: 'long', day: 'numeric', year: 'numeric' })}`} />
            <Detail label="Rooms" value={booking.floors.join('\n') || 'Room details unavailable'} />
            {booking.extras?.length ? <Detail label="Requests" value={booking.extras.join(', ')} /> : null}
            <Detail label="Booking total" value={booking.total_amount == null ? 'Not set when booked' : booking.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
            <Detail label="Email" value={booking.guest_email} />
            <Detail label="Phone" value={booking.guest_phone} />
          </View>
          <View style={styles.contactActions}>
            <ActionButton label="Email guest" icon="mail-outline" tone="outline" onPress={() => Linking.openURL(`mailto:${booking.guest_email}`)} />
            <ActionButton label="Call guest" icon="call-outline" tone="outline" onPress={() => Linking.openURL(`tel:${booking.guest_phone}`)} />
          </View>
          <Text style={styles.privateNote}>Guest details are shown only to authorized staff.</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} selectable>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space.sm, paddingBottom: space.xl },
  filters: { padding: 4, borderRadius: 99, backgroundColor: colors.surface },
  filterTab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 99 },
  filterText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  filterTextSelected: { color: colors.ink, fontWeight: '700' },
  searchShell: { minHeight: 50, marginTop: space.md, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderColor: colors.line, borderRadius: 99, backgroundColor: colors.surface },
  searchInput: { flex: 1, minHeight: 48, color: colors.ink, fontSize: 15 },
  list: { marginTop: space.md, backgroundColor: colors.surface, borderRadius: 20, overflow: 'hidden' },
  bookingRow: { minHeight: 94, padding: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  bookingPressed: { opacity: 0.7 },
  dateBlock: { width: 48, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.sage },
  dateDay: { color: colors.ink, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dateMonth: { marginTop: -2, color: colors.forest, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  bookingDetails: { flex: 1, gap: 3 },
  guestName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  bookingMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  floorList: { color: colors.forest, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  bookingState: { alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  modalScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  modalSheet: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.canvas },
  modalHandle: { width: 40, height: 4, alignSelf: 'center', marginBottom: space.md, borderRadius: 2, backgroundColor: colors.line },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  modalTitle: { color: colors.ink, fontSize: 24, lineHeight: 32, fontWeight: '600', letterSpacing: -0.8 },
  modalSubtitle: { marginTop: 4, color: colors.muted, fontSize: 14 },
  detailRows: { marginTop: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
  detailRow: { minHeight: 51, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  detailLabel: { width: 86, paddingTop: 2, color: colors.muted, fontSize: 13, fontWeight: '600' },
  detailValue: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20, textAlign: 'right' },
  contactActions: { marginTop: space.md, flexDirection: 'row', gap: space.sm },
  privateNote: { marginTop: space.md, color: colors.muted, fontSize: 12, textAlign: 'center' }
});

