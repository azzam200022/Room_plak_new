import { Readable } from 'node:stream';
import { GridFSBucket, MongoClient, type AnyBulkWriteOperation, type Db } from 'mongodb';
import type { PersistedStore } from './store.ts';
import type { RoomMessage } from '../src/types.ts';

interface StateSliceDoc {
  _id: string;
  payload: Record<string, unknown>;
  updatedAt: number;
}

interface RoomMessagesDoc {
  _id: string;
  messages: RoomMessage[];
  updatedAt: number;
}

const STATE_COLLECTION = 'sawtna_state';
const ROOM_MESSAGES_COLLECTION = 'sawtna_room_messages';
const MEDIA_BUCKET_NAME = 'sawtna_media';

let client: MongoClient | null = null;
let db: Db | null = null;
let mediaBucket: GridFSBucket | null = null;
let connected = false;
let activeDbName: string | null = null;
let lastError: string | null = null;

function resolveDbName(uri: string): string {
  const explicit = String(process.env.MONGODB_DB_NAME || '').trim();
  if (explicit) return explicit;
  try {
    const parsed = new URL(uri);
    const pathname = parsed.pathname.replace(/^\/+/, '').trim();
    if (pathname) return pathname;
  } catch {
    // Ignore URL parsing issues for custom SRV strings
  }
  return 'sawtna';
}

export async function initMongo(): Promise<boolean> {
  const uri = String(process.env.MONGODB_URI || '').trim();
  if (!uri) {
    connected = false;
    activeDbName = null;
    lastError = null;
    console.log('[MongoDB] MONGODB_URI is not set — using local disk storage (.data/sawtna-store.json)');
    return false;
  }

  try {
    const dbName = resolveDbName(uri);
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      maxPoolSize: 10,
    });
    await client.connect();
    db = client.db(dbName);
    await db.command({ ping: 1 });
    mediaBucket = new GridFSBucket(db, { bucketName: MEDIA_BUCKET_NAME });
    connected = true;
    activeDbName = dbName;
    lastError = null;
    console.log(`[MongoDB] Connected successfully to database "${dbName}"`);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown connection error';
    lastError = msg;
    connected = false;
    db = null;
    mediaBucket = null;
    console.error('[MongoDB] Failed to connect — falling back to local disk storage:', msg);
    if (client) {
      await client.close().catch(() => {});
      client = null;
    }
    return false;
  }
}

export function isMongoConnected(): boolean {
  return connected && db !== null;
}

export function getMongoStatus(): {
  mode: 'mongodb' | 'local';
  connected: boolean;
  dbName: string | null;
  lastError: string | null;
} {
  return {
    mode: connected ? 'mongodb' : 'local',
    connected,
    dbName: activeDbName,
    lastError,
  };
}

export async function loadStoreFromMongo(): Promise<PersistedStore | null> {
  if (!db || !connected) return null;

  try {
    const sliceDocs = await db
      .collection<StateSliceDoc>(STATE_COLLECTION)
      .find({})
      .toArray();

    if (sliceDocs.length === 0) {
      return null;
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const doc of sliceDocs) {
      if (doc && typeof doc._id === 'string' && doc.payload) {
        byId.set(doc._id, doc.payload);
      }
    }

    const config = byId.get('config') || {};
    const usersSlice = byId.get('users') || {};
    const roomsSlice = byId.get('rooms') || {};
    const catalogSlice = byId.get('catalog') || {};
    const economySlice = byId.get('economy') || {};
    const socialSlice = byId.get('social') || {};
    const moderationSlice = byId.get('moderation') || {};
    const gamesSlice = byId.get('games') || {};

    if (!usersSlice.users || !roomsSlice.rooms) {
      return null;
    }

    const roomMsgDocs = await db
      .collection<RoomMessagesDoc>(ROOM_MESSAGES_COLLECTION)
      .find({})
      .toArray();
    const messagesByRoom: PersistedStore['messagesByRoom'] = {};
    for (const doc of roomMsgDocs) {
      if (doc && typeof doc._id === 'string' && Array.isArray(doc.messages)) {
        messagesByRoom[doc._id] = doc.messages;
      }
    }

    return {
      primaryOwnerEmail: config.primaryOwnerEmail as PersistedStore['primaryOwnerEmail'],
      userEmails: (config.userEmails as PersistedStore['userEmails']) ?? {},
      roomPasswordHashes: (config.roomPasswordHashes as PersistedStore['roomPasswordHashes']) ?? {},
      categories: (config.categories as PersistedStore['categories']) ?? [
        'موسيقى وطرب',
        'دردشة',
        'ألعاب',
        'شعر وثقافة',
        'تقنية وريادة',
      ],
      dailyClaimDates: (config.dailyClaimDates as PersistedStore['dailyClaimDates']) ?? {},
      idempotencyKeys: (config.idempotencyKeys as PersistedStore['idempotencyKeys']) ?? [],
      unlockedRoomsByUser: (config.unlockedRoomsByUser as PersistedStore['unlockedRoomsByUser']) ?? {},
      adminPasscodeHash: config.adminPasscodeHash as PersistedStore['adminPasscodeHash'],
      userCredentials: (config.userCredentials as PersistedStore['userCredentials']) ?? {},
      deletedRoomIds: (config.deletedRoomIds as PersistedStore['deletedRoomIds']) ?? [],
      deletedGiftIds: (config.deletedGiftIds as PersistedStore['deletedGiftIds']) ?? [],
      users: usersSlice.users as PersistedStore['users'],
      rooms: roomsSlice.rooms as PersistedStore['rooms'],
      activeGameIdByRoom:
        (roomsSlice.activeGameIdByRoom as PersistedStore['activeGameIdByRoom']) ?? {},
      giftCatalog: (catalogSlice.giftCatalog as PersistedStore['giftCatalog']) ?? [],
      giftEvents: (catalogSlice.giftEvents as PersistedStore['giftEvents']) ?? [],
      walletTransactionsByUser:
        (economySlice.walletTransactionsByUser as PersistedStore['walletTransactionsByUser']) ?? {},
      friendships: (socialSlice.friendships as PersistedStore['friendships']) ?? [],
      directMessages: (socialSlice.directMessages as PersistedStore['directMessages']) ?? [],
      notificationsByUser:
        (socialSlice.notificationsByUser as PersistedStore['notificationsByUser']) ?? {},
      reports: (moderationSlice.reports as PersistedStore['reports']) ?? [],
      auditLogs: (moderationSlice.auditLogs as PersistedStore['auditLogs']) ?? [],
      gamesById: (gamesSlice.gamesById as PersistedStore['gamesById']) ?? {},
      messagesByRoom,
    };
  } catch (err) {
    console.error(
      '[MongoDB] Error loading store:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

let pendingStoreSnapshot: PersistedStore | null = null;
let flushInProgress = false;

function buildSlices(target: PersistedStore): StateSliceDoc[] {
  const now = Date.now();
  return [
    {
      _id: 'config',
      updatedAt: now,
      payload: {
        primaryOwnerEmail: target.primaryOwnerEmail,
        userEmails: target.userEmails,
        roomPasswordHashes: target.roomPasswordHashes,
        categories: target.categories,
        dailyClaimDates: target.dailyClaimDates,
        idempotencyKeys: target.idempotencyKeys.slice(-2000),
        unlockedRoomsByUser: target.unlockedRoomsByUser,
        adminPasscodeHash: target.adminPasscodeHash,
        userCredentials: target.userCredentials ?? {},
        deletedRoomIds: target.deletedRoomIds ?? [],
        deletedGiftIds: target.deletedGiftIds ?? [],
      },
    },
    {
      _id: 'users',
      updatedAt: now,
      payload: {
        users: target.users,
      },
    },
    {
      _id: 'rooms',
      updatedAt: now,
      payload: {
        rooms: target.rooms,
        activeGameIdByRoom: target.activeGameIdByRoom,
      },
    },
    {
      _id: 'catalog',
      updatedAt: now,
      payload: {
        giftCatalog: target.giftCatalog,
        giftEvents: target.giftEvents.slice(-500),
      },
    },
    {
      _id: 'economy',
      updatedAt: now,
      payload: {
        walletTransactionsByUser: target.walletTransactionsByUser,
      },
    },
    {
      _id: 'social',
      updatedAt: now,
      payload: {
        friendships: target.friendships,
        directMessages: target.directMessages.slice(-1000),
        notificationsByUser: target.notificationsByUser,
      },
    },
    {
      _id: 'moderation',
      updatedAt: now,
      payload: {
        reports: target.reports.slice(-500),
        auditLogs: target.auditLogs.slice(-500),
      },
    },
    {
      _id: 'games',
      updatedAt: now,
      payload: {
        gamesById: target.gamesById,
      },
    },
  ];
}

async function flushPendingToMongo(): Promise<void> {
  if (flushInProgress || !db || !connected) return;
  flushInProgress = true;

  try {
    while (pendingStoreSnapshot && db && connected) {
      const snapshot = pendingStoreSnapshot;
      pendingStoreSnapshot = null;

      const slices = buildSlices(snapshot);
      const sliceOps: AnyBulkWriteOperation<StateSliceDoc>[] = slices.map((doc) => ({
        replaceOne: {
          filter: { _id: doc._id },
          replacement: doc,
          upsert: true,
        },
      }));
      await db.collection<StateSliceDoc>(STATE_COLLECTION).bulkWrite(sliceOps, { ordered: false });

      const now = Date.now();
      const roomIds = Object.keys(snapshot.messagesByRoom || {});
      if (roomIds.length > 0) {
        const msgOps: AnyBulkWriteOperation<RoomMessagesDoc>[] = roomIds.map((roomId) => ({
          replaceOne: {
            filter: { _id: roomId },
            replacement: {
              _id: roomId,
              messages: (snapshot.messagesByRoom[roomId] || []).slice(-300),
              updatedAt: now,
            },
            upsert: true,
          },
        }));
        await db
          .collection<RoomMessagesDoc>(ROOM_MESSAGES_COLLECTION)
          .bulkWrite(msgOps, { ordered: false });
      }
      if (roomIds.length > 0) {
        await db
          .collection<RoomMessagesDoc>(ROOM_MESSAGES_COLLECTION)
          .deleteMany({ _id: { $nin: roomIds } });
      }
    }
  } catch (err) {
    console.error(
      '[MongoDB] Error saving store:',
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    flushInProgress = false;
  }
}

export function queueSaveStoreToMongo(snapshot: PersistedStore): void {
  if (!db || !connected) return;
  pendingStoreSnapshot = snapshot;
  void flushPendingToMongo();
}

export async function saveStoreToMongoNow(snapshot: PersistedStore): Promise<void> {
  if (!db || !connected) return;
  pendingStoreSnapshot = snapshot;
  await flushPendingToMongo();
}

export async function saveMediaToMongo(
  urlPath: string,
  buffer: Buffer,
  contentType: string
): Promise<boolean> {
  if (!db || !mediaBucket || !connected) return false;
  try {
    const existingFiles = await mediaBucket.find({ filename: urlPath }).toArray();
    for (const file of existingFiles) {
      await mediaBucket.delete(file._id).catch(() => {});
    }

    await new Promise<void>((resolve, reject) => {
      const uploadStream = mediaBucket!.openUploadStream(urlPath, {
        metadata: { contentType },
      });
      Readable.from(buffer)
        .pipe(uploadStream)
        .on('finish', () => resolve())
        .on('error', (err) => reject(err));
    });
    return true;
  } catch (err) {
    console.error(
      '[MongoDB] Failed to save media asset:',
      err instanceof Error ? err.message : String(err)
    );
    return false;
  }
}

export async function readMediaFromMongo(
  urlPath: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!db || !mediaBucket || !connected) return null;
  try {
    const files = await mediaBucket
      .find({ filename: urlPath })
      .sort({ uploadDate: -1 })
      .limit(1)
      .toArray();
    if (files.length === 0) return null;

    const fileDoc = files[0];
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      mediaBucket!
        .openDownloadStream(fileDoc._id)
        .on('data', (chunk: Buffer) => chunks.push(chunk))
        .on('end', () => resolve())
        .on('error', (err) => reject(err));
    });

    const contentType =
      typeof fileDoc.metadata?.contentType === 'string'
        ? fileDoc.metadata.contentType
        : 'application/octet-stream';
    return { buffer: Buffer.concat(chunks), contentType };
  } catch (err) {
    console.error(
      '[MongoDB] Failed to read media asset:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

export async function closeMongo(): Promise<void> {
  try {
    if (pendingStoreSnapshot) {
      await flushPendingToMongo();
    }
    if (client) {
      await client.close();
      client = null;
    }
  } catch {
    // Ignore close errors
  } finally {
    connected = false;
    db = null;
    mediaBucket = null;
  }
}
