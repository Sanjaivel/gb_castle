import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState, SectionTitle } from '../components';
import { ScreenHeading } from '../ScreenHeading';
import { Text } from '../Typography';
import { colors, space } from '../theme';
import type { ManagementData, Room, RoomState } from '../types';
import { displayDate, overviewForDate, propertyDate } from '../lib/data';
import { BookingDetails } from './BookingsScreen';

const roomStatus: Record<RoomState, { label: string; color: string; backgroundColor: string }> = {
  available: { label: 'Open', color: colors.forest, backgroundColor: colors.sage },
  occupied: { label: 'Booked', color: colors.red, backgroundColor: colors.redSoft },
  blocked: { label: 'Blocked', color: colors.amber, backgroundColor: colors.amberSoft }
};

function RoomRow({ room }: { room: Room }) {
  const { label, color, backgroundColor } = roomStatus[room.state];
  return (
    <View style={[styles.roomRow, { backgroundColor }]} accessible accessibilityLabel={`${room.villaName}, ${room.floorName}, ${room.name}, ${label}`}>
      <Text style={styles.roomCode}>{room.name.replace(/^Room /, 'R')}</Text>
      <View style={styles.status}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[styles.stateLabel, { color }]}>{label}</Text>
      </View>
    </View>
  );
}

function VillaMap({ data }: { data: ManagementData }) {
  return (
    <View style={styles.villas}>
      {data.villas.map((villa) => (
        <View key={villa.id} style={styles.villa}>
          <View style={styles.villaHeader}>
            <Ionicons name={villa.has_ac ? 'snow-outline' : 'sunny-outline'} size={17} color={colors.accent} />
            <Text style={styles.villaTitle} accessibilityRole="header" accessibilityLabel={villa.name}>
              {villa.has_ac ? 'AC villa' : 'Non-AC villa'}
            </Text>
          </View>
          {data.floors.filter((floor) => floor.villa_id === villa.id).map((floor, index) => (
            <View key={floor.id} style={[styles.floor, index > 0 && styles.floorDivider]}>
              <Text style={styles.floorName}>{floor.name}</Text>
              {data.rooms.filter((room) => room.floor_id === floor.id).map((room) => (
                <RoomRow key={room.id} room={room} />
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function OverviewScreen({ data, onViewBookings }: { data: ManagementData; onViewBookings: () => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const today = propertyDate();
  const { stays, blocks } = overviewForDate(data, today);
  const selected = stays.find((booking) => booking.id === selectedId) ?? null;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenHeading title="Today" detail={displayDate(today, { weekday: 'long', month: 'long', day: 'numeric' })} />

      <VillaMap data={data} />

      {(stays.length > 0 || !blocks.length) && (
        <SectionTitle title="Today’s stays" trailing={<Text style={styles.countLabel}>{stays.length}</Text>} />
      )}
      {stays.length ? (
        <View style={styles.stays}>
          {stays.map((booking, index) => (
            <Pressable
              key={booking.id}
              accessibilityRole="button"
              accessibilityLabel={`View booking for ${booking.guest_name}, ${booking.check_in === today ? 'arriving today' : 'staying over'}, checking out ${displayDate(booking.check_out)}`}
              onPress={() => setSelectedId(booking.id)}
              style={({ pressed }) => [styles.stayRow, index > 0 && styles.stayDivider, pressed && styles.pressed]}
            >
              <View style={styles.stayIcon}>
                <Ionicons name={booking.check_in === today ? 'log-in-outline' : 'bed-outline'} size={17} color={colors.ink} />
              </View>
              <View style={styles.stayInfo}>
                <Text style={styles.stayName}>{booking.guest_name}</Text>
                <Text style={styles.stayDates}>{booking.check_in === today ? 'Arriving today' : 'Staying over'} · Out {displayDate(booking.check_out)}</Text>
                <Text style={styles.stayDetail}>{booking.guests} {booking.guests === 1 ? 'guest' : 'guests'} · {booking.floors.join(', ') || 'Room details unavailable'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : !blocks.length ? (
        <EmptyState icon="calendar-clear-outline" title="No confirmed stays tonight" detail="Guests arriving today and guests staying over appear here." />
      ) : null}
      {blocks.length > 0 && (
        <>
          <SectionTitle title="Blocked today" />
          <View style={styles.stays}>
            {blocks.map(({ key, block, rooms }, index) => (
              <View key={key} style={[styles.stayRow, index > 0 && styles.stayDivider]}>
                <View style={[styles.stayIcon, styles.blockIcon]}>
                  <Ionicons name="lock-closed-outline" size={17} color={colors.amber} />
                </View>
                <View style={styles.stayInfo}>
                  <Text style={styles.stayName}>{block.villaName} · {block.floorName}</Text>
                  <Text style={styles.stayDetail}>{rooms.join(', ')} · Until {displayDate(block.check_out)}</Text>
                  <Text style={styles.blockReason}>{block.block_reason}</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
      <Pressable accessibilityRole="button" onPress={onViewBookings} style={({ pressed }) => [styles.viewBookings, pressed && styles.pressed]}>
        <Text style={styles.viewBookingsText}>View bookings</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.forest} />
      </Pressable>
      <BookingDetails booking={selected} onClose={() => setSelectedId(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space.sm, paddingBottom: space.xl },
  villas: { flexDirection: 'row', gap: space.sm },
  villa: { flex: 1, minWidth: 0, overflow: 'hidden', borderRadius: 18, backgroundColor: colors.surface },
  villaHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, paddingVertical: 14, backgroundColor: colors.dark },
  villaTitle: { flexShrink: 1, color: colors.white, fontSize: 15, fontWeight: '700', letterSpacing: -0.35 },
  floor: { marginHorizontal: space.xs, paddingVertical: space.sm, gap: 5 },
  floorDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  floorName: { paddingHorizontal: 4, marginBottom: 3, color: colors.ink, fontSize: 14, fontWeight: '600' },
  roomRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xxs, minHeight: 34, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 },
  roomCode: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  stateLabel: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  stays: { paddingHorizontal: space.md, borderRadius: 20, backgroundColor: colors.surface },
  stayRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  stayDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  stayIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.canvas },
  stayInfo: { flex: 1, gap: 4 },
  stayName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  stayDetail: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  stayDates: { color: colors.forest, fontSize: 13, fontWeight: '600' },
  blockIcon: { backgroundColor: colors.amberSoft },
  blockReason: { color: colors.amber, fontSize: 13, fontWeight: '600' },
  countLabel: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  pressed: { opacity: 0.65 },
  viewBookings: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  viewBookingsText: { color: colors.forest, fontSize: 14, fontWeight: '700' }
});

