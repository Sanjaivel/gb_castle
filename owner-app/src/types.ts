export type RoomState = 'available' | 'occupied' | 'blocked';

export type Villa = {
  id: number;
  name: string;
  has_ac: boolean;
};

export type Floor = {
  id: number;
  nightly_price: number | null;
  villa_id: number;
  name: string;
  villaName: string;
  hasAc: boolean;
};

export type Room = {
  id: number;
  floor_id: number;
  name: string;
  floorName: string;
  villaName: string;
  hasAc: boolean;
  state: RoomState;
};

export type Booking = {
  id: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  guests: number;
  child_ages?: number[] | null;
  extras?: string[];
  check_in: string;
  check_out: string;
  total_amount: number | null;
  status: 'confirmed' | 'cancelled';
  created_at: string;
  floors: string[];
};

export type RoomBlock = {
  id: string;
  room_id: number;
  check_in: string;
  check_out: string;
  block_reason: string;
  roomName: string;
  floorName: string;
  villaName: string;
};

export type ManagementData = {
  villas: Villa[];
  floors: Floor[];
  rooms: Room[];
  bookings: Booking[];
  blocks: RoomBlock[];
};

