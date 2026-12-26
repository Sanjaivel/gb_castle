import { supabase } from './supabase';
import type { Booking, Floor, ManagementData, Room, RoomBlock, Villa } from '../types';

export function formatRate(amount: number | null) {
  return amount == null ? 'Price not set' : '₹' + amount.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

type CalendarRow = {
  id: string;
  room_id: number;
  check_in: string;
  check_out: string;
  booking_id: string | null;
  block_reason: string | null;
};

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Yelagiri stays on IST (UTC+05:30) year-round. Supabase returns calendar dates.
const istOffset = 330 * 60_000;

export function propertyDate(now = Date.now()) {
  return new Date(now + istOffset).toISOString().slice(0, 10);
}

export function untilPropertyMidnight(now = Date.now()) {
  const day = 86_400_000;
  return day - ((now + istOffset) % day);
}

// The checkout date is free for a new arrival, just as in the website calendar.
function coversNight(row: { check_in: string; check_out: string }, date: string) {
  return row.check_in <= date && date < row.check_out;
}

export function overviewForDate(data: ManagementData, date: string) {
  const stays = data.bookings
    .filter((booking) => booking.status === 'confirmed' && coversNight(booking, date))
    .sort((a, b) => b.check_in.localeCompare(a.check_in));

  // A staff block on a whole floor creates one calendar record per room.
  const grouped = new Map<string, { key: string; block: RoomBlock; rooms: string[] }>();
  for (const block of data.blocks) {
    if (!coversNight(block, date)) continue;
    const key = JSON.stringify([block.villaName, block.floorName, block.check_in, block.check_out, block.block_reason]);
    const group = grouped.get(key);
    if (group) group.rooms.push(block.roomName);
    else grouped.set(key, { key, block, rooms: [block.roomName] });
  }
  return { stays, blocks: [...grouped.values()] };
}

export async function loadManagementData(): Promise<ManagementData> {
  const today = propertyDate();
  // The child_ages field is absent on installations awaiting guest-ages.sql.
  const bookingQuery = () => supabase.from('bookings').select('*');
  const calendarQuery = () => supabase.from('room_calendar')
    .select('id, room_id, check_in, check_out, booking_id, block_reason');
  // Give ongoing stays priority over completed or cancelled bookings, even on long stays.
  const [villaResult, floorResult, roomResult, currentResult, historyResult, calendarResult, pastCalendarResult, rateResult] = await Promise.all([
    supabase.from('villas').select('id, name, has_ac').order('id'),
    supabase.from('floors').select('id, villa_id, name').order('id'),
    supabase.from('rooms').select('id, floor_id, name').order('id'),
    bookingQuery().eq('status', 'confirmed').gt('check_out', today).order('check_in').limit(300),
    bookingQuery().or(`check_out.lte.${today},status.eq.cancelled`).order('check_in', { ascending: false }).limit(300),
    calendarQuery().gt('check_out', today).order('check_in'),
    calendarQuery().lte('check_out', today).order('check_out', { ascending: false }),
    supabase.rpc('get_floor_rates')
  ]);

  const failure = villaResult.error || floorResult.error || roomResult.error || currentResult.error ||
    historyResult.error || calendarResult.error || pastCalendarResult.error || rateResult.error;
  if (failure) throw failure;

  const villas = (villaResult.data ?? []) as Villa[];
  const villaById = new Map(villas.map((villa) => [villa.id, villa]));
  const prices = new Map<number, number | null>();
  for (const row of rateResult.data ?? []) {
    prices.set(Number(row.floor_id), row.nightly_price == null ? null : Number(row.nightly_price));
  }
  const floors: Floor[] = (floorResult.data ?? []).map((floor) => {
    const villa = villaById.get(floor.villa_id);
    return {
      ...floor,
      nightly_price: prices.get(floor.id) ?? null,
      villaName: villa?.name ?? 'Villa',
      hasAc: villa?.has_ac ?? false
    };
  });
  const floorById = new Map(floors.map((floor) => [floor.id, floor]));
  const calendar = [...(calendarResult.data ?? []), ...(pastCalendarResult.data ?? [])] as CalendarRow[];
  const calendarByRoom = new Map<number, CalendarRow[]>();
  calendar.forEach((row) => {
    calendarByRoom.set(row.room_id, [...(calendarByRoom.get(row.room_id) ?? []), row]);
  });

  const rooms: Room[] = (roomResult.data ?? []).map((source) => {
    const floor = floorById.get(source.floor_id);
    const rows = calendarByRoom.get(source.id) ?? [];
    const active = rows.find((row) => coversNight(row, today));
    return {
      ...source,
      floorName: floor?.name ?? 'Floor',
      villaName: floor?.villaName ?? 'Villa',
      hasAc: floor?.hasAc ?? false,
      state: !active ? 'available' : active.booking_id ? 'occupied' : 'blocked'
    };
  });
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const bookingSources = [...(currentResult.data ?? []), ...(historyResult.data ?? [])] as Omit<Booking, 'floors'>[];
  const labelsByBooking = new Map<string, Set<string>>();

  calendar.forEach((row) => {
    if (!row.booking_id) return;
    const room = roomById.get(row.room_id);
    if (!room) return;
    const label = `${room.villaName} · ${room.floorName}`;
    labelsByBooking.set(row.booking_id, (labelsByBooking.get(row.booking_id) ?? new Set()).add(label));
  });

  const bookings: Booking[] = bookingSources.map((booking) => ({
    ...booking,
    total_amount: booking.total_amount == null ? null : Number(booking.total_amount),
    floors: [...(labelsByBooking.get(booking.id) ?? new Set())]
  }));

  const blocks: RoomBlock[] = calendar
    .filter((row) => !row.booking_id && row.check_out > today)
    .flatMap((row) => {
      const room = roomById.get(row.room_id);
      if (!room) return [];
      return [{
        id: row.id,
        room_id: row.room_id,
        check_in: row.check_in,
        check_out: row.check_out,
        block_reason: row.block_reason ?? 'Owner block',
        roomName: room.name,
        floorName: room.floorName,
        villaName: room.villaName
      }];
    });

  return { villas, floors, rooms, bookings, blocks };
}

export function toDateString(date: Date) {
  return localDateString(date);
}

export function displayDate(value: string, options?: Intl.DateTimeFormatOptions) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options ?? {
    month: 'short',
    day: 'numeric'
  });
}

