import fs from 'node:fs';
import { Readable } from 'node:stream';
import { GridFSBucket, MongoClient, ObjectId, type AnyBulkWriteOperation, type Db } from 'mongodb';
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
      maxPoolSize: 6,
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
    const feedSlice = byId.get('feed') || {};
    const progressSlice = byId.get('progress') || {};
    const gemsAgentsSlice = byId.get('gems_agents') || {};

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
      deletedCosmeticIds: (catalogSlice.deletedCosmeticIds as PersistedStore['deletedCosmeticIds']) ?? [],
      deletedThemeIds: (catalogSlice.deletedThemeIds as PersistedStore['deletedThemeIds']) ?? [],
      storeCosmetics: (catalogSlice.storeCosmetics as PersistedStore['storeCosmetics']) ?? undefined,
      storeThemes: (catalogSlice.storeThemes as PersistedStore['storeThemes']) ?? undefined,
      storeVipPackages: (catalogSlice.storeVipPackages as PersistedStore['storeVipPackages']) ?? undefined,
      users: usersSlice.users as PersistedStore['users'],
      rooms: roomsSlice.rooms as PersistedStore['rooms'],
      roomLeagueConfig: (roomsSlice.roomLeagueConfig as PersistedStore['roomLeagueConfig']) ?? undefined,
      roomLeaguePointsByRoom:
        (roomsSlice.roomLeaguePointsByRoom as PersistedStore['roomLeaguePointsByRoom']) ?? {},
      roomLeagueHistory:
        (roomsSlice.roomLeagueHistory as PersistedStore['roomLeagueHistory']) ?? [],
      activeGameIdByRoom:
        (roomsSlice.activeGameIdByRoom as PersistedStore['activeGameIdByRoom']) ?? {},
      activeEventByRoom:
        (roomsSlice.activeEventByRoom as PersistedStore['activeEventByRoom']) ?? {},
      giftCatalog: (catalogSlice.giftCatalog as PersistedStore['giftCatalog']) ?? [],
      giftEvents: (catalogSlice.giftEvents as PersistedStore['giftEvents']) ?? [],
      walletTransactionsByUser:
        (economySlice.walletTransactionsByUser as PersistedStore['walletTransactionsByUser']) ?? {},
      friendships: (socialSlice.friendships as PersistedStore['friendships']) ?? [],
      directMessages: (socialSlice.directMessages as PersistedStore['directMessages']) ?? [],
      notificationsByUser:
        (socialSlice.notificationsByUser as PersistedStore['notificationsByUser']) ?? {},
      recentOpponentsByUser:
        (socialSlice.recentOpponentsByUser as PersistedStore['recentOpponentsByUser']) ?? {},
      blockedUidsByUser:
        (socialSlice.blockedUidsByUser as PersistedStore['blockedUidsByUser']) ?? {},
      reports: (moderationSlice.reports as PersistedStore['reports']) ?? [],
      auditLogs: (moderationSlice.auditLogs as PersistedStore['auditLogs']) ?? [],
      activityLogs: (moderationSlice.activityLogs as PersistedStore['activityLogs']) ?? [],
      gamesById: (gamesSlice.gamesById as PersistedStore['gamesById']) ?? {},
      votingMatches: (gamesSlice.votingMatches as PersistedStore['votingMatches']) ?? {},
      matchVotes: (gamesSlice.matchVotes as PersistedStore['matchVotes']) ?? [],
      lastMatchSyncAt:
        typeof gamesSlice.lastMatchSyncAt === 'number' ? gamesSlice.lastMatchSyncAt : 0,
      feedPosts: (feedSlice.feedPosts as PersistedStore['feedPosts']) ?? [],
      feedStories: (feedSlice.feedStories as PersistedStore['feedStories']) ?? [],
      savedPostIdsByUser:
        (feedSlice.savedPostIdsByUser as PersistedStore['savedPostIdsByUser']) ?? {},
      userProgressByUser:
        (progressSlice.userProgressByUser as PersistedStore['userProgressByUser']) ?? {},
      achievementOverrides:
        (progressSlice.achievementOverrides as PersistedStore['achievementOverrides']) ?? {},
      agentsById:
        (gemsAgentsSlice.agentsById as PersistedStore['agentsById']) ?? {},
      gemCodesById:
        (gemsAgentsSlice.gemCodesById as PersistedStore['gemCodesById']) ?? {},
      agentLedgerByAgentId:
        (gemsAgentsSlice.agentLedgerByAgentId as PersistedStore['agentLedgerByAgentId']) ?? {},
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

let pendingStoreDirty = false;
let pendingStoreGetter: (() => PersistedStore) | null = null;
let flushInProgress = false;
let mongoDebounceTimer: NodeJS.Timeout | null = null;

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
        idempotencyKeys: target.idempotencyKeys.slice(-1500),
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
        roomLeagueConfig: target.roomLeagueConfig ?? null,
        roomLeaguePointsByRoom: target.roomLeaguePointsByRoom ?? {},
        roomLeagueHistory: (target.roomLeagueHistory ?? []).slice(0, 50),
        activeGameIdByRoom: target.activeGameIdByRoom,
        activeEventByRoom: target.activeEventByRoom ?? {},
      },
    },
    {
      _id: 'catalog',
      updatedAt: now,
      payload: {
        giftCatalog: target.giftCatalog,
        giftEvents: target.giftEvents.slice(-250),
        storeCosmetics: target.storeCosmetics ?? [],
        storeThemes: target.storeThemes ?? [],
        storeVipPackages: target.storeVipPackages ?? [],
        deletedCosmeticIds: target.deletedCosmeticIds ?? [],
        deletedThemeIds: target.deletedThemeIds ?? [],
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
        directMessages: target.directMessages.slice(-400),
        notificationsByUser: target.notificationsByUser,
        recentOpponentsByUser: target.recentOpponentsByUser ?? {},
        blockedUidsByUser: target.blockedUidsByUser ?? {},
      },
    },
    {
      _id: 'moderation',
      updatedAt: now,
      payload: {
        reports: target.reports.slice(-250),
        auditLogs: target.auditLogs.slice(-250),
        activityLogs: (target.activityLogs ?? []).slice(0, 1000),
      },
    },
    {
      _id: 'games',
      updatedAt: now,
      payload: {
        gamesById: target.gamesById,
        votingMatches: target.votingMatches ?? {},
        matchVotes: target.matchVotes ?? [],
        lastMatchSyncAt: target.lastMatchSyncAt ?? 0,
      },
    },
    {
      _id: 'feed',
      updatedAt: now,
      payload: {
        // Posts & reels are permanent — never auto-expired
        feedPosts: (target.feedPosts ?? []).slice(0, 500),
        feedStories: (target.feedStories ?? [])
          .filter((s) => s.expiresAt > now)
          .slice(0, 120),
        savedPostIdsByUser: target.savedPostIdsByUser ?? {},
      },
    },
    {
      _id: 'progress',
      updatedAt: now,
      payload: {
        userProgressByUser: target.userProgressByUser ?? {},
        achievementOverrides: target.achievementOverrides ?? {},
      },
    },
    {
      _id: 'gems_agents',
      updatedAt: now,
      payload: {
        agentsById: target.agentsById ?? {},
        gemCodesById: target.gemCodesById ?? {},
        agentLedgerByAgentId: target.agentLedgerByAgentId ?? {},
      },
    },
  ];
}

async function flushPendingToMongo(): Promise<void> {
  if (flushInProgress || !db || !connected) return;
  flushInProgress = true;

  try {
    while (pendingStoreDirty && pendingStoreGetter && db && connected) {
      pendingStoreDirty = false;
      const storeRef = pendingStoreGetter();
      // Write bounded slices directly without full-store structuredClone() to avoid 2x-3x RAM spikes
      const slices = buildSlices(storeRef);
      const stateCol = db.collection<StateSliceDoc>(STATE_COLLECTION);
      for (const doc of slices) {
        await stateCol.replaceOne({ _id: doc._id }, doc, { upsert: true });
      }

      const now = Date.now();
      const roomIds = Object.keys(storeRef.messagesByRoom || {});
      const msgCol = db.collection<RoomMessagesDoc>(ROOM_MESSAGES_COLLECTION);
      if (roomIds.length > 0) {
        const BATCH_SIZE = 20;
        for (let i = 0; i < roomIds.length; i += BATCH_SIZE) {
          const batchIds = roomIds.slice(i, i + BATCH_SIZE);
          const msgOps: AnyBulkWriteOperation<RoomMessagesDoc>[] = batchIds.map((roomId) => ({
            replaceOne: {
              filter: { _id: roomId },
              replacement: {
                _id: roomId,
                messages: (storeRef.messagesByRoom[roomId] || []).slice(-150),
                updatedAt: now,
              },
              upsert: true,
            },
          }));
          await msgCol.bulkWrite(msgOps, { ordered: false });
        }
        await msgCol.deleteMany({ _id: { $nin: roomIds } });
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

export function queueSaveStoreToMongo(getStore: () => PersistedStore): void {
  if (!db || !connected) return;
  pendingStoreGetter = getStore;
  pendingStoreDirty = true;
  if (mongoDebounceTimer) return;
  mongoDebounceTimer = setTimeout(() => {
    mongoDebounceTimer = null;
    void flushPendingToMongo();
  }, 1500);
  mongoDebounceTimer.unref?.();
}

export async function saveStoreToMongoNow(getStore: () => PersistedStore): Promise<void> {
  if (mongoDebounceTimer) {
    clearTimeout(mongoDebounceTimer);
    mongoDebounceTimer = null;
  }
  if (!db || !connected) return;
  pendingStoreGetter = getStore;
  pendingStoreDirty = true;
  await flushPendingToMongo();
}

export async function saveMediaToMongo(
  urlPath: string,
  source: Buffer | string,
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
      const inputStream =
        typeof source === 'string' ? fs.createReadStream(source) : Readable.from(source);
      inputStream
        .on('error', (err: unknown) => reject(err))
        .pipe(uploadStream)
        .on('finish', () => resolve())
        .on('error', (err: unknown) => reject(err));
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

export interface MongoMediaMeta {
  fileId: ObjectId;
  length: number;
  contentType: string;
}

export async function findMediaMetaFromMongo(urlPath: string): Promise<MongoMediaMeta | null> {
  if (!db || !mediaBucket || !connected) return null;
  try {
    const files = await mediaBucket
      .find({ filename: urlPath })
      .sort({ uploadDate: -1 })
      .limit(1)
      .toArray();
    if (files.length === 0) return null;

    const fileDoc = files[0];
    const contentType =
      typeof fileDoc.metadata?.contentType === 'string'
        ? fileDoc.metadata.contentType
        : 'application/octet-stream';
    return {
      fileId: fileDoc._id,
      length: typeof fileDoc.length === 'number' ? fileDoc.length : 0,
      contentType,
    };
  } catch (err) {
    console.error(
      '[MongoDB] Failed to inspect media metadata:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

export function openMediaDownloadStream(
  fileId: ObjectId,
  range?: { start: number; end: number }
): Readable | null {
  if (!db || !mediaBucket || !connected) return null;
  if (range) {
    // GridFSBucketReadStream `end` option is exclusive
    return mediaBucket.openDownloadStream(fileId, {
      start: range.start,
      end: range.end + 1,
    });
  }
  return mediaBucket.openDownloadStream(fileId);
}

export async function hasMediaInMongo(urlPath: string): Promise<boolean> {
  const meta = await findMediaMetaFromMongo(urlPath);
  return meta !== null;
}

export async function closeMongo(): Promise<void> {
  if (mongoDebounceTimer) {
    clearTimeout(mongoDebounceTimer);
    mongoDebounceTimer = null;
  }
  try {
    if (pendingStoreDirty && pendingStoreGetter) {
      await flushPendingToMongo();
    }
    if (client) {
      await client.close();
      client = null;
    }
  } catch {
    // Ignore close errors
  } finally {
    pendingStoreGetter = null;
    pendingStoreDirty = false;
    connected = false;
    db = null;
    mediaBucket = null;
  }
}
