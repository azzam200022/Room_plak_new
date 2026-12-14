import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { buildEmptySeats } from '../data/seedData';
import { ROOM_THEMES_CATALOG } from '../data/themesRegistry';
import type {
  FriendshipRecord,
  GiftEvent,
  GiftItem,
  RoomCategory,
  RoomLanguage,
  RoomMessage,
  RoomPrivacy,
  UserProfile,
  VoiceRoom,
} from '../types';
import {
  chunkBase64String,
  extractMediaMetaFromUrl,
  giftUploadUrlToMediaId,
  reassembleBase64Chunks,
} from '../utils/persistenceSync';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128) || 'id_default';
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 32);
  return cleaned.length >= 2 ? cleaned : `user_${Date.now().toString().slice(-6)}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

const PRIMARY_OWNER_EMAIL = 'zzam8160@gmail.com';

export async function syncSignedInUserProfile(authUser: User): Promise<UserProfile> {
  const uid = sanitizeId(authUser.uid);
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const isOwnerEmail = (authUser.email || '').trim().toLowerCase() === PRIMARY_OWNER_EMAIL;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: String(data.displayName || authUser.displayName || 'مستخدم سَمَر').slice(0, 50),
        handle: String(data.handle || 'samar.user'),
        avatarUrl: String(data.avatarUrl || authUser.photoURL || ''),
        bio: String(data.bio || 'عضو في مجتمع سَمَر الصوتي'),
        coins: Number(data.coins ?? 3500),
        totalGiftsSent: Number(data.totalGiftsSent ?? 0),
        totalGiftsReceived: Number(data.totalGiftsReceived ?? 0),
        level: Number(data.level ?? 1),
        vipTier: isOwnerEmail ? 'royal' : ((data.vipTier as UserProfile['vipTier']) || 'none'),
        isAdmin: isOwnerEmail,
        isPrimaryOwner: isOwnerEmail,
        hasUnlimitedCoins: isOwnerEmail,
        isOnline: true,
      };
    }

    const displayName = (authUser.displayName || 'عضو سَمَر').trim().slice(0, 50);
    const handle = sanitizeHandle(authUser.email?.split('@')[0] || `samar_${uid.slice(0, 6)}`);
    const avatarUrl = (authUser.photoURL || '').slice(0, 500);

    const newProfile: UserProfile = {
      uid,
      displayName,
      handle,
      avatarUrl,
      bio: 'مستمع ومتفاعل في غرف سَمَر الصوتية',
      coins: 3500,
      totalGiftsSent: 0,
      totalGiftsReceived: 0,
      level: 1,
      vipTier: isOwnerEmail ? 'royal' : 'none',
      isAdmin: isOwnerEmail,
      isPrimaryOwner: isOwnerEmail,
      hasUnlimitedCoins: isOwnerEmail,
      isOnline: true,
    };

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid,
      displayName: newProfile.displayName,
      handle: newProfile.handle,
      avatarUrl: newProfile.avatarUrl,
      bio: newProfile.bio,
      coins: newProfile.coins,
      totalGiftsSent: 0,
      totalGiftsReceived: 0,
      level: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: (authUser.email || '').slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privatePath}`);
  }
}

export async function fetchPublicUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid),
        displayName: String(data.displayName),
        handle: String(data.handle),
        avatarUrl: String(data.avatarUrl || ''),
        bio: String(data.bio || ''),
        coins: Number(data.coins ?? 0),
        totalGiftsSent: Number(data.totalGiftsSent ?? 0),
        totalGiftsReceived: Number(data.totalGiftsReceived ?? 0),
        level: Number(data.level ?? 1),
        isOnline: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function buildSanitizedRoomFields(room: VoiceRoom) {
  const clampedSeats = Math.min(24, Math.max(4, Number(room.maxSeats || 8)));
  const clampedRoomNumber = Math.min(9999999, Math.max(1000, Number(room.roomNumber ?? 10000)));
  const clampedLevel = Math.min(30, Math.max(1, Number(room.roomLevel ?? 1)));
  const clampedXp = Math.min(100000000, Math.max(0, Number(room.roomXp ?? 0)));
  const clampedMaxListeners = Math.min(10000, Math.max(1, Number(room.maxListeners ?? 30)));
  return {
    roomNumber: clampedRoomNumber,
    title: (room.title || 'غرفة صوتية').trim().slice(0, 80) || 'غرفة صوتية',
    category: (room.category || 'دردشة').slice(0, 40),
    description: (room.description || '').trim().slice(0, 240),
    coverImage: (room.coverImage || '').slice(0, 500),
    backgroundId: (room.backgroundId || 'theme_royal_spotlight').slice(0, 64),
    announcement: (room.announcement || '').trim().slice(0, 240),
    privacy: (room.privacy === 'private' ? 'private' : 'public') as RoomPrivacy,
    hasPassword: Boolean(room.hasPassword),
    language: (room.language === 'en' || room.language === 'mixed' ? room.language : 'ar') as RoomLanguage,
    isFeatured: Boolean(room.isFeatured),
    isLiveBroadcast: Boolean(room.isLiveBroadcast),
    hostId: sanitizeId(room.hostId),
    hostName: (room.hostName || 'مضيف صَوتنا').trim().slice(0, 50) || 'مضيف صَوتنا',
    hostAvatar: (room.hostAvatar || '').slice(0, 500),
    maxSeats: clampedSeats,
    roomLevel: clampedLevel,
    roomXp: clampedXp,
    maxListeners: clampedMaxListeners,
    micAccessMode: (room.micAccessMode === 'request_only' ? 'request_only' : 'open') as
      | 'open'
      | 'request_only',
    isPermanent: room.isPermanent ?? true,
    status: (room.status === 'ended' ? 'ended' : 'live') as 'live' | 'ended',
    listenerCount: Math.max(0, Number(room.listenerCount ?? 1)),
    giftCoinsTotal: Math.max(0, Number(room.giftCoinsTotal ?? 0)),
  };
}

export async function createFirestoreRoom(room: VoiceRoom): Promise<void> {
  const roomId = sanitizeId(room.id);
  const path = `rooms/${roomId}`;
  try {
    const fields = buildSanitizedRoomFields(room);
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', roomId), {
      ...fields,
      status: 'live',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const seat of room.seats.slice(0, 24)) {
      batch.set(doc(db, 'rooms', roomId, 'seats', `seat_${seat.seatIndex}`), {
        seatIndex: seat.seatIndex,
        occupiedByUid: seat.occupiedByUid ? sanitizeId(seat.occupiedByUid) : '',
        displayName: (seat.displayName || '').slice(0, 50),
        avatarUrl: (seat.avatarUrl || '').slice(0, 500),
        isMuted: Boolean(seat.isMuted),
        isLocked: Boolean(seat.isLocked),
        isHost: Boolean(seat.isHost),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertFirestoreRoom(room: VoiceRoom): Promise<void> {
  const roomId = sanitizeId(room.id);
  const path = `rooms/${roomId}`;
  try {
    const roomRef = doc(db, 'rooms', roomId);
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      await createFirestoreRoom(room);
      return;
    }

    const existing = snap.data();
    const fields = buildSanitizedRoomFields(room);

    // Non-admin host reopening an ended room must first transition status -> live cleanly
    if (existing.status === 'ended' && fields.status === 'live') {
      await updateDoc(roomRef, {
        status: 'live',
        updatedAt: serverTimestamp(),
      });
    }

    const diffPayload: Record<string, unknown> = {};
    const hostEditableKeys = [
      'title',
      'category',
      'description',
      'coverImage',
      'backgroundId',
      'announcement',
      'privacy',
      'hasPassword',
      'language',
      'isLiveBroadcast',
      'micAccessMode',
      'maxSeats',
      'roomLevel',
      'roomXp',
      'maxListeners',
      'hostId',
      'hostName',
      'hostAvatar',
      'isPermanent',
      'status',
    ] as const;

    for (const key of hostEditableKeys) {
      if (existing[key] !== fields[key]) {
        diffPayload[key] = fields[key];
      }
    }

    if (Object.keys(diffPayload).length > 0) {
      diffPayload.updatedAt = serverTimestamp();
      await updateDoc(roomRef, diffPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreRoom(roomId: string): Promise<void> {
  const safeId = sanitizeId(roomId);
  const path = `rooms/${safeId}`;
  try {
    await deleteDoc(doc(db, 'rooms', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFirestoreRooms(): Promise<VoiceRoom[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, path), where('status', 'in', ['live', 'ended']), limit(80));
    const snap = await getDocs(q);
    const rooms: VoiceRoom[] = snap.docs.map((d) => {
      const data = d.data();
      const maxSeats = Math.min(24, Math.max(4, Number(data.maxSeats ?? 8)));
      const backgroundId = String(data.backgroundId || 'theme_royal_spotlight');
      const themeFallback =
        ROOM_THEMES_CATALOG.find((t) => t.id === backgroundId) ?? ROOM_THEMES_CATALOG[0];
      const hostId = String(data.hostId || '');
      const hostName = String(data.hostName || 'مضيف صَوتنا');
      const hostAvatar = String(data.hostAvatar || '');
      const createdAt = data.createdAt?.toMillis?.() ?? Date.now();
      return {
        id: d.id,
        roomNumber: Number(data.roomNumber ?? 10000),
        title: String(data.title || 'غرفة صوتية'),
        category: String(data.category || 'دردشة') as Exclude<RoomCategory, 'الكل'>,
        description: String(data.description || ''),
        coverImage: String(data.coverImage || themeFallback.imageUrl || ''),
        backgroundId,
        announcement: String(data.announcement || ''),
        privacy: (data.privacy === 'private' ? 'private' : 'public') as RoomPrivacy,
        hasPassword: Boolean(data.hasPassword),
        language: (data.language === 'en' || data.language === 'mixed'
          ? data.language
          : 'ar') as RoomLanguage,
        isFeatured: Boolean(data.isFeatured),
        isLiveBroadcast: Boolean(data.isLiveBroadcast),
        hostId,
        hostName,
        hostAvatar,
        maxSeats,
        roomLevel: Number(data.roomLevel ?? 1),
        roomXp: Number(data.roomXp ?? 0),
        maxListeners: Number(data.maxListeners ?? 30),
        micAccessMode: data.micAccessMode === 'request_only' ? 'request_only' : 'open',
        isPermanent: data.isPermanent !== false,
        status: data.status === 'ended' ? 'ended' : 'live',
        listenerCount: Math.max(0, Number(data.listenerCount ?? 0)),
        giftCoinsTotal: Math.max(0, Number(data.giftCoinsTotal ?? 0)),
        seats: buildEmptySeats(
          maxSeats,
          hostId
            ? [
                {
                  seatIndex: 0,
                  occupiedByUid: hostId,
                  displayName: hostName,
                  avatarUrl: hostAvatar,
                  isMuted: false,
                  isLocked: false,
                  isSpeaking: false,
                  isHost: true,
                  charmCoins: 0,
                  audioStatus: 'disconnected',
                },
              ]
            : []
        ),
        listeners: [],
        members: [],
        micRequests: [],
        bans: [],
        createdAt,
      };
    });
    return rooms.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const VALID_GIFT_TIERS = new Set<GiftItem['tier']>([
  'classic',
  'featured',
  'royal',
  'medium',
  'gold',
  'diamond',
  'luxury',
  'signature',
  '3d',
  'vip',
]);
const VALID_MOTION_TYPES = new Set<NonNullable<GiftItem['motionType']>>([
  'float_ribbon',
  'orbit_pulse',
  'soar_arc',
  'royal_descend',
]);
const VALID_SOUND_EFFECTS = new Set<NonNullable<GiftItem['soundEffect']>>([
  'soft_chime',
  'oud_pluck',
  'sparkle_fanfare',
  'royal_horn',
  'engine_whoosh',
]);

export async function upsertFirestoreGift(gift: GiftItem): Promise<void> {
  const giftId = sanitizeId(gift.id);
  const path = `giftCatalog/${giftId}`;
  try {
    const giftRef = doc(db, 'giftCatalog', giftId);
    const snap = await getDoc(giftRef);
    const rawAccent = (gift.accentHex || '').trim().slice(0, 16);
    const accentHex = rawAccent.length >= 4 ? rawAccent : '#F59E0B';
    const safeTier: GiftItem['tier'] = VALID_GIFT_TIERS.has(gift.tier) ? gift.tier : 'classic';
    const payload: Record<string, unknown> = {
      id: giftId,
      name: (gift.name || 'هدية').trim().slice(0, 60) || 'هدية',
      subtitle: (gift.subtitle || 'هدية مضافة من الإدارة').trim().slice(0, 120),
      price: Math.min(10000000, Math.max(1, Math.floor(Number(gift.price || 1)))),
      tier: safeTier,
      accentHex,
      displayMode: gift.displayMode === 'cinematic_vip' ? 'cinematic_vip' : 'combo_banner',
      imageUrl: (gift.imageUrl || '').trim().slice(0, 600),
      videoUrl: (gift.videoUrl || '').trim().slice(0, 600),
      enabled: gift.enabled !== false,
      isCustom: giftId.startsWith('gift_custom_'),
      updatedAt: serverTimestamp(),
    };
    if (gift.motionType && VALID_MOTION_TYPES.has(gift.motionType)) {
      payload.motionType = gift.motionType;
    }
    if (typeof gift.durationMs === 'number' && Number.isFinite(gift.durationMs)) {
      payload.durationMs = Math.min(60000, Math.max(500, Math.floor(gift.durationMs)));
    }
    if (gift.soundEffect && VALID_SOUND_EFFECTS.has(gift.soundEffect)) {
      payload.soundEffect = gift.soundEffect;
    }
    if (typeof gift.soundPeakDelayMs === 'number' && Number.isFinite(gift.soundPeakDelayMs)) {
      payload.soundPeakDelayMs = Math.min(10000, Math.max(0, Math.floor(gift.soundPeakDelayMs)));
    }
    if (typeof gift.priority === 'number' && Number.isFinite(gift.priority)) {
      payload.priority = Math.min(1000, Math.max(0, Math.floor(gift.priority)));
    }

    if (snap.exists()) {
      await updateDoc(giftRef, payload);
    } else {
      await setDoc(giftRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreGift(giftId: string): Promise<void> {
  const safeId = sanitizeId(giftId);
  const path = `giftCatalog/${safeId}`;
  try {
    await deleteDoc(doc(db, 'giftCatalog', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFirestoreGiftCatalog(): Promise<GiftItem[]> {
  const path = 'giftCatalog';
  try {
    const q = query(collection(db, path), where('enabled', 'in', [true, false]), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || 'هدية'),
        subtitle: String(data.subtitle || ''),
        price: Number(data.price ?? 100),
        tier: String(data.tier || 'classic') as GiftItem['tier'],
        accentHex: String(data.accentHex || '#F59E0B'),
        displayMode:
          data.displayMode === 'cinematic_vip' ? 'cinematic_vip' : 'combo_banner',
        motionType: data.motionType as GiftItem['motionType'] | undefined,
        durationMs: typeof data.durationMs === 'number' ? data.durationMs : undefined,
        soundEffect: data.soundEffect as GiftItem['soundEffect'] | undefined,
        soundPeakDelayMs:
          typeof data.soundPeakDelayMs === 'number' ? data.soundPeakDelayMs : undefined,
        priority: typeof data.priority === 'number' ? data.priority : undefined,
        imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
        videoUrl: data.videoUrl ? String(data.videoUrl) : undefined,
        enabled: data.enabled !== false,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function uploadGiftMediaToFirestore(
  url: string,
  mimeType: string,
  bytes: ArrayBuffer
): Promise<void> {
  const meta = extractMediaMetaFromUrl(url);
  if (!meta) return;
  if (bytes.byteLength < 1 || bytes.byteLength > 27_262_976) return;
  const mediaId = sanitizeId(giftUploadUrlToMediaId(url));
  const path = `giftMedia/${mediaId}`;

  try {
    const mediaRef = doc(db, 'giftMedia', mediaId);
    const existing = await getDoc(mediaRef);
    if (existing.exists()) return;

    const base64 = arrayBufferToBase64(bytes);
    const dynamicChunkSize = Math.min(
      700_000,
      Math.max(360_000, Math.ceil(base64.length / 55))
    );
    const chunks = chunkBase64String(base64, dynamicChunkSize);
    if (chunks.length === 0 || chunks.length > 60) return;

    await setDoc(mediaRef, {
      mediaId,
      originalUrl: url.trim().slice(0, 300),
      mimeType: (mimeType || meta.mimeType).slice(0, 64),
      totalChunks: chunks.length,
      sizeBytes: bytes.byteLength,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let start = 0; start < chunks.length; start += 15) {
      const batch = writeBatch(db);
      const slice = chunks.slice(start, start + 15);
      slice.forEach((chunkData, offset) => {
        const index = start + offset;
        batch.set(doc(db, 'giftMedia', mediaId, 'chunks', `chunk_${index}`), {
          index,
          data: chunkData,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGiftMediaFromFirestore(
  url: string
): Promise<{ mimeType: string; bytes: ArrayBuffer } | null> {
  const meta = extractMediaMetaFromUrl(url);
  if (!meta) return null;
  const mediaId = sanitizeId(giftUploadUrlToMediaId(url));
  const path = `giftMedia/${mediaId}`;

  try {
    const mediaSnap = await getDoc(doc(db, 'giftMedia', mediaId));
    if (!mediaSnap.exists()) return null;
    const mediaData = mediaSnap.data();
    const totalChunks = Number(mediaData.totalChunks ?? 0);
    if (totalChunks < 1) return null;

    const chunksSnap = await getDocs(
      query(collection(db, 'giftMedia', mediaId, 'chunks'), where('index', '>=', 0), limit(65))
    );
    const chunkList = chunksSnap.docs.map((d) => ({
      index: Number(d.data().index ?? 0),
      data: String(d.data().data || ''),
    }));
    if (chunkList.length < totalChunks) return null;

    const base64 = reassembleBase64Chunks(chunkList);
    return {
      mimeType: String(mediaData.mimeType || meta.mimeType),
      bytes: base64ToArrayBuffer(base64),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteGiftMediaFromFirestore(url: string): Promise<void> {
  const meta = extractMediaMetaFromUrl(url);
  if (!meta) return;
  const mediaId = sanitizeId(giftUploadUrlToMediaId(url));
  const path = `giftMedia/${mediaId}`;
  try {
    const chunksSnap = await getDocs(
      query(collection(db, 'giftMedia', mediaId, 'chunks'), where('index', '>=', 0), limit(65))
    );
    if (!chunksSnap.empty) {
      const batch = writeBatch(db);
      chunksSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'giftMedia', mediaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateFirestoreCoins(
  uid: string,
  newCoins: number,
  totalGiftsSent: number
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      coins: Math.max(0, newCoins),
      totalGiftsSent: Math.max(0, totalGiftsSent),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordFirestoreGift(event: GiftEvent): Promise<void> {
  const txId = sanitizeId(event.id);
  const roomId = sanitizeId(event.roomId);
  const path = `giftTransactions/${txId}`;
  try {
    await setDoc(doc(db, 'giftTransactions', txId), {
      roomId,
      senderId: sanitizeId(event.senderId),
      senderName: event.senderName.slice(0, 50),
      recipientId: sanitizeId(event.recipientId),
      recipientName: event.recipientName.slice(0, 50),
      giftId: event.gift.id.slice(0, 40),
      giftName: event.gift.name.slice(0, 50),
      coinsSpent: event.totalCoins,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createFirestoreFriendRequest(record: FriendshipRecord): Promise<void> {
  const frId = sanitizeId(record.id);
  const path = `friendships/${frId}`;
  try {
    await setDoc(doc(db, 'friendships', frId), {
      requesterId: sanitizeId(record.requesterId),
      recipientId: sanitizeId(record.recipientId),
      requesterName: record.requesterName.slice(0, 50),
      recipientName: record.recipientName.slice(0, 50),
      status: 'pending',
      participants: [sanitizeId(record.requesterId), sanitizeId(record.recipientId)],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreFriendStatus(
  friendshipId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const frId = sanitizeId(friendshipId);
  const path = `friendships/${frId}`;
  try {
    await updateDoc(doc(db, 'friendships', frId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeFriendships(
  uid: string,
  onData: (records: FriendshipRecord[]) => void
): () => void {
  const path = 'friendships';
  const q = query(
    collection(db, path),
    where('participants', 'array-contains', sanitizeId(uid)),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FriendshipRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          requesterId: String(data.requesterId),
          recipientId: String(data.recipientId),
          requesterName: String(data.requesterName),
          recipientName: String(data.recipientName),
          status: data.status as 'pending' | 'accepted' | 'declined',
          participants: [String(data.participants[0]), String(data.participants[1])],
          createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeLiveRooms(onData: (rooms: Partial<VoiceRoom>[]) => void): () => void {
  const path = 'rooms';
  const q = query(collection(db, path), where('status', 'in', ['live', 'ended']), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title),
            category: data.category as VoiceRoom['category'],
            description: String(data.description || ''),
            hostId: String(data.hostId),
            hostName: String(data.hostName),
            maxSeats: Number(data.maxSeats ?? 8),
            status: (data.status === 'ended' ? 'ended' : 'live') as VoiceRoom['status'],
            listenerCount: Number(data.listenerCount ?? 1),
            giftCoinsTotal: Number(data.giftCoinsTotal ?? 0),
            createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        })
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function postFirestoreRoomMessage(msg: RoomMessage): Promise<void> {
  const roomId = sanitizeId(msg.roomId);
  const msgId = sanitizeId(msg.id);
  const path = `rooms/${roomId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'messages', msgId), {
      roomId,
      senderId: sanitizeId(msg.senderId),
      senderName: msg.senderName.slice(0, 50),
      text: msg.text.slice(0, 400),
      type: msg.type,
      ...(msg.imageUrl ? { imageUrl: msg.imageUrl.slice(0, 600) } : {}),
      ...(msg.giftId ? { giftId: msg.giftId.slice(0, 40) } : {}),
      ...(typeof msg.giftCoins === 'number' ? { giftCoins: msg.giftCoins } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
