import { GIFT_REGISTRY } from '../data/giftRegistry.ts';
import type { GiftItem, VoiceRoom } from '../types.ts';

export function isLocalGiftUploadUrl(url?: string): url is string {
  if (!url) return false;
  return /^\/uploads\/gifts\/gift_[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif|mp4|webm|mov)$/i.test(
    url.trim()
  );
}

export function isLocalRoomUploadUrl(url?: string): url is string {
  if (!url) return false;
  return /^\/uploads\/rooms\/room_[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif)$/i.test(
    url.trim()
  );
}

export function isLocalPersistableUploadUrl(url?: string): url is string {
  return isLocalGiftUploadUrl(url) || isLocalRoomUploadUrl(url);
}

export function giftUploadUrlToMediaId(url: string): string {
  const clean = url.trim().replace(/^\/uploads\/(gifts|rooms)\//, '');
  return clean.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128) || 'gift_media';
}

export function extractMediaMetaFromUrl(url: string): {
  filename: string;
  mimeType: string;
  folder: 'gifts' | 'rooms';
} | null {
  const trimmed = url.trim();
  let folder: 'gifts' | 'rooms' | null = null;
  let filename = '';
  if (/^\/uploads\/gifts\/gift_[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif|mp4|webm|mov)$/i.test(trimmed)) {
    folder = 'gifts';
    filename = trimmed.slice('/uploads/gifts/'.length);
  } else if (/^\/uploads\/rooms\/room_[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif)$/i.test(trimmed)) {
    folder = 'rooms';
    filename = trimmed.slice('/uploads/rooms/'.length);
  } else {
    return null;
  }
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mimeMap: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
  };
  const mimeType = mimeMap[ext];
  if (!mimeType) return null;
  return { filename, mimeType, folder };
}

export function chunkBase64String(base64: string, chunkSize = 360_000): string[] {
  if (!base64) return [];
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += chunkSize) {
    chunks.push(base64.slice(i, i + chunkSize));
  }
  return chunks;
}

export function reassembleBase64Chunks(
  chunks: Array<{ index: number; data: string }>
): string {
  return [...chunks]
    .sort((a, b) => a.index - b.index)
    .map((c) => c.data)
    .join('');
}

function isMeaningfulGiftOverride(seed: GiftItem, candidate: GiftItem): boolean {
  return (
    candidate.name !== seed.name ||
    (candidate.subtitle ?? '') !== (seed.subtitle ?? '') ||
    candidate.price !== seed.price ||
    (candidate.currency ?? 'coins') !== (seed.currency ?? 'coins') ||
    candidate.tier !== seed.tier ||
    (candidate.imageUrl ?? '') !== (seed.imageUrl ?? '') ||
    (candidate.videoUrl ?? '') !== (seed.videoUrl ?? '') ||
    (candidate.enabled !== false) !== (seed.enabled !== false)
  );
}

export function extractPersistableGiftChanges(catalog: GiftItem[]): GiftItem[] {
  const seedById = new Map(GIFT_REGISTRY.map((g) => [g.id, g]));
  return catalog.filter((item) => {
    if (item.id.startsWith('gift_custom_')) return true;
    const seed = seedById.get(item.id);
    if (!seed) return true;
    return isMeaningfulGiftOverride(seed, item);
  });
}

export function mergeGiftCatalogSnapshots(
  seedCatalog: GiftItem[],
  layers: GiftItem[][],
  deletedGiftIds: string[] = []
): GiftItem[] {
  const deletedSet = new Set(deletedGiftIds);
  const seedIds = new Set(seedCatalog.map((g) => g.id));
  const mergedById = new Map<string, GiftItem>();

  for (const seed of seedCatalog) {
    mergedById.set(seed.id, { ...seed, enabled: seed.enabled !== false });
  }

  const customOrder: string[] = [];

  for (const layer of layers) {
    if (!Array.isArray(layer)) continue;
    for (const item of layer) {
      if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
      if (deletedSet.has(item.id)) continue;

      const base = mergedById.get(item.id);
      if (seedIds.has(item.id) && base) {
        const nextPrice =
          typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0
            ? item.price
            : base.price;
        mergedById.set(item.id, {
          ...base,
          name: item.name?.trim() || base.name,
          subtitle: item.subtitle !== undefined ? item.subtitle : base.subtitle,
          price: nextPrice,
          currency:
            item.currency === 'gems' || item.currency === 'coins'
              ? item.currency
              : base.currency,
          tier: item.tier || base.tier,
          displayMode: item.displayMode || base.displayMode,
          accentHex: item.accentHex || base.accentHex,
          imageUrl: item.imageUrl !== undefined ? item.imageUrl || undefined : base.imageUrl,
          videoUrl: item.videoUrl !== undefined ? item.videoUrl || undefined : base.videoUrl,
          enabled: item.enabled !== false,
        });
      } else {
        if (!mergedById.has(item.id)) {
          customOrder.push(item.id);
        }
        mergedById.set(item.id, {
          ...item,
          subtitle: item.subtitle || 'هدية مضافة من الإدارة',
          accentHex: item.accentHex || '#F59E0B',
          enabled: item.enabled !== false,
        });
      }
    }
  }

  const result: GiftItem[] = [];
  for (const seed of seedCatalog) {
    const entry = mergedById.get(seed.id);
    if (entry && !deletedSet.has(entry.id)) {
      result.push(entry);
    }
  }
  for (const cid of customOrder) {
    const entry = mergedById.get(cid);
    if (entry && !deletedSet.has(entry.id)) {
      result.push(entry);
    }
  }
  return result;
}

export function mergeRoomsSnapshots(
  existingRooms: Record<string, VoiceRoom>,
  incomingRooms: VoiceRoom[],
  deletedRoomIds: string[] = [],
  seedRoomIds: Set<string> = new Set()
): { rooms: Record<string, VoiceRoom>; changed: boolean } {
  const deletedSet = new Set(deletedRoomIds);
  const next: Record<string, VoiceRoom> = { ...existingRooms };
  let changed = false;

  for (const raw of incomingRooms) {
    if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) continue;
    if (deletedSet.has(raw.id)) continue;

    const current = next[raw.id];
    if (!current) {
      next[raw.id] = {
        ...raw,
        listenerCount: 0,
        seats: Array.isArray(raw.seats)
          ? raw.seats.map((s) => ({
              ...s,
              occupiedByUid: '',
              displayName: '',
              avatarUrl: '',
              isMuted: true,
              isSpeaking: false,
              isHost: false,
              isModerator: false,
              isPrimaryOwner: false,
              audioStatus: 'disconnected',
            }))
          : [],
        listeners: [],
        members: Array.isArray(raw.members)
          ? raw.members.map((m) => ({ ...m, audioStatus: 'disconnected' }))
          : [],
        micRequests: Array.isArray(raw.micRequests) ? raw.micRequests : [],
        bans: Array.isArray(raw.bans) ? raw.bans : [],
        isPermanent: raw.isPermanent ?? true,
      };
      changed = true;
      continue;
    }

    // For seed rooms already loaded in server memory, keep live Express state unless incoming has custom metadata updates
    if (seedRoomIds.has(raw.id)) {
      continue;
    }

    // Reconcile persisted metadata without clobbering active live speakers/listeners on the server
    const nextRoom: VoiceRoom = {
      ...current,
      title: raw.title || current.title,
      category: raw.category || current.category,
      description: raw.description ?? current.description,
      coverImage: raw.coverImage ?? current.coverImage,
      backgroundId: raw.backgroundId ?? current.backgroundId,
      announcement: raw.announcement ?? current.announcement,
      privacy: raw.privacy ?? current.privacy,
      hasPassword: raw.hasPassword ?? current.hasPassword,
      language: raw.language ?? current.language,
      isFeatured: raw.isFeatured ?? current.isFeatured,
      isLiveBroadcast: raw.isLiveBroadcast ?? current.isLiveBroadcast,
      hostId: raw.hostId || current.hostId,
      hostName: raw.hostName || current.hostName,
      hostAvatar: raw.hostAvatar || current.hostAvatar,
      maxSeats: Math.max(current.maxSeats || 8, raw.maxSeats || 8),
      roomLevel: Math.max(current.roomLevel ?? 1, raw.roomLevel ?? 1),
      roomXp: Math.max(current.roomXp ?? 0, raw.roomXp ?? 0),
      maxListeners: Math.max(current.maxListeners ?? 30, raw.maxListeners ?? 30),
      micAccessMode: raw.micAccessMode ?? current.micAccessMode,
      giftCoinsTotal: Math.max(current.giftCoinsTotal ?? 0, raw.giftCoinsTotal ?? 0),
      status: raw.status || current.status,
      isPermanent: raw.isPermanent ?? current.isPermanent ?? true,
    };

    if (
      nextRoom.title !== current.title ||
      nextRoom.backgroundId !== current.backgroundId ||
      nextRoom.coverImage !== current.coverImage ||
      nextRoom.roomLevel !== current.roomLevel ||
      nextRoom.status !== current.status ||
      nextRoom.hostId !== current.hostId
    ) {
      next[raw.id] = nextRoom;
      changed = true;
    }
  }

  return { rooms: next, changed };
}

export function collectGiftUploadUrls(catalog: GiftItem[]): string[] {
  const urls = new Set<string>();
  for (const g of catalog) {
    if (isLocalGiftUploadUrl(g.imageUrl)) urls.add(g.imageUrl.trim());
    if (isLocalGiftUploadUrl(g.videoUrl)) urls.add(g.videoUrl.trim());
  }
  return Array.from(urls);
}

export function collectRoomUploadUrls(rooms: VoiceRoom[]): string[] {
  const urls = new Set<string>();
  for (const r of rooms) {
    if (isLocalRoomUploadUrl(r.coverImage)) urls.add(r.coverImage.trim());
  }
  return Array.from(urls);
}

export function collectPersistableMediaUrls(
  catalog: GiftItem[],
  rooms: VoiceRoom[] = []
): string[] {
  return Array.from(
    new Set([...collectGiftUploadUrls(catalog), ...collectRoomUploadUrls(rooms)])
  );
}
