export type RoomId = 'pixel' | 'quantum' | 'nova' | 'nebula';

export type RoomAccent = 'indigo' | 'cyan' | 'violet' | 'amber';

export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type DashboardView = 'today' | 'tomorrow' | 'week';

export interface RoomConfig {
  id: RoomId;
  name: string;
  requiresApproval: boolean;
  tagline: string;
  accent: RoomAccent;
  imageUrl: string;
}

export interface IstNowParts {
  isoDate: string;
  hm: string;
  hms: string;
  datetimeStr: string;
  minuteOfDay: number;
  displayLabel: string;
}

export interface PublicBooking {
  id: number;
  room_id: RoomId;
  room_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  title: string;
  booked_by: string;
  requester_email: string;
  clerk_user_id: string | null;
  status: BookingStatus;
  decision_note: string;
  decided_by_email: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface RoomDayStatus {
  state: 'available' | 'starting_soon' | 'occupied';
  now: PublicBooking | null;
  next: PublicBooking | null;
}

export type UserApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UserApprovalRecord {
  userId: string;
  email: string;
  fullName: string;
  status: UserApprovalStatus;
  decisionNote: string;
  decidedByEmail: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface AuthUserContext {
  userId: string;
  email: string;
  fullName: string;
  isAdmin: boolean;
  approvalStatus: UserApprovalStatus;
}

export interface DashboardPayload {
  appName: string;
  adminEmails: string[];
  currentUser: AuthUserContext;
  now: IstNowParts;
  today: string;
  tomorrow: string;
  weekEnd: string;
  rooms: RoomConfig[];
  kpis: {
    availableNow: number;
    totalRooms: number;
    occupiedNow: number;
    pendingNebula: number;
  };
  targetStatuses: Record<RoomId, RoomDayStatus>;
  bookings: PublicBooking[];
  nebulaRequests: PublicBooking[];
  userApprovals: UserApprovalRecord[];
}

export interface ApprovalLookupResult {
  booking: PublicBooking | null;
  error: string | null;
  conflict: string | null;
}
