import type { UserProfile } from '../types';

const AUTH_UID_STORAGE_KEY = 'sawtna_active_uid_v1';

const SEEDED_DEMO_UIDS = new Set([
  'guest_samar_user',
  'host_tariq',
  'host_noura',
  'member_faisal',
  'member_reem',
  'member_omar',
  'member_dana',
]);

export function isDemoOrGuestUid(uid: string): boolean {
  const normalized = uid.trim();
  if (!normalized) return true;
  if (normalized.startsWith('guest_')) return true;
  return SEEDED_DEMO_UIDS.has(normalized);
}

export function readSavedAuthUid(): string {
  try {
    if (typeof window === 'undefined') return '';
    const saved = (window.localStorage.getItem(AUTH_UID_STORAGE_KEY) || '').trim();
    if (!saved || isDemoOrGuestUid(saved)) {
      if (saved) {
        window.localStorage.removeItem(AUTH_UID_STORAGE_KEY);
      }
      return '';
    }
    return saved;
  } catch {
    return '';
  }
}

export function saveAuthUid(uid: string): void {
  try {
    if (typeof window === 'undefined') return;
    const normalized = uid.trim();
    if (!normalized || isDemoOrGuestUid(normalized)) {
      window.localStorage.removeItem(AUTH_UID_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_UID_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthUid(): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(AUTH_UID_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isVerifiedAuthenticatedUser(
  user: Pick<UserProfile, 'uid' | 'isDemoAccount' | 'isAdmin' | 'isPrimaryOwner' | 'isBanned'> | null,
  isFirebaseSignedIn: boolean
): boolean {
  if (!user || !user.uid || user.isBanned) return false;
  if (isFirebaseSignedIn) return true;
  if (user.isAdmin || user.isPrimaryOwner) return true;
  if (user.isDemoAccount) return false;
  return !isDemoOrGuestUid(user.uid);
}
