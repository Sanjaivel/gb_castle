import { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ActionButton, EmptyState, IconButton, InlineNotice, SectionTitle, StatusLabel } from '../components';
import { ScreenHeading } from '../ScreenHeading';
import { supabase } from '../lib/supabase';
import { displayDate, formatRate, propertyDate, toDateString } from '../lib/data';
import { Text, TextInput } from '../Typography';
import { colors, space } from '../theme';
import type { Floor, ManagementData, Room } from '../types';

type ManagementProps = { data: ManagementData; onRefresh: () => Promise<void> };

export function RoomsScreen({ data, onRefresh }: ManagementProps) {
  const [priceFloor, setPriceFloor] = useState<Floor | null>(null);
  const [actionRoom, setActionRoom] = useState<Room | null>(null);
  const [blockRoomIds, setBlockRoomIds] = useState<number[] | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'error' | 'success'>('success');

  async function savePrice(floor: Floor, value: number) {
    const { error } = await supabase.rpc('owner_set_floor_price', {
      p_floor_id: floor.id,
      p_nightly_price: value
    });
    if (error) throw error;
    setPriceFloor(null);
    setNoticeTone('success');
    setNotice(`${floor.villaName} · ${floor.name} saved at ${formatRate(value)} per night.`);
    await onRefresh();
  }

  async function createBlock(roomIds: number[], checkIn: Date, checkOut: Date, reason: string) {
    const { error } = await supabase.rpc('owner_block_rooms', {
      p_room_ids: roomIds,
      p_check_in: toDateString(checkIn),
      p_check_out: toDateString(checkOut),
      p_reason: reason.trim()
    });
    if (error) throw error;
    setBlockRoomIds(null);
    setNoticeTone('success');
    setNotice(roomIds.length > 1 ? 'Floor availability block saved.' : 'Room availability block saved.');
    await onRefresh();
  }

  function removeBlock(blockId: string, description: string) {
    Alert.alert(
      'Remove this block?',
      `${description} will become available for new bookings during these dates.`,
      [
        { text: 'Keep block', style: 'cancel' },
        {
          text: 'Remove block',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const { error } = await supabase.rpc('owner_clear_blocks', { p_block_ids: [blockId] });
              if (error) {
                setNoticeTone('error');
                setNotice('Could not remove this block. Refresh and try again.');
                return;
              }
              setNoticeTone('success');
              setNotice('Room block removed.');
              await onRefresh();
            })();
          }
        }
      ]
    );
  }

  const grouped = data.villas.map((villa) => ({
    villa,
    floors: data.floors.filter((floor) => floor.villa_id === villa.id).map((floor) => ({
      floor,
      rooms: data.rooms.filter((room) => room.floor_id === floor.id)
    }))
  }));

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenHeading title="Rooms & prices" detail="Set the nightly price for both rooms on a floor. Block a room or a whole floor for offline stays or maintenance." />
      <InlineNotice message={notice} tone={noticeTone} />

      {grouped.map(({ villa, floors }) => (
        <View key={villa.id} style={styles.villaGroup}>
          <View style={styles.villaHeader}>
            <Ionicons name={villa.has_ac ? 'snow-outline' : 'sunny-outline'} size={22} color={colors.ink} />
            <View style={styles.villaHeaderText}>
              <Text style={styles.villaName}>{villa.name}</Text>
              <Text style={styles.villaDescription}>{villa.has_ac ? 'Air conditioned' : 'Non AC'} · {floors.reduce((sum, group) => sum + group.rooms.length, 0)} rooms</Text>
            </View>
          </View>
          {floors.map(({ floor, rooms }) => (
            <View key={floor.id} style={styles.floorGroup}>
              <View style={styles.floorHeader}>
                <Text style={styles.floorName}>{floor.name}</Text>
                <Text style={styles.rateAmount}>
                  {formatRate(floor.nightly_price)}
                  {floor.nightly_price != null && <Text style={styles.rateDetail}> / night</Text>}
                </Text>
              </View>
              <View style={styles.floorActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit price for ${villa.name}, ${floor.name}. ${formatRate(floor.nightly_price)}`}
                  onPress={() => { setNotice(''); setPriceFloor(floor); }}
                  style={({ pressed }) => [styles.floorControl, styles.editControl, pressed && styles.roomPressed]}
                >
                  <Ionicons name="pencil-outline" size={16} color={colors.ink} />
                  <Text style={styles.controlText}>Edit price</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Block ${villa.name}, ${floor.name}`}
                  onPress={() => {
                    setNotice('');
                    setBlockRoomIds(rooms.map(room => room.id));
                  }}
                  style={({ pressed }) => [styles.floorControl, styles.blockControl, pressed && styles.roomPressed]}
                >
                  <Ionicons name="lock-closed-outline" size={16} color={colors.ink} />
                  <Text style={styles.controlText}>Block floor</Text>
                </Pressable>
              </View>
              {rooms.map((room) => (
                <Pressable
                  key={room.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Manage ${villa.name}, ${floor.name}, ${room.name}. ${room.state} today.`}
                  onPress={() => setActionRoom(room)}
                  style={({ pressed }) => [styles.roomRow, pressed && styles.roomPressed]}
                >
                  <View style={styles.roomIcon}>
                    <Ionicons name="bed-outline" size={19} color={colors.ink} />
                  </View>
                  <View style={styles.roomMain}>
                    <Text style={styles.roomName}>{room.name}</Text>
                  </View>
                  <StatusLabel state={room.state} />
                  <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ))}

      <SectionTitle title="Scheduled blocks" trailing={<Text style={styles.count}>{data.blocks.length}</Text>} />
      {data.blocks.length ? (
        <View style={styles.blockList}>
          {data.blocks.map((block) => (
            <View key={block.id} style={styles.blockRow}>
              <View style={styles.blockSymbol}><Ionicons name="lock-closed-outline" size={17} color={colors.amber} /></View>
              <View style={styles.blockDetails}>
                <Text style={styles.blockTitle}>{block.villaName} · {block.floorName} · {block.roomName}</Text>
                <Text style={styles.blockMeta}>{displayDate(block.check_in, { month: 'short', day: 'numeric', year: 'numeric' })} – {displayDate(block.check_out, { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                <Text style={styles.blockReason}>{block.block_reason}</Text>
              </View>
              <IconButton label={`Remove block for ${block.roomName}`} icon="lock-open-outline" onPress={() => removeBlock(block.id, `${block.villaName} · ${block.floorName} · ${block.roomName}`)} />
            </View>
          ))}
        </View>
      ) : (
        <EmptyState icon="lock-open-outline" title="No scheduled blocks" detail="Maintenance and offline reservations will appear here." />
      )}
      <View style={{ height: 24 }} />

      {priceFloor && (
        <PriceEditor floor={priceFloor} onClose={() => setPriceFloor(null)} onSave={savePrice} />
      )}
      <RoomActions
        room={actionRoom}
        onClose={() => setActionRoom(null)}
        onBlock={() => {
          if (actionRoom) setBlockRoomIds([actionRoom.id]);
          setActionRoom(null);
        }}
      />
      {blockRoomIds && (
        <BlockEditor
          initialRoomIds={blockRoomIds}
          data={data}
          onClose={() => setBlockRoomIds(null)}
          onSave={createBlock}
        />
      )}
    </ScrollView>
  );
}

function RoomActions({ room, onClose, onBlock }: {
  room: Room | null;
  onClose: () => void;
  onBlock: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (!room) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close room actions" onPress={onClose} />
        <View style={[styles.actionSheet, { paddingBottom: Math.max(space.xl, insets.bottom + space.md) }]}>
          <View style={styles.handle} />
          <View style={styles.actionSheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionSheetTitle}>{room.name}</Text>
              <Text style={styles.actionSheetDetail}>{room.villaName} · {room.floorName}</Text>
            </View>
            <IconButton label="Close room actions" icon="close" onPress={onClose} />
          </View>
          <ActionButton label="Block dates" icon="lock-closed-outline" tone="outline" onPress={onBlock} />
          <ActionButton label="Done" tone="quiet" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function PriceEditor({ floor, onClose, onSave }: {
  floor: Floor;
  onClose: () => void;
  onSave: (floor: Floor, value: number) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState(() => String(floor.nightly_price ?? ''));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    const amount = Number(value.trim());
    if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim()) || amount > 99999999.99) {
      setError('Enter a price from ₹0 to ₹9,99,99,999.99 with up to two decimal places.');
      return;
    }
    setBusy(true);
    try {
      await onSave(floor, amount);
    } catch {
      setError('The price was not saved. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const dismiss = () => { if (!busy) onClose(); };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={dismiss} statusBarTranslucent>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close price editor" onPress={dismiss} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.actionSheet, { paddingBottom: Math.max(space.xl, insets.bottom + space.md) }]}>
            <View style={styles.handle} />
            <View style={styles.actionSheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionSheetTitle}>Floor price</Text>
                <Text style={styles.actionSheetDetail}>{floor.villaName} · {floor.name}</Text>
              </View>
              <IconButton label="Close price editor" icon="close" onPress={dismiss} />
            </View>
            <Text style={styles.fieldLabel}>Nightly price for both rooms (₹)</Text>
            <TextInput
              accessibilityLabel="Nightly floor price in rupees"
              selectTextOnFocus
              keyboardType="decimal-pad"
              editable={!busy}
              returnKeyType="done"
              value={value}
              onChangeText={(text) => {
                setValue(text);
                setError('');
              }}
              placeholder="0.00"
              placeholderTextColor={colors.muted}
              style={styles.fieldInput}
            />
            <Text style={styles.helper}>Guests pay this amount once per night for the entire floor. Existing bookings keep their original total.</Text>
            {error ? <InlineNotice message={error} /> : null}
            <ActionButton label="Save floor price" icon="checkmark" onPress={submit} loading={busy} />
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function BlockEditor({ initialRoomIds, data, onClose, onSave }: {
  initialRoomIds: number[];
  data: ManagementData;
  onClose: () => void;
  onSave: (roomIds: number[], checkIn: Date, checkOut: Date, reason: string) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<number[]>(initialRoomIds);
  const [checkIn, setCheckIn] = useState(() => new Date(propertyDate() + 'T12:00:00'));
  const [checkOut, setCheckOut] = useState(() => new Date(propertyDate(Date.now() + 86400000) + 'T12:00:00'));
  const [reason, setReason] = useState('');
  const [dateMode, setDateMode] = useState<'checkIn' | 'checkOut' | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedFloors = useMemo(() => new Set(
    data.rooms.filter((room) => selected.includes(room.id)).map((room) => room.floor_id)
  ), [data.rooms, selected]);

  function toggleFloor(floor: Floor) {
    const roomIds = data.rooms.filter((room) => room.floor_id === floor.id).map((room) => room.id);
    const allSelected = roomIds.length > 0 && roomIds.every((id) => selected.includes(id));
    setSelected((current) => allSelected
      ? current.filter((id) => !roomIds.includes(id))
      : [...new Set([...current, ...roomIds])]);
  }

  function toggleRoom(roomId: number) {
    setSelected((current) => current.includes(roomId)
      ? current.filter((id) => id !== roomId)
      : [...current, roomId]);
  }

  function dateChanged(mode: 'checkIn' | 'checkOut', event: DateTimePickerEvent, date?: Date) {
    setDateMode(null);
    if (event.type !== 'set' || !date) return;
    if (mode === 'checkIn') {
      setCheckIn(date);
      if (toDateString(date) >= toDateString(checkOut)) setCheckOut(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
    } else {
      setCheckOut(date);
    }
  }

  async function submit() {
    setError('');
    if (selected.length === 0) {
      setError('Select at least one room or floor.');
      return;
    }
    if (toDateString(checkIn) < propertyDate()) {
      setError('Choose a check-in date from today onwards.');
      return;
    }
    if (toDateString(checkOut) <= toDateString(checkIn)) {
      setError('Check-out must be after check-in.');
      return;
    }
    if (!reason.trim()) {
      setError('Add a reason, such as maintenance or offline reservation.');
      return;
    }
    setBusy(true);
    try {
      await onSave(selected, checkIn, checkOut, reason);
    } catch {
      setError('The block could not be saved. A selected room may be booked for those dates.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close room block editor" onPress={onClose} />
        <KeyboardAvoidingView style={styles.blockKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.blockSheet, { paddingBottom: Math.max(space.md, insets.bottom + space.sm) }]}>
            <View style={styles.handle} />
            <View style={styles.actionSheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionSheetTitle}>Block availability</Text>
                <Text style={styles.actionSheetDetail}>Selected rooms cannot be booked during these dates.</Text>
              </View>
              <IconButton label="Close block editor" icon="close" onPress={onClose} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.blockForm}>
              <Text style={styles.fieldLabel}>Rooms and floors</Text>
              {data.villas.map((villa) => (
                <View key={villa.id} style={styles.selectVilla}>
                  <Text style={styles.selectVillaName}>{villa.name}</Text>
                  {data.floors.filter((floor) => floor.villa_id === villa.id).map((floor) => {
                    const rooms = data.rooms.filter((room) => room.floor_id === floor.id);
                    const floorSelected = selectedFloors.has(floor.id);
                    return (
                      <View key={floor.id} style={styles.selectFloor}>
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: rooms.length > 0 && rooms.every((room) => selected.includes(room.id)) }}
                          onPress={() => toggleFloor(floor)}
                          style={({ pressed }) => [styles.selectFloorButton, pressed && { opacity: 0.7 }]}
                        >
                          <Ionicons name={rooms.length > 0 && rooms.every((room) => selected.includes(room.id)) ? 'checkbox' : floorSelected ? 'remove-circle-outline' : 'square-outline'} size={22} color={colors.ink} />
                          <Text style={styles.selectFloorText}>{floor.name}</Text>
                          <Text style={styles.selectRoomCount}>{rooms.length} rooms</Text>
                        </Pressable>
                        <View style={styles.roomToggles}>
                          {rooms.map((room) => (
                            <Pressable
                              key={room.id}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected.includes(room.id) }}
                              onPress={() => toggleRoom(room.id)}
                              style={({ pressed }) => [styles.roomToggle, selected.includes(room.id) && styles.roomToggleSelected, pressed && { opacity: 0.7 }]}
                            >
                              <Text style={[styles.roomToggleText, selected.includes(room.id) && styles.roomToggleTextSelected]}>{room.name.replace('Room ', 'Room ')}</Text>
                              {selected.includes(room.id) ? <Ionicons name="checkmark" size={16} color={colors.white} /> : null}
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))}

              <Text style={styles.fieldLabel}>Check-in</Text>
              <Pressable accessibilityRole="button" onPress={() => setDateMode('checkIn')} style={styles.dateButton}>
                <Ionicons name="calendar-outline" size={19} color={colors.ink} />
                <Text style={styles.dateButtonText}>{displayDate(toDateString(checkIn), { month: 'long', day: 'numeric', year: 'numeric' })}</Text>
                <Ionicons name="chevron-down" size={17} color={colors.muted} />
              </Pressable>
              <Text style={styles.fieldLabel}>Check-out</Text>
              <Pressable accessibilityRole="button" onPress={() => setDateMode('checkOut')} style={styles.dateButton}>
                <Ionicons name="calendar-outline" size={19} color={colors.ink} />
                <Text style={styles.dateButtonText}>{displayDate(toDateString(checkOut), { month: 'long', day: 'numeric', year: 'numeric' })}</Text>
                <Ionicons name="chevron-down" size={17} color={colors.muted} />
              </Pressable>
              {dateMode ? (
                <DateTimePicker
                  value={dateMode === 'checkIn' ? checkIn : checkOut}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  minimumDate={dateMode === 'checkIn' ? new Date(propertyDate() + 'T00:00:00') : new Date(checkIn.getFullYear(), checkIn.getMonth(), checkIn.getDate() + 1)}
                  onChange={(event, date) => dateChanged(dateMode, event, date)}
                />
              ) : null}

              <Text style={styles.fieldLabel}>Reason</Text>
              <TextInput
                accessibilityLabel="Reason for blocking rooms"
                value={reason}
                onChangeText={setReason}
                placeholder="Maintenance or offline reservation"
                placeholderTextColor={colors.muted}
                style={styles.fieldInput}
                returnKeyType="done"
              />
              <Text style={styles.helper}>A floor block selects both rooms. You can also block just one room.</Text>
              {error ? <InlineNotice message={error} /> : null}
              <ActionButton label="Save block" icon="lock-closed-outline" onPress={submit} loading={busy} />
              <ActionButton label="Cancel" tone="quiet" onPress={onClose} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space.sm, paddingBottom: space.xl },
  floorActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginVertical: space.sm },
  floorControl: { flexGrow: 1, flexBasis: 116, minHeight: 48, paddingHorizontal: space.xs, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xxs, borderRadius: 99 },
  editControl: { backgroundColor: colors.accent },
  blockControl: { borderWidth: 1, borderColor: colors.line },
  villaGroup: { marginBottom: space.lg },
  villaHeader: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  villaHeaderText: { flex: 1, gap: 3 },
  villaName: { color: colors.ink, fontSize: 21, fontWeight: '600', letterSpacing: -0.7 },
  villaDescription: { color: colors.muted, fontSize: 13 },
  floorGroup: { marginTop: space.sm, paddingHorizontal: space.sm, paddingTop: space.md, backgroundColor: colors.surface, borderRadius: 20 },
  floorHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  floorName: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  roomRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line },
  roomPressed: { opacity: 0.72 },
  roomIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.canvas },
  roomMain: { flex: 1, gap: 3 },
  roomName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  rateAmount: { fontSize: 18, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  rateDetail: { fontSize: 12, color: colors.muted },
  controlText: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: colors.ink },
  count: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  blockList: { borderTopWidth: 1, borderTopColor: colors.line },
  blockRow: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  blockSymbol: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.amberSoft },
  blockDetails: { flex: 1, gap: 3 },
  blockTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  blockMeta: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  blockReason: { color: colors.amber, fontSize: 12, fontWeight: '600' },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  actionSheet: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xl, gap: space.sm, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.canvas },
  handle: { width: 40, height: 4, alignSelf: 'center', marginBottom: space.sm, borderRadius: 2, backgroundColor: colors.line },
  actionSheetHeader: { marginBottom: space.sm, flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  actionSheetTitle: { color: colors.ink, fontSize: 24, fontWeight: '600', letterSpacing: -0.8 },
  actionSheetDetail: { marginTop: 4, color: colors.muted, fontSize: 14, lineHeight: 20 },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  fieldInput: { minHeight: 52, paddingHorizontal: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: 14, color: colors.ink, backgroundColor: colors.surface, fontSize: 16 },
  helper: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  blockKeyboard: { maxHeight: '95%' },
  blockSheet: { maxHeight: '96%', paddingTop: space.sm, paddingBottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.canvas },
  blockForm: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.sm },
  selectVilla: { marginTop: space.xs, borderTopWidth: 1, borderTopColor: colors.line },
  selectVillaName: { paddingTop: space.sm, color: colors.ink, fontSize: 14, fontWeight: '700' },
  selectFloor: { borderBottomWidth: 1, borderBottomColor: colors.line },
  selectFloorButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  selectFloorText: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '600' },
  selectRoomCount: { color: colors.muted, fontSize: 12 },
  roomToggles: { paddingBottom: space.sm, flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  roomToggle: { minHeight: 48, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.line, borderRadius: 99, backgroundColor: colors.surface },
  roomToggleSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  roomToggleText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  roomToggleTextSelected: { color: colors.white },
  dateButton: { minHeight: 52, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.surface },
  dateButtonText: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' }
});

