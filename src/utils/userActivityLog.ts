import type { AppNotification, UserActivityEntry, WalletTransaction } from '../types';

const STORAGE_PREFIX = 'sawtna_user_activity_v1_';
const MAX_ENTRIES_PER_USER = 150;

function getStorageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid || 'guest'}`;
}

export function readUserActivityLog(uid: string): UserActivityEntry[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is UserActivityEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.createdAt === 'number')
    );
  } catch {
    return [];
  }
}

export function recordUserActivity(
  uid: string,
  entry: Omit<UserActivityEntry, 'id' | 'uid' | 'createdAt'> & { id?: string; createdAt?: number }
): UserActivityEntry[] {
  if (typeof window === 'undefined' || !uid) return [];
  const nextEntry: UserActivityEntry = {
    id: entry.id ?? `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uid,
    category: entry.category,
    action: entry.action,
    title: entry.title,
    detail: entry.detail,
    amount: entry.amount,
    createdAt: entry.createdAt ?? Date.now(),
  };
  const existing = readUserActivityLog(uid);
  const next = [nextEntry, ...existing.filter((x) => x.id !== nextEntry.id)].slice(
    0,
    MAX_ENTRIES_PER_USER
  );
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors safely
  }
  return next;
}

export function clearUserActivityLog(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(getStorageKey(uid));
  } catch {
    // Ignore storage errors
  }
}

function mapTransactionCategory(kind: WalletTransaction['kind']): UserActivityEntry['category'] {
  if (kind === 'game_reward') return 'games';
  if (kind === 'gift_sent' || kind === 'gift_received') return 'wallet';
  return 'wallet';
}

function mapNotificationCategory(type: AppNotification['type']): UserActivityEntry['category'] {
  if (type === 'invite' || type === 'mic_accepted' || type === 'favorite_live') return 'rooms';
  if (type === 'gift') return 'wallet';
  if (type === 'message' || type === 'friend_joined') return 'social';
  return 'account';
}

export function mergeUserActivityTimeline(params: {
  uid: string;
  localEntries: UserActivityEntry[];
  transactions: WalletTransaction[];
  notifications?: AppNotification[];
}): UserActivityEntry[] {
  const { uid, localEntries, transactions, notifications = [] } = params;
  const seenIds = new Set<string>();
  const combined: UserActivityEntry[] = [];

  const pushUnique = (item: UserActivityEntry) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    combined.push(item);
  };

  for (const entry of localEntries) {
    pushUnique(entry);
  }

  for (const tx of transactions) {
    pushUnique({
      id: `tx_${tx.id}`,
      uid,
      category: mapTransactionCategory(tx.kind),
      action: tx.kind,
      title: tx.title,
      detail: [
        tx.counterpartyName ? `مع ${tx.counterpartyName}` : 'عملية مسجلة في الرصيد',
        typeof tx.balanceAfter === 'number'
          ? `المتبقي: ${tx.balanceAfter.toLocaleString('en-US')} عملة`
          : '',
      ]
        .filter(Boolean)
        .join(' · '),
      amount: tx.amount,
      createdAt: tx.createdAt,
    });
  }

  for (const n of notifications) {
    pushUnique({
      id: `nt_${n.id}`,
      uid,
      category: mapNotificationCategory(n.type),
      action: n.type,
      title: n.title,
      detail: n.body || (n.fromName ? `من ${n.fromName}` : undefined),
      createdAt: n.createdAt,
    });
  }

  return combined.sort((a, b) => b.createdAt - a.createdAt).slice(0, 200);
}

export function formatRelativeArabicTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `منذ ${diffHours} س`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `منذ ${diffDays} ي`;
  try {
    return new Date(timestamp).toLocaleDateString('ar-SA', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}
