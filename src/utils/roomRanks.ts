import type { RoomRole } from '../types';

export interface RoomRankMeta {
  role: RoomRole;
  label: string;
  shortLabel: string;
  order: number;
  badgeClass: string;
  textColor: string;
  description: string;
}

export const ROOM_RANK_META: Record<RoomRole, RoomRankMeta> = {
  owner: {
    role: 'owner',
    label: 'مدير الروم',
    shortLabel: 'مدير',
    order: 0,
    badgeClass: 'border-amber-300/75 bg-amber-500/25 text-amber-200',
    textColor: '#FDE68A',
    description: 'مالك الغرفة وله كامل الصلاحيات',
  },
  co_owner: {
    role: 'co_owner',
    label: 'نائب مدير',
    shortLabel: 'نائب',
    order: 1,
    badgeClass: 'border-fuchsia-300/70 bg-fuchsia-500/25 text-fuchsia-200',
    textColor: '#F0ABFC',
    description: 'إدارة الغرفة وترقية الأعضاء والمشرفين',
  },
  moderator: {
    role: 'moderator',
    label: 'مشرف',
    shortLabel: 'مشرف',
    order: 2,
    badgeClass: 'border-violet-300/65 bg-violet-500/25 text-violet-200',
    textColor: '#C4B5FD',
    description: 'كتم المايك، إدارة الطلبات، والنظام',
  },
  vip_member: {
    role: 'vip_member',
    label: 'عضو مميز',
    shortLabel: 'مميز',
    order: 3,
    badgeClass: 'border-cyan-300/65 bg-cyan-500/20 text-cyan-200',
    textColor: '#67E8F9',
    description: 'شارة تمييز خاصة وأولوية في الغرفة',
  },
  speaker: {
    role: 'speaker',
    label: 'متحدث',
    shortLabel: 'متحدث',
    order: 4,
    badgeClass: 'border-emerald-300/40 bg-emerald-500/15 text-emerald-200',
    textColor: '#A7F3D0',
    description: 'عضو متواجد على المايك',
  },
  listener: {
    role: 'listener',
    label: 'عضو',
    shortLabel: 'عضو',
    order: 5,
    badgeClass: 'border-white/15 bg-white/5 text-slate-300',
    textColor: '#CBD5E1',
    description: 'عضو عادي في الغرفة',
  },
};

export const ASSIGNABLE_ROOM_RANKS: Array<'co_owner' | 'moderator' | 'vip_member' | 'listener'> = [
  'co_owner',
  'moderator',
  'vip_member',
  'listener',
];

export function getRoomRankMeta(role?: RoomRole): RoomRankMeta {
  if (!role) return ROOM_RANK_META.listener;
  return ROOM_RANK_META[role] ?? ROOM_RANK_META.listener;
}

export function isElevatedRoomStaff(role?: RoomRole): boolean {
  return role === 'owner' || role === 'co_owner' || role === 'moderator';
}
