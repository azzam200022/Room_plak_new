import type { UserProfile } from '../types';

export const PRIMARY_OWNER_EMAIL = 'zzam8160@gmail.com';

export function isUserPrimaryOwner(
  user?: Pick<UserProfile, 'isPrimaryOwner'> | null
): boolean {
  return Boolean(user?.isPrimaryOwner);
}

export function hasUserUnlimitedCoins(
  user?: Pick<UserProfile, 'hasUnlimitedCoins' | 'isPrimaryOwner'> | null
): boolean {
  return Boolean(user?.hasUnlimitedCoins || user?.isPrimaryOwner);
}

export function formatUserCoins(
  userOrCoins: Pick<UserProfile, 'coins' | 'hasUnlimitedCoins' | 'isPrimaryOwner'> | number,
  options?: { withLabel?: boolean }
): string {
  if (typeof userOrCoins !== 'number' && hasUserUnlimitedCoins(userOrCoins)) {
    return options?.withLabel ? '∞ بلا حدود' : '∞';
  }
  const numeric = typeof userOrCoins === 'number' ? userOrCoins : Number(userOrCoins?.coins ?? 0);
  return numeric.toLocaleString('en-US');
}

export function canPurchaseWithBalance(
  user: Pick<UserProfile, 'coins' | 'hasUnlimitedCoins' | 'isPrimaryOwner'> | null | undefined,
  cost: number
): boolean {
  if (!user) return false;
  if (hasUserUnlimitedCoins(user)) return true;
  return user.coins >= cost;
}
