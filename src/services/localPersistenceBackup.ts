import type { GiftItem, VoiceRoom } from '../types';
import { extractPersistableGiftChanges } from '../utils/persistenceSync';

const ROOMS_STORAGE_KEY = 'sawtna_persisted_rooms_v1';
const DELETED_ROOMS_STORAGE_KEY = 'sawtna_deleted_rooms_v1';
const GIFTS_STORAGE_KEY = 'sawtna_persisted_gifts_v1';
const DELETED_GIFTS_STORAGE_KEY = 'sawtna_deleted_gifts_v1';

const MEDIA_DB_NAME = 'sawtna_media_db_v1';
const MEDIA_STORE_NAME = 'gift_media_blobs';

interface StoredMediaBlobRecord {
  url: string;
  mimeType: string;
  bytes: ArrayBuffer;
  updatedAt: number;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / private-browsing storage errors
  }
}

function stripTransientRoomState(room: VoiceRoom): VoiceRoom {
  return {
    ...room,
    listeners: [],
    micRequests: [],
    seats: (room.seats ?? []).map((s) =>
      s.occupiedByUid === room.hostId
        ? { ...s, isSpeaking: false }
        : {
            seatIndex: s.seatIndex,
            occupiedByUid: '',
            displayName: '',
            avatarUrl: '',
            isMuted: true,
            isLocked: s.isLocked,
            isSpeaking: false,
            charmCoins: s.charmCoins ?? 0,
            audioStatus: 'disconnected',
          }
    ),
    isPermanent: room.isPermanent ?? true,
  };
}

export interface LocalPersistedSnapshot {
  rooms: VoiceRoom[];
  deletedRoomIds: string[];
  gifts: GiftItem[];
  deletedGiftIds: string[];
}

export function readLocalPersistedSnapshot(): LocalPersistedSnapshot {
  const rooms = safeReadJson<VoiceRoom[]>(ROOMS_STORAGE_KEY, []);
  const deletedRoomIds = safeReadJson<string[]>(DELETED_ROOMS_STORAGE_KEY, []);
  const gifts = safeReadJson<GiftItem[]>(GIFTS_STORAGE_KEY, []);
  const deletedGiftIds = safeReadJson<string[]>(DELETED_GIFTS_STORAGE_KEY, []);
  return {
    rooms: Array.isArray(rooms) ? rooms : [],
    deletedRoomIds: Array.isArray(deletedRoomIds) ? deletedRoomIds : [],
    gifts: Array.isArray(gifts) ? gifts : [],
    deletedGiftIds: Array.isArray(deletedGiftIds) ? deletedGiftIds : [],
  };
}

export function saveLocalPersistedRoom(room: VoiceRoom): void {
  const current = safeReadJson<VoiceRoom[]>(ROOMS_STORAGE_KEY, []);
  const clean = stripTransientRoomState(room);
  const next = [...current.filter((r) => r.id !== room.id), clean];
  safeWriteJson(ROOMS_STORAGE_KEY, next);

  const deleted = safeReadJson<string[]>(DELETED_ROOMS_STORAGE_KEY, []);
  if (deleted.includes(room.id)) {
    safeWriteJson(
      DELETED_ROOMS_STORAGE_KEY,
      deleted.filter((id) => id !== room.id)
    );
  }
}

export function saveLocalPersistedRoomsBulk(
  rooms: VoiceRoom[],
  deletedRoomIds: string[] = []
): void {
  const deletedSet = new Set(deletedRoomIds);
  const existing = safeReadJson<VoiceRoom[]>(ROOMS_STORAGE_KEY, []);
  const byId = new Map<string, VoiceRoom>();

  for (const r of existing) {
    if (r?.id && !deletedSet.has(r.id)) {
      byId.set(r.id, r);
    }
  }
  for (const r of rooms) {
    if (r?.id && !deletedSet.has(r.id)) {
      byId.set(r.id, stripTransientRoomState(r));
    }
  }

  safeWriteJson(ROOMS_STORAGE_KEY, Array.from(byId.values()));
  if (deletedRoomIds.length > 0) {
    const prevDel = safeReadJson<string[]>(DELETED_ROOMS_STORAGE_KEY, []);
    safeWriteJson(
      DELETED_ROOMS_STORAGE_KEY,
      Array.from(new Set([...prevDel, ...deletedRoomIds]))
    );
  }
}

export function removeLocalPersistedRoom(roomId: string): void {
  const current = safeReadJson<VoiceRoom[]>(ROOMS_STORAGE_KEY, []);
  safeWriteJson(
    ROOMS_STORAGE_KEY,
    current.filter((r) => r.id !== roomId)
  );
  const deleted = safeReadJson<string[]>(DELETED_ROOMS_STORAGE_KEY, []);
  if (!deleted.includes(roomId)) {
    safeWriteJson(DELETED_ROOMS_STORAGE_KEY, [...deleted, roomId]);
  }
}

export function saveLocalPersistedCatalog(
  catalog: GiftItem[],
  deletedGiftIds: string[] = []
): void {
  const changes = extractPersistableGiftChanges(catalog);
  const existingDeleted = safeReadJson<string[]>(DELETED_GIFTS_STORAGE_KEY, []);
  const activeIds = new Set(catalog.map((g) => g.id));
  const mergedDeleted = Array.from(
    new Set([...existingDeleted.filter((id) => !activeIds.has(id)), ...deletedGiftIds])
  );
  safeWriteJson(GIFTS_STORAGE_KEY, changes);
  safeWriteJson(DELETED_GIFTS_STORAGE_KEY, mergedDeleted);
}

export function markLocalGiftDeleted(giftId: string): void {
  const current = safeReadJson<GiftItem[]>(GIFTS_STORAGE_KEY, []);
  safeWriteJson(
    GIFTS_STORAGE_KEY,
    current.filter((g) => g.id !== giftId)
  );
  const deleted = safeReadJson<string[]>(DELETED_GIFTS_STORAGE_KEY, []);
  if (!deleted.includes(giftId)) {
    safeWriteJson(DELETED_GIFTS_STORAGE_KEY, [...deleted, giftId]);
  }
}

function openMediaDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(db);
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    try {
      if (typeof window === 'undefined' || !window.indexedDB) {
        finish(null);
        return;
      }
      const req = window.indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'url' });
        }
      };
      req.onsuccess = () => finish(req.result);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

export async function saveMediaBlobBackup(
  url: string,
  mimeType: string,
  bytes: ArrayBuffer
): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      resolve();
    };
    const timer = window.setTimeout(finish, 5000);
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      const record: StoredMediaBlobRecord = {
        url,
        mimeType,
        bytes,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = finish;
      tx.onerror = finish;
      tx.onabort = finish;
    } catch {
      finish();
    }
  });
}

export async function loadMediaBlobBackup(
  url: string
): Promise<{ mimeType: string; bytes: ArrayBuffer } | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      const req = store.get(url);
      req.onsuccess = () => {
        const rec = req.result as StoredMediaBlobRecord | undefined;
        db.close();
        if (rec && rec.bytes) {
          resolve({ mimeType: rec.mimeType, bytes: rec.bytes });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteMediaBlobBackup(url: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      tx.objectStore(MEDIA_STORE_NAME).delete(url);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
