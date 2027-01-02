import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  SAWTNA_NEWS_AVATAR,
  SAWTNA_NEWS_NAME,
  SAWTNA_NEWS_UID,
  SAWTNA_NEWS_VERIFY_BADGE,
  isOriginalSportsCoverUrl,
  type NewsFeedItem,
} from './newsFeedService.ts';
import type {
  AchievementConfigItem,
  AchievementRewardOverride,
  AchievementStatus,
  AdminAgentsOverview,
  AgentLedgerEntry,
  AgentLedgerKind,
  AgentPortalPayload,
  AgentProfile,
  AppNotification,
  AuditLogEntry,
  AudioConnectionStatus,
  CosmeticCategory,
  CosmeticItem,
  CurrencySourceSummaryItem,
  CurrencyType,
  DailyTaskStatus,
  DirectMessage,
  DominoMatchMode,
  FeedComment,
  FeedMediaKind,
  FeedPost,
  FeedStory,
  FriendshipRecord,
  GameChatMessage,
  GemRechargeCode,
  GiftEvent,
  GiftItem,
  LookupUserPreview,
  MatchSummaryResult,
  MemberActivityCategory,
  MemberActivityEntry,
  MicRequestItem,
  ModerationReport,
  ModerationReportTargetType,
  ModeratorPermission,
  OnlineGameInvite,
  ProgressionSnapshot,
  PublicAgentInfo,
  PublicUserGiftSummary,
  PublicUserProfile,
  RecentOpponent,
  ReportContextMessage,
  ReportEvidence,
  RoomCategory,
  RoomCustomSound,
  RoomEventState,
  RoomEventType,
  RoomGamePlayer,
  RoomGameState,
  RoomGameType,
  RoomLanguage,
  GameLeagueConfig,
  GameLeagueHistoryEntry,
  GameLeagueHistoryWinner,
  GameLeaguePlayerStats,
  GameLeagueSnapshot,
  GameLeagueStandingEntry,
  RoomLeagueConfig,
  RoomLeagueHistoryEntry,
  RoomLeagueHistoryWinner,
  RoomLeagueSnapshot,
  RoomLeagueStandingEntry,
  RoomMemberInfo,
  RoomMessage,
  RoomPkBattleEvent,
  RoomPrivacy,
  RoomThemeItem,
  RoomWheelEvent,
  SoundboardCategory,
  RoomBoxesEvent,
  UserCurrencyAuditResponse,
  UserCurrencySourceBreakdown,
  UserProfile,
  UserProgressState,
  VipPackage,
  VoiceRoom,
  RoomMicLayout,
  RoomRolePermissions,
  VotingMatch,
  VotingMatchOutcome,
  VotingMatchStatus,
  VotingMatchWithMyVote,
  MatchVote,
  TukTukShoveState,
  WalletTransaction,
} from '../src/types.ts';
import {
  applyTukTukLaunch,
  createInitialTukTukState,
  pickTukTukBotLaunch,
  stepTukTukPhysics,
} from '../src/game-engine/tukTukEngine.ts';
import type { SyncedFixture } from './matchSync.ts';
import { GIFT_REGISTRY } from '../src/data/giftRegistry.ts';
import {
  buildEmptySeats,
  COMMUNITY_USERS,
  createDefaultGuestUser,
  createInitialFriendships,
  createInitialNotifications,
  INITIAL_DIRECT_MESSAGES,
  INITIAL_MESSAGES_BY_ROOM,
  INITIAL_ROOMS,
  INITIAL_WALLET_TRANSACTIONS,
} from '../src/data/seedData.ts';
import { ROOM_THEMES_CATALOG, VIP_PACKAGES } from '../src/data/themesRegistry.ts';
import {
  ALL_COSMETICS_CATALOG,
  TEMP_GIFT_FRAME_DURATION_MS,
  isValidStickerAssetUrl,
  resolveEffectiveAvatarFrame,
} from '../src/data/cosmeticsRegistry.ts';
import {
  MIN_LEVEL_FOR_MICS,
  ROOM_SEAT_TIERS,
  calculateRoomLevelFromXp,
  getInitialRoomProgressForSeats,
  getRoomLevelDef,
  getRoomSeatLimitError,
} from '../src/utils/roomLevels.ts';
import { MAX_USER_LEVEL, calculateUserLevelFromXp, clampUserXp, getXpForUserLevel } from '../src/utils/userLevels.ts';
import {
  ACHIEVEMENTS_CATALOG,
  DAILY_TASKS_CATALOG,
  getNextMidnightTimestamp,
  getUtcDayKey,
  resolveAchievementStage,
  type AchievementDefinition,
  type ProgressMetricKey,
} from '../src/utils/progressionRegistry.ts';
import { sanitizeReplyTarget } from '../src/utils/chatMessageHelpers.ts';
import { lockAllEmptySeatsInList, unlockAllSeatsInList } from '../src/utils/roomLogic.ts';
import {
  calculateGiftSplit,
  isUserPresentInRoom,
  resolveGiftSectionByValue,
} from '../src/utils/giftCatalogUtils.ts';
import {
  applyGameAction,
  buildMatchSummaryResult,
  createGameSession,
  createRoomGame,
  getEffectiveMaxPlayers,
  getGameArabicTitle,
  joinRoomGame,
  normalizeDominoMatchConfig,
  normalizeMaxPlayers,
  sanitizeGameForViewer,
  startRoomGame,
} from './gameEngines.ts';
import { isPracticeBotUid, PRACTICE_BOT_PLAYERS } from './gameBot.ts';
import {
  collectGiftUploadUrls,
  collectRoomUploadUrls,
  extractPersistableGiftChanges,
  mergeGiftCatalogSnapshots,
  mergeRoomsSnapshots,
} from '../src/utils/persistenceSync.ts';
import {
  initMongo,
  isMongoConnected,
  loadStoreFromMongo,
  queueSaveStoreToMongo,
  saveStoreToMongoNow,
} from './mongo.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'sawtna-store.json');

export const DEFAULT_PRIMARY_OWNER_EMAIL = 'zzam8160@gmail.com';
export const ADMIN_EMAILS = new Set([DEFAULT_PRIMARY_OWNER_EMAIL]);

function validateMediaUrlInput(raw: unknown): { valid: boolean; value?: string } {
  if (raw === undefined) return { valid: true, value: undefined };
  if (typeof raw !== 'string') return { valid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: '' };
  if (trimmed.length > 600 || /[\s\\]/.test(trimmed) || trimmed.includes('..')) {
    return { valid: false };
  }
  if (trimmed.startsWith('/')) {
    if (/^\/(uploads|assets|src\/assets)\/[a-zA-Z0-9_.\-\/]+$/.test(trimmed)) {
      return { valid: true, value: trimmed };
    }
    return { valid: false };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false };
  }
}

const DEFAULT_MOD_PERMISSIONS: ModeratorPermission[] = [
  'mute_speakers',
  'kick_users',
  'lock_seats',
  'manage_mic_requests',
  'manage_messages',
];

const ALL_MOD_PERMISSIONS: ModeratorPermission[] = [
  'mute_speakers',
  'kick_users',
  'ban_users',
  'lock_seats',
  'manage_mic_requests',
  'manage_messages',
  'edit_room',
];

export interface PersistedStore {
  primaryOwnerEmail?: string;
  users: Record<string, UserProfile>;
  userEmails: Record<string, string>;
  rooms: Record<string, VoiceRoom>;
  roomPasswordHashes: Record<string, string>;
  messagesByRoom: Record<string, RoomMessage[]>;
  giftCatalog: GiftItem[];
  categories: Exclude<RoomCategory, 'الكل'>[];
  giftEvents: GiftEvent[];
  walletTransactionsByUser: Record<string, WalletTransaction[]>;
  dailyClaimDates: Record<string, string>;
  friendships: FriendshipRecord[];
  directMessages: DirectMessage[];
  notificationsByUser: Record<string, AppNotification[]>;
  reports: ModerationReport[];
  auditLogs: AuditLogEntry[];
  activityLogs?: MemberActivityEntry[];
  gamesById: Record<string, RoomGameState>;
  activeGameIdByRoom: Record<string, string>;
  activeEventByRoom?: Record<string, RoomEventState>;
  secretWinningBoxByEventId?: Record<string, number>;
  gameChatByGameId?: Record<string, GameChatMessage[]>;
  onlineInvites?: OnlineGameInvite[];
  idempotencyKeys: string[];
  unlockedRoomsByUser: Record<string, string[]>;
  adminPasscodeHash?: string;
  userCredentials?: Record<
    string,
    {
      uid: string;
      email: string;
      passwordHash: string;
      createdAt: number;
    }
  >;
  deletedRoomIds?: string[];
  deletedGiftIds?: string[];
  storeCosmetics?: CosmeticItem[];
  storeThemes?: RoomThemeItem[];
  storeVipPackages?: VipPackage[];
  deletedCosmeticIds?: string[];
  deletedThemeIds?: string[];
  recentOpponentsByUser?: Record<string, RecentOpponent[]>;
  blockedUidsByUser?: Record<string, string[]>;
  feedPosts?: FeedPost[];
  feedStories?: FeedStory[];
  savedPostIdsByUser?: Record<string, string[]>;
  userProgressByUser?: Record<string, UserProgressState>;
  achievementOverrides?: Record<string, AchievementRewardOverride>;
  agentsById?: Record<string, AgentProfile>;
  gemCodesById?: Record<string, GemRechargeCode>;
  agentLedgerByAgentId?: Record<string, AgentLedgerEntry[]>;
  votingMatches?: Record<string, VotingMatch>;
  matchVotes?: MatchVote[];
  lastMatchSyncAt?: number;
  roomLeagueConfig?: RoomLeagueConfig;
  roomLeaguePointsByRoom?: Record<string, number>;
  roomLeagueHistory?: RoomLeagueHistoryEntry[];
  gameLeagueConfigs?: Partial<Record<RoomGameType, GameLeagueConfig>>;
  gameLeagueStatsByGame?: Partial<Record<RoomGameType, Record<string, GameLeaguePlayerStats>>>;
  gameLeagueHistoryByGame?: Partial<Record<RoomGameType, GameLeagueHistoryEntry[]>>;
}

const ADMIN_SESSION_TTL_MS = 30 * 60 * 1000;
const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || randomBytes(32).toString('hex');

function signAdminSession(uid: string, expiresAt: number): string {
  const payload = `${uid}:${expiresAt}`;
  const sig = createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('hex');
  return `${uid}.${expiresAt}.${sig}`;
}

function verifySecretConstantTime(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const candidate = scryptSync(password, salt, 32);
  const target = Buffer.from(keyHex, 'hex');
  if (candidate.length !== target.length) return false;
  return timingSafeEqual(candidate, target);
}

function createSeedStore(): PersistedStore {
  const guest = createDefaultGuestUser();

  const users: Record<string, UserProfile> = {
    [guest.uid]: guest,
  };
  for (const u of COMMUNITY_USERS) {
    users[u.uid] = {
      ...u,
      isAdmin: false,
      isPrimaryOwner: false,
      hasUnlimitedCoins: false,
      ownedThemes: ['theme_royal_spotlight', 'theme_velvet_oud', 'theme_violet_aurora'],
      favoriteRoomIds: [],
    };
  }

  const rooms: Record<string, VoiceRoom> = {};
  for (const r of INITIAL_ROOMS) {
    rooms[r.id] = r;
  }

  return {
    primaryOwnerEmail: DEFAULT_PRIMARY_OWNER_EMAIL,
    users,
    userEmails: {},
    rooms,
    roomPasswordHashes: {
      room_vip_private_club: hashPassword('1234'),
    },
    messagesByRoom: { ...INITIAL_MESSAGES_BY_ROOM },
    giftCatalog: [...GIFT_REGISTRY],
    categories: ['موسيقى وطرب', 'دردشة', 'ألعاب', 'شعر وثقافة', 'تقنية وريادة'],
    giftEvents: [],
    walletTransactionsByUser: {
      [guest.uid]: [...INITIAL_WALLET_TRANSACTIONS],
    },
    dailyClaimDates: {},
    friendships: createInitialFriendships(guest.uid),
    directMessages: [...INITIAL_DIRECT_MESSAGES],
    notificationsByUser: {
      [guest.uid]: createInitialNotifications(guest.uid),
    },
    reports: [
      {
        id: 'rep_seed_1',
        reporterId: 'member_faisal',
        reporterName: 'فيصل السبيعي',
        targetType: 'room',
        targetId: 'room_vip_private_club',
        targetLabel: 'نادي كبار الشخصيات المغلق',
        roomId: 'room_vip_private_club',
        reason: 'مراجعة عنوان الغرفة والوصف للتأكد من المطابقة',
        status: 'open',
        createdAt: Date.now() - 1000 * 60 * 35,
      },
    ],
    auditLogs: [
      {
        id: 'audit_seed_1',
        actorUid: 'system',
        actorName: 'نظام صَوتنا',
        action: 'تأسيس المنصة',
        target: 'نظام الغرف والألعاب صَوتنا',
        createdAt: Date.now() - 1000 * 60 * 120,
      },
    ],
    activityLogs: [],
    gamesById: {},
    activeGameIdByRoom: {},
    activeEventByRoom: {},
    secretWinningBoxByEventId: {},
    gameChatByGameId: {},
    onlineInvites: [],
    idempotencyKeys: [],
    unlockedRoomsByUser: {},
    userCredentials: {},
    deletedRoomIds: [],
    deletedGiftIds: [],
    blockedUidsByUser: {},
    feedPosts: [],
    feedStories: [],
    savedPostIdsByUser: {},
    userProgressByUser: {},
    agentsById: {},
    gemCodesById: {},
    agentLedgerByAgentId: {},
    votingMatches: {},
    matchVotes: [],
    lastMatchSyncAt: 0,
  };
}

class SawtnaStore {
  private data: PersistedStore;
  private saveTimer: NodeJS.Timeout | null = null;
  private idempotencySet: Set<string>;
  private adminPinAttempts = new Map<string, { count: number; resetAt: number }>();
  private loginAttempts = new Map<string, { count: number; resetAt: number }>();
  private activityListener: ((entry: MemberActivityEntry) => void) | null = null;

  constructor() {
    this.data = this.loadFromDisk();
    this.idempotencySet = new Set(this.data.idempotencyKeys);
  }

  setActivityListener(listener: ((entry: MemberActivityEntry) => void) | null): void {
    this.activityListener = listener;
  }

  private clearRoomPresence(room: VoiceRoom): boolean {
    let changed = false;
    if (room.listeners.length > 0 || room.listenerCount !== 0) {
      room.listeners = [];
      room.listenerCount = 0;
      changed = true;
    }
    room.seats = room.seats.map((s) => {
      if (!s.occupiedByUid) return s;
      changed = true;
      return {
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
      };
    });
    if (room.members) {
      room.members = room.members.map((m) =>
        m.audioStatus !== 'disconnected' ? { ...m, audioStatus: 'disconnected' } : m
      );
    }
    return changed;
  }

  private normalizeRoom(room: VoiceRoom): VoiceRoom {
    const rawSeats = typeof room.maxSeats === 'number' && Number.isFinite(room.maxSeats)
      ? Math.max(0, Math.min(12, Math.floor(room.maxSeats)))
      : 0;
    const seatMin = getInitialRoomProgressForSeats(rawSeats);
    const existingXp = typeof room.roomXp === 'number' ? room.roomXp : room.giftCoinsTotal ?? 0;
    const effectiveXp = rawSeats > 0 ? Math.max(seatMin.roomXp, existingXp) : existingXp;
    const levelInfo = calculateRoomLevelFromXp(effectiveXp);
    const uniqueListeners: UserProfile[] = [];
    const seen = new Set<string>();
    for (const l of room.listeners ?? []) {
      if (l?.uid && !seen.has(l.uid)) {
        seen.add(l.uid);
        uniqueListeners.push(l);
      }
    }
    const clampedSeatsList = (room.seats ?? []).filter((s) => s.seatIndex < rawSeats);
    const seats = rawSeats === 0
      ? []
      : clampedSeatsList.length === rawSeats
        ? clampedSeatsList
        : buildEmptySeats(rawSeats, clampedSeatsList);
    return {
      ...room,
      maxSeats: rawSeats,
      seats,
      listeners: uniqueListeners,
      listenerCount: uniqueListeners.length,
      roomLevel: room.roomLevel ? Math.max(room.roomLevel, levelInfo.level) : levelInfo.level,
      roomXp: effectiveXp,
      maxListeners:
        room.maxListeners ??
        Math.max(levelInfo.maxListenersAllowed, uniqueListeners.length + 10),
      micAccessMode: room.micAccessMode ?? 'open',
      micLayout: room.micLayout ?? 'default',
      rolePermissions: room.rolePermissions ?? {
        co_owner: [...ALL_MOD_PERMISSIONS],
        moderator: [...DEFAULT_MOD_PERMISSIONS],
      },
      isPermanent: room.isPermanent ?? true,
    };
  }

  private normalizeLoadedStore(parsed: PersistedStore): PersistedStore {
    parsed.primaryOwnerEmail =
      (parsed.primaryOwnerEmail || DEFAULT_PRIMARY_OWNER_EMAIL).trim().toLowerCase() ||
      DEFAULT_PRIMARY_OWNER_EMAIL;
    ADMIN_EMAILS.clear();
    ADMIN_EMAILS.add(parsed.primaryOwnerEmail);
    parsed.userEmails = parsed.userEmails ?? {};
    // Remove duplicate seeded placeholder admin account so ONLY the real owner email account is admin
    if (parsed.users['admin_zzam']) {
      delete parsed.users['admin_zzam'];
    }
    if (parsed.userEmails['admin_zzam']) {
      delete parsed.userEmails['admin_zzam'];
    }
    for (const [uid, u] of Object.entries(parsed.users)) {
      const email = (parsed.userEmails[uid] || u.email || '').trim().toLowerCase();
      const isOwner = Boolean(email) && email === parsed.primaryOwnerEmail;
      if (isOwner) {
        u.isAdmin = true;
        u.isPrimaryOwner = true;
        u.hasUnlimitedCoins = true;
        u.vipTier = 'royal';
        u.isBanned = false;
        u.userCode = '1';
        u.ownedThemes = ROOM_THEMES_CATALOG.map((t) => t.id);
      } else {
        u.isAdmin = false;
        u.isPrimaryOwner = false;
        u.hasUnlimitedCoins = false;
      }
    }
    parsed.votingMatches = parsed.votingMatches ?? {};
    parsed.matchVotes = Array.isArray(parsed.matchVotes) ? parsed.matchVotes : [];
    parsed.lastMatchSyncAt = typeof parsed.lastMatchSyncAt === 'number' ? parsed.lastMatchSyncAt : 0;
    for (const id of Object.keys(parsed.rooms)) {
      parsed.rooms[id] = this.normalizeRoom(parsed.rooms[id]);
    }
    // Merge updated GIFT_REGISTRY into persisted catalog while preserving admin edits and custom gifts
    const existingById = new Map((parsed.giftCatalog ?? []).map((g) => [g.id, g]));
    const registryIds = new Set(GIFT_REGISTRY.map((g) => g.id));
    const mergedCatalog: GiftItem[] = GIFT_REGISTRY.map((regGift) => {
      const saved = existingById.get(regGift.id);
      if (!saved) return regGift;
      return {
        ...regGift,
        name: saved.name || regGift.name,
        subtitle: saved.subtitle ?? regGift.subtitle,
        price: typeof saved.price === 'number' && saved.price > 0 ? saved.price : regGift.price,
        currency:
          saved.currency === 'gems' || saved.currency === 'coins'
            ? saved.currency
            : regGift.currency,
        tier: saved.tier || regGift.tier,
        displayMode: saved.displayMode || regGift.displayMode,
        accentHex: saved.accentHex || regGift.accentHex,
        imageUrl: saved.imageUrl !== undefined ? saved.imageUrl : regGift.imageUrl,
        videoUrl: saved.videoUrl !== undefined ? saved.videoUrl : regGift.videoUrl,
        enabled: saved.enabled !== false,
      };
    });
    const deletedGiftSet = new Set(parsed.deletedGiftIds ?? []);
    for (const saved of parsed.giftCatalog ?? []) {
      if (!registryIds.has(saved.id) && !deletedGiftSet.has(saved.id)) {
        mergedCatalog.push(saved);
      }
    }
    parsed.giftCatalog = mergedCatalog;
    parsed.deletedRoomIds = parsed.deletedRoomIds ?? [];
    parsed.deletedGiftIds = parsed.deletedGiftIds ?? [];
    parsed.deletedCosmeticIds = parsed.deletedCosmeticIds ?? [];
    parsed.deletedThemeIds = parsed.deletedThemeIds ?? [];
    parsed.recentOpponentsByUser = parsed.recentOpponentsByUser ?? {};
    parsed.blockedUidsByUser =
      parsed.blockedUidsByUser && typeof parsed.blockedUidsByUser === 'object'
        ? parsed.blockedUidsByUser
        : {};
    parsed.feedPosts = Array.isArray(parsed.feedPosts) ? parsed.feedPosts : [];
    parsed.feedStories = Array.isArray(parsed.feedStories) ? parsed.feedStories : [];
    parsed.savedPostIdsByUser =
      parsed.savedPostIdsByUser && typeof parsed.savedPostIdsByUser === 'object'
        ? parsed.savedPostIdsByUser
        : {};
    parsed.userProgressByUser = parsed.userProgressByUser ?? {};
    parsed.achievementOverrides =
      parsed.achievementOverrides && typeof parsed.achievementOverrides === 'object'
        ? parsed.achievementOverrides
        : {};
    parsed.agentsById =
      parsed.agentsById && typeof parsed.agentsById === 'object' ? parsed.agentsById : {};
    parsed.gemCodesById =
      parsed.gemCodesById && typeof parsed.gemCodesById === 'object' ? parsed.gemCodesById : {};
    parsed.agentLedgerByAgentId =
      parsed.agentLedgerByAgentId && typeof parsed.agentLedgerByAgentId === 'object'
        ? parsed.agentLedgerByAgentId
        : {};
    for (const u of Object.values(parsed.users)) {
      u.level = Math.min(MAX_USER_LEVEL, Math.max(1, Math.floor(Number(u.level) || 1)));
      if (typeof u.userXp !== 'number' || !Number.isFinite(u.userXp)) {
        u.userXp = getXpForUserLevel(u.level);
      } else {
        u.userXp = clampUserXp(u.userXp);
      }
      u.gems = Math.max(0, Math.floor(Number(u.gems) || 0));
    }

    // Reserve referral ID '1' exclusively for the primary owner (zzam8160@gmail.com)
    let maxCode = 100000;
    const usedCodes = new Set<string>(['1']);
    for (const u of Object.values(parsed.users)) {
      const uEmail = (parsed.userEmails?.[u.uid] || u.email || '').trim().toLowerCase();
      const isPrimary = Boolean(uEmail) && uEmail === parsed.primaryOwnerEmail;
      if (isPrimary) {
        u.userCode = '1';
        continue;
      }
      const n = Number(u.userCode);
      if (Number.isInteger(n) && n >= 100001 && !usedCodes.has(String(n))) {
        usedCodes.add(String(n));
        if (n > maxCode) maxCode = n;
      } else {
        u.userCode = undefined;
      }
    }
    for (const u of Object.values(parsed.users)) {
      if (!u.userCode) {
        maxCode += 1;
        u.userCode = String(maxCode);
        usedCodes.add(u.userCode);
      }
    }

    // Merge live store cosmetics catalog preserving admin edits and custom items
    const deletedCosmeticSet = new Set(parsed.deletedCosmeticIds);
    const savedCosmeticsMap = new Map((parsed.storeCosmetics ?? []).map((c) => [c.id, c]));
    const defaultCosmeticIds = new Set(ALL_COSMETICS_CATALOG.map((c) => c.id));
    const mergedCosmetics: CosmeticItem[] = [];
    for (const def of ALL_COSMETICS_CATALOG) {
      if (deletedCosmeticSet.has(def.id)) continue;
      const saved = savedCosmeticsMap.get(def.id);
      mergedCosmetics.push(saved ? { ...def, ...saved } : { ...def, enabled: def.enabled !== false });
    }
    for (const saved of parsed.storeCosmetics ?? []) {
      if (!defaultCosmeticIds.has(saved.id) && !deletedCosmeticSet.has(saved.id)) {
        mergedCosmetics.push(saved);
      }
    }
    parsed.storeCosmetics = mergedCosmetics;

    // Merge live room themes catalog preserving admin edits and custom items
    const deletedThemeSet = new Set(parsed.deletedThemeIds);
    const savedThemesMap = new Map((parsed.storeThemes ?? []).map((t) => [t.id, t]));
    const defaultThemeIds = new Set(ROOM_THEMES_CATALOG.map((t) => t.id));
    const mergedThemes: RoomThemeItem[] = [];
    for (const def of ROOM_THEMES_CATALOG) {
      if (deletedThemeSet.has(def.id)) continue;
      const saved = savedThemesMap.get(def.id);
      mergedThemes.push(saved ? { ...def, ...saved } : { ...def, enabled: def.enabled !== false });
    }
    for (const saved of parsed.storeThemes ?? []) {
      if (!defaultThemeIds.has(saved.id) && !deletedThemeSet.has(saved.id)) {
        mergedThemes.push(saved);
      }
    }
    parsed.storeThemes = mergedThemes;

    const savedVipMap = new Map((parsed.storeVipPackages ?? []).map((v) => [v.id, v]));
    parsed.storeVipPackages = VIP_PACKAGES.map((pkg) => {
      const saved = savedVipMap.get(pkg.id);
      if (!saved) return { ...pkg, currency: pkg.currency === 'gems' ? 'gems' : 'coins' };
      return {
        ...pkg,
        priceCoins:
          typeof saved.priceCoins === 'number' && Number.isSafeInteger(saved.priceCoins) && saved.priceCoins >= 0
            ? saved.priceCoins
            : pkg.priceCoins,
        currency: saved.currency === 'gems' ? 'gems' : 'coins',
      };
    });

    const nowTs = Date.now();
    const defaultLeagueConfig: RoomLeagueConfig = {
      title: 'دوري الغرف الملكي',
      roundNumber: 1,
      prizesGems: [5000, 3000, 1500],
      roundStartedAt: nowTs,
      roundEndsAt: this.getNextFridayMidnightMs(nowTs),
      updatedAt: nowTs,
    };
    const rawCfg = parsed.roomLeagueConfig;
    const rawPrizes = Array.isArray(rawCfg?.prizesGems) ? rawCfg.prizesGems : defaultLeagueConfig.prizesGems;
    const safeStartedAt =
      typeof rawCfg?.roundStartedAt === 'number' && rawCfg.roundStartedAt > 0 ? rawCfg.roundStartedAt : nowTs;
    const safeEndsAt =
      typeof rawCfg?.roundEndsAt === 'number' && rawCfg.roundEndsAt > 0
        ? rawCfg.roundEndsAt
        : this.getNextFridayMidnightMs(nowTs);
    parsed.roomLeagueConfig = {
      title: typeof rawCfg?.title === 'string' && rawCfg.title.trim() ? rawCfg.title.trim().slice(0, 60) : defaultLeagueConfig.title,
      roundNumber: typeof rawCfg?.roundNumber === 'number' && rawCfg.roundNumber >= 1 ? Math.floor(rawCfg.roundNumber) : 1,
      prizesGems: [
        Math.max(0, Math.floor(Number(rawPrizes[0]) || 0)),
        Math.max(0, Math.floor(Number(rawPrizes[1]) || 0)),
        Math.max(0, Math.floor(Number(rawPrizes[2]) || 0)),
      ],
      roundStartedAt: safeStartedAt,
      roundEndsAt: safeEndsAt,
      updatedAt: typeof rawCfg?.updatedAt === 'number' && rawCfg.updatedAt > 0 ? rawCfg.updatedAt : nowTs,
    };
    parsed.roomLeaguePointsByRoom =
      parsed.roomLeaguePointsByRoom && typeof parsed.roomLeaguePointsByRoom === 'object'
        ? parsed.roomLeaguePointsByRoom
        : {};
    parsed.roomLeagueHistory = Array.isArray(parsed.roomLeagueHistory) ? parsed.roomLeagueHistory.slice(0, 50) : [];

    parsed.idempotencyKeys = parsed.idempotencyKeys ?? [];
    parsed.userCredentials = parsed.userCredentials ?? {};
    parsed.onlineInvites = parsed.onlineInvites ?? [];
    parsed.gameChatByGameId = parsed.gameChatByGameId ?? {};

    const validGameTypes = new Set<string>(['domino', 'snakes_ladders', 'chess', 'uno', 'tuk_tuk_shove']);
    const cleanedGames: Record<string, RoomGameState> = {};
    for (const [gid, g] of Object.entries(parsed.gamesById ?? {})) {
      if (g && validGameTypes.has(g.gameType)) {
        cleanedGames[gid] = {
          ...g,
          scope: g.scope ?? (g.roomId ? 'room' : 'online'),
        };
      }
    }
    parsed.gamesById = cleanedGames;
    const nextActiveByRoom: Record<string, string> = {};
    for (const [rid, gid] of Object.entries(parsed.activeGameIdByRoom ?? {})) {
      if (cleanedGames[gid]) {
        nextActiveByRoom[rid] = gid;
      }
    }
    parsed.activeGameIdByRoom = nextActiveByRoom;
    for (const room of Object.values(parsed.rooms)) {
      this.clearRoomPresence(room);
    }
    for (const user of Object.values(parsed.users)) {
      if (user.currentRoomId) {
        user.currentRoomId = null;
        user.currentRoomTitle = null;
      }
    }
    parsed.activityLogs = Array.isArray(parsed.activityLogs)
      ? parsed.activityLogs.slice(0, 1000)
      : [];
    return parsed;
  }

  private loadFromDisk(): PersistedStore {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as PersistedStore;
        if (parsed && parsed.rooms && parsed.users) {
          return this.normalizeLoadedStore(parsed);
        }
      }
    } catch {
      // Fallback to fresh seed store if file is unreadable
    }
    const seed = createSeedStore();
    this.persistToDiskSync(seed);
    return seed;
  }

  private diskSaveInFlight = false;
  private diskSaveQueued = false;

  private persistToDiskSync(target: PersistedStore = this.data): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target), 'utf8');
      fs.renameSync(tmp, STORE_FILE);
    } catch {
      // Ignore write error in read-only environments
    }
  }

  private async persistToDiskAsync(): Promise<void> {
    if (this.diskSaveInFlight) {
      this.diskSaveQueued = true;
      return;
    }
    this.diskSaveInFlight = true;
    try {
      do {
        this.diskSaveQueued = false;
        if (!fs.existsSync(DATA_DIR)) {
          await fs.promises.mkdir(DATA_DIR, { recursive: true });
        }
        const tmp = `${STORE_FILE}.tmp`;
        await fs.promises.writeFile(tmp, JSON.stringify(this.data), 'utf8');
        await fs.promises.rename(tmp, STORE_FILE);
      } while (this.diskSaveQueued);
    } catch {
      // Ignore write error in read-only environments
    } finally {
      this.diskSaveInFlight = false;
    }
  }

  private persistNow(target: PersistedStore = this.data): void {
    this.pruneTransientState();
    if (target === this.data) {
      void this.persistToDiskAsync();
    } else {
      this.persistToDiskSync(target);
    }
    if (isMongoConnected()) {
      queueSaveStoreToMongo(() => target);
    }
  }

  async initPersistence(): Promise<void> {
    const mongoReady = await initMongo();
    if (!mongoReady) {
      this.pruneTransientState();
      return;
    }

    const remoteStore = await loadStoreFromMongo();
    if (remoteStore && remoteStore.rooms && remoteStore.users) {
      this.data = this.normalizeLoadedStore(remoteStore);
      this.pruneTransientState();
      this.idempotencySet = new Set(this.data.idempotencyKeys);
      this.persistToDiskSync(this.data);
      console.log('[MongoDB] Loaded persisted application state from MongoDB');
    } else {
      this.pruneTransientState();
      await saveStoreToMongoNow(() => this.data);
      console.log('[MongoDB] Initialized new MongoDB database with seed data');
    }
  }

  async flushPersistence(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.pruneTransientState();
    this.data.idempotencyKeys = Array.from(this.idempotencySet).slice(-2000);
    this.persistToDiskSync(this.data);
    if (isMongoConnected()) {
      await saveStoreToMongoNow(() => this.data);
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.data.idempotencyKeys = Array.from(this.idempotencySet).slice(-1500);
      this.persistNow();
    }, 1200);
    this.saveTimer.unref?.();
  }

  private lastPruneAt = 0;

  pruneIfDue(): void {
    this.pruneTransientState();
  }

  private pruneTransientState(): void {
    const now = Date.now();
    if (now - this.lastPruneAt < 60_000) return;
    this.lastPruneAt = now;

    // Remove finished games older than 20 minutes (or finished room games older than 2 hours)
    // and abandoned waiting games older than 4 hours
    const activeRoomGameIds = new Set(Object.values(this.data.activeGameIdByRoom || {}));
    for (const [gid, game] of Object.entries(this.data.gamesById)) {
      if (!game) {
        delete this.data.gamesById[gid];
        if (this.data.gameChatByGameId) delete this.data.gameChatByGameId[gid];
        continue;
      }
      const ageMs = now - (game.updatedAt || game.createdAt || now);
      const isActiveRoomSlot = activeRoomGameIds.has(gid);
      const shouldRemoveFinished =
        game.status === 'finished' &&
        ((!isActiveRoomSlot && ageMs > 20 * 60_000) || ageMs > 2 * 60 * 60_000);
      const shouldRemoveAbandonedWaiting =
        game.status === 'waiting' && ageMs > 4 * 60 * 60_000;
      if (shouldRemoveFinished || shouldRemoveAbandonedWaiting) {
        delete this.data.gamesById[gid];
        if (this.data.gameChatByGameId) {
          delete this.data.gameChatByGameId[gid];
        }
        if (game.roomId && this.data.activeGameIdByRoom[game.roomId] === gid) {
          delete this.data.activeGameIdByRoom[game.roomId];
        }
      }
    }

    // Sweep any orphaned gameChatByGameId entries whose game no longer exists
    if (this.data.gameChatByGameId) {
      for (const gid of Object.keys(this.data.gameChatByGameId)) {
        if (!this.data.gamesById[gid]) {
          delete this.data.gameChatByGameId[gid];
        }
      }
    }

    // Cap direct messages list and logs to keep heap usage flat on 512MB instances
    if (this.data.directMessages && this.data.directMessages.length > 400) {
      this.data.directMessages = this.data.directMessages.slice(-400);
    }
    if (this.data.giftEvents && this.data.giftEvents.length > 250) {
      this.data.giftEvents = this.data.giftEvents.slice(-250);
    }
    if (this.data.reports && this.data.reports.length > 250) {
      this.data.reports = this.data.reports.slice(-250);
    }
    if (this.data.auditLogs && this.data.auditLogs.length > 250) {
      this.data.auditLogs = this.data.auditLogs.slice(-250);
    }
    if (this.data.activityLogs && this.data.activityLogs.length > 1000) {
      this.data.activityLogs = this.data.activityLogs.slice(0, 1000);
    }

    // Cap per-user notifications lists
    if (this.data.notificationsByUser) {
      for (const [uid, list] of Object.entries(this.data.notificationsByUser)) {
        if (Array.isArray(list) && list.length > 40) {
          this.data.notificationsByUser[uid] = list.slice(0, 40);
        }
      }
    }

    if (this.data.onlineInvites && this.data.onlineInvites.length > 100) {
      this.data.onlineInvites = this.data.onlineInvites
        .filter((inv) => inv.status === 'pending' || now - inv.createdAt < 30 * 60_000)
        .slice(-100);
    }

    for (const [key, rec] of this.adminPinAttempts.entries()) {
      if (rec.resetAt <= now) this.adminPinAttempts.delete(key);
    }
    for (const [key, rec] of this.loginAttempts.entries()) {
      if (rec.resetAt <= now) this.loginAttempts.delete(key);
    }
  }

  private consumeIdempotency(key?: string): boolean {
    if (!key) return true;
    if (this.idempotencySet.has(key)) return false;
    this.idempotencySet.add(key);
    if (this.idempotencySet.size > 1500) {
      const oldest = this.idempotencySet.values().next().value;
      if (oldest) this.idempotencySet.delete(oldest);
    }
    return true;
  }

  getPrimaryOwnerEmail(): string {
    return (this.data.primaryOwnerEmail || DEFAULT_PRIMARY_OWNER_EMAIL).toLowerCase();
  }

  isAppAdmin(uid: string): boolean {
    const u = this.data.users[uid];
    if (!u || u.isBanned) return false;
    const email = (this.data.userEmails[uid] ?? u.email ?? '').trim().toLowerCase();
    const primaryEmail = this.getPrimaryOwnerEmail();
    return Boolean(email) && email === primaryEmail;
  }

  private isPrimaryAdmin(uid: string): boolean {
    const u = this.data.users[uid];
    const primaryEmail = this.getPrimaryOwnerEmail();
    const email = (this.data.userEmails[uid] ?? u?.email ?? '').trim().toLowerCase();
    return Boolean(email) && email === primaryEmail;
  }

  private getPrimaryOwnerUid(): string | null {
    const primaryEmail = this.getPrimaryOwnerEmail();
    for (const [uid, u] of Object.entries(this.data.users)) {
      const email = (this.data.userEmails[uid] ?? u?.email ?? '').trim().toLowerCase();
      if (email && email === primaryEmail) return uid;
      if (u?.isPrimaryOwner) return uid;
    }
    return null;
  }

  isTrialDemoUser(uid: string): boolean {
    if (this.isAppAdmin(uid)) return false;
    const email = (this.data.userEmails[uid] ?? '').trim();
    return email.length === 0;
  }

  private allocateNextUserCode(): string {
    let maxCode = 100000;
    for (const u of Object.values(this.data.users)) {
      const n = Number(u.userCode);
      if (Number.isInteger(n) && n > maxCode) maxCode = n;
    }
    return String(maxCode + 1);
  }

  getStoreCosmeticsCatalog(includeDisabled = false): CosmeticItem[] {
    const list = this.data.storeCosmetics ?? ALL_COSMETICS_CATALOG;
    return includeDisabled ? list : list.filter((c) => c.enabled !== false);
  }

  getStoreThemesCatalog(includeDisabled = false): RoomThemeItem[] {
    const list = this.data.storeThemes ?? ROOM_THEMES_CATALOG;
    return includeDisabled ? list : list.filter((t) => t.enabled !== false);
  }

  getStoreVipPackagesCatalog(): VipPackage[] {
    const saved = this.data.storeVipPackages;
    if (Array.isArray(saved) && saved.length > 0) {
      return saved.map((pkg) => ({
        ...pkg,
        currency: pkg.currency === 'gems' ? 'gems' : 'coins',
      }));
    }
    return VIP_PACKAGES.map((pkg) => ({
      ...pkg,
      currency: pkg.currency === 'gems' ? 'gems' : 'coins',
    }));
  }

  private findLiveCosmetic(itemId?: string | null): CosmeticItem | undefined {
    if (!itemId) return undefined;
    return this.getStoreCosmeticsCatalog(true).find((c) => c.id === itemId);
  }

  private decorateUser(user: UserProfile): UserProfile {
    if (this.isPrimaryAdmin(user.uid)) {
      user.userCode = '1';
    } else if (!user.userCode || user.userCode === '1') {
      user.userCode = this.allocateNextUserCode();
    }
    const now = Date.now();
    if (
      user.tempAvatarFrameExpiresAt &&
      user.tempAvatarFrameExpiresAt <= now
    ) {
      user.tempAvatarFrameId = undefined;
      user.tempAvatarFrameExpiresAt = undefined;
    }
    const effectiveFrame = resolveEffectiveAvatarFrame(user, now);
    const isOwner = this.isPrimaryAdmin(user.uid);
    const isDemoAccount = this.isTrialDemoUser(user.uid);
    const allowFriendRoomFollow = user.allowFriendRoomFollow !== false;
    const allowFriendGameSpectate = user.allowFriendGameSpectate !== false;
    const gems = Math.max(0, Math.floor(Number(user.gems) || 0));
    const linkedAgent = this.findAgentByUid(user.uid);
    const isAgent = Boolean(linkedAgent && linkedAgent.isActive);
    const agentId = linkedAgent?.id;
    const clampedLevel = Math.min(MAX_USER_LEVEL, Math.max(1, Math.floor(Number(user.level) || 1)));
    user.level = clampedLevel;
    const normalizedXp =
      typeof user.userXp === 'number' && Number.isFinite(user.userXp)
        ? clampUserXp(user.userXp)
        : getXpForUserLevel(clampedLevel);
    user.userXp = normalizedXp;
    const equippedTitles = Array.isArray(user.equippedTitles)
      ? Array.from(new Set(user.equippedTitles.filter((t): t is string => typeof t === 'string' && t.trim().length > 0))).slice(0, 3)
      : [];
    if (!isOwner) {
      return {
        ...user,
        level: clampedLevel,
        gems,
        isAgent,
        agentId,
        userXp: normalizedXp,
        equippedAvatarFrame: effectiveFrame,
        equippedTitles,
        isPrimaryOwner: false,
        hasUnlimitedCoins: false,
        isDemoAccount,
        allowFriendRoomFollow,
        allowFriendGameSpectate,
      };
    }
    return {
      ...user,
      level: clampedLevel,
      gems,
      isAgent,
      agentId,
      userXp: normalizedXp,
      equippedAvatarFrame: effectiveFrame,
      equippedTitles,
      isAdmin: true,
      allowFriendRoomFollow,
      allowFriendGameSpectate,
      isPrimaryOwner: true,
      hasUnlimitedCoins: true,
      isDemoAccount: false,
      vipTier: 'royal',
      isBanned: false,
      ownedThemes: this.getStoreThemesCatalog(true).map((t) => t.id),
      ownedCosmetics: this.getStoreCosmeticsCatalog(true).map((c) => c.id),
    };
  }

  private decorateRoom(room: VoiceRoom): VoiceRoom {
    const now = Date.now();
    const uniqueListeners: UserProfile[] = [];
    const seen = new Set<string>();
    for (const l of room.listeners ?? []) {
      if (l?.uid && !seen.has(l.uid)) {
        seen.add(l.uid);
        const liveUser = this.data.users[l.uid] ?? l;
        uniqueListeners.push(this.decorateUser(liveUser));
      }
    }
    const hostUser = this.data.users[room.hostId];
    return {
      ...room,
      hostAvatarFrame: hostUser ? resolveEffectiveAvatarFrame(hostUser, now) : room.hostAvatarFrame,
      listenerCount: uniqueListeners.length,
      seats: room.seats.map((s) => {
        if (!s.occupiedByUid) {
          return {
            ...s,
            isPrimaryOwner: false,
            avatarFrame: undefined,
            tempAvatarFrameId: undefined,
            tempAvatarFrameExpiresAt: undefined,
            verifyBadge: undefined,
          };
        }
        const occupant = this.data.users[s.occupiedByUid];
        const hasActiveTemp = Boolean(
          occupant?.tempAvatarFrameId &&
            typeof occupant.tempAvatarFrameExpiresAt === 'number' &&
            occupant.tempAvatarFrameExpiresAt > now
        );
        return {
          ...s,
          isPrimaryOwner: this.isPrimaryAdmin(s.occupiedByUid),
          avatarFrame: occupant ? resolveEffectiveAvatarFrame(occupant, now) : s.avatarFrame,
          tempAvatarFrameId: hasActiveTemp ? occupant!.tempAvatarFrameId : undefined,
          tempAvatarFrameExpiresAt: hasActiveTemp ? occupant!.tempAvatarFrameExpiresAt : undefined,
          verifyBadge: occupant ? occupant.equippedVerifyBadge : s.verifyBadge,
        };
      }),
      members: room.members?.map((m) => {
        const memberUser = this.data.users[m.uid];
        const hasActiveTemp = Boolean(
          memberUser?.tempAvatarFrameId &&
            typeof memberUser.tempAvatarFrameExpiresAt === 'number' &&
            memberUser.tempAvatarFrameExpiresAt > now
        );
        return {
          ...m,
          isPrimaryOwner: this.isPrimaryAdmin(m.uid),
          avatarFrame: memberUser ? resolveEffectiveAvatarFrame(memberUser, now) : m.avatarFrame,
          tempAvatarFrameId: hasActiveTemp ? memberUser!.tempAvatarFrameId : undefined,
          tempAvatarFrameExpiresAt: hasActiveTemp ? memberUser!.tempAvatarFrameExpiresAt : undefined,
          verifyBadge: memberUser ? memberUser.equippedVerifyBadge : m.verifyBadge,
        };
      }),
      listeners: uniqueListeners,
    };
  }

  private decorateGameForViewer(game: RoomGameState, viewerUid: string): RoomGameState {
    const now = Date.now();
    const sanitized = sanitizeGameForViewer(game, viewerUid);
    return {
      ...sanitized,
      players: sanitized.players.map((p) => {
        const live = this.data.users[p.uid];
        const hasActiveTemp = Boolean(
          live?.tempAvatarFrameId &&
            typeof live.tempAvatarFrameExpiresAt === 'number' &&
            live.tempAvatarFrameExpiresAt > now
        );
        return {
          ...p,
          avatarFrame: live ? resolveEffectiveAvatarFrame(live, now) : p.avatarFrame,
          tempAvatarFrameId: hasActiveTemp ? live!.tempAvatarFrameId : undefined,
          tempAvatarFrameExpiresAt: hasActiveTemp ? live!.tempAvatarFrameExpiresAt : undefined,
          dominoBoardCover: live ? live.equippedDominoBoard : p.dominoBoardCover,
          dominoTileBack: live ? live.equippedDominoBack : p.dominoTileBack,
          unoBoardCover: live ? live.equippedUnoBoard : p.unoBoardCover,
          bio: live ? live.bio : p.bio,
        };
      }),
    };
  }

  getAdminSecurityStatus(uid: string): {
    isAdmin: boolean;
    hasConfiguredPin: boolean;
    source: 'env' | 'claimed' | 'unset';
  } {
    const isAdmin = this.isAppAdmin(uid);
    const envPin = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPin.length > 0) {
      return { isAdmin, hasConfiguredPin: true, source: 'env' };
    }
    if (this.data.adminPasscodeHash) {
      return { isAdmin, hasConfiguredPin: true, source: 'claimed' };
    }
    return { isAdmin, hasConfiguredPin: false, source: 'unset' };
  }

  setupAdminPin(
    uid: string,
    pin: string
  ): { ok: boolean; token?: string; expiresAt?: number; error?: string } {
    if (!this.isAppAdmin(uid)) {
      return { ok: false, error: 'صلاحيات المشرف العام مطلوبة.' };
    }
    if ((process.env.ADMIN_PASSCODE || '').trim() || this.data.adminPasscodeHash) {
      return { ok: false, error: 'تم إعداد رمز أمان الإدارة مسبقاً.' };
    }
    const clean = pin.trim();
    if (clean.length < 4 || clean.length > 32) {
      return { ok: false, error: 'رمز الأمان يجب أن يكون بين 4 و 32 حرفاً أو رقماً.' };
    }
    this.data.adminPasscodeHash = hashPassword(clean);
    this.pushAudit(uid, 'تعيين رمز أمان الإدارة', 'حماية لوحة التحكم');
    this.persistNow();
    const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
    return { ok: true, token: signAdminSession(uid, expiresAt), expiresAt };
  }

  verifyAdminPin(
    uid: string,
    pin: string
  ): { ok: boolean; status?: number; token?: string; expiresAt?: number; error?: string } {
    if (!this.isAppAdmin(uid)) {
      return { ok: false, status: 403, error: 'صلاحيات المشرف العام مطلوبة.' };
    }
    const now = Date.now();
    const record = this.adminPinAttempts.get(uid);
    if (record && record.resetAt > now && record.count >= 5) {
      const waitSec = Math.ceil((record.resetAt - now) / 1000);
      return {
        ok: false,
        status: 429,
        error: `تم تجاوز الحد المسموح للمحاولات. يرجى الانتظار ${waitSec} ثانية.`,
      };
    }

    const clean = pin.trim();
    const envPin = (process.env.ADMIN_PASSCODE || '').trim();
    let matched = false;
    if (envPin.length > 0) {
      matched = verifySecretConstantTime(clean, envPin);
    } else if (this.data.adminPasscodeHash) {
      matched = verifyPasswordHash(clean, this.data.adminPasscodeHash);
    } else {
      return { ok: false, status: 400, error: 'يرجى إنشاء رمز أمان الإدارة أولاً.' };
    }

    if (!matched) {
      const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
      this.adminPinAttempts.set(uid, {
        count: nextCount,
        resetAt: record && record.resetAt > now ? record.resetAt : now + 60_000,
      });
      this.pushAudit(uid, 'محاولة دخول فاشلة للإدارة', 'رمز أمان غير صحيح');
      this.scheduleSave();
      return { ok: false, status: 401, error: 'رمز أمان الإدارة غير صحيح.' };
    }

    this.adminPinAttempts.delete(uid);
    this.pushAudit(uid, 'فتح جلسة إدارة مؤمنة', 'تحقق رمز الأمان');
    this.scheduleSave();
    const expiresAt = now + ADMIN_SESSION_TTL_MS;
    return { ok: true, token: signAdminSession(uid, expiresAt), expiresAt };
  }

  verifyAdminToken(uid: string, token: string | undefined): boolean {
    if (!this.isAppAdmin(uid) || !token) return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [tokenUid, expiresStr, sig] = parts;
    if (tokenUid !== uid) return false;
    const expiresAt = Number(expiresStr);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
    const expectedSig = createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(`${tokenUid}:${expiresAt}`)
      .digest('hex');
    return verifySecretConstantTime(sig, expectedSig);
  }

  private resolveAppAdminUid(): string {
    const primaryEmail = this.getPrimaryOwnerEmail();
    for (const [uid, email] of Object.entries(this.data.userEmails)) {
      if (email.toLowerCase() === primaryEmail && this.data.users[uid]) {
        return uid;
      }
    }
    return '';
  }

  logActivity(input: {
    category: MemberActivityCategory;
    actorUid: string;
    actorName?: string;
    action: string;
    details: string;
    targetUid?: string;
    targetName?: string;
    roomId?: string;
    roomTitle?: string;
    meta?: Record<string, string | number | boolean>;
  }): MemberActivityEntry {
    const actor = this.data.users[input.actorUid];
    const target = input.targetUid ? this.data.users[input.targetUid] : undefined;
    const room = input.roomId ? this.data.rooms[input.roomId] : undefined;
    const entry: MemberActivityEntry = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      category: input.category,
      actorUid: input.actorUid || 'system',
      actorName: input.actorName || actor?.displayName || 'مستخدم',
      actorCode: actor?.userCode,
      actorAvatar: actor?.avatarUrl,
      action: input.action,
      details: String(input.details || '').slice(0, 400),
      targetUid: input.targetUid,
      targetName: input.targetName || target?.displayName,
      roomId: input.roomId,
      roomTitle: input.roomTitle || room?.title,
      meta: input.meta,
      createdAt: Date.now(),
    };
    if (!Array.isArray(this.data.activityLogs)) {
      this.data.activityLogs = [];
    }
    this.data.activityLogs.unshift(entry);
    if (this.data.activityLogs.length > 1000) {
      this.data.activityLogs = this.data.activityLogs.slice(0, 1000);
    }
    this.scheduleSave();
    try {
      this.activityListener?.(entry);
    } catch {
      // Ignore listener errors
    }
    return entry;
  }

  getAdminActivityLogs(
    actorUid: string,
    opts?: { category?: string; uid?: string; search?: string; limit?: number }
  ): MemberActivityEntry[] | null {
    if (!this.isAppAdmin(actorUid)) return null;
    const list = Array.isArray(this.data.activityLogs) ? this.data.activityLogs : [];
    const cat = String(opts?.category || 'all').trim();
    const filterUid = String(opts?.uid || '').trim();
    const q = String(opts?.search || '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(500, Math.floor(Number(opts?.limit) || 250)));
    const filtered = list.filter((entry) => {
      if (cat && cat !== 'all' && entry.category !== cat) return false;
      if (filterUid && entry.actorUid !== filterUid && entry.targetUid !== filterUid) return false;
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        (entry.actorCode || '').toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        (entry.targetName || '').toLowerCase().includes(q) ||
        (entry.roomTitle || '').toLowerCase().includes(q)
      );
    });
    return filtered.slice(0, limit);
  }

  private pushAudit(actorUid: string, action: string, target: string): void {
    const actor = this.data.users[actorUid];
    this.data.auditLogs.unshift({
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      actorUid,
      actorName: actor?.displayName ?? 'مشرف النظام',
      action,
      target,
      createdAt: Date.now(),
    });
    this.data.auditLogs = this.data.auditLogs.slice(0, 120);
    this.logActivity({
      category: 'admin',
      actorUid: actorUid || 'system',
      actorName: actor?.displayName ?? 'مشرف النظام',
      action,
      details: target,
    });
  }

  pushNotification(
    recipientUid: string,
    payload: Omit<AppNotification, 'id' | 'recipientUid' | 'isRead' | 'createdAt'>
  ): AppNotification {
    const notif: AppNotification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      recipientUid,
      isRead: false,
      createdAt: Date.now(),
      ...payload,
    };
    const list = this.data.notificationsByUser[recipientUid] ?? [];
    this.data.notificationsByUser[recipientUid] = [notif, ...list].slice(0, 60);
    this.scheduleSave();
    return notif;
  }

  appendWalletTx(uid: string, tx: Omit<WalletTransaction, 'id' | 'createdAt' | 'uid'>): WalletTransaction {
    const u = this.data.users[uid];
    const currency: CurrencyType = tx.currency === 'gems' ? 'gems' : 'coins';
    const resolvedBalanceAfter =
      typeof tx.balanceAfter === 'number'
        ? tx.balanceAfter
        : currency === 'gems'
          ? u
            ? Math.max(0, Math.floor(Number(u.gems) || 0))
            : undefined
          : u && Number.isFinite(u.coins)
            ? u.coins
            : undefined;
    const entry: WalletTransaction = {
      id: `wt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      uid,
      createdAt: Date.now(),
      ...tx,
      currency,
      ...(typeof resolvedBalanceAfter === 'number' ? { balanceAfter: resolvedBalanceAfter } : {}),
    };
    const list = this.data.walletTransactionsByUser[uid] ?? [];
    this.data.walletTransactionsByUser[uid] = [entry, ...list].slice(0, 400);
    return entry;
  }

  private awardRoomXp(roomId: string, deltaXp: number): RoomMessage | undefined {
    const room = this.data.rooms[roomId];
    if (!room || deltaXp <= 0) return undefined;
    const prevLevel = room.roomLevel ?? 1;
    const nextXp = (room.roomXp ?? 0) + Math.floor(deltaXp);
    const info = calculateRoomLevelFromXp(nextXp);
    room.roomXp = info.xp;
    room.roomLevel = Math.max(prevLevel, info.level);
    room.maxListeners = Math.max(room.maxListeners ?? 30, info.maxListenersAllowed);
    if (info.level > prevLevel) {
      return this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'نظام المستويات',
        text: `ارتقت الغرفة إلى المستوى ${info.level} (${info.title}) — ${info.unlockSummary}!`,
        type: 'system',
      });
    }
    return undefined;
  }

  private ensureUserProgress(uid: string): UserProgressState {
    if (!this.data.userProgressByUser) {
      this.data.userProgressByUser = {};
    }
    const today = getUtcDayKey();
    let progress = this.data.userProgressByUser[uid];
    if (!progress) {
      progress = {
        dailyDate: today,
        dailyCounts: {},
        dailyClaimedIds: [],
        totals: {},
        achievementsClaimedIds: [],
      };
      this.data.userProgressByUser[uid] = progress;
    } else if (progress.dailyDate !== today) {
      progress.dailyDate = today;
      progress.dailyCounts = {};
      progress.dailyClaimedIds = [];
    }
    if (!progress.dailyCounts) progress.dailyCounts = {};
    if (!Array.isArray(progress.dailyClaimedIds)) progress.dailyClaimedIds = [];
    if (!progress.totals) progress.totals = {};
    if (!Array.isArray(progress.achievementsClaimedIds)) progress.achievementsClaimedIds = [];
    if (!progress.achievementTiersClaimed) progress.achievementTiersClaimed = {};
    return progress;
  }

  private clampUserLevel(rawLevel: unknown): number {
    return Math.min(MAX_USER_LEVEL, Math.max(1, Math.floor(Number(rawLevel) || 1)));
  }

  private resolveLiveAchievementDef(def: AchievementDefinition): AchievementDefinition {
    const ov = this.data.achievementOverrides?.[def.id];
    if (!ov) return def;
    const baseRewardCoins = Math.min(
      1_000_000,
      Math.max(0, Math.floor(Number.isFinite(ov.baseRewardCoins) ? ov.baseRewardCoins : def.baseRewardCoins))
    );
    const stageBonusCoins = Math.min(
      1_000_000,
      Math.max(0, Math.floor(Number.isFinite(ov.stageBonusCoins) ? ov.stageBonusCoins : (def.stageBonusCoins ?? 0)))
    );
    const maxRewardCoins = Math.min(
      1_000_000,
      Math.max(baseRewardCoins, Math.floor(Number.isFinite(ov.maxRewardCoins) ? ov.maxRewardCoins : (def.maxRewardCoins ?? baseRewardCoins)))
    );
    const baseRewardXp = Math.min(
      100_000,
      Math.max(0, Math.floor(Number.isFinite(ov.baseRewardXp) ? ov.baseRewardXp : def.baseRewardXp))
    );
    const stageBonusXp = Math.min(
      100_000,
      Math.max(0, Math.floor(Number.isFinite(ov.stageBonusXp) ? ov.stageBonusXp : (def.stageBonusXp ?? 0)))
    );
    const maxRewardXp = Math.min(
      100_000,
      Math.max(baseRewardXp, Math.floor(Number.isFinite(ov.maxRewardXp) ? ov.maxRewardXp : (def.maxRewardXp ?? baseRewardXp)))
    );
    const rewardCurrency: CurrencyType = ov.rewardCurrency === 'gems' ? 'gems' : 'coins';
    return {
      ...def,
      baseRewardCoins,
      stageBonusCoins,
      maxRewardCoins,
      baseRewardXp,
      stageBonusXp,
      maxRewardXp,
      rewardCurrency,
    };
  }

  getAdminAchievementConfigs(): AchievementConfigItem[] {
    const overrides = this.data.achievementOverrides ?? {};
    return ACHIEVEMENTS_CATALOG.map((baseDef) => {
      const liveDef = this.resolveLiveAchievementDef(baseDef);
      const s1 = resolveAchievementStage(liveDef, 1);
      const maxStage =
        typeof liveDef.maxTarget === 'number' && liveDef.progressionMode === 'add' && liveDef.stepValue > 0
          ? Math.max(1, Math.floor((liveDef.maxTarget - liveDef.baseTarget) / liveDef.stepValue) + 1)
          : 20;
      const sMax = resolveAchievementStage(liveDef, maxStage);
      return {
        id: liveDef.id,
        title: liveDef.title,
        metric: liveDef.metric,
        baseTarget: liveDef.baseTarget,
        maxTarget: liveDef.maxTarget,
        progressionMode: liveDef.progressionMode,
        stepValue: liveDef.stepValue,
        baseRewardCoins: liveDef.baseRewardCoins,
        stageBonusCoins: liveDef.stageBonusCoins ?? 0,
        maxRewardCoins: liveDef.maxRewardCoins ?? liveDef.baseRewardCoins,
        baseRewardXp: liveDef.baseRewardXp,
        stageBonusXp: liveDef.stageBonusXp ?? 0,
        maxRewardXp: liveDef.maxRewardXp ?? liveDef.baseRewardXp,
        rewardCurrency: liveDef.rewardCurrency ?? 'coins',
        previewStage1Coins: s1.rewardCoins,
        previewStage20Coins: sMax.rewardCoins,
        previewMaxStageLabel:
          typeof liveDef.maxTarget === 'number'
            ? `المرحلة ${maxStage} (مستوى ${liveDef.maxTarget})`
            : `المرحلة ${maxStage}`,
        isCustomized: Boolean(overrides[baseDef.id]),
      };
    });
  }

  updateAdminAchievementConfig(
    actorUid: string,
    payload: {
      id: string;
      baseRewardCoins: number;
      stageBonusCoins?: number;
      maxRewardCoins?: number;
      baseRewardXp: number;
      stageBonusXp?: number;
      maxRewardXp?: number;
      rewardCurrency?: CurrencyType;
    }
  ): { ok: boolean; items?: AchievementConfigItem[]; error?: string } {
    const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === payload.id);
    if (!def) return { ok: false, error: 'الإنجاز غير موجود.' };

    const rawBaseCoins = Number(payload.baseRewardCoins);
    const rawStepCoins = payload.stageBonusCoins !== undefined ? Number(payload.stageBonusCoins) : (def.stageBonusCoins ?? 0);
    const rawMaxCoins = payload.maxRewardCoins !== undefined ? Number(payload.maxRewardCoins) : (def.maxRewardCoins ?? Math.max(0, rawBaseCoins));
    const rawBaseXp = Number(payload.baseRewardXp);
    const rawStepXp = payload.stageBonusXp !== undefined ? Number(payload.stageBonusXp) : (def.stageBonusXp ?? 0);
    const rawMaxXp = payload.maxRewardXp !== undefined ? Number(payload.maxRewardXp) : (def.maxRewardXp ?? Math.max(0, rawBaseXp));

    if (
      !Number.isFinite(rawBaseCoins) || rawBaseCoins < 0 || rawBaseCoins > 1_000_000 ||
      !Number.isFinite(rawStepCoins) || rawStepCoins < 0 || rawStepCoins > 1_000_000 ||
      !Number.isFinite(rawMaxCoins) || rawMaxCoins < 0 || rawMaxCoins > 1_000_000 ||
      !Number.isFinite(rawBaseXp) || rawBaseXp < 0 || rawBaseXp > 100_000 ||
      !Number.isFinite(rawStepXp) || rawStepXp < 0 || rawStepXp > 100_000 ||
      !Number.isFinite(rawMaxXp) || rawMaxXp < 0 || rawMaxXp > 100_000
    ) {
      return { ok: false, error: 'القيم المدخلة خارج النطاق المسموح.' };
    }

    const baseRewardCoins = Math.floor(rawBaseCoins);
    const stageBonusCoins = Math.floor(rawStepCoins);
    const maxRewardCoins = Math.max(baseRewardCoins, Math.floor(rawMaxCoins));
    const baseRewardXp = Math.floor(rawBaseXp);
    const stageBonusXp = Math.floor(rawStepXp);
    const maxRewardXp = Math.max(baseRewardXp, Math.floor(rawMaxXp));
    const rewardCurrency: CurrencyType = payload.rewardCurrency === 'gems' ? 'gems' : 'coins';

    if (!this.data.achievementOverrides) this.data.achievementOverrides = {};
    this.data.achievementOverrides[def.id] = {
      baseRewardCoins,
      stageBonusCoins,
      maxRewardCoins,
      baseRewardXp,
      stageBonusXp,
      maxRewardXp,
      rewardCurrency,
    };

    const currLabel = rewardCurrency === 'gems' ? 'جوهرة' : 'ذهب';
    this.pushAudit(
      actorUid,
      'تعديل مكافأة إنجاز',
      `${def.title}: أساسي ${baseRewardCoins} ${currLabel} · زيادة ${stageBonusCoins} · سقف ${maxRewardCoins} · XP ${baseRewardXp}`
    );
    this.persistNow();
    return { ok: true, items: this.getAdminAchievementConfigs() };
  }

  resetAdminAchievementConfig(
    actorUid: string,
    id: string
  ): { ok: boolean; items?: AchievementConfigItem[]; error?: string } {
    const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
    if (!def) return { ok: false, error: 'الإنجاز غير موجود.' };
    if (this.data.achievementOverrides && this.data.achievementOverrides[id]) {
      delete this.data.achievementOverrides[id];
      this.pushAudit(actorUid, 'إعادة ضبط مكافأة إنجاز', def.title);
      this.persistNow();
    }
    return { ok: true, items: this.getAdminAchievementConfigs() };
  }

  private awardUserXp(uid: string, deltaXp: number): number {
    const user = this.data.users[uid];
    if (!user) return 1;
    const clampedCurrent = this.clampUserLevel(user.level);
    if (!Number.isFinite(deltaXp) || deltaXp <= 0) {
      user.level = clampedCurrent;
      return clampedCurrent;
    }
    const baseXp =
      typeof user.userXp === 'number' && Number.isFinite(user.userXp)
        ? clampUserXp(user.userXp)
        : getXpForUserLevel(clampedCurrent);
    const nextXp = clampUserXp(baseXp + Math.floor(deltaXp));
    const info = calculateUserLevelFromXp(nextXp);
    user.userXp = nextXp;
    // Never retroactively drop an existing user's level, and never exceed MAX_USER_LEVEL (100) even for admin
    user.level = Math.min(MAX_USER_LEVEL, Math.max(clampedCurrent, info.level));
    return user.level;
  }

  private recordUserActivity(
    uid: string,
    metric: Exclude<ProgressMetricKey, 'gift_coins' | 'user_level'>,
    amount: number = 1
  ): void {
    const user = this.data.users[uid];
    if (!user || isPracticeBotUid(uid) || uid === 'system') return;
    const delta = Math.max(1, Math.floor(amount));
    const progress = this.ensureUserProgress(uid);
    progress.dailyCounts[metric] = (progress.dailyCounts[metric] ?? 0) + delta;
    progress.totals[metric] = (progress.totals[metric] ?? 0) + delta;
  }

  getProgressionSnapshot(uid: string): ProgressionSnapshot | null {
    const user = this.data.users[uid];
    if (!user) return null;
    const progress = this.ensureUserProgress(uid);
    // Daily check-in unlocks automatically once per day when user opens progression/app
    if ((progress.dailyCounts['checkin'] ?? 0) < 1) {
      progress.dailyCounts['checkin'] = 1;
      progress.totals['checkin'] = (progress.totals['checkin'] ?? 0) + 1;
      this.scheduleSave();
    }

    const clampedCurrentLevel = this.clampUserLevel(user.level);
    user.level = clampedCurrentLevel;
    const effectiveXp =
      typeof user.userXp === 'number' && Number.isFinite(user.userXp)
        ? clampUserXp(user.userXp)
        : getXpForUserLevel(clampedCurrentLevel);
    user.userXp = effectiveXp;
    const levelInfo = calculateUserLevelFromXp(effectiveXp);
    const displayLevel = Math.min(MAX_USER_LEVEL, Math.max(clampedCurrentLevel, levelInfo.level));

    const dailyTasks: DailyTaskStatus[] = DAILY_TASKS_CATALOG.map((def) => {
      const current = Math.min(def.target, Math.max(0, progress.dailyCounts[def.metric] ?? 0));
      const completed = current >= def.target;
      const claimed = progress.dailyClaimedIds.includes(def.id);
      return {
        id: def.id,
        title: def.title,
        description: def.description,
        icon: def.icon,
        current,
        target: def.target,
        rewardCoins: def.rewardCoins,
        rewardXp: def.rewardXp,
        completed,
        claimed,
      };
    });

    const unlockedTitles: Array<{ id: string; label: string; tier: AchievementStatus['tier'] }> = [];
    const achievements: AchievementStatus[] = ACHIEVEMENTS_CATALOG.map((baseDef) => {
      const def = this.resolveLiveAchievementDef(baseDef);
      let rawVal = 0;
      if (def.metric === 'gift_coins') {
        rawVal = Math.max(0, Math.floor(user.totalGiftsSent || 0));
      } else if (def.metric === 'user_level') {
        rawVal = displayLevel;
      } else {
        rawVal = Math.max(0, progress.totals[def.metric] ?? 0);
      }
      const claimedStageCount = Math.max(
        0,
        Math.floor(progress.achievementTiersClaimed?.[def.id] ?? 0)
      );
      const firstStage = resolveAchievementStage(def, 1);
      const unlocked = claimedStageCount >= 1 || rawVal >= firstStage.target;
      const currentStage = resolveAchievementStage(def, claimedStageCount + 1);
      const isMaxClaimed = currentStage.maxReached;
      const current = Math.min(currentStage.target, rawVal);
      const completed = isMaxClaimed ? true : rawVal >= currentStage.target;
      if (unlocked) {
        const tierForTitle: AchievementStatus['tier'] =
          isMaxClaimed ? 'royal' : claimedStageCount >= 3 ? 'gold' : claimedStageCount >= 2 ? 'silver' : currentStage.tier;
        unlockedTitles.push({
          id: def.id,
          label: def.title,
          tier: tierForTitle,
        });
      }
      return {
        id: def.id,
        title: def.title,
        description: isMaxClaimed
          ? `أنجزت جميع المراحل ووصلت للحد الأقصى (${currentStage.target.toLocaleString('en-US')})!`
          : currentStage.description,
        icon: def.icon,
        tier: currentStage.tier,
        current,
        target: currentStage.target,
        stage: isMaxClaimed ? Math.max(1, claimedStageCount) : currentStage.stage,
        nextTarget: currentStage.nextTarget,
        rewardCoins: currentStage.rewardCoins,
        rewardXp: currentStage.rewardXp,
        rewardCurrency: currentStage.rewardCurrency,
        maxReached: isMaxClaimed,
        unlocked,
        completed,
        claimed: isMaxClaimed,
      };
    });

    const unlockedIdSet = new Set(unlockedTitles.map((t) => t.id));
    const equippedTitles = Array.isArray(user.equippedTitles)
      ? Array.from(new Set(user.equippedTitles.filter((id) => unlockedIdSet.has(id)))).slice(0, 3)
      : [];

    const unclaimedDailyCount = dailyTasks.filter((t) => t.completed && !t.claimed).length;
    const unclaimedAchievementsCount = achievements.filter((a) => a.completed && !a.claimed).length;
    const todayKey = getUtcDayKey();
    const dailyGiftClaimed = this.data.dailyClaimDates[uid] === todayKey;

    return {
      dailyDate: progress.dailyDate,
      nextResetAt: getNextMidnightTimestamp(),
      dailyGiftCoins: 150,
      dailyGiftClaimed,
      level: displayLevel,
      xp: effectiveXp,
      currentLevelMinXp: levelInfo.currentLevelMinXp,
      nextLevelXp: levelInfo.nextLevelXp,
      xpToNextLevel: levelInfo.xpToNextLevel,
      progressPct: levelInfo.progressPct,
      rankTitle: levelInfo.title,
      rankColor: levelInfo.badgeColor,
      dailyTasks,
      achievements,
      unlockedTitles,
      equippedTitles,
      unclaimedDailyCount,
      unclaimedAchievementsCount,
      unclaimedTotalCount: unclaimedDailyCount + unclaimedAchievementsCount + (dailyGiftClaimed ? 0 : 1),
    };
  }

  setEquippedTitles(
    uid: string,
    titleIds: string[]
  ): { ok: boolean; user?: UserProfile; snapshot?: ProgressionSnapshot; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'الحساب غير مصرح له.' };
    const snap = this.getProgressionSnapshot(uid);
    if (!snap) return { ok: false, error: 'تعذر تحميل الإنجازات.' };
    const unlockedSet = new Set((snap.unlockedTitles ?? []).map((t) => t.id));
    const clean = Array.from(
      new Set(
        (Array.isArray(titleIds) ? titleIds : []).filter(
          (id): id is string => typeof id === 'string' && unlockedSet.has(id)
        )
      )
    ).slice(0, 3);
    user.equippedTitles = clean;
    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      snapshot: this.getProgressionSnapshot(uid) ?? undefined,
    };
  }

  claimDailyTaskReward(
    uid: string,
    taskId: string
  ): { ok: boolean; user?: UserProfile; snapshot?: ProgressionSnapshot; rewardCoins?: number; rewardXp?: number; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'الحساب غير مصرح له.' };
    const def = DAILY_TASKS_CATALOG.find((t) => t.id === taskId);
    if (!def) return { ok: false, error: 'المهمة غير موجودة.' };
    const progress = this.ensureUserProgress(uid);
    if (progress.dailyClaimedIds.includes(def.id)) {
      return { ok: false, error: 'تم استلام مكافأة هذه المهمة اليوم بالفعل.' };
    }
    const current = progress.dailyCounts[def.metric] ?? 0;
    if (current < def.target) {
      return { ok: false, error: 'لم تكتمل المهمة بعد.' };
    }

    progress.dailyClaimedIds.push(def.id);
    if (!this.isPrimaryAdmin(uid) && !user.hasUnlimitedCoins) {
      user.coins = Math.max(0, Math.floor((Number(user.coins) || 0) + def.rewardCoins));
    }
    this.awardUserXp(uid, def.rewardXp);
    this.appendWalletTx(uid, {
      kind: 'daily_reward',
      title: `مكافأة مهمة يومية: ${def.title}`,
      amount: def.rewardCoins,
      balanceAfter: user.coins,
    });
    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      snapshot: this.getProgressionSnapshot(uid) || undefined,
      rewardCoins: def.rewardCoins,
      rewardXp: def.rewardXp,
    };
  }

  claimAchievementReward(
    uid: string,
    achievementId: string
  ): {
    ok: boolean;
    user?: UserProfile;
    snapshot?: ProgressionSnapshot;
    rewardCoins?: number;
    rewardXp?: number;
    rewardCurrency?: CurrencyType;
    error?: string;
  } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'الحساب غير مصرح له.' };
    const baseDef = ACHIEVEMENTS_CATALOG.find((a) => a.id === achievementId);
    if (!baseDef) return { ok: false, error: 'الإنجاز غير موجود.' };
    const def = this.resolveLiveAchievementDef(baseDef);
    const progress = this.ensureUserProgress(uid);
    const claimedStageCount = Math.max(
      0,
      Math.floor(progress.achievementTiersClaimed?.[def.id] ?? 0)
    );
    const currentStage = resolveAchievementStage(def, claimedStageCount + 1);
    if (currentStage.maxReached) {
      return { ok: false, error: 'لقد وصلت إلى الحد الأقصى لهذا الإنجاز واستلمت جميع مراحله.' };
    }

    const clampedLevel = this.clampUserLevel(user.level);
    user.level = clampedLevel;
    let rawVal = 0;
    if (def.metric === 'gift_coins') {
      rawVal = Math.max(0, Math.floor(user.totalGiftsSent || 0));
    } else if (def.metric === 'user_level') {
      rawVal = clampedLevel;
    } else {
      rawVal = Math.max(0, progress.totals[def.metric] ?? 0);
    }
    if (rawVal < currentStage.target) {
      return { ok: false, error: 'لم يتحقق هدف هذه المرحلة بعد.' };
    }

    if (!progress.achievementTiersClaimed) progress.achievementTiersClaimed = {};
    progress.achievementTiersClaimed[def.id] = claimedStageCount + 1;
    const legacyKey = `${def.id}_s${currentStage.stage}`;
    if (!progress.achievementsClaimedIds.includes(legacyKey)) {
      progress.achievementsClaimedIds.push(legacyKey);
    }

    const currency = currentStage.rewardCurrency;
    const rewardAmount = Math.max(0, Math.floor(currentStage.rewardCoins));
    if (currency === 'gems') {
      user.gems = Math.max(0, Math.floor((Number(user.gems) || 0) + rewardAmount));
      this.appendWalletTx(uid, {
        currency: 'gems',
        kind: 'daily_reward',
        title: `مكافأة لقب: ${def.title} (المرحلة ${currentStage.stage})`,
        amount: rewardAmount,
        balanceAfter: user.gems,
      });
    } else {
      if (!this.isPrimaryAdmin(uid) && !user.hasUnlimitedCoins) {
        user.coins = Math.max(0, Math.floor((Number(user.coins) || 0) + rewardAmount));
      }
      this.appendWalletTx(uid, {
        currency: 'coins',
        kind: 'daily_reward',
        title: `مكافأة لقب: ${def.title} (المرحلة ${currentStage.stage})`,
        amount: rewardAmount,
        balanceAfter: user.coins,
      });
    }
    this.awardUserXp(uid, currentStage.rewardXp);
    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      snapshot: this.getProgressionSnapshot(uid) || undefined,
      rewardCoins: rewardAmount,
      rewardXp: currentStage.rewardXp,
      rewardCurrency: currency,
    };
  }

  appendRoomMessage(roomId: string, msg: Omit<RoomMessage, 'id' | 'roomId' | 'createdAt'> & { id?: string }): RoomMessage {
    const isOwnerSender = this.isPrimaryAdmin(msg.senderId);
    const senderRecord = this.data.users[msg.senderId];
    const sanitizedReply = sanitizeReplyTarget(msg.replyTo);
    const imageCheck = validateMediaUrlInput(msg.imageUrl);
    const safeImageUrl = imageCheck.valid && imageCheck.value ? imageCheck.value : undefined;
    let safeStickerUrl = isValidStickerAssetUrl(msg.stickerUrl) ? msg.stickerUrl?.trim() : undefined;
    if (safeStickerUrl && !isOwnerSender) {
      const packs = this.getStoreCosmeticsCatalog(true).filter((c) => c.category === 'sticker_pack');
      const matchedPack = packs.find(
        (p) => p.imageUrl === safeStickerUrl || (p.stickers ?? []).includes(safeStickerUrl!)
      );
      const fallbackPackId = safeStickerUrl.includes('/power/')
        ? 'sticker_power_purple'
        : safeStickerUrl.includes('/royal/')
          ? 'sticker_royal_crown'
          : safeStickerUrl.includes('/gold/')
            ? 'sticker_golden_legend'
            : matchedPack?.id;
      if (fallbackPackId && !(senderRecord?.ownedCosmetics ?? []).includes(fallbackPackId)) {
        safeStickerUrl = undefined;
      }
    }
    const resolvedType =
      (msg.type === 'image' && (safeImageUrl || safeStickerUrl))
        ? 'image'
        : msg.type === 'image'
          ? 'chat'
          : msg.type;
    const full: RoomMessage = {
      id: msg.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      roomId,
      createdAt: Date.now(),
      ...msg,
      type: resolvedType,
      imageUrl: safeImageUrl,
      stickerUrl: safeStickerUrl,
      smileyId:
        typeof msg.smileyId === 'string' && /^[a-z0-9_]{2,40}$/i.test(msg.smileyId.trim())
          ? msg.smileyId.trim()
          : undefined,
      senderAvatarFrame: msg.senderAvatarFrame ?? senderRecord?.equippedAvatarFrame,
      recipientAvatarFrame:
        msg.recipientAvatarFrame ??
        (msg.recipientId ? this.data.users[msg.recipientId]?.equippedAvatarFrame : undefined),
      senderVerifyBadge: msg.senderVerifyBadge ?? senderRecord?.equippedVerifyBadge,
      senderChatFrame: msg.senderChatFrame ?? senderRecord?.equippedChatFrame,
      replyTo: sanitizedReply,
      isPrimaryOwner: msg.isPrimaryOwner ?? isOwnerSender,
    };
    const list = this.data.messagesByRoom[roomId] ?? [];
    if (!list.some((m) => m.id === full.id)) {
      this.data.messagesByRoom[roomId] = [...list.slice(-140), full];
      if (full.type === 'chat' || full.type === 'image') {
        this.awardRoomXp(roomId, 4);
        if (msg.senderId && this.data.users[msg.senderId]) {
          this.awardUserXp(msg.senderId, 3);
          this.recordUserActivity(msg.senderId, 'chat', 1);
        }
      }
    }
    this.scheduleSave();
    return full;
  }

  identifyOrSyncUser(input: {
    uid: string;
    displayName?: string;
    handle?: string;
    avatarUrl?: string;
    email?: string;
    bio?: string;
  }): UserProfile {
    const uid = input.uid.trim().slice(0, 128);
    if (!uid) throw new Error('Invalid UID');
    if (input.email) {
      this.data.userEmails[uid] = input.email.toLowerCase();
    }
    const existing = this.data.users[uid];
    const primaryEmail = this.getPrimaryOwnerEmail();
    const resolvedEmail = (input.email || this.data.userEmails[uid] || '').toLowerCase();
    const isPrimaryOwner = Boolean(resolvedEmail) && resolvedEmail === primaryEmail;
    const isAdmin = isPrimaryOwner;

    if (existing) {
      const updated: UserProfile = {
        ...existing,
        displayName: input.displayName?.trim().slice(0, 50) || existing.displayName,
        avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl.slice(0, 500) : existing.avatarUrl,
        vipTier: isPrimaryOwner ? 'royal' : existing.vipTier,
        isBanned: isPrimaryOwner ? false : existing.isBanned,
        isAdmin,
        isPrimaryOwner,
        hasUnlimitedCoins: isPrimaryOwner,
        ownedThemes: isPrimaryOwner
          ? ROOM_THEMES_CATALOG.map((t) => t.id)
          : existing.ownedThemes,
        isOnline: true,
      };
      this.data.users[uid] = updated;
      this.scheduleSave();
      return updated;
    }

    const created: UserProfile = {
      uid,
      userCode: isPrimaryOwner ? '1' : this.allocateNextUserCode(),
      displayName: (input.displayName || 'عضو صَوتنا').trim().slice(0, 50),
      handle: (input.handle || `user_${uid.slice(0, 6)}`).replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 32) || 'sawtna.user',
      avatarUrl: (input.avatarUrl || '').slice(0, 500),
      bio: (input.bio || 'عضو جديد في غرف صَوتنا الصوتية').slice(0, 180),
      coins: isPrimaryOwner ? 95000 : 5000,
      totalGiftsSent: 0,
      totalGiftsReceived: 0,
      level: isPrimaryOwner ? 50 : 1,
      vipTier: isAdmin ? 'royal' : 'none',
      isAdmin,
      isPrimaryOwner,
      hasUnlimitedCoins: isPrimaryOwner,
      ownedThemes: isPrimaryOwner
        ? this.getStoreThemesCatalog(true).map((t) => t.id)
        : ['theme_royal_spotlight', 'theme_velvet_oud', 'theme_violet_aurora'],
      favoriteRoomIds: [],
      isOnline: true,
    };
    this.data.users[uid] = created;
    this.data.walletTransactionsByUser[uid] = [
      {
        id: `wt_welcome_${uid}`,
        uid,
        kind: 'topup',
        title: 'رصيد ترحيبي لحساب صَوتنا',
        amount: 5000,
        createdAt: Date.now(),
      },
    ];
    this.data.notificationsByUser[uid] = createInitialNotifications(uid);
    this.scheduleSave();
    return created;
  }

  registerWithEmail(input: {
    email: string;
    password: string;
    displayName: string;
  }): { ok: boolean; status?: number; user?: UserProfile; error?: string } {
    const email = String(input.email || '').trim().toLowerCase();
    const password = String(input.password || '');
    const displayName = String(input.displayName || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      return { ok: false, status: 400, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
    }
    if (displayName.length < 2 || displayName.length > 50) {
      return { ok: false, status: 400, error: 'الاسم يجب أن يكون بين حرفين و50 حرفاً.' };
    }
    if (password.length < 6 || password.length > 128) {
      return { ok: false, status: 400, error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' };
    }

    const creds = this.data.userCredentials ?? {};
    if (creds[email]) {
      return {
        ok: false,
        status: 409,
        error: 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول مباشرة.',
      };
    }

    const existingEmailOwner = Object.values(this.data.userEmails).some(
      (e) => e.toLowerCase() === email
    );
    if (email === this.getPrimaryOwnerEmail() || existingEmailOwner) {
      return {
        ok: false,
        status: 409,
        error: 'هذا البريد مرتبط بحساب قائم. استخدم تسجيل الدخول بحساب Google أو بريداً آخر.',
      };
    }

    const uid = `user_${randomBytes(6).toString('hex')}`;
    const handleBase = email.split('@')[0].replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 20) || 'sawtna';
    const user = this.identifyOrSyncUser({
      uid,
      displayName,
      handle: `${handleBase}_${uid.slice(-4)}`,
      email,
      bio: 'عضو مسجل في منصة سَمَر الصوتية',
    });

    this.data.userCredentials = {
      ...creds,
      [email]: {
        uid,
        email,
        passwordHash: hashPassword(password),
        createdAt: Date.now(),
      },
    };
    this.persistNow();
    return { ok: true, user: this.decorateUser(user) };
  }

  loginWithEmail(input: {
    email: string;
    password: string;
  }): { ok: boolean; status?: number; user?: UserProfile; error?: string } {
    const email = String(input.email || '').trim().toLowerCase();
    const password = String(input.password || '');

    if (!email || !password) {
      return { ok: false, status: 400, error: 'البريد الإلكتروني وكلمة المرور مطلوبان.' };
    }

    const now = Date.now();
    const attempt = this.loginAttempts.get(email);
    if (attempt && attempt.resetAt > now && attempt.count >= 6) {
      const waitSec = Math.ceil((attempt.resetAt - now) / 1000);
      return {
        ok: false,
        status: 429,
        error: `محاولات متكررة كثيرة. يرجى الانتظار ${waitSec} ثانية.`,
      };
    }

    const cred = this.data.userCredentials?.[email];
    if (!cred || !verifyPasswordHash(password, cred.passwordHash)) {
      const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      this.loginAttempts.set(email, {
        count: nextCount,
        resetAt: attempt && attempt.resetAt > now ? attempt.resetAt : now + 60_000,
      });
      return { ok: false, status: 401, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
    }

    const existing = this.data.users[cred.uid];
    if (!existing) {
      return { ok: false, status: 404, error: 'لم يتم العثور على بيانات الحساب.' };
    }
    if (existing.isBanned) {
      return { ok: false, status: 403, error: 'تم حظر هذا الحساب من دخول المنصة.' };
    }

    this.loginAttempts.delete(email);
    existing.isOnline = true;
    this.scheduleSave();
    return { ok: true, user: this.decorateUser(existing) };
  }

  switchUserEmail(
    uid: string,
    input: { newEmail: string; currentPassword?: string }
  ): { ok: boolean; status?: number; user?: UserProfile; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, status: 404, error: 'الحساب غير موجود.' };
    if (user.isBanned) return { ok: false, status: 403, error: 'الحساب مقيد حالياً.' };

    const newEmail = String(input.newEmail || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 160) {
      return { ok: false, status: 400, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
    }

    const oldEmail = (this.data.userEmails[uid] || user.email || '').trim().toLowerCase();
    if (oldEmail && oldEmail === newEmail) {
      return { ok: false, status: 400, error: 'هذا البريد الإلكتروني مرتبط بحسابك بالفعل.' };
    }

    const usedByOther =
      Object.entries(this.data.userEmails).some(
        ([otherUid, e]) => otherUid !== uid && e.trim().toLowerCase() === newEmail
      ) ||
      Boolean(this.data.userCredentials?.[newEmail] && this.data.userCredentials[newEmail].uid !== uid);
    if (usedByOther) {
      return { ok: false, status: 409, error: 'هذا البريد الإلكتروني مستخدم في حساب آخر.' };
    }

    const creds = this.data.userCredentials ?? {};
    const existingCred = oldEmail ? creds[oldEmail] : undefined;
    if (existingCred) {
      const provided = String(input.currentPassword || '');
      if (!provided || !verifyPasswordHash(provided, existingCred.passwordHash)) {
        return { ok: false, status: 401, error: 'كلمة المرور الحالية غير صحيحة لتأكيد تبديل البريد.' };
      }
      delete creds[oldEmail];
      creds[newEmail] = { ...existingCred, email: newEmail };
      this.data.userCredentials = creds;
    }

    const wasPrimaryOwner = this.isPrimaryAdmin(uid);
    this.data.userEmails[uid] = newEmail;
    user.email = newEmail;

    // Transfer primary admin ownership seamlessly when the owner switches their Gmail
    if (wasPrimaryOwner) {
      this.data.primaryOwnerEmail = newEmail;
      ADMIN_EMAILS.clear();
      ADMIN_EMAILS.add(newEmail);
      user.isAdmin = true;
      user.isPrimaryOwner = true;
      user.hasUnlimitedCoins = true;
      user.userCode = '1';
      this.pushAudit(uid, 'تبديل بريد المالك الرئيسي', `${oldEmail || 'غير محدد'} → ${newEmail}`);
    }

    this.persistNow();
    return { ok: true, user: this.decorateUser(user) };
  }

  changeUserPassword(
    uid: string,
    input: { currentPassword?: string; newPassword: string }
  ): { ok: boolean; status?: number; user?: UserProfile; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, status: 404, error: 'الحساب غير موجود.' };
    if (user.isBanned) return { ok: false, status: 403, error: 'الحساب مقيد حالياً.' };

    const email = (this.data.userEmails[uid] || user.email || '').trim().toLowerCase();
    if (!email) {
      return { ok: false, status: 400, error: 'يرجى ربط بريد إلكتروني بحسابك أولاً.' };
    }

    const newPassword = String(input.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      return { ok: false, status: 400, error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' };
    }

    const creds = this.data.userCredentials ?? {};
    const existingCred = creds[email];
    if (existingCred) {
      const provided = String(input.currentPassword || '');
      if (!provided || !verifyPasswordHash(provided, existingCred.passwordHash)) {
        return { ok: false, status: 401, error: 'كلمة المرور الحالية غير صحيحة.' };
      }
    }

    this.data.userCredentials = {
      ...creds,
      [email]: {
        uid,
        email,
        passwordHash: hashPassword(newPassword),
        createdAt: existingCred?.createdAt ?? Date.now(),
      },
    };
    this.pushAudit(uid, existingCred ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور جديدة', email);
    this.persistNow();
    return { ok: true, user: this.decorateUser(user) };
  }

  private enforceBanExpiry(user: UserProfile | undefined): void {
    if (!user || !user.isBanned) return;
    if (typeof user.banExpiresAt === 'number' && user.banExpiresAt > 0 && Date.now() >= user.banExpiresAt) {
      user.isBanned = false;
      user.banReason = undefined;
      user.banExpiresAt = null;
      user.bannedAt = undefined;
      user.bannedByName = undefined;
      this.scheduleSave();
    }
  }

  getBootstrap(uid: string) {
    const rawUser = this.data.users[uid] ?? this.identifyOrSyncUser({ uid });
    this.enforceBanExpiry(rawUser);
    const user = this.decorateUser(rawUser);
    const rooms = Object.values(this.data.rooms)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => this.decorateRoom(r));
    const messagesByRoom: Record<string, RoomMessage[]> = {};
    for (const [roomId, msgs] of Object.entries(this.data.messagesByRoom)) {
      messagesByRoom[roomId] = msgs.map((m) => {
        const senderLive = this.data.users[m.senderId];
        const recipientLive = m.recipientId ? this.data.users[m.recipientId] : undefined;
        return {
          ...m,
          senderAvatarFrame: senderLive ? senderLive.equippedAvatarFrame : m.senderAvatarFrame,
          senderVerifyBadge: senderLive ? senderLive.equippedVerifyBadge : m.senderVerifyBadge,
          senderChatFrame: senderLive ? senderLive.equippedChatFrame : m.senderChatFrame,
          recipientAvatarFrame: recipientLive
            ? recipientLive.equippedAvatarFrame
            : m.recipientAvatarFrame,
          isPrimaryOwner: m.isPrimaryOwner || this.isPrimaryAdmin(m.senderId),
        };
      });
    }
    const activeGamesByRoom: Record<string, RoomGameState> = {};
    for (const [roomId, gameId] of Object.entries(this.data.activeGameIdByRoom)) {
      const g = this.data.gamesById[gameId];
      if (g) {
        activeGamesByRoom[roomId] = this.decorateGameForViewer(g, uid);
      }
    }

    const activeEventsByRoom: Record<string, RoomEventState> = {};
    for (const [roomId, ev] of Object.entries(this.data.activeEventByRoom ?? {})) {
      if (ev) {
        activeEventsByRoom[roomId] = this.sanitizeRoomEvent(ev);
      }
    }

    const onlineSnap = this.getOnlineGamesSnapshot(uid);
    const myBlockedUids = this.getBlockedUids(uid);

    return {
      currentUser: { ...user, blockedUids: myBlockedUids },
      communityUsers: Object.values(this.data.users).map((u) => {
        const d = this.decorateUser(u);
        if (u.uid === uid) return d;
        const hideRoom =
          this.isBlockedEitherWay(uid, u.uid) || u.allowFriendRoomFollow === false;
        if (hideRoom) {
          return { ...d, currentRoomId: null, currentRoomTitle: null };
        }
        const liveRoom = d.currentRoomId ? this.data.rooms[d.currentRoomId] : undefined;
        return {
          ...d,
          currentRoomTitle: liveRoom ? liveRoom.title : d.currentRoomTitle ?? null,
        };
      }),
      rooms,
      messagesByRoom,
      giftCatalog: this.data.giftCatalog.filter((g) => g.enabled !== false),
      storeCosmetics: this.getStoreCosmeticsCatalog(false),
      storeThemes: this.getStoreThemesCatalog(false),
      storeVipPackages: this.getStoreVipPackagesCatalog(),
      roomLeague: this.getRoomLeagueSnapshot(),
      recentOpponents: this.getRecentOpponents(uid),
      categories: this.data.categories,
      walletTransactions: this.data.walletTransactionsByUser[uid] ?? [],
      dailyClaimed: this.data.dailyClaimDates[uid] === getUtcDayKey(),
      friendships: this.data.friendships.filter(
        (f) =>
          f.participants.includes(uid) &&
          !f.participants.some((p) => p !== uid && this.isBlockedEitherWay(uid, p))
      ),
      directMessages: this.data.directMessages.filter(
        (m) => m.senderUid === uid || m.friendUid === uid
      ),
      notifications: this.data.notificationsByUser[uid] ?? [],
      activeGamesByRoom,
      activeEventsByRoom,
      onlineGames: onlineSnap.myGames,
      openOnlineGames: onlineSnap.openTables,
      friendOnlineGames: onlineSnap.friendGames,
      onlineInvites: onlineSnap.invites,
      blockedUids: myBlockedUids,
      deletedRoomIds: this.data.deletedRoomIds ?? [],
      deletedGiftIds: this.data.deletedGiftIds ?? [],
    };
  }

  getUser(uid: string): UserProfile | undefined {
    const u = this.data.users[uid];
    return u ? this.decorateUser(u) : undefined;
  }

  getPublicUserProfile(viewerUid: string, targetUid: string): PublicUserProfile | null {
    const raw = this.data.users[targetUid];
    if (!raw) return null;
    const decorated = this.decorateUser(raw);

    const ownedRoomRaw = Object.values(this.data.rooms).find((r) => r.hostId === targetUid);
    const currentRoomRaw = raw.currentRoomId ? this.data.rooms[raw.currentRoomId] : undefined;

    const giftCountMap = new Map<string, PublicUserGiftSummary>();
    for (const ev of this.data.giftEvents) {
      if (ev.recipientId !== targetUid) continue;
      const g = ev.gift;
      if (!g?.id) continue;
      const existing = giftCountMap.get(g.id);
      if (existing) {
        existing.count += Math.max(1, ev.quantity || 1);
      } else {
        giftCountMap.set(g.id, {
          giftId: g.id,
          giftName: g.name,
          imageUrl: g.imageUrl,
          accentHex: g.accentHex,
          count: Math.max(1, ev.quantity || 1),
        });
      }
    }

    let friendshipStatus: PublicUserProfile['friendshipStatus'] = 'none';
    let friendshipId: string | undefined;
    if (viewerUid === targetUid) {
      friendshipStatus = 'self';
    } else {
      const fr = this.data.friendships.find(
        (f) =>
          f.status !== 'declined' &&
          f.participants.includes(viewerUid) &&
          f.participants.includes(targetUid)
      );
      if (fr) {
        friendshipId = fr.id;
        if (fr.status === 'accepted') friendshipStatus = 'accepted';
        else if (fr.requesterId === viewerUid) friendshipStatus = 'pending_sent';
        else friendshipStatus = 'pending_received';
      }
    }

    const hideRoomFromViewer =
      viewerUid !== targetUid &&
      (this.isBlockedEitherWay(viewerUid, targetUid) || raw.allowFriendRoomFollow === false);

    return {
      uid: decorated.uid,
      userCode: decorated.userCode,
      displayName: decorated.displayName,
      handle: decorated.handle,
      avatarUrl: decorated.avatarUrl,
      bio: decorated.bio || '',
      level: decorated.level,
      vipTier: decorated.vipTier || 'none',
      equippedAvatarFrame: decorated.equippedAvatarFrame,
      equippedVerifyBadge: decorated.equippedVerifyBadge,
      equippedChatFrame: decorated.equippedChatFrame,
      equippedTitles: (decorated.equippedTitles ?? []).slice(0, 3),
      isOnline: Boolean(decorated.isOnline),
      isPrimaryOwner: Boolean(decorated.isPrimaryOwner),
      totalGiftsSent: decorated.totalGiftsSent,
      totalGiftsReceived: decorated.totalGiftsReceived,
      currentRoomId: hideRoomFromViewer ? undefined : currentRoomRaw?.id,
      currentRoomTitle: hideRoomFromViewer ? undefined : currentRoomRaw?.title,
      currentRoomIsPublic:
        hideRoomFromViewer || !currentRoomRaw ? undefined : currentRoomRaw.privacy !== 'private',
      ownedRoom: ownedRoomRaw
        ? {
            id: ownedRoomRaw.id,
            roomNumber: ownedRoomRaw.roomNumber,
            title: ownedRoomRaw.title,
            listenerCount: (ownedRoomRaw.listeners ?? []).length,
            isLiveBroadcast: ownedRoomRaw.isLiveBroadcast,
            privacy: ownedRoomRaw.privacy ?? 'public',
          }
        : null,
      recentGiftsReceived: Array.from(giftCountMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
      friendshipStatus,
      friendshipId,
      isBlockedByMe: this.isBlockedBy(viewerUid, targetUid),
    };
  }

  searchUsers(viewerUid: string, rawQuery: string): UserProfile[] {
    const q = String(rawQuery || '').trim().replace(/^#/, '').toLowerCase();
    if (!q) return [];
    const all = Object.values(this.data.users)
      .filter((u) => u.uid !== viewerUid)
      .map((u) => this.decorateUser(u));
    const exactCodeMatches = all.filter((u) => (u.userCode || '').toLowerCase() === q);
    const otherMatches = all.filter(
      (u) =>
        (u.userCode || '').toLowerCase() !== q &&
        ((u.userCode || '').toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.handle.toLowerCase().includes(q) ||
          u.uid.toLowerCase() === q)
    );
    return [...exactCodeMatches, ...otherMatches].slice(0, 30);
  }

  getRecentOpponents(uid: string): RecentOpponent[] {
    const list = this.data.recentOpponentsByUser?.[uid] ?? [];
    return list.slice(0, 25).map((op) => {
      const live = this.data.users[op.uid];
      if (!live) return op;
      return {
        ...op,
        userCode: live.userCode || op.userCode,
        displayName: live.displayName || op.displayName,
        handle: live.handle || op.handle,
        avatarUrl: live.avatarUrl || op.avatarUrl,
        level: live.level,
        equippedAvatarFrame: live.equippedAvatarFrame,
        equippedVerifyBadge: live.equippedVerifyBadge,
        isOnline: live.isOnline,
        isPrimaryOwner: this.isPrimaryAdmin(live.uid),
      };
    });
  }

  private recordRecentOpponentsForGame(
    game: RoomGameState,
    matchResult?: MatchSummaryResult
  ): void {
    const players = game.players ?? [];
    if (players.length < 2) return;
    const now = Date.now();
    this.data.recentOpponentsByUser = this.data.recentOpponentsByUser ?? {};

    for (const me of players) {
      if (!me.uid || isPracticeBotUid(me.uid)) continue;
      if (!this.data.users[me.uid]) continue;

      const myOutcome = matchResult?.outcomes.find((o) => o.uid === me.uid);
      const current = this.data.recentOpponentsByUser[me.uid] ?? [];
      const next = [...current];

      for (const opp of players) {
        if (!opp.uid || opp.uid === me.uid) continue;
        // Skip internal practice bots only if you want real opponents, wait — user said "اخر 25 شخص لعبت ضدهم"
        const liveOpp = this.data.users[opp.uid];
        const entry: RecentOpponent = {
          uid: opp.uid,
          userCode: liveOpp?.userCode,
          displayName: liveOpp?.displayName || opp.displayName || 'لاعب',
          handle: liveOpp?.handle || (isPracticeBotUid(opp.uid) ? 'bot' : opp.uid.slice(0, 8)),
          avatarUrl: liveOpp?.avatarUrl || opp.avatarUrl || '',
          level: liveOpp?.level,
          equippedAvatarFrame: liveOpp?.equippedAvatarFrame,
          equippedVerifyBadge: liveOpp?.equippedVerifyBadge,
          isOnline: liveOpp?.isOnline ?? false,
          isPrimaryOwner: liveOpp ? this.isPrimaryAdmin(liveOpp.uid) : false,
          gameType: game.gameType,
          result: myOutcome?.result,
          playedAt: now,
        };
        const existingIdx = next.findIndex((item) => item.uid === opp.uid);
        if (existingIdx >= 0) next.splice(existingIdx, 1);
        next.unshift(entry);
      }

      this.data.recentOpponentsByUser[me.uid] = next.slice(0, 25);
    }
  }

  getRoom(roomId: string): VoiceRoom | undefined {
    const r = this.data.rooms[roomId];
    return r ? this.decorateRoom(r) : undefined;
  }

  updateUserProfile(
    uid: string,
    displayName: string,
    bio: string,
    avatarUrl?: string
  ): { ok: boolean; user?: UserProfile; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'الحساب غير موجود.' };
    const cleanName = displayName.trim().slice(0, 50);
    if (!cleanName) return { ok: false, error: 'الاسم المعروض مطلوب.' };
    let nextAvatarUrl = user.avatarUrl;
    if (typeof avatarUrl === 'string' && avatarUrl.trim()) {
      const check = validateMediaUrlInput(avatarUrl.trim());
      if (!check.valid || !check.value) {
        return { ok: false, error: 'رابط الصورة الشخصية غير صالح.' };
      }
      nextAvatarUrl = check.value;
    }
    const updated: UserProfile = {
      ...user,
      displayName: cleanName,
      bio: bio.trim().slice(0, 180),
      avatarUrl: nextAvatarUrl,
    };
    this.data.users[uid] = updated;
    // Also reflect displayName & avatarUrl in any seated rooms
    for (const room of Object.values(this.data.rooms)) {
      if (room.hostId === uid) {
        room.hostName = cleanName;
        room.hostAvatar = nextAvatarUrl;
      }
      room.seats = room.seats.map((s) =>
        s.occupiedByUid === uid
          ? { ...s, displayName: cleanName, avatarUrl: nextAvatarUrl }
          : s
      );
      if (room.members) {
        room.members = room.members.map((m) =>
          m.uid === uid
            ? { ...m, displayName: cleanName, avatarUrl: nextAvatarUrl }
            : m
        );
      }
    }
    this.persistNow();
    return { ok: true, user: this.decorateUser(updated) };
  }

  createRoom(
    hostUid: string,
    payload: {
      title: string;
      category: Exclude<RoomCategory, 'الكل'>;
      description?: string;
      maxSeats?: number;
      privacy?: RoomPrivacy;
      password?: string;
      language?: RoomLanguage;
      backgroundId?: string;
      coverImage?: string;
      announcement?: string;
      isLiveBroadcast?: boolean;
      micAccessMode?: 'open' | 'request_only';
    }
  ): { ok: boolean; room?: VoiceRoom; systemMessage?: RoomMessage; error?: string } {
    const host = this.data.users[hostUid];
    if (!host) return { ok: false, error: 'يجب تسجيل الدخول أولاً.' };
    if (host.isBanned) return { ok: false, error: 'حسابك محظور ولا يمكنه إنشاء غرف.' };

    const existingOwnedRoom = Object.values(this.data.rooms).find((r) => r.hostId === hostUid);
    if (existingOwnedRoom) {
      return {
        ok: false,
        error: 'لديك غرفتك الدائمة بالفعل ولا يمكن إنشاء غرفة أخرى.',
      };
    }

    const cleanTitle = (payload.title || '').trim().slice(0, 80);
    if (cleanTitle.length < 2) {
      return { ok: false, error: 'عنوان الغرفة يجب أن لا يقل عن حرفين.' };
    }
    const startingLevel = 1;
    const requestedSeats = Number(payload.maxSeats ?? 0);
    const seatErr = getRoomSeatLimitError(startingLevel, requestedSeats);
    const maxSeats = seatErr ? 0 : requestedSeats;
    const privacy: RoomPrivacy = payload.privacy === 'private' ? 'private' : 'public';
    const rawPassword = (payload.password || '').trim();
    if (privacy === 'private' && rawPassword.length < 3) {
      return { ok: false, error: 'الغرفة الخاصة تتطلب كلمة مرور من 3 أحرف أو أرقام على الأقل.' };
    }

    const coverCheck = validateMediaUrlInput(payload.coverImage);
    if (!coverCheck.valid) {
      return { ok: false, error: 'رابط صورة الغرفة غير صالح.' };
    }

    const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const roomNumber = Math.floor(10000 + Math.random() * 89999);
    const theme =
      ROOM_THEMES_CATALOG.find((t) => t.id === payload.backgroundId) ?? ROOM_THEMES_CATALOG[0];
    const startDef = getRoomLevelDef(startingLevel);

    const room: VoiceRoom = {
      id: roomId,
      roomNumber,
      title: cleanTitle,
      category: payload.category || 'دردشة',
      description:
        (payload.description || '').trim().slice(0, 240) ||
        'غرفة صوتية دائمة للحوار والتفاعل وتبادل الهدايا والألعاب.',
      coverImage: coverCheck.value || theme.imageUrl,
      backgroundId: theme.id,
      announcement:
        (payload.announcement || '').trim().slice(0, 240) ||
        `مرحباً بكم في غرفة ${cleanTitle}! تفضل بالصعود إلى المايك أو المشاركة في الدردشة.`,
      privacy,
      hasPassword: privacy === 'private',
      language: payload.language || 'ar',
      isFeatured: false,
      isLiveBroadcast: Boolean(payload.isLiveBroadcast),
      hostId: host.uid,
      hostName: host.displayName,
      hostAvatar: host.avatarUrl,
      maxSeats,
      micLayout: 'default',
      rolePermissions: {
        co_owner: [...ALL_MOD_PERMISSIONS],
        moderator: [...DEFAULT_MOD_PERMISSIONS],
      },
      roomLevel: startingLevel,
      roomXp: 0,
      maxListeners: startDef.maxListenersAllowed,
      micAccessMode: payload.micAccessMode === 'request_only' ? 'request_only' : 'open',
      isPermanent: true,
      status: 'live',
      listenerCount: 0,
      giftCoinsTotal: 0,
      seats: buildEmptySeats(maxSeats),
      listeners: [],
      members: [
        {
          uid: host.uid,
          displayName: host.displayName,
          avatarUrl: host.avatarUrl,
          level: host.level,
          role: 'owner',
          permissions: [
            'mute_speakers',
            'kick_users',
            'ban_users',
            'lock_seats',
            'manage_mic_requests',
            'manage_messages',
            'edit_room',
          ],
          isMutedByMod: false,
          audioStatus: 'disconnected',
          joinedAt: Date.now(),
        },
      ],
      micRequests: [],
      bans: [],
      createdAt: Date.now(),
    };

    this.data.rooms[roomId] = room;
    this.recordUserActivity(hostUid, 'room_created', 1);
    if (privacy === 'private' && rawPassword) {
      this.data.roomPasswordHashes[roomId] = hashPassword(rawPassword);
      const unlocked = this.data.unlockedRoomsByUser[hostUid] ?? [];
      this.data.unlockedRoomsByUser[hostUid] = Array.from(new Set([...unlocked, roomId]));
    }

    const systemMessage = this.appendRoomMessage(roomId, {
      senderId: 'system',
      senderName: 'صَوتنا',
      text: `تم إنشاء وحفظ غرفتك الدائمة "${room.title}" (#${roomNumber}) بنجاح! المستوى 1 (8 مايكات · سعة ${startDef.maxListenersAllowed} مستمع).`,
      type: 'system',
    });

    // Notify friends who favorited host or accepted friends
    for (const fr of this.data.friendships) {
      if (fr.status === 'accepted' && fr.participants.includes(hostUid)) {
        const friendUid = fr.requesterId === hostUid ? fr.recipientId : fr.requesterId;
        this.pushNotification(friendUid, {
          type: 'favorite_live',
          title: 'صديقك بدأ غرفة مباشرة',
          body: `افتتح ${host.displayName} غرفة "${room.title}" الآن`,
          roomId,
          fromUid: hostUid,
          fromName: host.displayName,
        });
      }
    }

    // Flush immediately so user-created rooms survive restarts & page reloads reliably
    this.persistNow();
    return { ok: true, room, systemMessage };
  }

  hasRoomPerm(room: VoiceRoom, actorUid: string, perm: ModeratorPermission): boolean {
    if (room.hostId === actorUid || this.isAppAdmin(actorUid)) return true;
    const m = room.members?.find((item) => item.uid === actorUid);
    if (!m) return false;
    if (m.role === 'owner') return true;
    if (m.role === 'co_owner') {
      const rankPerms = room.rolePermissions?.co_owner;
      return Array.isArray(rankPerms) ? rankPerms.includes(perm) : true;
    }
    if (m.role === 'moderator') {
      const rankPerms = room.rolePermissions?.moderator;
      if (Array.isArray(rankPerms)) return rankPerms.includes(perm);
      return (m.permissions ?? DEFAULT_MOD_PERMISSIONS).includes(perm);
    }
    return false;
  }

  setRoomRolePermissions(
    roomId: string,
    actorUid: string,
    role: 'co_owner' | 'moderator',
    permissions: ModeratorPermission[]
  ): { ok: boolean; room?: VoiceRoom; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (room.hostId !== actorUid && !this.isAppAdmin(actorUid)) {
      return { ok: false, error: 'مدير الروم فقط يمكنه ضبط صلاحيات الرتب.' };
    }
    if (role !== 'co_owner' && role !== 'moderator') {
      return { ok: false, error: 'الرتبة المحددة غير صالحة.' };
    }
    const validSet = new Set<ModeratorPermission>(ALL_MOD_PERMISSIONS);
    const cleaned = Array.from(
      new Set((Array.isArray(permissions) ? permissions : []).filter((p): p is ModeratorPermission => validSet.has(p)))
    );
    const current: RoomRolePermissions = room.rolePermissions ?? {
      co_owner: [...ALL_MOD_PERMISSIONS],
      moderator: [...DEFAULT_MOD_PERMISSIONS],
    };
    room.rolePermissions = {
      ...current,
      [role]: cleaned,
    };
    room.members = (room.members ?? []).map((m) =>
      m.role === role ? { ...m, permissions: [...cleaned] } : m
    );
    this.persistNow();
    return { ok: true, room };
  }

  verifyRoomEntry(roomId: string, uid: string, password?: string): { ok: boolean; error?: string; needsPassword?: boolean } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (room.status === 'ended') return { ok: false, error: 'انتهت هذه الغرفة بالفعل.' };
    const user = this.data.users[uid];
    if (user?.isBanned) return { ok: false, error: 'حسابك محظور من دخول الغرف.' };
    if (room.bans?.some((b) => b.uid === uid)) {
      return { ok: false, error: 'أنت محظور من دخول هذه الغرفة.' };
    }
    if (room.hasPassword && room.hostId !== uid && !this.isAppAdmin(uid)) {
      const unlocked = this.data.unlockedRoomsByUser[uid] ?? [];
      if (!unlocked.includes(roomId)) {
        if (!password) {
          return { ok: false, needsPassword: true, error: 'هذه الغرفة محمية بكلمة مرور.' };
        }
        const hash = this.data.roomPasswordHashes[roomId];
        if (!hash || !verifyPasswordHash(password.trim(), hash)) {
          return { ok: false, needsPassword: true, error: 'كلمة مرور الغرفة غير صحيحة.' };
        }
        this.data.unlockedRoomsByUser[uid] = Array.from(new Set([...unlocked, roomId]));
        this.scheduleSave();
      }
    }
    return { ok: true };
  }

  joinRoomMember(roomId: string, uid: string): { ok: boolean; room?: VoiceRoom; joinMessage?: RoomMessage; error?: string } {
    const entry = this.verifyRoomEntry(roomId, uid);
    if (!entry.ok) return { ok: false, error: entry.error };
    const room = this.data.rooms[roomId];
    const user = this.data.users[uid] ?? this.identifyOrSyncUser({ uid });

    const maxCap = room.maxListeners ?? getRoomLevelDef(room.roomLevel ?? 1).maxListenersAllowed;
    if (
      !room.listeners.some((l) => l.uid === uid) &&
      room.listenerCount >= maxCap &&
      room.hostId !== uid &&
      !this.isAppAdmin(uid)
    ) {
      return {
        ok: false,
        error: `وصلت الغرفة إلى السعة القصوى (${maxCap} مستمع)؛ ارفع مستوى الغرفة لزيادة السعة.`,
      };
    }

    if (!room.listeners.some((l) => l.uid === uid)) {
      room.listeners = [user, ...room.listeners.filter((l) => l.uid !== uid)];
    }
    room.listenerCount = room.listeners.length;

    room.members = room.members ?? [];
    const existingMember = room.members.find((m) => m.uid === uid);
    if (!existingMember) {
      room.members.push({
        uid: user.uid,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        level: user.level,
        role: room.hostId === uid ? 'owner' : 'listener',
        permissions: room.hostId === uid ? ['mute_speakers', 'kick_users', 'ban_users', 'lock_seats', 'manage_mic_requests', 'manage_messages', 'edit_room'] : [],
        isMutedByMod: false,
        isPrimaryOwner: this.isPrimaryAdmin(user.uid),
        audioStatus: 'disconnected',
        joinedAt: Date.now(),
      });
    }

    user.currentRoomId = roomId;
    user.currentRoomTitle = room.title;

    const isOwnerAccount = this.isPrimaryAdmin(user.uid);
    const joinMessage = this.appendRoomMessage(roomId, {
      senderId: user.uid,
      senderName: user.displayName,
      senderAvatar: user.avatarUrl,
      senderLevel: user.level,
      senderVipTier: isOwnerAccount ? 'royal' : (user.vipTier || 'none'),
      senderEntryBanner: user.equippedEntryBanner,
      isPrimaryOwner: isOwnerAccount,
      text: `انضم ${user.displayName} إلى الغرفة`,
      type: 'join',
    });

    this.recordUserActivity(uid, 'room_visit', 1);
    this.awardUserXp(uid, 5);
    this.scheduleSave();
    return { ok: true, room, joinMessage };
  }

  leaveRoomMember(roomId: string, uid: string): { room?: VoiceRoom; leaveMessage?: RoomMessage } {
    const room = this.data.rooms[roomId];
    if (!room) return {};
    const user = this.data.users[uid];

    room.listeners = room.listeners.filter((l) => l.uid !== uid);
    room.listenerCount = room.listeners.length;

    room.seats = room.seats.map((s) =>
      s.occupiedByUid === uid
        ? {
            ...s,
            occupiedByUid: '',
            displayName: '',
            avatarUrl: '',
            isMuted: true,
            isSpeaking: false,
            audioStatus: 'disconnected',
          }
        : s
    );

    if (room.members) {
      room.members = room.members.map((m) =>
        m.uid === uid ? { ...m, audioStatus: 'disconnected' } : m
      );
    }

    if (user && user.currentRoomId === roomId) {
      user.currentRoomId = null;
      user.currentRoomTitle = null;
    }

    const leaveMessage = user
      ? this.appendRoomMessage(roomId, {
          senderId: user.uid,
          senderName: user.displayName,
          text: `غادر ${user.displayName} الغرفة`,
          type: 'leave',
        })
      : undefined;

    this.scheduleSave();
    return { room, leaveMessage };
  }

  syncRoomsPresence(activeUidsByRoom: Map<string, Set<string>>): string[] {
    const changedRoomIds: string[] = [];
    const activeRoomByUid = new Map<string, string>();

    for (const room of Object.values(this.data.rooms)) {
      const activeSet = activeUidsByRoom.get(room.id) ?? new Set<string>();
      for (const uid of activeSet) {
        activeRoomByUid.set(uid, room.id);
      }

      const prevListenerUids = room.listeners.map((l) => l.uid);
      const nextListeners: UserProfile[] = [];
      const seen = new Set<string>();

      for (const l of room.listeners) {
        if (activeSet.has(l.uid) && !seen.has(l.uid)) {
          seen.add(l.uid);
          nextListeners.push(this.data.users[l.uid] ?? l);
        }
      }
      for (const uid of activeSet) {
        if (!seen.has(uid)) {
          const u = this.data.users[uid];
          if (u) {
            seen.add(uid);
            nextListeners.push(u);
          }
        }
      }

      let roomChanged =
        room.listenerCount !== nextListeners.length ||
        prevListenerUids.length !== nextListeners.length ||
        prevListenerUids.some((uid, idx) => nextListeners[idx]?.uid !== uid);

      room.listeners = nextListeners;
      room.listenerCount = nextListeners.length;

      room.seats = room.seats.map((s) => {
        if (s.occupiedByUid && !activeSet.has(s.occupiedByUid)) {
          roomChanged = true;
          return {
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
          };
        }
        return s;
      });

      if (room.members) {
        room.members = room.members.map((m) =>
          !activeSet.has(m.uid) && m.audioStatus !== 'disconnected'
            ? { ...m, audioStatus: 'disconnected' }
            : m
        );
      }

      if (roomChanged) {
        changedRoomIds.push(room.id);
      }
    }

    for (const user of Object.values(this.data.users)) {
      const liveRoomId = activeRoomByUid.get(user.uid) ?? null;
      if (liveRoomId) {
        const liveRoom = this.data.rooms[liveRoomId];
        user.currentRoomId = liveRoomId;
        user.currentRoomTitle = liveRoom?.title ?? null;
      } else if (user.currentRoomId) {
        user.currentRoomId = null;
        user.currentRoomTitle = null;
      }
    }

    if (changedRoomIds.length > 0) {
      this.scheduleSave();
    }
    return changedRoomIds;
  }

  updateAudioStatus(roomId: string, uid: string, audioStatus: AudioConnectionStatus): VoiceRoom | undefined {
    const room = this.data.rooms[roomId];
    if (!room) return undefined;
    room.members = room.members ?? [];
    const member = room.members.find((m) => m.uid === uid);
    if (member) {
      member.audioStatus = audioStatus;
    }
    room.seats = room.seats.map((s) =>
      s.occupiedByUid === uid ? { ...s, audioStatus } : s
    );
    this.scheduleSave();
    return room;
  }

  handleSeatAction(
    roomId: string,
    actorUid: string,
    payload: {
      action:
        | 'claim'
        | 'leave'
        | 'mute'
        | 'speaking'
        | 'lock'
        | 'lock_all_empty'
        | 'unlock_all'
        | 'mod_mute'
        | 'demote';
      seatIndex?: number;
      targetUid?: string;
      isMuted?: boolean;
      isLocked?: boolean;
      isSpeaking?: boolean;
    }
  ): { ok: boolean; room?: VoiceRoom; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    const user = this.data.users[actorUid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    if (room.bans?.some((b) => b.uid === actorUid)) {
      return { ok: false, error: 'أنت محظور في هذه الغرفة.' };
    }

    const member = room.members?.find((m) => m.uid === actorUid);

    if (payload.action === 'claim') {
      if ((room.roomLevel ?? 1) < MIN_LEVEL_FOR_MICS && !this.isAppAdmin(actorUid)) {
        return {
          ok: false,
          error: `المايكات مغلقة حتى يصل مستوى الغرفة إلى ${MIN_LEVEL_FOR_MICS} (تبدأ بـ 4 مايكات وحتى 12 مايك).`,
        };
      }
      if (this.isTrialDemoUser(actorUid)) {
        return {
          ok: false,
          error: 'تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ يرجى تسجيل الدخول بحساب حقيقي.',
        };
      }
      const idx = Number(payload.seatIndex);
      const targetSeat = room.seats.find((s) => s.seatIndex === idx);
      if (!targetSeat) return { ok: false, error: 'المقعد غير موجود.' };
      if (targetSeat.isLocked && !this.hasRoomPerm(room, actorUid, 'lock_seats')) {
        return { ok: false, error: 'هذا المايك مغلق ولا يمكن استخدامه حالياً.' };
      }
      if (
        (room.micAccessMode ?? 'open') === 'request_only' &&
        !this.hasRoomPerm(room, actorUid, 'manage_mic_requests')
      ) {
        return { ok: false, error: 'الصعود للمايك مغلق حالياً؛ أرسل طلب مايك للمشرف.' };
      }
      if (targetSeat.occupiedByUid && targetSeat.occupiedByUid !== actorUid) {
        return { ok: false, error: 'هذا المقعد مشغول حالياً.' };
      }
      const alreadySeatedSameSpot = targetSeat.occupiedByUid === actorUid;
      room.seats = room.seats.map((s) => {
        if (s.seatIndex === idx) {
          return {
            ...s,
            occupiedByUid: actorUid,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            isMuted: member?.isMutedByMod ? true : Boolean(payload.isMuted ?? false),
            isLocked: false,
            isSpeaking: false,
            isHost: room.hostId === actorUid,
            isModerator: member?.role === 'moderator' || member?.role === 'co_owner',
            roomRole: room.hostId === actorUid ? 'owner' : (member?.role ?? 'speaker'),
            isPrimaryOwner: this.isPrimaryAdmin(actorUid),
            audioStatus: member?.audioStatus ?? 'disconnected',
          };
        }
        if (s.occupiedByUid === actorUid) {
          return {
            ...s,
            occupiedByUid: '',
            displayName: '',
            avatarUrl: '',
            isMuted: true,
            isSpeaking: false,
            isHost: false,
            isModerator: false,
            roomRole: undefined,
            isPrimaryOwner: false,
          };
        }
        return s;
      });
      if (member && member.role === 'listener') member.role = 'speaker';
      if (!alreadySeatedSameSpot) {
        this.awardRoomXp(roomId, 5);
      }
    } else if (payload.action === 'leave') {
      room.seats = room.seats.map((s) =>
        s.occupiedByUid === actorUid
          ? {
              ...s,
              occupiedByUid: '',
              displayName: '',
              avatarUrl: '',
              isMuted: true,
              isSpeaking: false,
              isHost: false,
              isModerator: false,
            }
          : s
      );
      if (member && member.role === 'speaker') member.role = 'listener';
    } else if (payload.action === 'mute') {
      if (this.isTrialDemoUser(actorUid) && payload.isMuted === false) {
        return {
          ok: false,
          error: 'تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ يرجى تسجيل الدخول بحساب حقيقي.',
        };
      }
      if (member?.isMutedByMod && payload.isMuted === false && !this.hasRoomPerm(room, actorUid, 'mute_speakers')) {
        return { ok: false, error: 'تم كتم المايك من قِبل المشرف.' };
      }
      room.seats = room.seats.map((s) =>
        s.occupiedByUid === actorUid
          ? {
              ...s,
              isMuted: Boolean(payload.isMuted),
              isSpeaking: Boolean(payload.isMuted) ? false : s.isSpeaking,
            }
          : s
      );
    } else if (payload.action === 'speaking') {
      if (this.isTrialDemoUser(actorUid) && payload.isSpeaking) {
        return {
          ok: false,
          error: 'تشغيل المايكات غير متاح للحسابات التجريبية حالياً.',
        };
      }
      room.seats = room.seats.map((s) =>
        s.occupiedByUid === actorUid
          ? { ...s, isSpeaking: Boolean(payload.isSpeaking) && !s.isMuted }
          : s
      );
    } else if (payload.action === 'lock') {
      if (!this.hasRoomPerm(room, actorUid, 'lock_seats')) {
        return { ok: false, error: 'ليست لديك صلاحية قفل وفتح المقاعد.' };
      }
      const idx = Number(payload.seatIndex);
      const currentSeat = room.seats.find((s) => s.seatIndex === idx);
      if (!currentSeat) return { ok: false, error: 'المقعد غير موجود.' };
      const nextLocked = payload.isLocked !== undefined ? Boolean(payload.isLocked) : !currentSeat.isLocked;
      if (nextLocked && currentSeat.occupiedByUid === room.hostId) {
        return { ok: false, error: 'لا يمكن إغلاق مايك مالك الغرفة.' };
      }
      if (
        nextLocked &&
        currentSeat.occupiedByUid &&
        this.isPrimaryAdmin(currentSeat.occupiedByUid) &&
        actorUid !== currentSeat.occupiedByUid
      ) {
        return { ok: false, error: 'لا يمكن إغلاق مقعد المالك الرئيسي للمنصة.' };
      }
      const vacatedUid = nextLocked ? currentSeat.occupiedByUid : '';
      room.seats = room.seats.map((s) =>
        s.seatIndex === idx
          ? {
              ...s,
              isLocked: nextLocked,
              ...(nextLocked && s.occupiedByUid
                ? {
                    occupiedByUid: '',
                    displayName: '',
                    avatarUrl: '',
                    isMuted: true,
                    isSpeaking: false,
                    isModerator: false,
                    isPrimaryOwner: false,
                  }
                : {}),
            }
          : s
      );
      if (vacatedUid) {
        const vacatedMember = room.members?.find((m) => m.uid === vacatedUid);
        if (vacatedMember && vacatedMember.role === 'speaker') {
          vacatedMember.role = 'listener';
        }
      }
    } else if (payload.action === 'lock_all_empty') {
      if (!this.hasRoomPerm(room, actorUid, 'lock_seats')) {
        return { ok: false, error: 'ليست لديك صلاحية قفل المقاعد.' };
      }
      room.seats = lockAllEmptySeatsInList(room.seats);
    } else if (payload.action === 'unlock_all') {
      if (!this.hasRoomPerm(room, actorUid, 'lock_seats')) {
        return { ok: false, error: 'ليست لديك صلاحية فتح المقاعد.' };
      }
      room.seats = unlockAllSeatsInList(room.seats);
    } else if (payload.action === 'mod_mute') {
      if (!this.hasRoomPerm(room, actorUid, 'mute_speakers')) {
        return { ok: false, error: 'ليست لديك صلاحية كتم المتحدثين.' };
      }
      const targetUid = payload.targetUid;
      if (!targetUid) return { ok: false, error: 'لم يتم تحديد المتحدث.' };
      if (this.isPrimaryAdmin(targetUid) && actorUid !== targetUid) {
        return { ok: false, error: 'لا يمكن كتم المالك الرئيسي للمنصة.' };
      }
      const targetMember = room.members?.find((m) => m.uid === targetUid);
      const nextMuted = Boolean(payload.isMuted ?? true);
      if (targetMember) targetMember.isMutedByMod = nextMuted;
      room.seats = room.seats.map((s) =>
        s.occupiedByUid === targetUid
          ? { ...s, isMuted: nextMuted, isSpeaking: nextMuted ? false : s.isSpeaking }
          : s
      );
    } else if (payload.action === 'demote') {
      if (!this.hasRoomPerm(room, actorUid, 'kick_users') && !this.hasRoomPerm(room, actorUid, 'manage_mic_requests')) {
        return { ok: false, error: 'ليست لديك صلاحية إنزال المتحدث.' };
      }
      const targetUid = payload.targetUid;
      if (!targetUid) return { ok: false, error: 'لم يتم تحديد المتحدث.' };
      if (targetUid === room.hostId) return { ok: false, error: 'لا يمكن إنزال مالك الغرفة.' };
      if (this.isPrimaryAdmin(targetUid) && actorUid !== targetUid) {
        return { ok: false, error: 'لا يمكن إنزال المالك الرئيسي للمنصة من المايك.' };
      }
      room.seats = room.seats.map((s) =>
        s.occupiedByUid === targetUid
          ? {
              ...s,
              occupiedByUid: '',
              displayName: '',
              avatarUrl: '',
              isMuted: true,
              isSpeaking: false,
              isModerator: false,
              isPrimaryOwner: false,
            }
          : s
      );
      const targetMember = room.members?.find((m) => m.uid === targetUid);
      if (targetMember && targetMember.role === 'speaker') {
        targetMember.role = 'listener';
      }
    }

    this.scheduleSave();
    return { ok: true, room };
  }

  requestMic(roomId: string, uid: string): { ok: boolean; room?: VoiceRoom; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    if (this.isTrialDemoUser(uid)) {
      return {
        ok: false,
        error: 'تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ يرجى تسجيل الدخول بحساب حقيقي.',
      };
    }
    if (room.seats.some((s) => s.occupiedByUid === uid)) {
      return { ok: false, error: 'أنت جالس على مقعد صوتي بالفعل.' };
    }
    room.micRequests = room.micRequests ?? [];
    if (room.micRequests.some((r) => r.uid === uid && r.status === 'pending')) {
      return { ok: false, error: 'لديك طلب مايك معلق بالفعل.' };
    }
    const req: MicRequestItem = {
      id: `mreq_${Date.now()}_${uid}`,
      uid: user.uid,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      level: user.level,
      status: 'pending',
      createdAt: Date.now(),
    };
    room.micRequests.unshift(req);
    this.scheduleSave();
    return { ok: true, room };
  }

  decideMicRequest(
    roomId: string,
    actorUid: string,
    reqId: string,
    decision: 'accepted' | 'rejected'
  ): { ok: boolean; room?: VoiceRoom; notification?: AppNotification; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!this.hasRoomPerm(room, actorUid, 'manage_mic_requests')) {
      return { ok: false, error: 'ليست لديك صلاحية إدارة طلبات المايك.' };
    }
    room.micRequests = room.micRequests ?? [];
    const req = room.micRequests.find((r) => r.id === reqId && r.status === 'pending');
    if (!req) return { ok: false, error: 'الطلب غير موجود أو تم البت فيه.' };

    req.status = decision;
    let notif: AppNotification | undefined;
    if (decision === 'accepted') {
      const openSeat = room.seats.find((s) => !s.occupiedByUid && !s.isLocked);
      if (!openSeat) {
        req.status = 'pending';
        return { ok: false, error: 'لا توجد مقاعد فارغة متاحة حالياً.' };
      }
      const targetUser = this.data.users[req.uid];
      room.seats = room.seats.map((s) =>
        s.seatIndex === openSeat.seatIndex
          ? {
              ...s,
              occupiedByUid: req.uid,
              displayName: targetUser?.displayName ?? req.displayName,
              avatarUrl: targetUser?.avatarUrl ?? req.avatarUrl,
              isMuted: false,
              isSpeaking: false,
              isHost: room.hostId === req.uid,
            }
          : s
      );
      const m = room.members?.find((item) => item.uid === req.uid);
      if (m && m.role === 'listener') m.role = 'speaker';

      notif = this.pushNotification(req.uid, {
        type: 'mic_accepted',
        title: 'تمت الموافقة على صعودك للمايك',
        body: `أصبح بإمكانك التحدث الآن في غرفة "${room.title}"`,
        roomId,
        fromUid: actorUid,
      });
    }
    this.scheduleSave();
    return { ok: true, room, notification: notif };
  }

  moderateMember(
    roomId: string,
    actorUid: string,
    payload: {
      action: 'kick' | 'ban' | 'unban' | 'set_moderator' | 'revoke_moderator' | 'set_rank';
      targetUid: string;
      role?: 'co_owner' | 'moderator' | 'vip_member' | 'listener';
      permissions?: ModeratorPermission[];
      reason?: string;
    }
  ): { ok: boolean; room?: VoiceRoom; notification?: AppNotification; kickedUid?: string; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };

    if (payload.targetUid === room.hostId && payload.action !== 'unban') {
      return { ok: false, error: 'لا يمكن تطبيق هذا الإجراء على مالك الغرفة.' };
    }
    if (
      this.isPrimaryAdmin(payload.targetUid) &&
      payload.action !== 'unban' &&
      actorUid !== payload.targetUid
    ) {
      return { ok: false, error: 'لا يمكن طرد أو حظر المالك الرئيسي للمنصة.' };
    }

    const isOwnerOrAdmin = room.hostId === actorUid || this.isAppAdmin(actorUid);
    const actorMember = room.members?.find((m) => m.uid === actorUid);
    const isCoOwnerActor = actorMember?.role === 'co_owner';

    if (
      payload.action === 'set_moderator' ||
      payload.action === 'revoke_moderator' ||
      payload.action === 'set_rank'
    ) {
      if (!isOwnerOrAdmin && !isCoOwnerActor) {
        return { ok: false, error: 'مالك الغرفة أو نائب المدير فقط يمكنه ترقية الأعضاء.' };
      }
      room.members = room.members ?? [];
      let target = room.members.find((m) => m.uid === payload.targetUid);
      const profile = this.data.users[payload.targetUid];
      if (!target && profile) {
        target = {
          uid: profile.uid,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          level: profile.level,
          role: 'listener',
          permissions: [],
          isMutedByMod: false,
          audioStatus: 'disconnected',
          joinedAt: Date.now(),
        };
        room.members.push(target);
      }
      if (!target) return { ok: false, error: 'العضو غير موجود في الغرفة.' };

      const desiredRole: 'co_owner' | 'moderator' | 'vip_member' | 'listener' =
        payload.action === 'set_moderator'
          ? 'moderator'
          : payload.action === 'revoke_moderator'
            ? 'listener'
            : payload.role === 'co_owner' ||
                payload.role === 'moderator' ||
                payload.role === 'vip_member'
              ? payload.role
              : 'listener';

      if (isCoOwnerActor && !isOwnerOrAdmin) {
        if (target.role === 'owner' || target.role === 'co_owner') {
          return { ok: false, error: 'لا يمكنك تعديل رتبة مالك الغرفة أو نائب مدير آخر.' };
        }
        if (desiredRole === 'co_owner') {
          return { ok: false, error: 'مالك الغرفة فقط يمكنه تعيين نائب مدير.' };
        }
      }

      if (desiredRole === 'co_owner') {
        target.role = 'co_owner';
        target.permissions = Array.isArray(room.rolePermissions?.co_owner)
          ? [...room.rolePermissions!.co_owner!]
          : [...ALL_MOD_PERMISSIONS];
      } else if (desiredRole === 'moderator') {
        target.role = 'moderator';
        target.permissions = Array.isArray(room.rolePermissions?.moderator)
          ? [...room.rolePermissions!.moderator!]
          : payload.permissions?.length
            ? payload.permissions
            : [...DEFAULT_MOD_PERMISSIONS];
      } else if (desiredRole === 'vip_member') {
        target.role = 'vip_member';
        target.permissions = [];
      } else {
        target.role = room.seats.some((s) => s.occupiedByUid === target!.uid)
          ? 'speaker'
          : 'listener';
        target.permissions = [];
      }

      room.seats = room.seats.map((s) =>
        s.occupiedByUid === target!.uid
          ? {
              ...s,
              isModerator: target!.role === 'moderator' || target!.role === 'co_owner',
              roomRole: target!.role,
            }
          : s
      );

      const rankTitleMap: Record<string, string> = {
        co_owner: 'نائب مدير',
        moderator: 'مشرف',
        vip_member: 'عضو مميز',
      };
      const rankTitle = rankTitleMap[desiredRole];
      const notif = rankTitle
        ? this.pushNotification(target.uid, {
            type: 'moderator_assigned',
            title: `ترقية إلى ${rankTitle}`,
            body: `تمت ترقيتك إلى رتبة "${rankTitle}" في غرفة "${room.title}"`,
            roomId,
            fromUid: actorUid,
          })
        : undefined;
      this.persistNow();
      return { ok: true, room, notification: notif };
    }

    if (payload.action === 'kick') {
      if (!this.hasRoomPerm(room, actorUid, 'kick_users')) {
        return { ok: false, error: 'ليست لديك صلاحية طرد الأعضاء.' };
      }
      const targetM = room.members?.find((m) => m.uid === payload.targetUid);
      if (isCoOwnerActor && !isOwnerOrAdmin && targetM?.role === 'co_owner') {
        return { ok: false, error: 'لا يمكنك طرد نائب مدير آخر.' };
      }
      this.leaveRoomMember(roomId, payload.targetUid);
      room.members = (room.members ?? []).filter((m) => m.uid !== payload.targetUid);
      this.scheduleSave();
      return { ok: true, room, kickedUid: payload.targetUid };
    }

    if (payload.action === 'ban') {
      if (!this.hasRoomPerm(room, actorUid, 'ban_users')) {
        return { ok: false, error: 'ليست لديك صلاحية حظر الأعضاء.' };
      }
      const targetUser = this.data.users[payload.targetUid];
      this.leaveRoomMember(roomId, payload.targetUid);
      room.members = (room.members ?? []).filter((m) => m.uid !== payload.targetUid);
      room.bans = room.bans ?? [];
      if (!room.bans.some((b) => b.uid === payload.targetUid)) {
        room.bans.push({
          uid: payload.targetUid,
          displayName: targetUser?.displayName ?? 'عضو',
          bannedBy: actorUid,
          reason: (payload.reason || 'مخالفة قوانين الغرفة').slice(0, 200),
          createdAt: Date.now(),
        });
      }
      this.scheduleSave();
      return { ok: true, room, kickedUid: payload.targetUid };
    }

    if (payload.action === 'unban') {
      if (!this.hasRoomPerm(room, actorUid, 'ban_users')) {
        return { ok: false, error: 'ليست لديك صلاحية فك الحظر.' };
      }
      room.bans = (room.bans ?? []).filter((b) => b.uid !== payload.targetUid);
      this.scheduleSave();
      return { ok: true, room };
    }

    return { ok: false, error: 'إجراء غير مدعوم.' };
  }

  updateRoomSettings(
    roomId: string,
    actorUid: string,
    patch: {
      title?: string;
      category?: Exclude<RoomCategory, 'الكل'>;
      description?: string;
      privacy?: RoomPrivacy;
      password?: string;
      language?: RoomLanguage;
      maxSeats?: number;
      micLayout?: RoomMicLayout;
      micAccessMode?: 'open' | 'request_only';
      backgroundId?: string;
      coverImage?: string;
      announcement?: string;
      status?: 'live' | 'ended';
      transferHostUid?: string;
    }
  ): { ok: boolean; room?: VoiceRoom; systemMessage?: RoomMessage; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };

    const isOwnerOrAdmin = room.hostId === actorUid || this.isAppAdmin(actorUid);
    if (!isOwnerOrAdmin && !this.hasRoomPerm(room, actorUid, 'edit_room')) {
      return { ok: false, error: 'ليست لديك صلاحية تعديل إعدادات الغرفة.' };
    }

    if (patch.transferHostUid) {
      if (!isOwnerOrAdmin) return { ok: false, error: 'مالك الغرفة فقط يمكنه نقل الملكية.' };
      const targetUser = this.data.users[patch.transferHostUid];
      if (!targetUser) return { ok: false, error: 'المستلم غير موجود.' };
      const prevHostId = room.hostId;
      room.hostId = targetUser.uid;
      room.hostName = targetUser.displayName;
      room.hostAvatar = targetUser.avatarUrl;
      room.seats = room.seats.map((s) => ({
        ...s,
        isHost: s.occupiedByUid === targetUser.uid,
        isModerator: s.occupiedByUid === prevHostId ? true : s.isModerator,
      }));
      room.members = (room.members ?? []).map((m) => {
        if (m.uid === targetUser.uid) {
          return {
            ...m,
            role: 'owner',
            permissions: ['mute_speakers', 'kick_users', 'ban_users', 'lock_seats', 'manage_mic_requests', 'manage_messages', 'edit_room'],
          };
        }
        if (m.uid === prevHostId) {
          return { ...m, role: 'moderator', permissions: [...DEFAULT_MOD_PERMISSIONS] };
        }
        return m;
      });
    }

    if (patch.title !== undefined && patch.title.trim().length >= 2) {
      room.title = patch.title.trim().slice(0, 80);
    }
    if (patch.category !== undefined) {
      room.category = patch.category;
    }
    if (patch.description !== undefined) {
      room.description = patch.description.trim().slice(0, 240);
    }
    if (patch.language !== undefined) {
      room.language = patch.language;
    }
    if (patch.micAccessMode === 'open' || patch.micAccessMode === 'request_only') {
      room.micAccessMode = patch.micAccessMode;
    }
    if (
      patch.micLayout === 'default' ||
      patch.micLayout === 'two_top_eight_bottom' ||
      patch.micLayout === 'grid_4' ||
      patch.micLayout === 'rounds_pk'
    ) {
      room.micLayout = patch.micLayout;
    }
    if (patch.privacy !== undefined) {
      room.privacy = patch.privacy;
      room.hasPassword = patch.privacy === 'private';
      if (patch.privacy === 'private' && patch.password?.trim()) {
        this.data.roomPasswordHashes[roomId] = hashPassword(patch.password.trim());
      }
      if (patch.privacy === 'public') {
        delete this.data.roomPasswordHashes[roomId];
        room.hasPassword = false;
      }
    }
    if (patch.backgroundId) {
      const theme = ROOM_THEMES_CATALOG.find((t) => t.id === patch.backgroundId);
      if (theme) {
        const owner = this.data.users[room.hostId];
        if (
          theme.price === 0 ||
          owner?.ownedThemes?.includes(theme.id) ||
          owner?.vipTier === 'royal' ||
          this.isAppAdmin(actorUid)
        ) {
          room.backgroundId = theme.id;
        }
      }
    }
    if (patch.coverImage !== undefined) {
      const coverCheck = validateMediaUrlInput(patch.coverImage);
      if (!coverCheck.valid) {
        return { ok: false, error: 'رابط صورة الغرفة غير صالح.' };
      }
      if (coverCheck.value) {
        room.coverImage = coverCheck.value;
      } else {
        room.coverImage = undefined;
      }
    }
    let systemMessage: RoomMessage | undefined;
    if (patch.announcement !== undefined) {
      room.announcement = patch.announcement.trim().slice(0, 240);
      if (room.announcement) {
        systemMessage = this.appendRoomMessage(roomId, {
          senderId: actorUid,
          senderName: this.data.users[actorUid]?.displayName ?? 'الإدارة',
          text: `إعلان الغرفة: ${room.announcement}`,
          type: 'announcement',
        });
      }
    }
    if (patch.maxSeats !== undefined && patch.maxSeats !== room.maxSeats) {
      const requested = Number(patch.maxSeats);
      if (!ROOM_SEAT_TIERS.includes(requested as (typeof ROOM_SEAT_TIERS)[number])) {
        return { ok: false, error: 'عدد المقاعد المطلوب غير مدعوم.' };
      }
      const seatLimitError = getRoomSeatLimitError(room.roomLevel ?? 1, requested);
      if (seatLimitError && !this.isAppAdmin(actorUid)) {
        return { ok: false, error: seatLimitError };
      }
      room.maxSeats = requested;
      room.seats = buildEmptySeats(requested, room.seats.filter((s) => s.seatIndex < requested));
    }
    if (patch.status === 'ended' || patch.status === 'live') {
      if (!isOwnerOrAdmin) return { ok: false, error: 'مالك الغرفة فقط يمكنه فتح أو إغلاق الغرفة.' };
      room.status = patch.status;
      if (patch.status === 'ended') {
        this.clearRoomPresence(room);
      }
    }

    this.persistNow();
    return { ok: true, room, systemMessage };
  }

  deleteRoom(roomId: string, actorUid: string): { ok: boolean; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!this.isAppAdmin(actorUid)) {
      return { ok: false, error: 'الغرفة الدائمة محفوظة باسم صاحبها ولا يمكن حذفها.' };
    }
    delete this.data.rooms[roomId];
    delete this.data.roomPasswordHashes[roomId];
    delete this.data.messagesByRoom[roomId];
    this.data.deletedRoomIds = Array.from(
      new Set([...(this.data.deletedRoomIds ?? []), roomId])
    ).slice(-500);
    if (this.isAppAdmin(actorUid)) {
      this.pushAudit(actorUid, 'حذف غرفة', room.title);
    }
    this.persistNow();
    return { ok: true };
  }

  deleteMessage(
    roomId: string,
    messageId: string,
    actorUid: string
  ): { ok: boolean; message?: RoomMessage; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    const list = this.data.messagesByRoom[roomId] ?? [];
    const target = list.find((m) => m.id === messageId);
    if (!target) return { ok: false, error: 'الرسالة غير موجودة.' };
    if (target.senderId !== actorUid && !this.hasRoomPerm(room, actorUid, 'manage_messages')) {
      return { ok: false, error: 'ليست لديك صلاحية حذف هذه الرسالة.' };
    }
    target.isDeleted = true;
    target.text = 'تم مسح الرسالة';
    target.type = 'chat';
    delete target.imageUrl;
    delete target.stickerUrl;
    delete target.smileyId;
    delete target.replyTo;
    this.persistNow();
    return { ok: true, message: { ...target } };
  }

  clearExpiredTempFrame(uid: string): { cleared: boolean; user?: UserProfile; roomId?: string } {
    const user = this.data.users[uid];
    if (!user) return { cleared: false };
    const now = Date.now();
    if (!user.tempAvatarFrameExpiresAt || user.tempAvatarFrameExpiresAt > now) {
      return { cleared: false };
    }
    user.tempAvatarFrameId = undefined;
    user.tempAvatarFrameExpiresAt = undefined;
    this.scheduleSave();
    return {
      cleared: true,
      user: this.decorateUser(user),
      roomId: user.currentRoomId ?? undefined,
    };
  }

  sendFrameGift(payload: {
    senderUid: string;
    roomId?: string;
    gameId?: string;
    frameId: string;
    recipientUid: string;
    idempotencyKey?: string;
  }): {
    ok: boolean;
    error?: string;
    sender?: UserProfile;
    room?: VoiceRoom;
    events?: GiftEvent[];
    messages?: RoomMessage[];
    gameChatMessages?: GameChatMessage[];
    targetGameId?: string;
    walletTransactions?: WalletTransaction[];
    notifications?: AppNotification[];
    creditedUsers?: UserProfile[];
    recipientUsers?: UserProfile[];
    deductedAmount?: number;
    remainingCoins?: number;
    expiresAt?: number;
  } {
    if (!this.consumeIdempotency(payload.idempotencyKey)) {
      return { ok: false, error: 'تمت معالجة هذه الهدية مسبقاً.' };
    }
    const sender = this.data.users[payload.senderUid];
    const game = payload.gameId ? this.data.gamesById[payload.gameId] : undefined;
    const room =
      (payload.roomId ? this.data.rooms[payload.roomId] : undefined) ||
      (game?.roomId ? this.data.rooms[game.roomId] : undefined);
    const frame = this.findLiveCosmetic(payload.frameId);
    if (!sender || !frame || frame.category !== 'avatar_frame' || frame.enabled === false || (!room && !game)) {
      return { ok: false, error: 'الإطار المختار غير متاح للإهداء حالياً.' };
    }
    if (sender.isBanned || (room && (room.bans ?? []).some((b) => b.uid === sender.uid))) {
      return { ok: false, error: 'غير مصرح لك بإرسال الهدايا حالياً.' };
    }
    const framePrice = Math.max(0, Math.floor(frame.price || 0));
    if (!Number.isSafeInteger(framePrice)) {
      return { ok: false, error: 'سعر الإطار غير صالح.' };
    }

    let targets: Array<{ uid: string; name: string; avatarUrl: string }> = [];
    if (room && payload.recipientUid === 'all_speakers') {
      targets = room.seats
        .filter((s) => Boolean(s.occupiedByUid) && s.occupiedByUid !== sender.uid)
        .map((s) => ({ uid: s.occupiedByUid, name: s.displayName, avatarUrl: s.avatarUrl }));
      if (targets.length === 0) {
        return { ok: false, error: 'لا يوجد متحدثون متواجدون داخل الغرفة حالياً.' };
      }
    } else if (room) {
      const recUser = this.data.users[payload.recipientUid];
      const recSeat = room.seats.find((s) => s.occupiedByUid === payload.recipientUid);
      const recListener = room.listeners.find((l) => l.uid === payload.recipientUid);
      const isRecipientInGame = Boolean(game && game.players.some((p) => p.uid === payload.recipientUid));
      if (
        (!isUserPresentInRoom(room, payload.recipientUid, recUser?.currentRoomId) && !isRecipientInGame) ||
        isPracticeBotUid(payload.recipientUid)
      ) {
        return { ok: false, error: 'لا يمكن إرسال إطار لشخص غير متواجد داخل الغرفة حالياً.' };
      }
      targets = [
        {
          uid: payload.recipientUid,
          name: recUser?.displayName || recSeat?.displayName || recListener?.displayName || 'مشارك',
          avatarUrl: recUser?.avatarUrl || recSeat?.avatarUrl || recListener?.avatarUrl || '',
        },
      ];
    } else if (game) {
      if (isPracticeBotUid(payload.recipientUid)) {
        return { ok: false, error: 'لا يمكن إرسال إطار للبوت التجريبي.' };
      }
      const pTarget = game.players.find((p) => p.uid === payload.recipientUid);
      const recUser = this.data.users[payload.recipientUid];
      if (!pTarget && !recUser) {
        return { ok: false, error: 'المستلم غير متواجد في هذه المباراة.' };
      }
      targets = [
        {
          uid: payload.recipientUid,
          name: recUser?.displayName || pTarget?.displayName || 'مشارك',
          avatarUrl: recUser?.avatarUrl || pTarget?.avatarUrl || '',
        },
      ];
    }

    const totalCost = framePrice * targets.length;
    const isUnlimitedSender = this.isPrimaryAdmin(sender.uid);
    if (!isUnlimitedSender && (!Number.isFinite(sender.coins) || sender.coins < totalCost)) {
      return {
        ok: false,
        error: `رصيد الذهب غير كافٍ. المطلوب ${totalCost.toLocaleString('en-US')} ذهب والمتاح ${Math.max(0, sender.coins).toLocaleString('en-US')} ذهب.`,
      };
    }

    if (!isUnlimitedSender) {
      sender.coins = Math.max(0, Math.floor(sender.coins - totalCost));
    }
    const deductedAmount = isUnlimitedSender ? 0 : totalCost;
    sender.totalGiftsSent += totalCost;
    this.awardUserXp(sender.uid, Math.min(50000, Math.max(1, Math.round(totalCost * 0.35))));
    this.recordUserActivity(sender.uid, 'gift_sent', 1);
    if (room) room.giftCoinsTotal += totalCost;

    const now = Date.now();
    const expiresAt = now + TEMP_GIFT_FRAME_DURATION_MS;
    const effectiveGameId = game?.id || (room ? this.data.activeGameIdByRoom[room.id] : undefined);

    const syntheticGift: GiftItem = {
      id: `frame_gift_${frame.id}`,
      name: `إطار ${frame.name} (3 دقائق)`,
      subtitle: 'إطار هدية مؤقت حول الصورة لمدة 3 دقائق',
      price: framePrice,
      tier: framePrice >= 1500 ? 'royal' : 'featured',
      accentHex: frame.accentHex || '#F5C451',
      imageUrl: frame.imageUrl,
      durationMs: 3600,
    };

    const createdEvents: GiftEvent[] = [];
    const createdMsgs: RoomMessage[] = [];
    const createdGameChatMsgs: GameChatMessage[] = [];
    const senderTxs: WalletTransaction[] = [];
    const notifications: AppNotification[] = [];
    const creditedUidSet = new Set<string>();
    const recipientUsers: UserProfile[] = [];

    for (const target of targets) {
      const recUser = this.data.users[target.uid];
      if (recUser) {
        recUser.tempAvatarFrameId = frame.id;
        recUser.tempAvatarFrameExpiresAt = expiresAt;
        recipientUsers.push(this.decorateUser(recUser));
      }

      const ev: GiftEvent = {
        id: `fgift_${now}_${Math.random().toString(36).slice(2, 6)}`,
        roomId: room ? room.id : effectiveGameId || 'online_game',
        senderId: sender.uid,
        senderName: sender.displayName,
        senderAvatar: sender.avatarUrl,
        recipientId: target.uid,
        recipientName: target.name,
        recipientAvatar: target.avatarUrl,
        gift: syntheticGift,
        quantity: 1,
        totalCoins: framePrice,
        createdAt: now,
      };
      createdEvents.push(ev);
      this.data.giftEvents.unshift(ev);

      if (room) {
        room.seats = room.seats.map((s) => {
          if (s.occupiedByUid !== target.uid) return s;
          return {
            ...s,
            avatarFrame: frame.id,
            tempAvatarFrameId: frame.id,
            tempAvatarFrameExpiresAt: expiresAt,
          };
        });

        const gmsg = this.appendRoomMessage(room.id, {
          senderId: sender.uid,
          senderName: sender.displayName,
          senderAvatar: sender.avatarUrl,
          text: `أهدى إطار "${frame.name}" لمدة 3 دقائق إلى ${target.name} ✨`,
          type: 'gift',
          giftId: syntheticGift.id,
          giftName: syntheticGift.name,
          giftCoins: framePrice,
          giftQuantity: 1,
          recipientId: target.uid,
          recipientName: target.name,
          recipientAvatar: target.avatarUrl,
        });
        createdMsgs.push(gmsg);
      }

      if (effectiveGameId && this.data.gamesById[effectiveGameId]) {
        const chatEntry: GameChatMessage = {
          id: `gchat_${now}_${Math.random().toString(36).slice(2, 6)}`,
          gameId: effectiveGameId,
          senderUid: sender.uid,
          senderName: sender.displayName,
          senderAvatar: sender.avatarUrl,
          text: `أهدى إطار "${frame.name}" لمدة 3 دقائق إلى ${target.name} ✨`,
          type: 'gift',
          createdAt: now,
        };
        if (!this.data.gameChatByGameId) this.data.gameChatByGameId = {};
        const prevChat = this.data.gameChatByGameId[effectiveGameId] ?? [];
        this.data.gameChatByGameId[effectiveGameId] = [...prevChat, chatEntry].slice(-80);
        createdGameChatMsgs.push(chatEntry);
      }

      senderTxs.push(
        this.appendWalletTx(sender.uid, {
          kind: 'gift_sent',
          title: isUnlimitedSender
            ? `إهداء إطار ${frame.name} (3 دقائق · رصيد المالك بلا حدود)`
            : `إهداء إطار ${frame.name} (3 دقائق)`,
          amount: isUnlimitedSender ? 0 : -framePrice,
          balanceAfter: sender.coins,
          counterpartyName: target.name,
          idempotencyKey: payload.idempotencyKey,
        })
      );

      if (target.uid !== sender.uid) {
        notifications.push(
          this.pushNotification(target.uid, {
            type: 'gift',
            title: `حصلت على إطار "${frame.name}" مؤقت!`,
            body: `أهداه لك ${sender.displayName} وسيبقى حول صورتك لمدة 3 دقائق.`,
            roomId: room?.id,
            fromUid: sender.uid,
            fromName: sender.displayName,
          })
        );
      }
    }

    if (room) {
      const levelUpMsg = this.awardRoomXp(room.id, Math.max(5, Math.round(totalCost * 0.4)));
      if (levelUpMsg) createdMsgs.push(levelUpMsg);
    }

    const creditedUsers = Array.from(creditedUidSet)
      .map((id) => this.data.users[id])
      .filter((u): u is UserProfile => Boolean(u))
      .map((u) => this.decorateUser(u));

    this.data.giftEvents = this.data.giftEvents.slice(0, 300);
    this.persistNow();
    return {
      ok: true,
      sender: this.decorateUser(sender),
      room: room ? this.decorateRoom(room) : undefined,
      events: createdEvents,
      messages: createdMsgs,
      gameChatMessages: createdGameChatMsgs,
      targetGameId: effectiveGameId,
      walletTransactions: (this.data.walletTransactionsByUser[sender.uid] ?? []).slice(0, 60),
      notifications,
      creditedUsers,
      recipientUsers,
      deductedAmount,
      remainingCoins: sender.coins,
      expiresAt,
    };
  }

  sendGift(payload: {
    senderUid: string;
    roomId?: string;
    gameId?: string;
    giftId: string;
    recipientUid: string; // uid or 'all_speakers'
    quantity: number;
    idempotencyKey?: string;
  }): {
    ok: boolean;
    error?: string;
    sender?: UserProfile;
    room?: VoiceRoom;
    events?: GiftEvent[];
    messages?: RoomMessage[];
    gameChatMessages?: GameChatMessage[];
    targetGameId?: string;
    walletTransactions?: WalletTransaction[];
    notifications?: AppNotification[];
    creditedUsers?: UserProfile[];
    updatedEvent?: RoomEventState;
    deductedAmount?: number;
    remainingCoins?: number;
  } {
    if (!this.consumeIdempotency(payload.idempotencyKey)) {
      return { ok: false, error: 'تمت معالجة هذه الهدية مسبقاً.' };
    }
    const sender = this.data.users[payload.senderUid];
    const game = payload.gameId ? this.data.gamesById[payload.gameId] : undefined;
    // Always resolve room even if gift was triggered inside a game belonging to a room
    const room =
      (payload.roomId ? this.data.rooms[payload.roomId] : undefined) ||
      (game?.roomId ? this.data.rooms[game.roomId] : undefined);
    const gift = this.data.giftCatalog.find((g) => g.id === payload.giftId && g.enabled !== false);
    if (!sender || !gift || (!room && !game)) {
      return { ok: false, error: 'بيانات الإهداء غير صالحة.' };
    }
    if (!Number.isSafeInteger(gift.price) || gift.price < 0) {
      return { ok: false, error: 'سعر الهدية غير صالح.' };
    }
    if (sender.isBanned || (room && (room.bans ?? []).some((b) => b.uid === sender.uid))) {
      return { ok: false, error: 'غير مصرح لك بإرسال الهدايا حالياً.' };
    }
    const qty = Number(payload.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, error: 'الكمية يجب أن تكون بين 1 و 99.' };
    }

    let targets: Array<{ uid: string; name: string; avatarUrl: string }> = [];
    if (room && payload.recipientUid === 'all_speakers') {
      targets = room.seats
        .filter((s) => Boolean(s.occupiedByUid) && s.occupiedByUid !== sender.uid)
        .map((s) => ({ uid: s.occupiedByUid, name: s.displayName, avatarUrl: s.avatarUrl }));
      if (targets.length === 0) {
        return { ok: false, error: 'لا يوجد متحدثون متواجدون داخل الغرفة حالياً لاستلام الهدية.' };
      }
    } else if (room) {
      const recUser = this.data.users[payload.recipientUid];
      const recSeat = room.seats.find((s) => s.occupiedByUid === payload.recipientUid);
      const recListener = room.listeners.find((l) => l.uid === payload.recipientUid);
      const isRecipientInGame = Boolean(
        game && game.players.some((p) => p.uid === payload.recipientUid)
      );
      const isRecipientInRoom =
        isUserPresentInRoom(room, payload.recipientUid, recUser?.currentRoomId) ||
        isRecipientInGame;
      if (!isRecipientInRoom || isPracticeBotUid(payload.recipientUid)) {
        return { ok: false, error: 'لا يمكن منح هدية لأي شخص غير متواجد داخل الغرفة حالياً.' };
      }
      targets = [
        {
          uid: payload.recipientUid,
          name: recUser?.displayName || recSeat?.displayName || recListener?.displayName || 'مشارك',
          avatarUrl: recUser?.avatarUrl || recSeat?.avatarUrl || recListener?.avatarUrl || '',
        },
      ];
    } else if (game) {
      if (isPracticeBotUid(payload.recipientUid)) {
        return { ok: false, error: 'لا يمكن إرسال هدية للبوت التجريبي.' };
      }
      const playerTarget = game.players.find((p) => p.uid === payload.recipientUid);
      const recUser = this.data.users[payload.recipientUid];
      if (!playerTarget && !recUser) {
        return { ok: false, error: 'المستلم غير متواجد في هذه المباراة.' };
      }
      targets = [
        {
          uid: payload.recipientUid,
          name: recUser?.displayName || playerTarget?.displayName || 'مشارك',
          avatarUrl: recUser?.avatarUrl || playerTarget?.avatarUrl || '',
        },
      ];
    }

    const giftCurrency: CurrencyType = gift.currency === 'gems' ? 'gems' : 'coins';
    const perRecipientCost = gift.price * qty;
    const totalCost = perRecipientCost * targets.length;
    if (!Number.isSafeInteger(perRecipientCost) || !Number.isSafeInteger(totalCost) || totalCost < 0) {
      return { ok: false, error: 'قيمة العملية المالية غير صالحة.' };
    }
    const isUnlimitedSender = this.isPrimaryAdmin(sender.uid);
    const senderGems = Math.max(0, Math.floor(Number(sender.gems) || 0));
    if (!isUnlimitedSender) {
      if (giftCurrency === 'gems') {
        if (senderGems < totalCost) {
          return {
            ok: false,
            error: `رصيد الجواهر غير كافٍ. المطلوب ${totalCost.toLocaleString('en-US')} جوهرة والمتاح ${senderGems.toLocaleString('en-US')} جوهرة.`,
          };
        }
        sender.gems = Math.max(0, senderGems - totalCost);
      } else {
        if (!Number.isFinite(sender.coins) || sender.coins < totalCost) {
          return {
            ok: false,
            error: `رصيد الذهب غير كافٍ. المطلوب ${totalCost.toLocaleString('en-US')} ذهب والمتاح ${Math.max(0, sender.coins).toLocaleString('en-US')} ذهب.`,
          };
        }
        sender.coins = Math.max(0, Math.floor(sender.coins - totalCost));
      }
    }
    const deductedAmount = isUnlimitedSender ? 0 : totalCost;
    const currencyUnit = giftCurrency === 'gems' ? 'جوهرة' : 'ذهب';
    sender.totalGiftsSent += totalCost;
    this.awardUserXp(sender.uid, Math.min(50000, Math.max(1, Math.round(totalCost * 0.35))));
    this.recordUserActivity(sender.uid, 'gift_sent', 1);
    if (room) {
      room.giftCoinsTotal += totalCost;
      if (totalCost > 0) {
        if (!this.data.roomLeaguePointsByRoom || typeof this.data.roomLeaguePointsByRoom !== 'object') {
          this.data.roomLeaguePointsByRoom = {};
        }
        const prevPts = Math.max(0, Math.floor(Number(this.data.roomLeaguePointsByRoom[room.id]) || 0));
        this.data.roomLeaguePointsByRoom[room.id] = prevPts + totalCost;
      }
    }

    const ownerUser = room ? this.data.users[room.hostId] : undefined;
    const isRoomOwnerPresent = room
      ? isUserPresentInRoom(room, room.hostId, ownerUser?.currentRoomId)
      : false;
    const appAdminUid = this.resolveAppAdminUid();

    const createdEvents: GiftEvent[] = [];
    const createdMsgs: RoomMessage[] = [];
    const createdGameChatMsgs: GameChatMessage[] = [];
    const senderTxs: WalletTransaction[] = [];
    const notifications: AppNotification[] = [];
    const creditedUidSet = new Set<string>();
    const activeRoomGameId = room ? this.data.activeGameIdByRoom[room.id] : undefined;
    const effectiveGameId = game?.id || activeRoomGameId;

    const ROLE_LABEL_MAP = {
      recipient: 'مستلم',
      room_owner: 'صاحب الغرفة',
      app_admin: 'مدير التطبيق',
    } as const;

    for (const target of targets) {
      const split = calculateGiftSplit({
        totalAmount: perRecipientCost,
        recipientUid: target.uid,
        roomOwnerUid: room ? room.hostId : appAdminUid,
        isRoomOwnerPresent,
        appAdminUid,
      });

      const ev: GiftEvent = {
        id: `gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        roomId: room ? room.id : effectiveGameId || 'online_game',
        senderId: sender.uid,
        senderName: sender.displayName,
        senderAvatar: sender.avatarUrl,
        recipientId: target.uid,
        recipientName: target.name,
        recipientAvatar: target.avatarUrl,
        gift,
        quantity: qty,
        totalCoins: perRecipientCost,
        currency: giftCurrency,
        createdAt: Date.now(),
      };
      createdEvents.push(ev);
      this.data.giftEvents.unshift(ev);

      for (const credit of Object.values(split.creditsByUid)) {
        const creditUser = this.data.users[credit.uid];
        if (creditUser) {
          if (giftCurrency === 'gems') {
            creditUser.gems = Math.max(0, Math.floor((Number(creditUser.gems) || 0) + credit.totalCoins));
          } else {
            creditUser.coins = Math.max(0, Math.floor(creditUser.coins + credit.totalCoins));
          }
          creditUser.totalGiftsReceived += credit.totalCoins;
          this.recordUserActivity(credit.uid, 'gift_received', 1);
          creditedUidSet.add(credit.uid);
        }
        const roleLabel = credit.roles.map((r) => ROLE_LABEL_MAP[r]).join(' + ');
        const tx = this.appendWalletTx(credit.uid, {
          currency: giftCurrency,
          kind: 'gift_received',
          title: `حصة من تقسيم هدية ${gift.name}${qty > 1 ? ` ×${qty}` : ''} (${roleLabel})`,
          amount: credit.totalCoins,
          balanceAfter: giftCurrency === 'gems' ? creditUser?.gems : creditUser?.coins,
          counterpartyName: sender.displayName,
        });
        if (credit.uid === sender.uid) {
          senderTxs.push(tx);
        }
      }

      if (room) {
        room.seats = room.seats.map((s) => {
          if (!s.occupiedByUid) return s;
          const seatCredit = split.creditsByUid[s.occupiedByUid];
          if (!seatCredit) return s;
          return { ...s, charmCoins: (s.charmCoins ?? 0) + seatCredit.totalCoins };
        });

        const splitSummary = isRoomOwnerPresent
          ? `تقسيم متساوٍ ÷3 (${currencyUnit}): المستلم (+${split.recipientShare.toLocaleString('en-US')}) · صاحب الغرفة (+${split.roomOwnerShare.toLocaleString('en-US')}) · الإدارة (+${split.appAdminShare.toLocaleString('en-US')})`
          : `تقسيم ÷3 (${currencyUnit}): المستلم (+${split.recipientShare.toLocaleString('en-US')}) · الإدارة (+${split.appAdminShare.toLocaleString('en-US')}) (صاحب الغرفة غير متواجد)`;

        const gmsg = this.appendRoomMessage(room.id, {
          senderId: sender.uid,
          senderName: sender.displayName,
          senderAvatar: sender.avatarUrl,
          text: `أرسل ${gift.name}${qty > 1 ? ` ×${qty}` : ''} (${perRecipientCost.toLocaleString('en-US')} ${currencyUnit}) إلى ${target.name} · ${splitSummary}`,
          type: 'gift',
          giftId: gift.id,
          giftName: gift.name,
          giftCoins: perRecipientCost,
          giftQuantity: qty,
          recipientId: target.uid,
          recipientName: target.name,
          recipientAvatar: target.avatarUrl,
        });
        createdMsgs.push(gmsg);
      }

      if (room && perRecipientCost > 0) {
        const activeEv = this.data.activeEventByRoom?.[room.id];
        if (activeEv && activeEv.type === 'pk' && activeEv.status === 'playing') {
          const nowTs = Date.now();
          if (nowTs < activeEv.endsAt) {
            if (activeEv.competitorA.uid === target.uid) {
              activeEv.competitorA.score += perRecipientCost;
              activeEv.updatedAt = nowTs;
            } else if (activeEv.competitorB.uid === target.uid) {
              activeEv.competitorB.score += perRecipientCost;
              activeEv.updatedAt = nowTs;
            }
          }
        }
      }

      if (effectiveGameId && this.data.gamesById[effectiveGameId]) {
        const gameSplitText = isRoomOwnerPresent
          ? `تقسيم ÷3: مستلم (+${split.recipientShare.toLocaleString('en-US')}) · صاحب الغرفة (+${split.roomOwnerShare.toLocaleString('en-US')}) · الإدارة (+${split.appAdminShare.toLocaleString('en-US')})`
          : `تقسيم ÷3: مستلم (+${split.recipientShare.toLocaleString('en-US')}) · الإدارة (+${split.appAdminShare.toLocaleString('en-US')})`;
        const chatEntry: GameChatMessage = {
          id: `gchat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          gameId: effectiveGameId,
          senderUid: sender.uid,
          senderName: sender.displayName,
          senderAvatar: sender.avatarUrl,
          text: `أرسل هدية ${gift.name}${qty > 1 ? ` ×${qty}` : ''} (${perRecipientCost.toLocaleString('en-US')} ${currencyUnit}) إلى ${target.name} · ${gameSplitText} 🎁`,
          type: 'gift',
          createdAt: Date.now(),
        };
        if (!this.data.gameChatByGameId) this.data.gameChatByGameId = {};
        const prevChat = this.data.gameChatByGameId[effectiveGameId] ?? [];
        this.data.gameChatByGameId[effectiveGameId] = [...prevChat, chatEntry].slice(-80);
        createdGameChatMsgs.push(chatEntry);
      }

      senderTxs.push(
        this.appendWalletTx(sender.uid, {
          currency: giftCurrency,
          kind: 'gift_sent',
          title: isUnlimitedSender
            ? `إرسال هدية ${gift.name}${qty > 1 ? ` ×${qty}` : ''} (${currencyUnit} · رصيد المالك بلا حدود)`
            : `إرسال هدية ${gift.name}${qty > 1 ? ` ×${qty}` : ''} (${currencyUnit})`,
          amount: isUnlimitedSender ? 0 : -perRecipientCost,
          balanceAfter: giftCurrency === 'gems' ? sender.gems : sender.coins,
          counterpartyName: target.name,
          idempotencyKey: payload.idempotencyKey,
        })
      );

      if (target.uid !== sender.uid) {
        notifications.push(
          this.pushNotification(target.uid, {
            type: 'gift',
            title: `هدية جديدة من ${sender.displayName}`,
            body: room
              ? `أرسل لك ${gift.name}${qty > 1 ? ` ×${qty}` : ''} في غرفة "${room.title}" وحصلت على ${split.recipientShare.toLocaleString('en-US')} ${currencyUnit} (ثلث القيمة)`
              : `أرسل لك ${gift.name}${qty > 1 ? ` ×${qty}` : ''} داخل المباراة وحصلت على ${split.recipientShare.toLocaleString('en-US')} ${currencyUnit} (ثلث القيمة)`,
            roomId: room?.id,
            fromUid: sender.uid,
            fromName: sender.displayName,
          })
        );
      }

      if (room && isRoomOwnerPresent && room.hostId !== sender.uid && room.hostId !== target.uid) {
        notifications.push(
          this.pushNotification(room.hostId, {
            type: 'gift',
            title: `عائد ثلث الهدية في غرفتك "${room.title}"`,
            body: `حصلت على ${split.roomOwnerShare.toLocaleString('en-US')} ${currencyUnit} من هدية ${gift.name} المرسلة إلى ${target.name}`,
            roomId: room.id,
            fromUid: sender.uid,
            fromName: sender.displayName,
          })
        );
      }
    }

    if (room) {
      const levelUpMsg = this.awardRoomXp(room.id, Math.max(5, Math.round(totalCost * 0.4)));
      if (levelUpMsg) {
        createdMsgs.push(levelUpMsg);
      }
    }

    const creditedUsers = Array.from(creditedUidSet)
      .map((id) => this.data.users[id])
      .filter((u): u is UserProfile => Boolean(u))
      .map((u) => this.decorateUser(u));

    let updatedEvent: RoomEventState | undefined;
    if (room) {
      const ev = this.data.activeEventByRoom?.[room.id];
      if (ev && ev.type === 'pk' && ev.status === 'playing') {
        const touchesCompetitor = targets.some(
          (t) => t.uid === ev.competitorA.uid || t.uid === ev.competitorB.uid
        );
        if (touchesCompetitor) {
          updatedEvent = this.sanitizeRoomEvent(ev);
        }
      }
    }

    this.data.giftEvents = this.data.giftEvents.slice(0, 300);
    this.persistNow();
    return {
      ok: true,
      sender: this.decorateUser(sender),
      room: room ? this.decorateRoom(room) : undefined,
      events: createdEvents,
      messages: createdMsgs,
      gameChatMessages: createdGameChatMsgs,
      targetGameId: effectiveGameId,
      walletTransactions: this.data.walletTransactionsByUser[sender.uid] ?? senderTxs,
      notifications,
      creditedUsers,
      updatedEvent,
      deductedAmount,
      remainingCoins: sender.coins,
    };
  }

  claimDailyReward(uid: string): {
    ok: boolean;
    user?: UserProfile;
    tx?: WalletTransaction;
    remainingCoins?: number;
    error?: string;
  } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'الحساب غير موجود.' };
    if (user.isBanned) return { ok: false, error: 'الحساب مقيد حالياً.' };
    const today = getUtcDayKey();
    if (this.data.dailyClaimDates[uid] === today) {
      return { ok: false, error: 'تم استلام المكافأة اليومية لهذا اليوم مسبقاً.' };
    }
    this.data.dailyClaimDates[uid] = today;
    user.coins = Math.max(0, Math.floor(user.coins + 150));
    const tx = this.appendWalletTx(uid, {
      kind: 'daily_reward',
      title: 'مكافأة الحضور اليومية',
      amount: 150,
      balanceAfter: user.coins,
    });
    this.persistNow();
    return { ok: true, user: this.decorateUser(user), tx, remainingCoins: user.coins };
  }

  purchaseTheme(
    uid: string,
    themeId: string,
    roomId?: string,
    payWith: CurrencyType = 'coins'
  ): {
    ok: boolean;
    user?: UserProfile;
    room?: VoiceRoom;
    tx?: WalletTransaction;
    deductedAmount?: number;
    remainingCoins?: number;
    remainingGems?: number;
    error?: string;
  } {
    const user = this.data.users[uid];
    const theme = this.getStoreThemesCatalog(false).find((t) => t.id === themeId);
    if (!user || !theme) return { ok: false, error: 'الثيم غير متاح.' };
    if (user.isBanned) return { ok: false, error: 'الحساب مقيد حالياً.' };
    if (!Number.isSafeInteger(theme.price) || theme.price < 0) {
      return { ok: false, error: 'سعر الخلفية غير صالح.' };
    }

    const owned = user.ownedThemes ?? [];
    const isUnlimitedOwner = this.isPrimaryAdmin(uid);
    // Strictly enforce the currency configured by the admin on the theme item.
    const effectivePayWith: CurrencyType = theme.currency === 'gems' ? 'gems' : 'coins';
    const currentGems = Math.max(0, Math.floor(Number(user.gems) || 0));
    let tx: WalletTransaction | undefined;
    let deductedAmount = 0;
    if (!owned.includes(themeId) && theme.price > 0 && user.vipTier !== 'royal' && !isUnlimitedOwner) {
      if (effectivePayWith === 'gems') {
        if (currentGems < theme.price) {
          return {
            ok: false,
            error: `رصيد الجواهر غير كافٍ لشراء هذا الثيم. المطلوب ${theme.price.toLocaleString('en-US')} جوهرة والمتاح ${currentGems.toLocaleString('en-US')} جوهرة.`,
          };
        }
        user.gems = currentGems - theme.price;
        deductedAmount = theme.price;
        user.ownedThemes = [...owned, themeId];
        tx = this.appendWalletTx(uid, {
          currency: 'gems',
          kind: 'gem_purchase',
          title: `شراء خلفية ${theme.name} بالجواهر`,
          amount: -theme.price,
          balanceAfter: user.gems,
        });
      } else {
        if (!Number.isFinite(user.coins) || user.coins < theme.price) {
          return {
            ok: false,
            error: `رصيد الذهب غير كافٍ لشراء هذا الثيم. المطلوب ${theme.price.toLocaleString('en-US')} ذهب والمتاح ${Math.max(0, user.coins).toLocaleString('en-US')} ذهب.`,
          };
        }
        user.coins = Math.max(0, Math.floor(user.coins - theme.price));
        deductedAmount = theme.price;
        user.ownedThemes = [...owned, themeId];
        tx = this.appendWalletTx(uid, {
          currency: 'coins',
          kind: 'theme_purchase',
          title: `شراء خلفية ${theme.name}`,
          amount: -theme.price,
          balanceAfter: user.coins,
        });
      }
    } else if (!owned.includes(themeId)) {
      user.ownedThemes = [...owned, themeId];
    }

    let updatedRoom: VoiceRoom | undefined;
    if (roomId) {
      const room = this.data.rooms[roomId];
      if (room && this.hasRoomPerm(room, uid, 'edit_room')) {
        room.backgroundId = theme.id;
        updatedRoom = this.decorateRoom(room);
      }
    }

    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      room: updatedRoom,
      tx,
      deductedAmount,
      remainingCoins: user.coins,
      remainingGems: Math.max(0, Math.floor(Number(user.gems) || 0)),
    };
  }

  purchaseVip(
    uid: string,
    packageId: string,
    payWith: CurrencyType = 'coins'
  ): {
    ok: boolean;
    user?: UserProfile;
    tx?: WalletTransaction;
    deductedAmount?: number;
    remainingCoins?: number;
    remainingGems?: number;
    error?: string;
  } {
    const user = this.data.users[uid];
    const pkg = this.getStoreVipPackagesCatalog().find((p) => p.id === packageId);
    if (!user || !pkg) return { ok: false, error: 'الباقة غير موجودة.' };
    if (user.isBanned) return { ok: false, error: 'الحساب مقيد حالياً.' };
    if (!Number.isSafeInteger(pkg.priceCoins) || pkg.priceCoins < 0) {
      return { ok: false, error: 'سعر الباقة غير صالح.' };
    }
    const isUnlimitedOwner = this.isPrimaryAdmin(uid);
    if (!isUnlimitedOwner && user.vipTier === pkg.tier) {
      return { ok: false, error: 'هذه العضوية مفعّلة في حسابك بالفعل.' };
    }
    // Strictly enforce the currency configured by the admin on the VIP package.
    const effectivePayWith: CurrencyType = pkg.currency === 'gems' ? 'gems' : 'coins';
    void payWith;
    const currentGems = Math.max(0, Math.floor(Number(user.gems) || 0));
    let deductedAmount = 0;
    if (!isUnlimitedOwner) {
      if (effectivePayWith === 'gems') {
        if (currentGems < pkg.priceCoins) {
          return {
            ok: false,
            error: `رصيد الجواهر غير كافٍ لتفعيل هذه العضوية. المطلوب ${pkg.priceCoins.toLocaleString('en-US')} جوهرة والمتاح ${currentGems.toLocaleString('en-US')} جوهرة.`,
          };
        }
        user.gems = currentGems - pkg.priceCoins;
        deductedAmount = pkg.priceCoins;
      } else {
        if (!Number.isFinite(user.coins) || user.coins < pkg.priceCoins) {
          return {
            ok: false,
            error: `رصيد الذهب غير كافٍ لتفعيل هذه العضوية. المطلوب ${pkg.priceCoins.toLocaleString('en-US')} ذهب والمتاح ${Math.max(0, user.coins).toLocaleString('en-US')} ذهب.`,
          };
        }
        user.coins = Math.max(0, Math.floor(user.coins - pkg.priceCoins));
        deductedAmount = pkg.priceCoins;
      }
    }
    user.vipTier = isUnlimitedOwner ? 'royal' : pkg.tier;
    for (const room of Object.values(this.data.rooms)) {
      if (room.listeners) {
        room.listeners = room.listeners.map((l) =>
          l.uid === uid ? { ...l, vipTier: user.vipTier } : l
        );
      }
    }
    const tx = this.appendWalletTx(uid, {
      currency: effectivePayWith === 'gems' && !isUnlimitedOwner ? 'gems' : 'coins',
      kind: effectivePayWith === 'gems' && !isUnlimitedOwner ? 'gem_purchase' : 'vip_purchase',
      title: isUnlimitedOwner
        ? `تفعيل ${pkg.name} (امتياز المالك الرئيسي)`
        : effectivePayWith === 'gems'
          ? `ترقية إلى ${pkg.name} بالجواهر`
          : `ترقية إلى ${pkg.name}`,
      amount: isUnlimitedOwner ? 0 : -pkg.priceCoins,
      balanceAfter:
        effectivePayWith === 'gems' && !isUnlimitedOwner
          ? Math.max(0, Math.floor(Number(user.gems) || 0))
          : user.coins,
    });
    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      tx,
      deductedAmount,
      remainingCoins: user.coins,
      remainingGems: Math.max(0, Math.floor(Number(user.gems) || 0)),
    };
  }

  purchaseCosmetic(
    uid: string,
    itemId: string,
    payWith: CurrencyType = 'coins'
  ): {
    ok: boolean;
    user?: UserProfile;
    tx?: WalletTransaction;
    deductedAmount?: number;
    remainingCoins?: number;
    remainingGems?: number;
    error?: string;
  } {
    const user = this.data.users[uid];
    const item = this.findLiveCosmetic(itemId);
    if (!user || !item || item.enabled === false) {
      return { ok: false, error: 'العنصر غير موجود في المتجر.' };
    }
    if (user.isBanned) return { ok: false, error: 'الحساب مقيد حالياً.' };
    if (!Number.isSafeInteger(item.price) || item.price < 0) {
      return { ok: false, error: 'سعر العنصر غير صالح.' };
    }

    const isUnlimitedOwner = this.isPrimaryAdmin(uid);
    const owned = user.ownedCosmetics ?? [];
    if (owned.includes(itemId) && !isUnlimitedOwner) {
      return { ok: false, error: 'هذا العنصر مملوك لديك بالفعل.' };
    }

    // Strictly enforce the currency configured by the admin on the cosmetic item.
    const effectivePayWith: CurrencyType = item.currency === 'gems' ? 'gems' : 'coins';
    void payWith;
    const currentGems = Math.max(0, Math.floor(Number(user.gems) || 0));
    let deductedAmount = 0;
    let tx: WalletTransaction | undefined;
    if (!isUnlimitedOwner && !owned.includes(itemId) && item.price > 0) {
      if (effectivePayWith === 'gems') {
        if (currentGems < item.price) {
          return {
            ok: false,
            error: `رصيد الجواهر غير كافٍ. المطلوب ${item.price.toLocaleString('en-US')} جوهرة والمتاح ${currentGems.toLocaleString('en-US')} جوهرة.`,
          };
        }
        user.gems = currentGems - item.price;
        deductedAmount = item.price;
        tx = this.appendWalletTx(uid, {
          currency: 'gems',
          kind: 'gem_purchase',
          title: `شراء ${item.name} بالجواهر`,
          amount: -item.price,
          balanceAfter: user.gems,
        });
      } else {
        if (!Number.isFinite(user.coins) || user.coins < item.price) {
          return {
            ok: false,
            error: `رصيد الذهب غير كافٍ. المطلوب ${item.price.toLocaleString('en-US')} ذهب والمتاح ${Math.max(0, user.coins).toLocaleString('en-US')} ذهب.`,
          };
        }
        user.coins = Math.max(0, Math.floor(user.coins - item.price));
        deductedAmount = item.price;
        tx = this.appendWalletTx(uid, {
          currency: 'coins',
          kind: 'cosmetic_purchase',
          title: `شراء ${item.name}`,
          amount: -item.price,
          balanceAfter: user.coins,
        });
      }
    }

    if (!owned.includes(itemId)) {
      user.ownedCosmetics = [...owned, itemId];
    }

    // Auto-equip newly purchased cosmetic (except sticker packs which unlock in chat picker)
    if (item.category === 'avatar_frame') user.equippedAvatarFrame = item.id;
    else if (item.category === 'verify_badge') user.equippedVerifyBadge = item.id;
    else if (item.category === 'chat_frame') user.equippedChatFrame = item.id;
    else if (item.category === 'chat_wallpaper') user.equippedChatWallpaper = item.id;
    else if (item.category === 'entry_banner') user.equippedEntryBanner = item.id;
    else if (item.category === 'domino_board') user.equippedDominoBoard = item.id;
    else if (item.category === 'domino_back') user.equippedDominoBack = item.id;
    else if (item.category === 'uno_board') user.equippedUnoBoard = item.id;

    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      tx,
      deductedAmount,
      remainingCoins: user.coins,
      remainingGems: Math.max(0, Math.floor(Number(user.gems) || 0)),
    };
  }

  equipCosmetic(
    uid: string,
    category: 'avatar_frame' | 'verify_badge' | 'chat_frame' | 'chat_wallpaper' | 'entry_banner' | 'domino_board' | 'domino_back' | 'uno_board',
    itemId: string
  ): { ok: boolean; user?: UserProfile; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'الحساب غير موجود.' };
    if (user.isBanned) return { ok: false, error: 'الحساب مقيد حالياً.' };

    const cleanId = String(itemId || '').trim();
    if (cleanId) {
      const isUnlimitedOwner = this.isPrimaryAdmin(uid);
      const item = this.findLiveCosmetic(cleanId);
      if (item && item.category === category) {
        const owned = user.ownedCosmetics ?? [];
        if (!isUnlimitedOwner && item.price > 0 && !owned.includes(cleanId)) {
          return { ok: false, error: 'يجب شراء هذا العنصر أولاً قبل تفعيله.' };
        }
      } else if (category === 'chat_wallpaper') {
        const theme = this.getStoreThemesCatalog(false).find((t) => t.id === cleanId);
        if (!theme) {
          return { ok: false, error: 'الخلفية غير صالحة أو غير متاحة.' };
        }
        const ownedThemes = user.ownedThemes ?? [];
        const canUseTheme =
          theme.price === 0 ||
          user.vipTier === 'royal' ||
          isUnlimitedOwner ||
          ownedThemes.includes(cleanId);
        if (!canUseTheme) {
          return { ok: false, error: 'يجب امتلاك هذه الخلفية أولاً قبل استخدامها في الدردشة.' };
        }
      } else {
        return { ok: false, error: 'العنصر غير صالح لهذا القسم.' };
      }
    }

    if (category === 'avatar_frame') user.equippedAvatarFrame = cleanId || undefined;
    else if (category === 'verify_badge') user.equippedVerifyBadge = cleanId || undefined;
    else if (category === 'chat_frame') user.equippedChatFrame = cleanId || undefined;
    else if (category === 'chat_wallpaper') user.equippedChatWallpaper = cleanId || undefined;
    else if (category === 'entry_banner') user.equippedEntryBanner = cleanId || undefined;
    else if (category === 'domino_board') user.equippedDominoBoard = cleanId || undefined;
    else if (category === 'domino_back') user.equippedDominoBack = cleanId || undefined;
    else if (category === 'uno_board') user.equippedUnoBoard = cleanId || undefined;

    this.persistNow();
    return { ok: true, user: this.decorateUser(user) };
  }

  markNotificationsRead(uid: string, notifId?: string): AppNotification[] {
    const list = this.data.notificationsByUser[uid] ?? [];
    this.data.notificationsByUser[uid] = list.map((n) =>
      !notifId || n.id === notifId ? { ...n, isRead: true } : n
    );
    this.scheduleSave();
    return this.data.notificationsByUser[uid];
  }

  getBlockedUids(uid: string): string[] {
    if (!this.data.blockedUidsByUser) this.data.blockedUidsByUser = {};
    const list = this.data.blockedUidsByUser[uid];
    return Array.isArray(list) ? list : [];
  }

  isBlockedBy(blockerUid: string, targetUid: string): boolean {
    if (!blockerUid || !targetUid || blockerUid === targetUid) return false;
    return this.getBlockedUids(blockerUid).includes(targetUid);
  }

  isBlockedEitherWay(uidA: string, uidB: string): boolean {
    return this.isBlockedBy(uidA, uidB) || this.isBlockedBy(uidB, uidA);
  }

  getBlockedUsers(uid: string): UserProfile[] {
    return this.getBlockedUids(uid)
      .map((targetUid) => this.data.users[targetUid])
      .filter((u): u is UserProfile => Boolean(u))
      .map((u) => {
        const d = this.decorateUser(u);
        return { ...d, currentRoomId: null, currentRoomTitle: null };
      });
  }

  updateFriendPrivacy(
    uid: string,
    patch: { allowFriendRoomFollow?: boolean; allowFriendGameSpectate?: boolean }
  ): { ok: boolean; user?: UserProfile; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'الحساب غير موجود.' };
    if (typeof patch.allowFriendRoomFollow === 'boolean') {
      user.allowFriendRoomFollow = patch.allowFriendRoomFollow;
    }
    if (typeof patch.allowFriendGameSpectate === 'boolean') {
      user.allowFriendGameSpectate = patch.allowFriendGameSpectate;
    }
    this.persistNow();
    return {
      ok: true,
      user: { ...this.decorateUser(user), blockedUids: this.getBlockedUids(uid) },
    };
  }

  blockUser(
    actorUid: string,
    targetUid: string
  ): {
    ok: boolean;
    blockedUids?: string[];
    removedFriendshipIds?: string[];
    user?: UserProfile;
    error?: string;
  } {
    const actor = this.data.users[actorUid];
    const target = this.data.users[targetUid];
    if (!actor || !target) return { ok: false, error: 'المستخدم غير موجود.' };
    if (actorUid === targetUid) return { ok: false, error: 'لا يمكنك حظر نفسك.' };
    if (!this.data.blockedUidsByUser) this.data.blockedUidsByUser = {};
    const current = this.getBlockedUids(actorUid);
    const next = current.includes(targetUid) ? current : [targetUid, ...current];
    this.data.blockedUidsByUser[actorUid] = next;

    const removedFriendshipIds: string[] = [];
    this.data.friendships = this.data.friendships.filter((fr) => {
      const match =
        fr.participants.includes(actorUid) && fr.participants.includes(targetUid);
      if (match) {
        removedFriendshipIds.push(fr.id);
        return false;
      }
      return true;
    });
    this.persistNow();
    return {
      ok: true,
      blockedUids: next,
      removedFriendshipIds,
      user: { ...this.decorateUser(actor), blockedUids: next },
    };
  }

  unblockUser(
    actorUid: string,
    targetUid: string
  ): { ok: boolean; blockedUids?: string[]; user?: UserProfile; error?: string } {
    const actor = this.data.users[actorUid];
    if (!actor) return { ok: false, error: 'الحساب غير موجود.' };
    if (!this.data.blockedUidsByUser) this.data.blockedUidsByUser = {};
    const next = this.getBlockedUids(actorUid).filter((id) => id !== targetUid);
    this.data.blockedUidsByUser[actorUid] = next;
    this.persistNow();
    return {
      ok: true,
      blockedUids: next,
      user: { ...this.decorateUser(actor), blockedUids: next },
    };
  }

  sendFriendRequest(requesterUid: string, recipientUid: string): { ok: boolean; friendship?: FriendshipRecord; notification?: AppNotification; error?: string } {
    const reqUser = this.data.users[requesterUid];
    const recUser = this.data.users[recipientUid];
    if (!reqUser || !recUser) return { ok: false, error: 'المستخدم غير موجود.' };
    if (requesterUid === recipientUid) return { ok: false, error: 'لا يمكنك إضافة نفسك.' };
    if (this.isBlockedEitherWay(requesterUid, recipientUid)) {
      return { ok: false, error: 'لا يمكن إرسال طلب صداقة بسبب وجود حظر.' };
    }
    const existing = this.data.friendships.find(
      (f) => f.status !== 'declined' && f.participants.includes(requesterUid) && f.participants.includes(recipientUid)
    );
    if (existing) return { ok: false, error: 'يوجد طلب صداقة أو صداقة قائمة بالفعل.' };

    const fr: FriendshipRecord = {
      id: `fr_${requesterUid}_${recipientUid}_${Date.now()}`,
      requesterId: reqUser.uid,
      recipientId: recUser.uid,
      requesterName: reqUser.displayName,
      requesterAvatar: reqUser.avatarUrl,
      recipientName: recUser.displayName,
      recipientAvatar: recUser.avatarUrl,
      status: 'pending',
      participants: [reqUser.uid, recUser.uid],
      createdAt: Date.now(),
    };
    this.data.friendships.unshift(fr);
    const notif = this.pushNotification(recUser.uid, {
      type: 'system',
      title: 'طلب صداقة جديد',
      body: `أرسل لك ${reqUser.displayName} طلب صداقة على صَوتنا`,
      fromUid: reqUser.uid,
      fromName: reqUser.displayName,
      targetTab: 'friends',
    });
    this.scheduleSave();
    return { ok: true, friendship: fr, notification: notif };
  }

  respondFriendRequest(friendshipId: string, actorUid: string, decision: 'accepted' | 'declined'): { ok: boolean; friendship?: FriendshipRecord; error?: string } {
    const fr = this.data.friendships.find((f) => f.id === friendshipId);
    if (!fr) return { ok: false, error: 'الطلب غير موجود.' };
    if (fr.recipientId !== actorUid) return { ok: false, error: 'المستلم فقط يملك القرار.' };
    if (fr.status !== 'pending') return { ok: false, error: 'تم الرد على الطلب مسبقاً.' };
    if (decision === 'accepted' && this.isBlockedEitherWay(fr.requesterId, fr.recipientId)) {
      return { ok: false, error: 'لا يمكن قبول الطلب بسبب وجود حظر.' };
    }
    fr.status = decision;
    if (decision === 'accepted') {
      this.recordUserActivity(fr.requesterId, 'friend_added', 1);
      this.recordUserActivity(fr.recipientId, 'friend_added', 1);
      this.pushNotification(fr.requesterId, {
        type: 'friend_joined',
        title: 'تم قبول طلب الصداقة',
        body: `وافق ${fr.recipientName} على صداقتكما`,
        fromUid: fr.recipientId,
        fromName: fr.recipientName,
        targetTab: 'friends',
      });
    }
    this.scheduleSave();
    return { ok: true, friendship: fr };
  }

  sendDirectMessage(
    senderUid: string,
    friendUid: string,
    text: string,
    inviteRoomId?: string,
    imageUrl?: string,
    stickerUrl?: string
  ): { ok: boolean; message?: DirectMessage; notification?: AppNotification; error?: string } {
    const sender = this.data.users[senderUid];
    if (!sender) return { ok: false, error: 'الحساب غير موجود.' };
    if (this.isBlockedEitherWay(senderUid, friendUid)) {
      return { ok: false, error: 'لا يمكن مراسلة هذا العضو بسبب وجود حظر.' };
    }
    const cleanText = String(text || '').trim().slice(0, 400);
    const mediaCheck = validateMediaUrlInput(imageUrl);
    if (!mediaCheck.valid) {
      return { ok: false, error: 'رابط الصورة المرفقة غير صالح.' };
    }
    const safeImageUrl = mediaCheck.value || undefined;
    const safeStickerUrl = isValidStickerAssetUrl(stickerUrl) ? stickerUrl?.trim() : undefined;
    if (safeStickerUrl) {
      const packs = this.getStoreCosmeticsCatalog(true).filter((c) => c.category === 'sticker_pack');
      const matchedPack = packs.find(
        (p) => p.imageUrl === safeStickerUrl || (p.stickers ?? []).includes(safeStickerUrl)
      );
      const packId = safeStickerUrl.includes('/power/')
        ? 'sticker_power_purple'
        : safeStickerUrl.includes('/royal/')
          ? 'sticker_royal_crown'
          : safeStickerUrl.includes('/gold/')
            ? 'sticker_golden_legend'
            : matchedPack?.id;
      const isOwner = this.isPrimaryAdmin(senderUid);
      if (packId && !isOwner && !(sender.ownedCosmetics ?? []).includes(packId)) {
        return { ok: false, error: 'يجب شراء باقة الملصقات هذه من المتجر أولاً.' };
      }
    }
    if (!cleanText && !safeImageUrl && !safeStickerUrl) {
      return { ok: false, error: 'اكتب نص الرسالة أو أرفق صورة أو ملصقاً.' };
    }
    const room = inviteRoomId ? this.data.rooms[inviteRoomId] : undefined;

    const msg: DirectMessage = {
      id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      friendUid,
      senderUid,
      senderName: sender.displayName,
      senderChatFrame: sender.equippedChatFrame,
      text: cleanText || (safeStickerUrl ? 'ملصق' : 'صورة'),
      imageUrl: safeImageUrl,
      stickerUrl: safeStickerUrl,
      inviteRoomId: room?.id,
      inviteRoomTitle: room?.title,
      createdAt: Date.now(),
    };
    this.data.directMessages.push(msg);
    if (this.data.directMessages.length > 600) {
      this.data.directMessages = this.data.directMessages.slice(-600);
    }

    const notif = this.pushNotification(friendUid, {
      type: room ? 'invite' : 'message',
      title: room ? `دعوة لغرفة "${room.title}"` : `رسالة خاصة من ${sender.displayName}`,
      body: cleanText || 'أرسل لك صورة جديدة',
      roomId: room?.id,
      fromUid: sender.uid,
      fromName: sender.displayName,
    });
    this.scheduleSave();
    return { ok: true, message: msg, notification: notif };
  }

  submitReport(
    reporterUid: string,
    payload: {
      targetType: ModerationReportTargetType;
      targetId: string;
      targetUid?: string;
      targetName?: string;
      targetLabel?: string;
      roomId?: string;
      reason: string;
      evidence?: Partial<ReportEvidence>;
    }
  ): { ok: boolean; report?: ModerationReport; error?: string } {
    const user = this.data.users[reporterUid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const reason = payload.reason.trim().slice(0, 300);
    if (reason.length < 2) return { ok: false, error: 'يرجى كتابة سبب البلاغ.' };

    const validTypes = new Set<ModerationReportTargetType>([
      'user',
      'room',
      'message',
      'dm_message',
      'room_image',
      'room_cover',
      'post',
      'reel',
      'comment',
    ]);
    const targetType: ModerationReportTargetType = validTypes.has(payload.targetType)
      ? payload.targetType
      : 'user';

    let targetUid = payload.targetUid?.slice(0, 128);
    let targetName = payload.targetName?.slice(0, 80);
    const evidence: ReportEvidence = {
      ...(payload.evidence ?? {}),
      capturedAt: Date.now(),
    };

    // Enrich evidence snapshot from authoritative server state
    if ((targetType === 'post' || targetType === 'reel') && Array.isArray(this.data.feedPosts)) {
      const post = this.data.feedPosts.find((p) => p.id === payload.targetId);
      if (post) {
        targetUid = targetUid || post.authorUid;
        targetName = targetName || post.authorName;
        evidence.mediaUrl = post.mediaUrl;
        evidence.mediaKind = post.mediaKind === 'reel' ? 'reel' : post.mediaKind === 'video' ? 'video' : 'image';
        evidence.caption = post.caption;
        evidence.parentPostId = post.id;
      }
    } else if (targetType === 'comment' && Array.isArray(this.data.feedPosts)) {
      const parentPostId = payload.evidence?.parentPostId;
      for (const post of this.data.feedPosts) {
        if (parentPostId && post.id !== parentPostId) continue;
        const c = post.comments.find((cm) => cm.id === payload.targetId);
        if (c) {
          targetUid = targetUid || c.authorUid;
          targetName = targetName || c.authorName;
          evidence.reportedText = c.text;
          evidence.commentId = c.id;
          evidence.parentPostId = post.id;
          evidence.mediaUrl = post.mediaUrl;
          evidence.mediaKind = post.mediaKind === 'reel' ? 'reel' : post.mediaKind === 'video' ? 'video' : 'image';
          evidence.caption = post.caption;
          break;
        }
      }
    } else if ((targetType === 'message' || targetType === 'room_image') && payload.roomId) {
      const room = this.data.rooms[payload.roomId];
      if (room) {
        evidence.roomTitle = room.title;
        evidence.roomCoverUrl = room.coverImage;
      }
      const msgs = this.data.messagesByRoom[payload.roomId] ?? [];
      const idx = msgs.findIndex((m) => m.id === payload.targetId);
      if (idx >= 0) {
        const msg = msgs[idx];
        targetUid = targetUid || msg.senderId;
        targetName = targetName || msg.senderName;
        evidence.messageId = msg.id;
        evidence.reportedText = msg.text;
        if (msg.imageUrl) {
          evidence.mediaUrl = msg.imageUrl;
          evidence.mediaKind = 'image';
        } else if (msg.stickerUrl) {
          evidence.mediaUrl = msg.stickerUrl;
          evidence.mediaKind = 'sticker';
        }
        const start = Math.max(0, idx - 6);
        const end = Math.min(msgs.length, idx + 7);
        evidence.contextMessages = msgs.slice(start, end).map((m): ReportContextMessage => ({
          id: m.id,
          senderUid: m.senderId,
          senderName: m.senderName,
          text: m.text,
          imageUrl: m.imageUrl,
          stickerUrl: m.stickerUrl,
          createdAt: m.createdAt,
          isReported: m.id === msg.id,
        }));
      }
    } else if (targetType === 'dm_message') {
      const dms = this.data.directMessages ?? [];
      const idx = dms.findIndex((m) => m.id === payload.targetId);
      if (idx >= 0) {
        const dm = dms[idx];
        targetUid = targetUid || dm.senderUid;
        targetName = targetName || dm.senderName;
        evidence.messageId = dm.id;
        evidence.reportedText = dm.text;
        if (dm.imageUrl) {
          evidence.mediaUrl = dm.imageUrl;
          evidence.mediaKind = 'image';
        } else if (dm.stickerUrl) {
          evidence.mediaUrl = dm.stickerUrl;
          evidence.mediaKind = 'sticker';
        }
        const thread = dms.filter(
          (m) =>
            (m.senderUid === dm.senderUid && m.friendUid === dm.friendUid) ||
            (m.senderUid === dm.friendUid && m.friendUid === dm.senderUid)
        );
        const tIdx = thread.findIndex((m) => m.id === dm.id);
        const start = Math.max(0, tIdx - 6);
        const end = Math.min(thread.length, tIdx + 7);
        evidence.contextMessages = thread.slice(start, end).map((m): ReportContextMessage => ({
          id: m.id,
          senderUid: m.senderUid,
          senderName: m.senderName,
          text: m.text,
          imageUrl: m.imageUrl,
          stickerUrl: m.stickerUrl,
          createdAt: m.createdAt,
          isReported: m.id === dm.id,
        }));
      }
    } else if (targetType === 'room' || targetType === 'room_cover') {
      const room = this.data.rooms[payload.roomId || payload.targetId];
      if (room) {
        targetUid = targetUid || room.hostId;
        targetName = targetName || room.hostName;
        evidence.roomTitle = room.title;
        evidence.roomCoverUrl = room.coverImage;
        evidence.roomDescription = room.description;
        if (targetType === 'room_cover' && room.coverImage) {
          evidence.mediaUrl = room.coverImage;
          evidence.mediaKind = 'image';
        }
        const msgs = this.data.messagesByRoom[room.id] ?? [];
        evidence.contextMessages = msgs.slice(-12).map((m): ReportContextMessage => ({
          id: m.id,
          senderUid: m.senderId,
          senderName: m.senderName,
          text: m.text,
          imageUrl: m.imageUrl,
          stickerUrl: m.stickerUrl,
          createdAt: m.createdAt,
        }));
      }
    } else if (targetType === 'user') {
      const targetUser = this.data.users[payload.targetId];
      if (targetUser) {
        targetUid = targetUser.uid;
        targetName = targetUser.displayName;
      }
    }

    const rep: ModerationReport = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reporterId: reporterUid,
      reporterName: user.displayName,
      targetType,
      targetId: payload.targetId.slice(0, 128),
      targetUid,
      targetName,
      targetLabel: payload.targetLabel?.slice(0, 100) || targetName,
      roomId: payload.roomId?.slice(0, 128),
      reason,
      evidence,
      status: 'open',
      createdAt: Date.now(),
    };
    this.data.reports.unshift(rep);
    if (this.data.reports.length > 300) {
      this.data.reports = this.data.reports.slice(0, 300);
    }
    this.scheduleSave();
    return { ok: true, report: rep };
  }

  getAdminReportDetails(actorUid: string, reportId: string) {
    if (!this.isAppAdmin(actorUid)) {
      return { ok: false, error: 'صلاحيات الإدارة مطلوبة.' };
    }
    const report = this.data.reports.find((r) => r.id === reportId);
    if (!report) {
      return { ok: false, error: 'البلاغ غير موجود.' };
    }
    const targetUid = report.targetUid || (report.targetType === 'user' ? report.targetId : undefined);
    const targetUser = targetUid ? this.data.users[targetUid] : undefined;
    if (targetUser) this.enforceBanExpiry(targetUser);

    const targetUserPosts = targetUid
      ? (this.data.feedPosts ?? []).filter((p) => p.authorUid === targetUid).slice(0, 40)
      : [];
    const targetUserRooms = targetUid
      ? Object.values(this.data.rooms)
          .filter((r) => r.hostId === targetUid)
          .map((r) => ({
            id: r.id,
            title: r.title,
            coverImage: r.coverImage,
            description: r.description,
            status: r.status,
            listenerCount: r.listenerCount,
          }))
      : [];
    const recentRoomMessages =
      report.roomId && this.data.messagesByRoom[report.roomId]
        ? this.data.messagesByRoom[report.roomId].slice(-30)
        : [];
    const recentDirectMessages = targetUid
      ? (this.data.directMessages ?? [])
          .filter((m) => m.senderUid === targetUid || m.friendUid === targetUid)
          .slice(-25)
      : [];

    return {
      ok: true,
      report,
      targetUser: targetUser ? this.decorateUser(targetUser) : null,
      targetUserPosts,
      targetUserRooms,
      recentRoomMessages,
      recentDirectMessages,
    };
  }

  /* ==================== GAMES (ROOM & ONLINE ISOLATED) ==================== */

  private isValidGameType(gt: unknown): gt is RoomGameType {
    return (
      gt === 'domino' ||
      gt === 'snakes_ladders' ||
      gt === 'chess' ||
      gt === 'uno' ||
      gt === 'tuk_tuk_shove'
    );
  }

  createGame(
    roomId: string,
    hostUid: string,
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      tukTukMode?: 'fast' | 'classic';
    }
  ): { ok: boolean; game?: RoomGameState; error?: string } {
    if (!this.isValidGameType(gameType)) {
      return { ok: false, error: 'نوع اللعبة غير صالح.' };
    }
    const room = this.data.rooms[roomId];
    const user = this.data.users[hostUid];
    if (!room || !user) return { ok: false, error: 'الغرفة أو المستخدم غير موجود.' };

    const activeId = this.data.activeGameIdByRoom[roomId];
    const existing = activeId ? this.data.gamesById[activeId] : undefined;
    if (existing && existing.status !== 'finished') {
      return { ok: false, error: 'توجد طاولة لعب نشطة في الغرفة بالفعل. يمكنك الانضمام إليها أو إنهاؤها.' };
    }

    const id = `game_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const player: RoomGamePlayer = {
      uid: user.uid,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      seat: 0,
    };
    const normalizedMax = normalizeMaxPlayers(gameType, maxPlayers);
    const dominoCfg =
      gameType === 'domino'
        ? normalizeDominoMatchConfig(matchConfig?.matchMode, matchConfig?.targetPoints)
        : undefined;
    const game = createRoomGame(
      id,
      roomId,
      gameType,
      player,
      normalizedMax,
      dominoCfg?.matchMode,
      dominoCfg?.targetPoints,
      matchConfig?.teamMode,
      gameType === 'tuk_tuk_shove'
        ? (matchConfig?.tukTukMode === 'classic' ? 'classic' : 'fast')
        : undefined
    );
    this.data.gamesById[id] = game;
    this.data.activeGameIdByRoom[roomId] = id;

    this.appendRoomMessage(roomId, {
      senderId: 'system',
      senderName: 'صَوتنا',
      text: `فتح ${user.displayName} طاولة ${getGameArabicTitle(gameType)} ثلاثية الأبعاد (${normalizedMax} لاعبين) داخل الغرفة!`,
      type: 'system',
    });

    this.scheduleSave();
    return { ok: true, game };
  }

  matchmakeOnlineGame(
    uid: string,
    gameType: RoomGameType,
    mode: 'matchmake' | 'create_public' = 'matchmake',
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      tukTukMode?: 'fast' | 'classic';
      stakeCurrency?: CurrencyType;
      entryFee?: number;
    }
  ): { ok: boolean; game?: RoomGameState; matched?: boolean; error?: string } {
    if (!this.isValidGameType(gameType)) {
      return { ok: false, error: 'نوع اللعبة غير صالح.' };
    }
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const targetMax = normalizeMaxPlayers(gameType, maxPlayers);
    const requestedTeamMode: 'solo' | 'teams' =
      targetMax === 4 && matchConfig?.teamMode === 'teams' ? 'teams' : 'solo';
    if (requestedTeamMode === 'teams') {
      return {
        ok: false,
        error: 'في مباريات الفرق (2 ضد 2) يجب إرسال دعوة لشريكك أولاً، وعند قبوله يبدأ البحث عن فريق منافس.',
      };
    }
    const stakeCurrency: CurrencyType = 'coins';
    const rawFee = Math.floor(Number(matchConfig?.entryFee));
    const allowedMatchFees = new Set([100, 1000, 3000]);
    if (!Number.isFinite(rawFee) || !allowedMatchFees.has(rawFee)) {
      return {
        ok: false,
        error: 'قيمة الدخول غير صالحة. اختر 100 أو 1000 أو 3000 ذهب.',
      };
    }
    const entryFee = rawFee;
    const isUnlimitedOwner = this.isPrimaryAdmin(uid);
    if (!isUnlimitedOwner) {
      const avail = Math.max(0, Math.floor(Number(user.coins) || 0));
      if (avail < entryFee) {
        return {
          ok: false,
          error: `رصيد الذهب غير كافٍ للدخول (${entryFee.toLocaleString('en-US')} ذهب).`,
        };
      }
    }
    const dominoCfg =
      gameType === 'domino'
        ? normalizeDominoMatchConfig(matchConfig?.matchMode, matchConfig?.targetPoints)
        : null;
    const requestedTukTukMode: 'fast' | 'classic' =
      matchConfig?.tukTukMode === 'classic' ? 'classic' : 'fast';
    const matchesDominoConfig = (g: RoomGameState) => {
      if ((g.stakeCurrency ?? 'coins') !== stakeCurrency) return false;
      if ((g.entryFee ?? 0) !== entryFee) return false;
      if (gameType === 'tuk_tuk_shove') {
        return (g.tukTukMode ?? 'fast') === requestedTukTukMode;
      }
      if (!dominoCfg) return true;
      const gMode = g.matchMode ?? 'points';
      if (gMode !== dominoCfg.matchMode) return false;
      if (dominoCfg.matchMode === 'single_round') return true;
      return (g.targetPoints ?? 101) === dominoCfg.targetPoints;
    };

    // Return existing active online match (excluding solo bot practice tables and matches the player already forfeited)
    const existingMine = Object.values(this.data.gamesById).find(
      (g) =>
        g.scope === 'online' &&
        g.gameType === gameType &&
        g.status !== 'finished' &&
        (g.visibility ?? 'public') !== 'private' &&
        !g.players.some((p) => isPracticeBotUid(p.uid)) &&
        g.players.some((p) => p.uid === uid) &&
        !(g.forfeitedUids ?? []).includes(uid) &&
        getEffectiveMaxPlayers(g) === targetMax &&
        (g.teamMode ?? 'solo') === requestedTeamMode &&
        matchesDominoConfig(g)
    );
    if (existingMine) {
      return { ok: true, game: existingMine, matched: existingMine.players.length >= 2 };
    }

    if (mode === 'matchmake') {
      const openMatch = Object.values(this.data.gamesById)
        .filter(
          (g) =>
            g.scope === 'online' &&
            g.gameType === gameType &&
            g.status === 'waiting' &&
            (g.visibility ?? 'public') === 'public' &&
            !g.players.some((p) => p.uid === uid) &&
            getEffectiveMaxPlayers(g) === targetMax &&
            (g.teamMode ?? 'solo') === requestedTeamMode &&
            g.players.length < getEffectiveMaxPlayers(g) &&
            matchesDominoConfig(g)
        )
        .sort((a, b) => a.createdAt - b.createdAt)[0];

      if (openMatch) {
        const joined = joinRoomGame(openMatch, {
          uid: user.uid,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          seat: openMatch.players.length,
        });
        if (joined.ok && joined.game) {
          if (entryFee > 0 && !isUnlimitedOwner) {
            user.coins = Math.max(0, Math.floor(user.coins - entryFee));
            this.appendWalletTx(uid, {
              currency: 'coins',
              kind: 'game_reward',
              title: `رسوم دخول مباراة ${getGameArabicTitle(gameType)} (ذهب)`,
              amount: -entryFee,
              balanceAfter: user.coins,
            });
          }
          let nextGame = { ...joined.game, stakeCurrency, entryFee };
          // Auto-start when table reaches its target capacity (2 for 2-player, 4 for 4-player)
          if (nextGame.players.length >= getEffectiveMaxPlayers(nextGame)) {
            const started = startRoomGame(nextGame, nextGame.hostUid);
            if (started.ok && started.game) nextGame = { ...started.game, stakeCurrency, entryFee };
          }
          this.data.gamesById[openMatch.id] = nextGame;
          this.scheduleSave();
          return { ok: true, game: nextGame, matched: true };
        }
      }
    }

    if (entryFee > 0 && !isUnlimitedOwner) {
      user.coins = Math.max(0, Math.floor(user.coins - entryFee));
      this.appendWalletTx(uid, {
        currency: 'coins',
        kind: 'game_reward',
        title: `رسوم دخول مباراة ${getGameArabicTitle(gameType)} (ذهب)`,
        amount: -entryFee,
        balanceAfter: user.coins,
      });
    }

    const id = `online_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const hostPlayer: RoomGamePlayer = {
      uid: user.uid,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      seat: 0,
    };
    const created: RoomGameState = {
      ...createGameSession(id, gameType, hostPlayer, {
        scope: 'online',
        visibility: 'public',
        maxPlayers: targetMax,
        teamMode: requestedTeamMode,
        ...(gameType === 'tuk_tuk_shove' ? { tukTukMode: requestedTukTukMode } : {}),
        ...(dominoCfg ?? {}),
      }),
      stakeCurrency,
      entryFee,
    };
    this.data.gamesById[id] = created;
    this.scheduleSave();
    return { ok: true, game: created, matched: false };
  }

  startOnlinePracticeGame(
    uid: string,
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      tukTukMode?: 'fast' | 'classic';
    }
  ): { ok: boolean; game?: RoomGameState; error?: string } {
    if (!this.isValidGameType(gameType)) {
      return { ok: false, error: 'نوع اللعبة غير صالح.' };
    }
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const targetMax = normalizeMaxPlayers(gameType, maxPlayers ?? 2);

    // Close any previous unfinished practice game of this type for this user so they get a clean board
    for (const g of Object.values(this.data.gamesById)) {
      if (
        g.scope === 'online' &&
        g.gameType === gameType &&
        g.status !== 'finished' &&
        g.hostUid === uid &&
        g.players.some((p) => isPracticeBotUid(p.uid))
      ) {
        g.status = 'finished';
        g.updatedAt = Date.now();
      }
    }

    const id = `practice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const hostPlayer: RoomGamePlayer = {
      uid: user.uid,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      seat: 0,
    };
    const dominoCfg =
      gameType === 'domino'
        ? normalizeDominoMatchConfig(matchConfig?.matchMode, matchConfig?.targetPoints)
        : undefined;
    let nextGame = createGameSession(id, gameType, hostPlayer, {
      scope: 'online',
      visibility: 'private',
      maxPlayers: targetMax,
      teamMode: targetMax === 4 && matchConfig?.teamMode === 'teams' ? 'teams' : 'solo',
      ...(gameType === 'tuk_tuk_shove'
        ? { tukTukMode: matchConfig?.tukTukMode === 'classic' ? 'classic' : 'fast' }
        : {}),
      ...(dominoCfg ?? {}),
    });

    for (let i = 0; i < targetMax - 1; i++) {
      const botTemplate = PRACTICE_BOT_PLAYERS[i];
      if (!botTemplate) break;
      const joined = joinRoomGame(nextGame, {
        ...botTemplate,
        seat: nextGame.players.length,
      });
      if (!joined.ok || !joined.game) {
        return { ok: false, error: joined.error ?? 'تعذر تجهيز اللعب التجريبي.' };
      }
      nextGame = joined.game;
    }

    const started = startRoomGame(nextGame, uid);
    if (!started.ok || !started.game) {
      return { ok: false, error: started.error ?? 'تعذر بدء اللعب التجريبي.' };
    }
    this.data.gamesById[id] = started.game;
    this.scheduleSave();
    return { ok: true, game: started.game };
  }

  fillAndStartPracticeGame(
    gameId: string,
    actorUid: string
  ): { ok: boolean; game?: RoomGameState; error?: string } {
    const game = this.data.gamesById[gameId];
    if (!game) return { ok: false, error: 'اللعبة غير موجودة.' };
    if (game.hostUid !== actorUid) {
      return { ok: false, error: 'منشئ الطاولة فقط يمكنه تفعيل اللعب التجريبي.' };
    }
    if (game.status !== 'waiting') {
      return { ok: false, error: 'بدأت المباراة بالفعل.' };
    }

    let nextGame: RoomGameState = {
      ...game,
      ...(game.scope === 'online' ? { visibility: 'private' as const } : {}),
    };

    const targetMax = getEffectiveMaxPlayers(nextGame);
    if (nextGame.teamMode === 'teams' && targetMax === 4 && nextGame.players.length === 2) {
      // Keep the human duo together on Team 1 (seats 0 & 2) vs 2 bots on Team 2 (seats 1 & 3)
      const [p0, p1] = nextGame.players;
      const botsNeeded = PRACTICE_BOT_PLAYERS.filter(
        (b) => !nextGame.players.some((p) => p.uid === b.uid)
      ).slice(0, 2);
      if (botsNeeded.length < 2) {
        return { ok: false, error: 'تعذر إضافة البوتات للمباراة.' };
      }
      const arrangedPlayers: RoomGamePlayer[] = [
        { ...p0, seat: 0, team: 1 },
        { ...botsNeeded[0], seat: 1, team: 2 },
        { ...p1, seat: 2, team: 1 },
        { ...botsNeeded[1], seat: 3, team: 2 },
      ];
      const nextState = { ...nextGame.state };
      if (nextGame.gameType === 'snakes_ladders') {
        nextState.positions = Object.fromEntries(arrangedPlayers.map((p) => [p.uid, 0]));
      } else if (nextGame.gameType === 'domino' || nextGame.gameType === 'uno') {
        nextState.hands = Object.fromEntries(arrangedPlayers.map((p) => [p.uid, []]));
      } else if (nextGame.gameType === 'tuk_tuk_shove') {
        Object.assign(
          nextState,
          createInitialTukTukState(
            arrangedPlayers,
            Date.now(),
            nextGame.tukTukMode === 'classic' ? 'classic' : 'fast'
          )
        );
      }
      nextGame = {
        ...nextGame,
        players: arrangedPlayers,
        state: nextState,
        teamMatchStage: undefined,
        updatedAt: Date.now(),
      };
    } else {
      for (const botTemplate of PRACTICE_BOT_PLAYERS) {
        if (nextGame.players.length >= targetMax) break;
        if (nextGame.players.some((p) => p.uid === botTemplate.uid)) continue;
        const joined = joinRoomGame(nextGame, {
          ...botTemplate,
          seat: nextGame.players.length,
        });
        if (!joined.ok || !joined.game) {
          return { ok: false, error: joined.error ?? 'تعذر إضافة البوت التجريبي.' };
        }
        nextGame = joined.game;
      }
    }

    const started = startRoomGame(nextGame, actorUid);
    if (!started.ok || !started.game) {
      return { ok: false, error: started.error ?? 'تعذر بدء اللعب التجريبي.' };
    }
    this.data.gamesById[gameId] = started.game;
    if (started.game.scope === 'room' && started.game.roomId) {
      this.appendRoomMessage(started.game.roomId, {
        senderId: 'system',
        senderName: 'طاولة الألعاب',
        text: `بدأ ${this.data.users[actorUid]?.displayName ?? 'اللاعب'} جولة تجريبية ضد البوت في ${getGameArabicTitle(started.game.gameType)}.`,
        type: 'system',
      });
    }
    this.scheduleSave();
    return { ok: true, game: started.game };
  }

  createOnlineFriendChallenge(
    hostUid: string,
    gameType: RoomGameType,
    targetFriendUid: string,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      tukTukMode?: 'fast' | 'classic';
      stakeCurrency?: CurrencyType;
      entryFee?: number;
    }
  ): { ok: boolean; game?: RoomGameState; invite?: OnlineGameInvite; error?: string } {
    if (!this.isValidGameType(gameType)) {
      return { ok: false, error: 'نوع اللعبة غير صالح.' };
    }
    const host = this.data.users[hostUid];
    const target = this.data.users[targetFriendUid];
    if (!host || !target) return { ok: false, error: 'الصديق غير موجود.' };
    if (hostUid === targetFriendUid) {
      return { ok: false, error: 'لا يمكنك تحدي نفسك.' };
    }

    const stakeCurrency: CurrencyType = 'coins';
    const rawFee = Math.floor(Number(matchConfig?.entryFee ?? 100));
    const allowedMatchFees = new Set([100, 1000, 3000]);
    if (!Number.isFinite(rawFee) || !allowedMatchFees.has(rawFee)) {
      return {
        ok: false,
        error: 'قيمة الدخول غير صالحة. اختر 100 أو 1000 أو 3000 ذهب.',
      };
    }
    const entryFee = rawFee;
    const isHostOwner = this.isPrimaryAdmin(hostUid);
    if (!isHostOwner) {
      const avail = Math.max(0, Math.floor(Number(host.coins) || 0));
      if (avail < entryFee) {
        return {
          ok: false,
          error: `رصيد الذهب غير كافٍ للدخول (${entryFee.toLocaleString('en-US')} ذهب).`,
        };
      }
      host.coins = Math.max(0, Math.floor(host.coins - entryFee));
      this.appendWalletTx(hostUid, {
        currency: 'coins',
        kind: 'game_reward',
        title: `رسوم دخول تحدي صديق - ${getGameArabicTitle(gameType)} (ذهب)`,
        amount: -entryFee,
        balanceAfter: host.coins,
      });
    }

    const id = `online_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const hostPlayer: RoomGamePlayer = {
      uid: host.uid,
      displayName: host.displayName,
      avatarUrl: host.avatarUrl,
      seat: 0,
    };
    const normalizedMax = normalizeMaxPlayers(gameType, maxPlayers ?? 2);
    const isTeamInvite = normalizedMax === 4 && matchConfig?.teamMode === 'teams';
    const dominoCfg =
      gameType === 'domino'
        ? normalizeDominoMatchConfig(matchConfig?.matchMode, matchConfig?.targetPoints)
        : undefined;
    const game: RoomGameState = {
      ...createGameSession(id, gameType, hostPlayer, {
        scope: 'online',
        visibility: 'friends',
        invitedUids: [targetFriendUid],
        maxPlayers: normalizedMax,
        teamMode: isTeamInvite ? 'teams' : 'solo',
        ...(gameType === 'tuk_tuk_shove'
          ? { tukTukMode: matchConfig?.tukTukMode === 'classic' ? 'classic' : 'fast' }
          : {}),
        ...(dominoCfg ?? {}),
      }),
      ...(isTeamInvite ? { teamMatchStage: 'partner_invite' as const } : {}),
      stakeCurrency,
      entryFee,
    };
    this.data.gamesById[id] = game;

    const invite: OnlineGameInvite = {
      id: `ginv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      gameId: id,
      gameType,
      fromUid: host.uid,
      fromName: host.displayName,
      fromAvatar: host.avatarUrl,
      toUid: target.uid,
      status: 'pending',
      ...(isTeamInvite ? { isTeamPartnerInvite: true } : {}),
      entryFee,
      stakeCurrency: 'coins',
      createdAt: Date.now(),
    };
    this.data.onlineInvites = [invite, ...(this.data.onlineInvites ?? [])].slice(0, 60);
    this.scheduleSave();
    return { ok: true, game, invite };
  }

  respondOnlineGameInvite(
    inviteId: string,
    uid: string,
    decision: 'accepted' | 'declined'
  ): {
    ok: boolean;
    invite?: OnlineGameInvite;
    game?: RoomGameState;
    mergedFromGameId?: string;
    affectedUids?: string[];
    error?: string;
  } {
    const invites = this.data.onlineInvites ?? [];
    const invite = invites.find((i) => i.id === inviteId);
    if (!invite) return { ok: false, error: 'الدعوة غير موجودة أو منتهية.' };
    if (invite.toUid !== uid) {
      return { ok: false, error: 'هذه الدعوة ليست موجهة إليك.' };
    }
    if (invite.status !== 'pending') {
      return { ok: false, error: 'تم الرد على هذه الدعوة مسبقاً.' };
    }

    const game = this.data.gamesById[invite.gameId];
    invite.status = decision;
    if (decision === 'declined') {
      // Refund host entry fee if challenge was never started and only host joined
      if (
        game &&
        game.status === 'waiting' &&
        (game.entryFee ?? 0) > 0 &&
        game.players.length === 1 &&
        game.visibility === 'friends' &&
        !this.isPrimaryAdmin(game.hostUid)
      ) {
        const host = this.data.users[game.hostUid];
        const fee = Math.max(0, Math.floor(Number(game.entryFee) || 0));
        const curr: CurrencyType = game.stakeCurrency === 'gems' ? 'gems' : 'coins';
        if (host && fee > 0) {
          const refundTxId = `wt_game_refund_${game.id}_${host.uid}`;
          const prevTx = this.data.walletTransactionsByUser[host.uid] ?? [];
          if (!prevTx.some((t) => t.id === refundTxId)) {
            if (curr === 'gems') {
              host.gems = Math.max(0, Math.floor((Number(host.gems) || 0) + fee));
            } else {
              host.coins = Math.max(0, Math.floor(host.coins + fee));
            }
            this.data.walletTransactionsByUser[host.uid] = [
              {
                id: refundTxId,
                uid: host.uid,
                currency: curr,
                kind: 'game_reward' as const,
                title: `استرجاع رسوم تحدي ملغى - ${getGameArabicTitle(game.gameType)} (${curr === 'gems' ? 'جواهر' : 'ذهب'})`,
                amount: fee,
                balanceAfter: curr === 'gems' ? host.gems : host.coins,
                createdAt: Date.now(),
              },
              ...prevTx,
            ].slice(0, 400);
          }
        }
        game.status = 'finished';
      }
      this.scheduleSave();
      return { ok: true, invite, affectedUids: game ? [game.hostUid] : [] };
    }

    if (!game || game.status === 'finished') {
      invite.status = 'expired';
      this.scheduleSave();
      return { ok: false, error: 'انتهت الطاولة قبل قبول الدعوة.' };
    }

    const entryFee = Math.max(0, Math.floor(Number(game.entryFee) || 0));
    const stakeCurrency: CurrencyType = game.stakeCurrency === 'gems' ? 'gems' : 'coins';
    const joiner = this.data.users[uid];
    const isJoinerOwner = this.isPrimaryAdmin(uid);
    if (entryFee > 0 && joiner && !isJoinerOwner) {
      const avail =
        stakeCurrency === 'gems'
          ? Math.max(0, Math.floor(Number(joiner.gems) || 0))
          : Math.max(0, Math.floor(Number(joiner.coins) || 0));
      if (avail < entryFee) {
        invite.status = 'pending';
        return {
          ok: false,
          error: `رصيد ${stakeCurrency === 'gems' ? 'الجواهر' : 'الذهب'} غير كافٍ لقبول الدعوة (${entryFee.toLocaleString('en-US')}).`,
        };
      }
    }

    const isTeamPartnerAccept =
      game.teamMode === 'teams' &&
      game.teamMatchStage === 'partner_invite' &&
      game.players.length === 1;

    let finalGame: RoomGameState;
    if (isTeamPartnerAccept && joiner) {
      // Pair host + accepted partner together as Team 1 (seats 0 & 2)
      const hostSeat: RoomGamePlayer = { ...game.players[0], seat: 0, team: 1 };
      const partnerSeat: RoomGamePlayer = {
        uid: joiner.uid,
        displayName: joiner.displayName,
        avatarUrl: joiner.avatarUrl,
        seat: 2,
        team: 1,
      };
      const nextState = { ...game.state };
      if (game.gameType === 'snakes_ladders') {
        nextState.positions = { [hostSeat.uid]: 0, [partnerSeat.uid]: 0 };
      } else if (game.gameType === 'domino' || game.gameType === 'uno') {
        nextState.hands = { [hostSeat.uid]: [], [partnerSeat.uid]: [] };
      } else if (game.gameType === 'tuk_tuk_shove') {
        Object.assign(
          nextState,
          createInitialTukTukState(
            [hostSeat, partnerSeat],
            Date.now(),
            game.tukTukMode === 'classic' ? 'classic' : 'fast'
          )
        );
      }
      finalGame = {
        ...game,
        players: [hostSeat, partnerSeat],
        state: nextState,
        teamPartnerUid: joiner.uid,
        teamMatchStage: 'searching_opponents',
        visibility: 'public',
        updatedAt: Date.now(),
      };
      this.data.gamesById[game.id] = finalGame;
    } else {
      const joinRes = this.joinGame(game.id, uid);
      if (!joinRes.ok || !joinRes.game) {
        return { ok: false, error: joinRes.error };
      }
      finalGame = joinRes.game;
    }

    if (entryFee > 0 && joiner && !isJoinerOwner) {
      if (stakeCurrency === 'gems') {
        joiner.gems = Math.max(0, Math.floor((Number(joiner.gems) || 0) - entryFee));
      } else {
        joiner.coins = Math.max(0, Math.floor(joiner.coins - entryFee));
      }
      this.appendWalletTx(uid, {
        currency: stakeCurrency,
        kind: 'game_reward',
        title: `رسوم دخول ${isTeamPartnerAccept ? 'فريق 2 ضد 2' : 'تحدي صديق'} - ${getGameArabicTitle(game.gameType)} (${stakeCurrency === 'gems' ? 'جواهر' : 'ذهب'})`,
        amount: -entryFee,
        balanceAfter: stakeCurrency === 'gems' ? joiner.gems : joiner.coins,
      });
    }

    // Duo vs Duo auto-matchmaking: when a 2-player team completes, search for another waiting duo
    if (
      finalGame.teamMode === 'teams' &&
      finalGame.teamMatchStage === 'searching_opponents' &&
      finalGame.players.length === 2
    ) {
      const ourUids = new Set(finalGame.players.map((p) => p.uid));
      const opponentDuo = Object.values(this.data.gamesById)
        .filter((cand) => {
          if (cand.id === finalGame.id) return false;
          if (cand.scope !== 'online' || cand.status !== 'waiting') return false;
          if (cand.gameType !== finalGame.gameType) return false;
          if (cand.teamMode !== 'teams' || cand.teamMatchStage !== 'searching_opponents') return false;
          if ((cand.visibility ?? 'public') !== 'public') return false;
          if (cand.players.length !== 2) return false;
          if ((cand.stakeCurrency ?? 'coins') !== (finalGame.stakeCurrency ?? 'coins')) return false;
          if ((cand.entryFee ?? 0) !== (finalGame.entryFee ?? 0)) return false;
          if (finalGame.gameType === 'domino') {
            if ((cand.matchMode ?? 'points') !== (finalGame.matchMode ?? 'points')) return false;
            if ((finalGame.matchMode ?? 'points') !== 'single_round') {
              if ((cand.targetPoints ?? 101) !== (finalGame.targetPoints ?? 101)) return false;
            }
          }
          if (finalGame.gameType === 'tuk_tuk_shove') {
            if ((cand.tukTukMode ?? 'fast') !== (finalGame.tukTukMode ?? 'fast')) return false;
          }
          if (cand.players.some((p) => ourUids.has(p.uid))) return false;
          return true;
        })
        .sort((a, b) => a.createdAt - b.createdAt)[0];

      if (opponentDuo) {
        // Seat Team 1 (opponents) at seats 0 & 2, Team 2 (our duo) at seats 1 & 3
        const [op0, op1] = opponentDuo.players;
        const [my0, my1] = finalGame.players;
        const mergedPlayers: RoomGamePlayer[] = [
          { ...op0, seat: 0, team: 1 },
          { ...my0, seat: 1, team: 2 },
          { ...op1, seat: 2, team: 1 },
          { ...my1, seat: 3, team: 2 },
        ];
        const mergedState = { ...opponentDuo.state };
        if (opponentDuo.gameType === 'snakes_ladders') {
          mergedState.positions = Object.fromEntries(mergedPlayers.map((p) => [p.uid, 0]));
        } else if (opponentDuo.gameType === 'domino' || opponentDuo.gameType === 'uno') {
          mergedState.hands = Object.fromEntries(mergedPlayers.map((p) => [p.uid, []]));
        } else if (opponentDuo.gameType === 'tuk_tuk_shove') {
          Object.assign(
            mergedState,
            createInitialTukTukState(
              mergedPlayers,
              Date.now(),
              opponentDuo.tukTukMode === 'classic' ? 'classic' : 'fast'
            )
          );
        }
        const mergedGame: RoomGameState = {
          ...opponentDuo,
          players: mergedPlayers,
          state: mergedState,
          teamMatchStage: undefined,
          updatedAt: Date.now(),
        };
        const started = startRoomGame(mergedGame, mergedGame.hostUid);
        const startedGame = started.ok && started.game ? started.game : mergedGame;
        this.data.gamesById[opponentDuo.id] = startedGame;
        delete this.data.gamesById[finalGame.id];
        this.recordRecentOpponentsForGame(startedGame);
        this.scheduleSave();
        return {
          ok: true,
          invite,
          game: startedGame,
          mergedFromGameId: finalGame.id,
          affectedUids: startedGame.players.map((p) => p.uid),
        };
      }
      this.scheduleSave();
      return {
        ok: true,
        invite,
        game: finalGame,
        affectedUids: finalGame.players.map((p) => p.uid),
      };
    }

    if (finalGame.status === 'waiting' && finalGame.teamMode !== 'teams' && finalGame.players.length >= 2) {
      const started = startRoomGame(finalGame, finalGame.hostUid);
      if (started.ok && started.game) {
        finalGame = started.game;
        this.data.gamesById[finalGame.id] = finalGame;
      }
    }

    this.scheduleSave();
    return {
      ok: true,
      invite,
      game: finalGame,
      affectedUids: finalGame.players.map((p) => p.uid),
    };
  }

  inviteFriendToOnlineGame(
    gameId: string,
    actorUid: string,
    targetFriendUid: string
  ): { ok: boolean; invite?: OnlineGameInvite; game?: RoomGameState; error?: string } {
    const game = this.data.gamesById[gameId];
    const actor = this.data.users[actorUid];
    const target = this.data.users[targetFriendUid];
    if (!game || game.scope !== 'online') {
      return { ok: false, error: 'الطاولة غير متاحة للدعوات الأونلاين.' };
    }
    if (game.status !== 'waiting') {
      return { ok: false, error: 'بدأت المباراة بالفعل.' };
    }
    if (!actor || !target) return { ok: false, error: 'المستخدم غير موجود.' };
    if (!game.players.some((p) => p.uid === actorUid)) {
      return { ok: false, error: 'يجب أن تكون ضمن الطاولة لإرسال دعوة.' };
    }

    const invited = new Set(game.invitedUids ?? []);
    invited.add(targetFriendUid);
    game.invitedUids = Array.from(invited);

    const invite: OnlineGameInvite = {
      id: `ginv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      gameId: game.id,
      gameType: game.gameType,
      fromUid: actor.uid,
      fromName: actor.displayName,
      fromAvatar: actor.avatarUrl,
      toUid: target.uid,
      status: 'pending',
      createdAt: Date.now(),
    };
    this.data.onlineInvites = [invite, ...(this.data.onlineInvites ?? [])].slice(0, 60);
    this.scheduleSave();
    return { ok: true, invite, game };
  }

  updateOnlineGameVisibility(
    gameId: string,
    actorUid: string,
    visibility: 'public' | 'friends'
  ): { ok: boolean; game?: RoomGameState; error?: string } {
    const game = this.data.gamesById[gameId];
    if (!game || game.scope !== 'online') {
      return { ok: false, error: 'طاولة البحث غير موجودة.' };
    }
    if (game.status !== 'waiting') {
      return { ok: false, error: 'بدأت المباراة بالفعل ولا يمكن تغيير نوعها الآن.' };
    }
    if (game.hostUid !== actorUid) {
      return { ok: false, error: 'منشئ الطاولة فقط يمكنه تبديل نوع المباراة.' };
    }
    if (visibility !== 'public' && visibility !== 'friends') {
      return { ok: false, error: 'نوع المباراة غير صالح.' };
    }
    if (game.visibility === visibility) {
      return { ok: true, game };
    }
    const updated: RoomGameState = {
      ...game,
      visibility,
      updatedAt: Date.now(),
    };
    this.data.gamesById[gameId] = updated;
    this.scheduleSave();
    return { ok: true, game: updated };
  }

  getOnlineGamesSnapshot(viewerUid: string): {
    myGames: RoomGameState[];
    openTables: RoomGameState[];
    friendGames: RoomGameState[];
    invites: OnlineGameInvite[];
  } {
    const allOnline = Object.values(this.data.gamesById)
      .filter((g) => g.scope === 'online' && g.status !== 'finished')
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const myGames = allOnline
      .filter(
        (g) =>
          g.players.some((p) => p.uid === viewerUid) &&
          !(g.forfeitedUids ?? []).includes(viewerUid)
      )
      .map((g) => this.decorateGameForViewer(g, viewerUid));

    const openTables = allOnline
      .filter(
        (g) =>
          g.status === 'waiting' &&
          (g.visibility ?? 'public') === 'public' &&
          g.teamMode !== 'teams' &&
          !g.players.some((p) => p.uid === viewerUid) &&
          g.players.length < getEffectiveMaxPlayers(g)
      )
      .map((g) => this.decorateGameForViewer(g, viewerUid));

    const friendUids = new Set(
      this.data.friendships
        .filter((f) => f.status === 'accepted' && f.participants.includes(viewerUid))
        .map((f) => (f.requesterId === viewerUid ? f.recipientId : f.requesterId))
    );
    const unlockedSet = new Set(this.data.unlockedRoomsByUser[viewerUid] ?? []);

    const friendGames = Object.values(this.data.gamesById)
      .filter((g) => {
        if (g.status === 'finished') return false;
        if ((g.visibility ?? 'public') === 'private') return false;
        if (g.players.some((p) => p.uid === viewerUid)) return false;
        // Must have at least one non-blocked friend who allows spectating
        const visibleFriendInGame = g.players.some((p) => {
          if (!friendUids.has(p.uid)) return false;
          if (this.isBlockedEitherWay(viewerUid, p.uid)) return false;
          const u = this.data.users[p.uid];
          return u?.allowFriendGameSpectate !== false;
        });
        if (!visibleFriendInGame) return false;
        // If any real player in the match blocked viewer or turned off spectating, hide it
        const hiddenByPlayer = g.players.some((p) => {
          const u = this.data.users[p.uid];
          if (!u) return false;
          if (this.isBlockedEitherWay(viewerUid, p.uid)) return true;
          return u.allowFriendGameSpectate === false;
        });
        if (hiddenByPlayer) return false;
        if (g.scope === 'room' && g.roomId) {
          const room = this.data.rooms[g.roomId];
          if (!room) return false;
          if (room.privacy === 'private' && room.hostId !== viewerUid && !unlockedSet.has(room.id)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((g) => this.decorateGameForViewer(g, viewerUid));

    const invites = (this.data.onlineInvites ?? []).filter(
      (i) =>
        i.status === 'pending' &&
        (i.toUid === viewerUid || i.fromUid === viewerUid) &&
        Boolean(this.data.gamesById[i.gameId]) &&
        this.data.gamesById[i.gameId].status === 'waiting'
    );

    return { myGames, openTables, friendGames, invites };
  }

  getRawGame(gameId: string): RoomGameState | undefined {
    return this.data.gamesById[gameId];
  }

  joinGame(gameId: string, uid: string): { ok: boolean; game?: RoomGameState; error?: string } {
    const game = this.data.gamesById[gameId];
    const user = this.data.users[uid];
    if (!game || !user) return { ok: false, error: 'اللعبة غير موجودة.' };
    if (game.scope === 'online' && game.teamMode === 'teams') {
      return {
        ok: false,
        error: 'مباريات الفرق (2 ضد 2) تتم بدعوة شريك أولاً ثم مطابقة فريق ضد فريق.',
      };
    }
    if (
      game.scope === 'online' &&
      game.visibility === 'friends' &&
      game.hostUid !== uid &&
      !(game.invitedUids ?? []).includes(uid)
    ) {
      return { ok: false, error: 'هذه الطاولة خاصة بالأصدقاء المدعوين فقط.' };
    }
    const res = joinRoomGame(game, {
      uid: user.uid,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      seat: game.players.length,
    });
    if (!res.ok || !res.game) return { ok: false, error: res.error };
    this.data.gamesById[gameId] = res.game;
    this.recordRecentOpponentsForGame(res.game);
    this.scheduleSave();
    return { ok: true, game: res.game };
  }

  startGame(gameId: string, actorUid: string): { ok: boolean; game?: RoomGameState; error?: string } {
    const game = this.data.gamesById[gameId];
    if (!game) return { ok: false, error: 'اللعبة غير موجودة.' };
    const res = startRoomGame(game, actorUid);
    if (!res.ok || !res.game) return { ok: false, error: res.error };
    this.data.gamesById[gameId] = res.game;
    this.scheduleSave();
    return { ok: true, game: res.game };
  }

  private awardMatchOutcomeRewards(
    game: RoomGameState,
    reasonText?: string
  ): { matchResult: MatchSummaryResult; affectedUids: string[] } {
    const now = Date.now();
    const stakeCurrency: CurrencyType = game.stakeCurrency === 'gems' ? 'gems' : 'coins';
    const baseResult = buildMatchSummaryResult(game, reasonText, now);
    const realPlayers = game.players.filter((p) => !isPracticeBotUid(p.uid));
    const isPractice = realPlayers.length < game.players.length;
    const entryFee = isPractice ? 0 : Math.max(0, Math.floor(Number(game.entryFee) || 0));
    const potPool = entryFee > 0 ? entryFee * realPlayers.length : isPractice ? 0 : baseResult.prizePoolCoins;
    const winners = baseResult.outcomes.filter(
      (o) => !isPracticeBotUid(o.uid) && o.result === 'winner'
    );
    const hasWinner = winners.length > 0;
    // Paid match commission: 10% of total pot (equivalent to 10% of each contestant's stake) goes to primary owner
    const commissionAmount = entryFee > 0 && hasWinner ? Math.floor(potPool * 0.1) : 0;
    const netPrizePool = entryFee > 0 && hasWinner ? Math.max(0, potPool - commissionAmount) : potPool;
    const perWinnerBase =
      entryFee > 0 && hasWinner ? Math.floor(netPrizePool / winners.length) : 0;
    const winnerRemainder =
      entryFee > 0 && hasWinner ? netPrizePool - perWinnerBase * winners.length : 0;

    let winnerAssigned = 0;
    const matchResult: MatchSummaryResult = {
      ...baseResult,
      currency: stakeCurrency,
      prizePoolCoins: potPool,
      commissionAmount,
      netPrizePool,
      winnerCoins:
        entryFee > 0 && hasWinner
          ? perWinnerBase + winnerRemainder
          : isPractice
            ? 0
            : baseResult.winnerCoins,
      outcomes: baseResult.outcomes.map((o) => {
        if (isPractice || isPracticeBotUid(o.uid)) {
          return { ...o, currency: stakeCurrency, coinsDelta: 0 };
        }
        if (entryFee > 0) {
          if (o.result === 'winner') {
            const share = perWinnerBase + (winnerAssigned === 0 ? winnerRemainder : 0);
            winnerAssigned += 1;
            return { ...o, currency: stakeCurrency, coinsDelta: share };
          }
          if (o.result === 'draw') {
            return { ...o, currency: stakeCurrency, coinsDelta: entryFee };
          }
          return { ...o, currency: stakeCurrency, coinsDelta: 0 };
        }
        return {
          ...o,
          currency: stakeCurrency,
          coinsDelta:
            stakeCurrency === 'gems' ? Math.max(0, Math.round(o.coinsDelta / 10)) : o.coinsDelta,
        };
      }),
    };

    const affectedUids: string[] = [];
    const gameLabel = getGameArabicTitle(game.gameType);
    const unitLabel = stakeCurrency === 'gems' ? 'جوهرة' : 'ذهب';

    for (const outcome of matchResult.outcomes) {
      if (isPracticeBotUid(outcome.uid) || outcome.coinsDelta <= 0) continue;
      const u = this.data.users[outcome.uid];
      if (!u) continue;
      const rewardTxId = `wt_game_${game.id}_${outcome.uid}`;
      const prevTx = this.data.walletTransactionsByUser[outcome.uid] ?? [];
      if (prevTx.some((t) => t.id === rewardTxId)) continue;
      if (stakeCurrency === 'gems') {
        u.gems = Math.max(0, Math.floor((Number(u.gems) || 0) + outcome.coinsDelta));
      } else {
        u.coins = Math.max(0, Math.floor(u.coins + outcome.coinsDelta));
      }
      const txTitle =
        outcome.result === 'winner'
          ? commissionAmount > 0
            ? `جائزة الفوز في ${gameLabel} بعد خصم عمولة 10% (${unitLabel})`
            : `جائزة الفوز في ${gameLabel} (${unitLabel})`
          : outcome.result === 'draw'
            ? entryFee > 0
              ? `استرجاع رسوم الدخول للتعادل في ${gameLabel} (${unitLabel})`
              : `مكافأة التعادل في ${gameLabel} (${unitLabel})`
            : `مكافأة المشاركة في ${gameLabel} (${unitLabel})`;
      this.data.walletTransactionsByUser[outcome.uid] = [
        {
          id: rewardTxId,
          uid: outcome.uid,
          currency: stakeCurrency,
          kind: 'game_reward' as const,
          title: txTitle,
          amount: outcome.coinsDelta,
          feeAmount: outcome.result === 'winner' ? commissionAmount : 0,
          balanceAfter: stakeCurrency === 'gems' ? u.gems : u.coins,
          createdAt: now,
        },
        ...prevTx,
      ].slice(0, 400);
      affectedUids.push(outcome.uid);
    }

    // Credit 10% admin commission to the primary owner in the exact same currency
    if (commissionAmount > 0) {
      const ownerUid = this.getPrimaryOwnerUid();
      if (ownerUid) {
        const owner = this.data.users[ownerUid];
        const commTxId = `wt_game_comm_${game.id}`;
        const prevOwnerTx = this.data.walletTransactionsByUser[ownerUid] ?? [];
        if (owner && !prevOwnerTx.some((t) => t.id === commTxId)) {
          if (stakeCurrency === 'gems') {
            owner.gems = Math.max(0, Math.floor((Number(owner.gems) || 0) + commissionAmount));
          } else {
            owner.coins = Math.max(0, Math.floor((Number(owner.coins) || 0) + commissionAmount));
          }
          this.data.walletTransactionsByUser[ownerUid] = [
            {
              id: commTxId,
              uid: ownerUid,
              currency: stakeCurrency,
              kind: 'game_commission' as const,
              title: `رسوم الطاولة 10% من مباراة ${gameLabel} (${unitLabel})`,
              amount: commissionAmount,
              grossAmount: potPool,
              balanceAfter: stakeCurrency === 'gems' ? owner.gems : owner.coins,
              createdAt: now,
            },
            ...prevOwnerTx,
          ].slice(0, 400);
          if (!affectedUids.includes(ownerUid)) affectedUids.push(ownerUid);
        }
      }
    }

    return { matchResult, affectedUids };
  }

  performGameAction(gameId: string, actorUid: string, action: Record<string, unknown>): { ok: boolean; game?: RoomGameState; error?: string } {
    const game = this.data.gamesById[gameId];
    if (!game) return { ok: false, error: 'اللعبة غير موجودة.' };
    const prevStatus = game.status;
    const res = applyGameAction(game, actorUid, action);
    if (!res.ok || !res.game) return { ok: false, error: res.error };

    let finalGame = res.game;
    if (prevStatus !== 'finished' && finalGame.status === 'finished' && !finalGame.matchResult) {
      const { matchResult } = this.awardMatchOutcomeRewards(finalGame, res.eventText);
      finalGame = {
        ...finalGame,
        matchResult,
      };
      this.recordRecentOpponentsForGame(finalGame, matchResult);
      this.recordGameLeagueResult(finalGame, matchResult);
      const gameWinMetric: ProgressMetricKey | null =
        finalGame.gameType === 'domino'
          ? 'domino_won'
          : finalGame.gameType === 'uno'
            ? 'uno_won'
            : finalGame.gameType === 'chess'
              ? 'chess_won'
              : finalGame.gameType === 'snakes_ladders'
                ? 'snakes_won'
                : null;
      for (const outcome of matchResult.outcomes) {
        if (outcome.result === 'winner' && outcome.uid && this.data.users[outcome.uid]) {
          this.recordUserActivity(outcome.uid, 'game_won', 1);
          if (gameWinMetric) {
            this.recordUserActivity(outcome.uid, gameWinMetric, 1);
          }
        }
      }
    }

    this.data.gamesById[gameId] = finalGame;
    if (finalGame.status === 'finished') {
      for (const p of finalGame.players) {
        if (p?.uid && this.data.users[p.uid]) {
          this.recordUserActivity(p.uid, 'game_played', 1);
          this.awardUserXp(p.uid, 25);
        }
      }
    }
    if (res.eventText && finalGame.status === 'finished' && game.scope === 'room' && game.roomId) {
      this.appendRoomMessage(game.roomId, {
        senderId: 'system',
        senderName: 'طاولة الألعاب',
        text: res.eventText,
        type: 'system',
      });
      this.awardRoomXp(game.roomId, 35);
    }
    this.scheduleSave();
    return { ok: true, game: finalGame };
  }

  private tukTukBotNextAtByKey = new Map<string, number>();

  stepActiveTukTukGames(now = Date.now()): { updatedGameIds: string[]; finishedGameIds: string[] } {
    const updatedGameIds: string[] = [];
    const finishedGameIds: string[] = [];

    for (const [gameId, game] of Object.entries(this.data.gamesById)) {
      if (!game || game.gameType !== 'tuk_tuk_shove' || game.status !== 'playing') continue;
      let currentState = game.state as unknown as TukTukShoveState;
      if (!currentState || !currentState.entities) continue;

      let stateMutated = false;

      // Drive real-time practice bots cleanly inside the authoritative loop
      for (const p of game.players) {
        if (!isPracticeBotUid(p.uid)) continue;
        const ent = currentState.entities[p.uid];
        if (!ent || !ent.alive) continue;
        const botKey = `${gameId}:${p.uid}`;
        let nextAt = this.tukTukBotNextAtByKey.get(botKey);
        if (nextAt === undefined) {
          nextAt = now + 900 + randomInt(0, 1200);
          this.tukTukBotNextAtByKey.set(botKey, nextAt);
        }
        if (now >= nextAt) {
          const shot = pickTukTukBotLaunch(currentState, p.uid, now);
          if (shot) {
            const launched = applyTukTukLaunch(currentState, p.uid, shot.dx, shot.dy, shot.power, now);
            if (launched.ok && launched.state) {
              currentState = launched.state;
              stateMutated = true;
            }
          }
          this.tukTukBotNextAtByKey.set(botKey, now + 1100 + randomInt(0, 1300));
        }
      }

      const stepRes = stepTukTukPhysics(currentState, game.players, game.teamMode, now);
      if (!stepRes.changed && !stateMutated && !stepRes.finished) continue;

      let nextGame: RoomGameState = {
        ...game,
        state: stepRes.state as unknown as Record<string, unknown>,
        updatedAt: now,
      };

      if (stepRes.finished) {
        const winnerPlayer = stepRes.winnerUid
          ? game.players.find((p) => p.uid === stepRes.winnerUid)
          : undefined;
        nextGame = {
          ...nextGame,
          status: 'finished',
          winnerUid: stepRes.isDraw ? undefined : stepRes.winnerUid,
          winnerName: stepRes.isDraw ? undefined : winnerPlayer?.displayName,
          currentTurnUid: stepRes.winnerUid ?? game.currentTurnUid,
        };
        const { matchResult } = this.awardMatchOutcomeRewards(nextGame, stepRes.reasonText);
        nextGame = { ...nextGame, matchResult };
        this.recordRecentOpponentsForGame(nextGame, matchResult);
        this.recordGameLeagueResult(nextGame, matchResult);
        for (const outcome of matchResult.outcomes) {
          if (outcome.result === 'winner' && outcome.uid && this.data.users[outcome.uid]) {
            this.recordUserActivity(outcome.uid, 'game_won', 1);
          }
        }
        for (const p of nextGame.players) {
          if (p?.uid && this.data.users[p.uid]) {
            this.recordUserActivity(p.uid, 'game_played', 1);
            this.awardUserXp(p.uid, 25);
          }
          this.tukTukBotNextAtByKey.delete(`${gameId}:${p.uid}`);
        }
        if (nextGame.scope === 'room' && nextGame.roomId && stepRes.reasonText) {
          this.appendRoomMessage(nextGame.roomId, {
            senderId: 'system',
            senderName: 'طاولة الألعاب',
            text: stepRes.reasonText,
            type: 'system',
          });
          this.awardRoomXp(nextGame.roomId, 35);
        }
        this.scheduleSave();
        finishedGameIds.push(gameId);
      }

      this.data.gamesById[gameId] = nextGame;
      updatedGameIds.push(gameId);
    }

    return { updatedGameIds, finishedGameIds };
  }

  closeGame(
    gameId: string,
    actorUid: string
  ): {
    ok: boolean;
    scope?: 'room' | 'online';
    roomId?: string;
    participantUids?: string[];
    closedTable?: boolean;
    error?: string;
  } {
    const game = this.data.gamesById[gameId];
    if (!game) return { ok: false, error: 'اللعبة غير موجودة.' };

    const forfeitedSet = new Set(game.forfeitedUids ?? []);
    const activeRemaining = game.players.filter((p) => !forfeitedSet.has(p.uid));
    const activeHumans = activeRemaining.filter((p) => !isPracticeBotUid(p.uid));

    // If a player already forfeited in an ongoing 3-4 player match, closing their result screen
    // must NOT terminate the match for the remaining active players.
    if (
      game.status === 'playing' &&
      forfeitedSet.has(actorUid) &&
      activeRemaining.length >= 2 &&
      activeHumans.length >= 1
    ) {
      return {
        ok: true,
        scope: game.scope,
        roomId: game.roomId,
        closedTable: false,
      };
    }

    if (game.scope === 'online') {
      const isParticipant = game.players.some((p) => p.uid === actorUid);
      if (!isParticipant && !this.isAppAdmin(actorUid)) {
        return { ok: false, error: 'يمكن للاعبين المشاركين فقط إغلاق أو مغادرة الطاولة.' };
      }
      const participantUids = game.players.map((p) => p.uid);
      if (game.status === 'waiting' && (game.entryFee ?? 0) > 0) {
        const fee = Math.max(0, Math.floor(Number(game.entryFee) || 0));
        const curr: CurrencyType = game.stakeCurrency === 'gems' ? 'gems' : 'coins';
        const nowTs = Date.now();
        for (const p of game.players) {
          if (isPracticeBotUid(p.uid) || this.isPrimaryAdmin(p.uid)) continue;
          const pu = this.data.users[p.uid];
          if (!pu || fee <= 0) continue;
          const refundTxId = `wt_game_refund_${game.id}_${p.uid}`;
          const prevTx = this.data.walletTransactionsByUser[p.uid] ?? [];
          if (prevTx.some((t) => t.id === refundTxId)) continue;
          if (curr === 'gems') {
            pu.gems = Math.max(0, Math.floor((Number(pu.gems) || 0) + fee));
          } else {
            pu.coins = Math.max(0, Math.floor((Number(pu.coins) || 0) + fee));
          }
          this.data.walletTransactionsByUser[p.uid] = [
            {
              id: refundTxId,
              uid: p.uid,
              currency: curr,
              kind: 'game_reward' as const,
              title: `استرجاع رسوم طاولة ملغاة - ${getGameArabicTitle(game.gameType)} (${curr === 'gems' ? 'جواهر' : 'ذهب'})`,
              amount: fee,
              balanceAfter: curr === 'gems' ? pu.gems : pu.coins,
              createdAt: nowTs,
            },
            ...prevTx,
          ].slice(0, 400);
        }
      }
      game.status = 'finished';
      game.updatedAt = Date.now();
      for (const inv of this.data.onlineInvites ?? []) {
        if (inv.gameId === gameId && inv.status === 'pending') inv.status = 'expired';
      }
      this.scheduleSave();
      return { ok: true, scope: 'online', participantUids, closedTable: true };
    }

    const room = game.roomId ? this.data.rooms[game.roomId] : undefined;
    const isHostOrAdmin =
      game.hostUid === actorUid || room?.hostId === actorUid || this.isAppAdmin(actorUid);
    if (!isHostOrAdmin) {
      // Allow non-host participants to dismiss a finished/forfeited room game without closing it for others
      if (game.status === 'finished' || forfeitedSet.has(actorUid)) {
        return { ok: true, scope: 'room', roomId: game.roomId, closedTable: false };
      }
      return { ok: false, error: 'صلاحية إغلاق الطاولة لمضيف اللعبة أو الغرفة فقط.' };
    }
    if (game.roomId) {
      delete this.data.activeGameIdByRoom[game.roomId];
    }
    game.status = 'finished';
    this.scheduleSave();
    return { ok: true, scope: 'room', roomId: game.roomId, closedTable: true };
  }

  getGameForViewer(gameId: string, viewerUid: string): RoomGameState | undefined {
    const g = this.data.gamesById[gameId];
    return g ? this.decorateGameForViewer(g, viewerUid) : undefined;
  }

  getGameChat(gameId: string): GameChatMessage[] {
    return this.data.gameChatByGameId?.[gameId] ?? [];
  }

  getGameView(
    gameId: string,
    viewerUid: string
  ): { ok: boolean; game?: RoomGameState; chatMessages?: GameChatMessage[]; error?: string } {
    const g = this.data.gamesById[gameId];
    if (!g) {
      return { ok: false, error: 'المباراة غير موجودة أو انتهت.' };
    }
    const isPlayer = g.players.some((p) => p.uid === viewerUid);
    if ((g.visibility ?? 'public') === 'private' && !isPlayer && !this.isAppAdmin(viewerUid)) {
      return { ok: false, error: 'هذه المباراة خاصة.' };
    }
    if (g.scope === 'room' && g.roomId) {
      const room = this.data.rooms[g.roomId];
      const unlockedSet = new Set(this.data.unlockedRoomsByUser[viewerUid] ?? []);
      if (
        room &&
        room.privacy === 'private' &&
        room.hostId !== viewerUid &&
        !isPlayer &&
        !unlockedSet.has(room.id) &&
        !this.isAppAdmin(viewerUid)
      ) {
        return { ok: false, error: 'هذه الغرفة خاصة.' };
      }
    }
    if (!isPlayer && !this.isAppAdmin(viewerUid)) {
      const blockedByAny = g.players.some(
        (p) => Boolean(this.data.users[p.uid]) && this.isBlockedEitherWay(viewerUid, p.uid)
      );
      if (blockedByAny) {
        return { ok: false, error: 'لا يمكنك مشاهدة هذه المباراة.' };
      }
      const spectateDisabled = g.players.some((p) => {
        const u = this.data.users[p.uid];
        if (!u) return false;
        return u.allowFriendGameSpectate === false;
      });
      if (spectateDisabled) {
        return { ok: false, error: 'تم إيقاف مشاهدة هذه المباراة من قبل اللاعب.' };
      }
    }
    return {
      ok: true,
      game: this.decorateGameForViewer(g, viewerUid),
      chatMessages: this.getGameChat(gameId),
    };
  }

  addGameChatMessage(
    gameId: string,
    senderUid: string,
    rawText: string,
    rawStickerUrl?: string
  ): { ok: boolean; message?: GameChatMessage; error?: string } {
    const g = this.data.gamesById[gameId];
    const user = this.data.users[senderUid];
    if (!g || !user) {
      return { ok: false, error: 'المباراة أو الحساب غير موجود.' };
    }
    if (user.isBanned) {
      return { ok: false, error: 'غير مصرح لك بإرسال رسائل حالياً.' };
    }
    const safeStickerUrl = isValidStickerAssetUrl(rawStickerUrl) ? rawStickerUrl!.trim() : undefined;
    const text = String(rawText || '').trim().slice(0, 300);
    if (!text && !safeStickerUrl) {
      return { ok: false, error: 'اكتب رسالة أو اختر ملصقاً أولاً.' };
    }
    const msg: GameChatMessage = {
      id: `gchat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      gameId,
      senderUid: user.uid,
      senderName: user.displayName,
      senderAvatar: user.avatarUrl,
      text: text || 'ملصق',
      stickerUrl: safeStickerUrl,
      type: 'chat',
      createdAt: Date.now(),
    };
    if (!this.data.gameChatByGameId) this.data.gameChatByGameId = {};
    const list = this.data.gameChatByGameId[gameId] ?? [];
    this.data.gameChatByGameId[gameId] = [...list, msg].slice(-80);
    this.scheduleSave();
    return { ok: true, message: msg };
  }

  getActiveGameForRoomViewer(roomId: string, viewerUid: string): RoomGameState | undefined {
    const gid = this.data.activeGameIdByRoom[roomId];
    if (!gid) return undefined;
    return this.getGameForViewer(gid, viewerUid);
  }

  /* ==================== ADMIN DASHBOARD ==================== */

  getAdminDashboard(actorUid: string) {
    if (!this.isAppAdmin(actorUid)) return null;
    const rawUsers = Object.values(this.data.users).map((u) => this.decorateUser(u));
    const users = rawUsers.map((u) => ({
      ...u,
      email: this.data.userEmails[u.uid],
      isPrimaryOwner: this.isPrimaryAdmin(u.uid),
    }));
    const rooms = Object.values(this.data.rooms).map((r) => this.decorateRoom(r));
    const games = Object.values(this.data.gamesById);
    const totalCoinsInCirculation = rawUsers.reduce((sum, u) => sum + u.coins, 0);
    const totalGiftsCoins = this.data.giftEvents.reduce((sum, g) => sum + g.totalCoins, 0);
    const totalAdminRevenue = this.data.giftEvents.reduce(
      (sum, g) => sum + Math.floor((g.totalCoins * 33) / 100),
      0
    );

    return {
      primaryOwnerEmail: this.getPrimaryOwnerEmail(),
      primaryOwnerUid: this.resolveAppAdminUid(),
      isActorPrimaryOwner: this.isPrimaryAdmin(actorUid),
      stats: {
        totalUsers: rawUsers.length,
        bannedUsers: rawUsers.filter((u) => u.isBanned).length,
        liveRooms: rooms.filter((r) => r.status === 'live').length,
        totalRooms: rooms.length,
        totalGiftsSent: this.data.giftEvents.length,
        totalGiftsCoins,
        totalAdminRevenue,
        totalCoinsInCirculation,
        openReports: this.data.reports.filter((r) => r.status === 'open').length,
        activeGames: games.filter((g) => g.status === 'playing' || g.status === 'waiting').length,
        disabledGifts: this.data.giftCatalog.filter((g) => g.enabled === false).length,
      },
      users,
      rooms,
      categories: this.data.categories,
      giftCatalog: this.data.giftCatalog,
      storeCosmetics: this.getStoreCosmeticsCatalog(true),
      storeThemes: this.getStoreThemesCatalog(true),
      storeVipPackages: this.getStoreVipPackagesCatalog(),
      roomLeague: this.getRoomLeagueSnapshot(),
      reports: this.data.reports,
      games,
      auditLogs: this.data.auditLogs,
      activityLogs: (this.data.activityLogs ?? []).slice(0, 300),
    };
  }

  upsertStoreCosmetic(
    actorUid: string,
    payload: {
      id?: string;
      category: CosmeticCategory;
      name: string;
      description?: string;
      price: number;
      currency?: CurrencyType;
      accentHex?: string;
      ringCss?: string;
      glowCss?: string;
      frameImageUrl?: string;
      frameVideoUrl?: string;
      frameFit?: 'contain' | 'screen_ring';
      frameAnimation?: 'spin' | 'flame' | 'aurora' | 'prism' | 'wings' | 'celestial' | 'imperial' | 'dragon';
      isAnimated?: boolean;
      badgeColor?: string;
      badgeBg?: string;
      badgeImageUrl?: string;
      badgeKind?: 'check' | 'crown' | 'diamond' | 'shield' | 'flame' | 'star';
      badgeAnimation?: 'pulse_ring' | 'shimmer' | 'rainbow' | 'sparkle';
      bubbleBg?: string;
      bubbleBorder?: string;
      bubbleShadow?: string;
      wallpaperCss?: string;
      imageUrl?: string;
      stickers?: string[];
      enabled?: boolean;
    }
  ): { ok: boolean; item?: CosmeticItem; cosmetics?: CosmeticItem[]; error?: string } {
    if (!this.isAppAdmin(actorUid)) return { ok: false, error: 'صلاحية المدير مطلوبة.' };
    const validCategories = new Set<CosmeticCategory>([
      'avatar_frame',
      'verify_badge',
      'chat_frame',
      'chat_wallpaper',
      'entry_banner',
      'sticker_pack',
      'domino_board',
      'domino_back',
      'uno_board',
    ]);
    if (!validCategories.has(payload.category)) {
      return { ok: false, error: 'فئة المنتج غير صالحة.' };
    }
    const name = String(payload.name || '').trim().slice(0, 60);
    if (!name) return { ok: false, error: 'اسم المنتج مطلوب.' };
    const price = Math.floor(Number(payload.price));
    if (!Number.isSafeInteger(price) || price < 0 || price > 10_000_000) {
      return { ok: false, error: 'السعر غير صالح.' };
    }
    const safeImg = validateMediaUrlInput(payload.imageUrl);
    if (!safeImg.valid) return { ok: false, error: 'رابط الصورة غير صالح.' };
    const safeFrameImg = validateMediaUrlInput(payload.frameImageUrl);
    if (!safeFrameImg.valid) return { ok: false, error: 'رابط صورة الإطار غير صالح.' };
    const safeFrameVideo = validateMediaUrlInput(payload.frameVideoUrl);
    if (!safeFrameVideo.valid) return { ok: false, error: 'رابط فيديو الإطار غير صالح.' };
    const validFrameAnims = new Set(['spin', 'flame', 'aurora', 'prism', 'wings', 'celestial', 'imperial', 'dragon']);
    const frameAnimation =
      payload.frameAnimation && validFrameAnims.has(payload.frameAnimation)
        ? payload.frameAnimation
        : undefined;
    const frameFit: 'contain' | 'screen_ring' | undefined =
      payload.frameFit === 'contain' || payload.frameFit === 'screen_ring'
        ? payload.frameFit
        : undefined;
    const safeBadgeImg = validateMediaUrlInput(payload.badgeImageUrl);
    if (!safeBadgeImg.valid) return { ok: false, error: 'رابط صورة الشارة غير صالح.' };

    const safeStickers = Array.isArray(payload.stickers)
      ? payload.stickers
          .map((u) => validateMediaUrlInput(u))
          .filter((r) => r.valid && r.value)
          .map((r) => r.value!)
          .slice(0, 24)
      : undefined;

    const list = [...(this.data.storeCosmetics ?? ALL_COSMETICS_CATALOG)];
    const cleanId =
      String(payload.id || '')
        .trim()
        .replace(/[^a-zA-Z0-9_\-]/g, '')
        .slice(0, 60) || `custom_${payload.category}_${Date.now()}_${randomBytes(2).toString('hex')}`;

    const accentHex =
      typeof payload.accentHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(payload.accentHex.trim())
        ? payload.accentHex.trim()
        : '#F5C451';

    const existingIdx = list.findIndex((c) => c.id === cleanId);
    const existing = existingIdx >= 0 ? list[existingIdx] : undefined;

    const item: CosmeticItem = {
      ...(existing ?? {}),
      id: cleanId,
      category: payload.category,
      name,
      description: String(payload.description ?? existing?.description ?? '').trim().slice(0, 180),
      price,
      currency:
        payload.currency === 'gems' || payload.currency === 'coins'
          ? payload.currency
          : existing?.currency ?? 'coins',
      accentHex,
      ringCss:
        payload.ringCss !== undefined
          ? String(payload.ringCss).trim().slice(0, 400) || undefined
          : existing?.ringCss ??
            (payload.category === 'avatar_frame'
              ? `linear-gradient(135deg, #fff3b0 0%, ${accentHex} 50%, #4c1d95 100%)`
              : undefined),
      glowCss:
        payload.glowCss !== undefined
          ? String(payload.glowCss).trim().slice(0, 200) || undefined
          : existing?.glowCss ??
            (payload.category === 'avatar_frame' ? `0 0 14px ${accentHex}99` : undefined),
      frameImageUrl:
        payload.frameImageUrl !== undefined ? safeFrameImg.value || undefined : existing?.frameImageUrl,
      frameVideoUrl:
        payload.frameVideoUrl !== undefined ? safeFrameVideo.value || undefined : existing?.frameVideoUrl,
      frameFit:
        payload.frameFit !== undefined ? frameFit : existing?.frameFit,
      frameAnimation:
        payload.frameAnimation !== undefined ? frameAnimation : existing?.frameAnimation,
      isAnimated:
        payload.isAnimated !== undefined
          ? Boolean(payload.isAnimated)
          : Boolean(
              (payload.frameVideoUrl !== undefined ? safeFrameVideo.value : existing?.frameVideoUrl) ||
                (payload.frameAnimation !== undefined ? frameAnimation : existing?.frameAnimation) ||
                existing?.isAnimated
            ) || undefined,
      badgeColor:
        payload.badgeColor !== undefined
          ? String(payload.badgeColor).trim().slice(0, 40) || undefined
          : existing?.badgeColor ?? '#ffffff',
      badgeBg:
        payload.badgeBg !== undefined
          ? String(payload.badgeBg).trim().slice(0, 300) || undefined
          : existing?.badgeBg ??
            (payload.category === 'verify_badge'
              ? `linear-gradient(135deg, ${accentHex} 0%, #3b0764 100%)`
              : undefined),
      badgeImageUrl:
        payload.badgeImageUrl !== undefined ? safeBadgeImg.value || undefined : existing?.badgeImageUrl,
      badgeKind: payload.badgeKind ?? existing?.badgeKind ?? 'check',
      badgeAnimation:
        payload.badgeAnimation !== undefined ? payload.badgeAnimation : existing?.badgeAnimation,
      bubbleBg:
        payload.bubbleBg !== undefined
          ? String(payload.bubbleBg).trim().slice(0, 400) || undefined
          : existing?.bubbleBg ??
            (payload.category === 'chat_frame'
              ? `linear-gradient(135deg, rgba(44,24,72,0.92) 0%, rgba(28,14,48,0.95) 100%)`
              : undefined),
      bubbleBorder:
        payload.bubbleBorder !== undefined
          ? String(payload.bubbleBorder).trim().slice(0, 200) || undefined
          : existing?.bubbleBorder ??
            (payload.category === 'chat_frame' ? `1.5px solid ${accentHex}` : undefined),
      bubbleShadow:
        payload.bubbleShadow !== undefined
          ? String(payload.bubbleShadow).trim().slice(0, 300) || undefined
          : existing?.bubbleShadow ??
            (payload.category === 'chat_frame' ? `0 0 14px ${accentHex}44` : undefined),
      wallpaperCss:
        payload.wallpaperCss !== undefined
          ? String(payload.wallpaperCss).trim().slice(0, 600) || undefined
          : existing?.wallpaperCss,
      imageUrl: payload.imageUrl !== undefined ? safeImg.value || undefined : existing?.imageUrl,
      stickers:
        safeStickers !== undefined
          ? safeStickers.length > 0
            ? safeStickers
            : safeImg.value
              ? [safeImg.value]
              : existing?.stickers
          : existing?.stickers ??
            (payload.category === 'sticker_pack' && safeImg.value ? [safeImg.value] : undefined),
      enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : existing?.enabled !== false,
      isCustom: existing ? existing.isCustom : true,
    };

    if (existingIdx >= 0) list[existingIdx] = item;
    else list.unshift(item);

    this.data.storeCosmetics = list;
    this.data.deletedCosmeticIds = (this.data.deletedCosmeticIds ?? []).filter((id) => id !== cleanId);
    this.persistNow();
    return { ok: true, item, cosmetics: list };
  }

  deleteStoreCosmetic(
    actorUid: string,
    itemId: string
  ): { ok: boolean; cosmetics?: CosmeticItem[]; error?: string } {
    if (!this.isAppAdmin(actorUid)) return { ok: false, error: 'صلاحية المدير مطلوبة.' };
    const cleanId = String(itemId || '').trim();
    if (!cleanId) return { ok: false, error: 'معرّف المنتج غير صالح.' };
    const list = (this.data.storeCosmetics ?? ALL_COSMETICS_CATALOG).filter((c) => c.id !== cleanId);
    this.data.storeCosmetics = list;
    const deleted = new Set(this.data.deletedCosmeticIds ?? []);
    deleted.add(cleanId);
    this.data.deletedCosmeticIds = Array.from(deleted);
    this.persistNow();
    return { ok: true, cosmetics: list };
  }

  upsertStoreTheme(
    actorUid: string,
    payload: {
      id?: string;
      name: string;
      category?: 'gallery' | 'premium' | 'customize';
      price: number;
      currency?: CurrencyType;
      gradientCss?: string;
      imageUrl?: string;
      accentHex?: string;
      enabled?: boolean;
    }
  ): { ok: boolean; item?: RoomThemeItem; themes?: RoomThemeItem[]; error?: string } {
    if (!this.isAppAdmin(actorUid)) return { ok: false, error: 'صلاحية المدير مطلوبة.' };
    const name = String(payload.name || '').trim().slice(0, 60);
    if (!name) return { ok: false, error: 'اسم الخلفية مطلوب.' };
    const price = Math.floor(Number(payload.price));
    if (!Number.isSafeInteger(price) || price < 0 || price > 10_000_000) {
      return { ok: false, error: 'السعر غير صالح.' };
    }
    const safeImg = validateMediaUrlInput(payload.imageUrl);
    if (!safeImg.valid) return { ok: false, error: 'رابط صورة الخلفية غير صالح.' };

    const list = [...(this.data.storeThemes ?? ROOM_THEMES_CATALOG)];
    const cleanId =
      String(payload.id || '')
        .trim()
        .replace(/[^a-zA-Z0-9_\-]/g, '')
        .slice(0, 60) || `theme_custom_${Date.now()}_${randomBytes(2).toString('hex')}`;
    const existingIdx = list.findIndex((t) => t.id === cleanId);
    const existing = existingIdx >= 0 ? list[existingIdx] : undefined;
    const accentHex =
      typeof payload.accentHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(payload.accentHex.trim())
        ? payload.accentHex.trim()
        : existing?.accentHex ?? '#F5C451';

    const item: RoomThemeItem = {
      ...(existing ?? {}),
      id: cleanId,
      name,
      category: payload.category ?? existing?.category ?? 'premium',
      price,
      currency:
        payload.currency === 'gems' || payload.currency === 'coins'
          ? payload.currency
          : existing?.currency ?? 'coins',
      gradientCss:
        payload.gradientCss?.trim() ||
        existing?.gradientCss ||
        `radial-gradient(ellipse 85% 55% at 50% 0%, ${accentHex}44, rgba(88,28,135,0.28) 50%, #070512 95%)`,
      imageUrl: payload.imageUrl !== undefined ? safeImg.value || undefined : existing?.imageUrl,
      accentHex,
      enabled: payload.enabled !== undefined ? Boolean(payload.enabled) : existing?.enabled !== false,
      isCustom: existing ? existing.isCustom : true,
    };

    if (existingIdx >= 0) list[existingIdx] = item;
    else list.unshift(item);

    this.data.storeThemes = list;
    this.data.deletedThemeIds = (this.data.deletedThemeIds ?? []).filter((id) => id !== cleanId);
    this.persistNow();
    return { ok: true, item, themes: list };
  }

  deleteStoreTheme(
    actorUid: string,
    themeId: string
  ): { ok: boolean; themes?: RoomThemeItem[]; error?: string } {
    if (!this.isAppAdmin(actorUid)) return { ok: false, error: 'صلاحية المدير مطلوبة.' };
    const cleanId = String(themeId || '').trim();
    if (!cleanId) return { ok: false, error: 'معرّف الخلفية غير صالح.' };
    const list = (this.data.storeThemes ?? ROOM_THEMES_CATALOG).filter((t) => t.id !== cleanId);
    this.data.storeThemes = list;
    const deleted = new Set(this.data.deletedThemeIds ?? []);
    deleted.add(cleanId);
    this.data.deletedThemeIds = Array.from(deleted);
    this.persistNow();
    return { ok: true, themes: list };
  }

  executeAdminAction(
    actorUid: string,
    payload: {
      action:
        | 'ban_user'
        | 'unban_user'
        | 'adjust_coins'
        | 'adjust_gems'
        | 'set_vip'
        | 'set_admin'
        | 'transfer_primary_owner'
        | 'transfer_room_owner'
        | 'kick_from_room'
        | 'feature_room'
        | 'close_room'
        | 'open_room'
        | 'set_room_level'
        | 'delete_room'
        | 'toggle_gift'
        | 'update_gift'
        | 'add_gift'
        | 'delete_gift'
        | 'add_category'
        | 'resolve_report'
        | 'dismiss_report'
        | 'reset_game';
      targetId?: string;
      newOwnerUid?: string;
      amount?: number;
      vipTier?: UserProfile['vipTier'];
      isAdmin?: boolean;
      roomLevel?: number;
      reason?: string;
      banType?: 'temporary' | 'permanent';
      banDurationHours?: number;
      enforceAction?: 'none' | 'ban_user' | 'close_room' | 'delete_content';
      gift?: Partial<GiftItem>;
      categoryName?: string;
    }
  ): {
    ok: boolean;
    error?: string;
    updatedUser?: UserProfile;
    kickedUser?: { uid: string; roomId: string; reason: string };
    updatedRoom?: VoiceRoom;
    catalogUpdated?: boolean;
  } {
    if (!this.isAppAdmin(actorUid)) {
      return { ok: false, error: 'صلاحيات المشرف العام مطلوبة.' };
    }

    const actorUser = this.data.users[actorUid];
    const cleanReason = (payload.reason || '').trim().slice(0, 200);
    let updatedUser: UserProfile | undefined;
    let kickedUser: { uid: string; roomId: string; reason: string } | undefined;
    let updatedRoom: VoiceRoom | undefined;
    let catalogUpdated = false;

    const applyBan = (u: UserProfile, banReasonText: string) => {
      const banType = payload.banType === 'temporary' ? 'temporary' : 'permanent';
      const hours = Number(payload.banDurationHours) || 0;
      u.isBanned = true;
      u.banReason = banReasonText || 'مخالفة شروط الاستخدام وسياسات المنصة';
      u.bannedAt = Date.now();
      u.bannedByName = actorUser?.displayName || 'الإدارة العامة';
      u.banExpiresAt =
        banType === 'temporary' && hours > 0
          ? Date.now() + Math.min(hours, 24 * 365) * 3600_000
          : null;
      return banType;
    };

    switch (payload.action) {
      case 'ban_user': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        if (u.uid === actorUid) {
          return { ok: false, error: 'لا يمكن حظر حسابك الإداري الحالي.' };
        }
        if (this.isPrimaryAdmin(u.uid)) {
          return { ok: false, error: 'لا يمكن حظر الحساب الرئيسي لمالك المنصة.' };
        }
        const appliedType = applyBan(u, cleanReason);
        const prevRoomId = u.currentRoomId;
        if (prevRoomId) {
          this.leaveRoomMember(prevRoomId, u.uid);
          kickedUser = {
            uid: u.uid,
            roomId: prevRoomId,
            reason: u.banReason || 'تم حظر الحساب من قِبل الإدارة العامة.',
          };
        }
        updatedUser = u;
        this.pushAudit(
          actorUid,
          appliedType === 'temporary' ? 'حظر حساب مؤقت' : 'حظر حساب نهائي',
          `${u.displayName}${u.banReason ? ` (${u.banReason})` : ''}`
        );
        break;
      }
      case 'unban_user': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        u.isBanned = false;
        u.banReason = undefined;
        u.banExpiresAt = null;
        u.bannedAt = undefined;
        u.bannedByName = undefined;
        updatedUser = u;
        this.pushAudit(actorUid, 'فك حظر حساب', u.displayName);
        break;
      }
      case 'kick_from_room': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        if (!u.currentRoomId) {
          return { ok: false, error: 'المستخدم غير متواجد داخل أي غرفة حالياً.' };
        }
        const prevRoomId = u.currentRoomId;
        const leaveRes = this.leaveRoomMember(prevRoomId, u.uid);
        updatedRoom = leaveRes.room;
        updatedUser = u;
        kickedUser = {
          uid: u.uid,
          roomId: prevRoomId,
          reason: cleanReason || 'تم إخراجك من الغرفة بقرار إداري.',
        };
        this.pushAudit(actorUid, 'إخراج مستخدم من الغرفة', `${u.displayName} (${prevRoomId})`);
        break;
      }
      case 'adjust_coins': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        const rawDelta = Number(payload.amount ?? 0);
        if (!Number.isInteger(rawDelta) || rawDelta === 0 || Math.abs(rawDelta) > 1_000_000) {
          return {
            ok: false,
            error: 'قيمة التعديل يجب أن تكون عدداً صحيحاً بين -1,000,000 و +1,000,000.',
          };
        }
        if (u.coins + rawDelta < 0) {
          return { ok: false, error: 'لا يمكن خصم مبلغ يتجاوز الرصيد المتاح للحساب.' };
        }
        u.coins += rawDelta;
        updatedUser = u;
        this.appendWalletTx(u.uid, {
          currency: 'coins',
          kind: 'admin_adjust',
          title: cleanReason ? `تعديل إداري للذهب: ${cleanReason}` : 'تعديل إداري للذهب',
          amount: rawDelta,
          balanceAfter: u.coins,
          note: cleanReason || undefined,
          counterpartyUid: actorUid,
          counterpartyName: this.data.users[actorUid]?.displayName || 'مدير النظام',
        });
        this.pushAudit(
          actorUid,
          `تعديل رصيد ذهب (${rawDelta > 0 ? `+${rawDelta}` : rawDelta})`,
          `${u.displayName}${cleanReason ? ` · ${cleanReason}` : ''}`
        );
        break;
      }
      case 'adjust_gems': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        const rawDelta = Number(payload.amount ?? 0);
        if (!Number.isInteger(rawDelta) || rawDelta === 0 || Math.abs(rawDelta) > 10_000_000) {
          return {
            ok: false,
            error: 'قيمة تعديل الجواهر يجب أن تكون عدداً صحيحاً غير صفري.',
          };
        }
        const currGems = Math.max(0, Math.floor(Number(u.gems) || 0));
        if (currGems + rawDelta < 0) {
          return { ok: false, error: 'لا يمكن خصم مبلغ يتجاوز رصيد الجواهر المتاح.' };
        }
        u.gems = currGems + rawDelta;
        updatedUser = u;
        this.appendWalletTx(u.uid, {
          currency: 'gems',
          kind: 'admin_adjust',
          title: cleanReason ? `تعديل إداري للجواهر: ${cleanReason}` : 'تعديل إداري للجواهر',
          amount: rawDelta,
          balanceAfter: u.gems,
          note: cleanReason || undefined,
          counterpartyUid: actorUid,
          counterpartyName: this.data.users[actorUid]?.displayName || 'مدير النظام',
        });
        this.pushAudit(
          actorUid,
          `تعديل جواهر (${rawDelta > 0 ? `+${rawDelta}` : rawDelta})`,
          `${u.displayName}${cleanReason ? ` · ${cleanReason}` : ''}`
        );
        break;
      }
      case 'set_vip': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        const allowedTiers = new Set<UserProfile['vipTier']>(['none', 'silver', 'gold', 'royal']);
        const nextTier = payload.vipTier ?? 'gold';
        if (!allowedTiers.has(nextTier)) {
          return { ok: false, error: 'فئة VIP غير صالحة.' };
        }
        u.vipTier = nextTier;
        updatedUser = u;
        this.pushAudit(actorUid, `تعيين باقة VIP (${nextTier})`, u.displayName);
        break;
      }
      case 'set_admin': {
        const u = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!u) return { ok: false, error: 'المستخدم غير موجود.' };
        if (this.isPrimaryAdmin(u.uid) && payload.isAdmin === false) {
          return { ok: false, error: 'لا يمكن سحب صلاحيات المالك الرئيسي.' };
        }
        if (u.uid === actorUid && payload.isAdmin === false) {
          return { ok: false, error: 'لا يمكنك سحب صلاحيتك بنفسك.' };
        }
        u.isAdmin = Boolean(payload.isAdmin);
        updatedUser = u;
        this.pushAudit(
          actorUid,
          u.isAdmin ? 'منح صلاحية مشرف نظام' : 'سحب صلاحية مشرف نظام',
          u.displayName
        );
        break;
      }
      case 'transfer_primary_owner': {
        if (!this.isPrimaryAdmin(actorUid)) {
          return { ok: false, error: 'نقل الملكية الرئيسية مسموح للمالك الرئيسي الحالي فقط.' };
        }
        const target = payload.targetId ? this.data.users[payload.targetId] : undefined;
        if (!target) return { ok: false, error: 'الحساب المستهدف غير موجود.' };
        const nextEmail = (this.data.userEmails[target.uid] || '').trim().toLowerCase();
        if (!nextEmail || !nextEmail.includes('@')) {
          return { ok: false, error: 'يجب أن يكون الحساب المستهدف مرتبطاً ببريد إلكتروني موثق.' };
        }
        this.data.primaryOwnerEmail = nextEmail;
        ADMIN_EMAILS.clear();
        ADMIN_EMAILS.add(nextEmail);
        target.isAdmin = true;
        target.vipTier = 'royal';
        target.isBanned = false;
        updatedUser = target;
        this.pushAudit(actorUid, 'نقل الملكية الرئيسية للمنصة', `${target.displayName} (${nextEmail})`);
        break;
      }
      case 'transfer_room_owner': {
        const r = payload.targetId ? this.data.rooms[payload.targetId] : undefined;
        if (!r) return { ok: false, error: 'الغرفة غير موجودة.' };
        const newOwner = payload.newOwnerUid ? this.data.users[payload.newOwnerUid] : undefined;
        if (!newOwner) return { ok: false, error: 'المالك الجديد غير موجود.' };
        const prevHostId = r.hostId;
        r.hostId = newOwner.uid;
        r.hostName = newOwner.displayName;
        r.hostAvatar = newOwner.avatarUrl;
        r.members = (r.members ?? []).map((m) => {
          if (m.uid === prevHostId && m.uid !== newOwner.uid) {
            return { ...m, role: 'moderator' as const };
          }
          if (m.uid === newOwner.uid) {
            return {
              ...m,
              role: 'owner' as const,
              permissions: [
                'mute_speakers',
                'kick_users',
                'ban_users',
                'lock_seats',
                'manage_mic_requests',
                'manage_messages',
                'edit_room',
              ],
            };
          }
          return m;
        });
        r.seats = r.seats.map((s) => ({
          ...s,
          isHost: s.occupiedByUid === newOwner.uid,
        }));
        updatedRoom = r;
        this.pushAudit(actorUid, 'نقل ملكية غرفة', `${r.title} -> ${newOwner.displayName}`);
        break;
      }
      case 'feature_room': {
        const r = payload.targetId ? this.data.rooms[payload.targetId] : undefined;
        if (!r) return { ok: false, error: 'الغرفة غير موجودة.' };
        r.isFeatured = !r.isFeatured;
        updatedRoom = r;
        this.pushAudit(actorUid, r.isFeatured ? 'تمييز غرفة' : 'إلغاء تمييز غرفة', r.title);
        break;
      }
      case 'close_room': {
        const r = payload.targetId ? this.data.rooms[payload.targetId] : undefined;
        if (!r) return { ok: false, error: 'الغرفة غير موجودة.' };
        r.status = 'ended';
        updatedRoom = r;
        this.pushAudit(actorUid, 'إغلاق غرفة', r.title);
        break;
      }
      case 'open_room': {
        const r = payload.targetId ? this.data.rooms[payload.targetId] : undefined;
        if (!r) return { ok: false, error: 'الغرفة غير موجودة.' };
        r.status = 'live';
        updatedRoom = r;
        this.pushAudit(actorUid, 'إعادة فتح غرفة', r.title);
        break;
      }
      case 'set_room_level': {
        const r = payload.targetId ? this.data.rooms[payload.targetId] : undefined;
        if (!r) return { ok: false, error: 'الغرفة غير موجودة.' };
        const lvl = Math.max(1, Math.min(30, Math.floor(Number(payload.roomLevel ?? 1))));
        const def = getRoomLevelDef(lvl);
        r.roomLevel = def.level;
        r.roomXp = def.minXp;
        r.maxListeners = Math.max(def.maxListenersAllowed, r.listenerCount ?? 0);
        updatedRoom = r;
        this.pushAudit(actorUid, `ضبط مستوى الغرفة إلى Lv.${lvl}`, r.title);
        break;
      }
      case 'delete_room': {
        if (!payload.targetId) return { ok: false, error: 'الغرفة غير موجودة.' };
        return this.deleteRoom(payload.targetId, actorUid);
      }
      case 'toggle_gift': {
        const g = this.data.giftCatalog.find((item) => item.id === payload.targetId);
        if (!g) return { ok: false, error: 'الهدية غير موجودة.' };
        g.enabled = g.enabled === false ? true : false;
        catalogUpdated = true;
        this.pushAudit(actorUid, g.enabled ? 'تفعيل هدية' : 'إيقاف هدية', g.name);
        break;
      }
      case 'update_gift': {
        const g = this.data.giftCatalog.find((item) => item.id === payload.targetId);
        if (!g) return { ok: false, error: 'الهدية غير موجودة.' };
        const imageCheck = validateMediaUrlInput(payload.gift?.imageUrl);
        if (!imageCheck.valid) {
          return { ok: false, error: 'رابط صورة الهدية غير صالح.' };
        }
        const videoCheck = validateMediaUrlInput(payload.gift?.videoUrl);
        if (!videoCheck.valid) {
          return { ok: false, error: 'رابط فيديو الهدية غير صالح.' };
        }
        const nextPrice =
          payload.gift?.price !== undefined
            ? Math.max(1, Math.min(1_000_000, Math.floor(Number(payload.gift.price))))
            : g.price;
        const nextName = payload.gift?.name?.trim()
          ? payload.gift.name.trim().slice(0, 40)
          : g.name;
        const prevSummary = `${g.name} (${g.price})`;
        g.name = nextName;
        if (payload.gift?.subtitle !== undefined) {
          g.subtitle = payload.gift.subtitle.trim().slice(0, 80) || g.subtitle;
        }
        if (
          payload.gift?.accentHex &&
          /^#[0-9a-fA-F]{6}$/.test(payload.gift.accentHex.trim())
        ) {
          g.accentHex = payload.gift.accentHex.trim();
        }
        if (imageCheck.value !== undefined) {
          g.imageUrl = imageCheck.value || undefined;
        }
        if (videoCheck.value !== undefined) {
          g.videoUrl = videoCheck.value || undefined;
        }
        g.price = nextPrice;
        if (payload.gift?.currency === 'gems' || payload.gift?.currency === 'coins') {
          g.currency = payload.gift.currency;
        }
        const explicitTier = payload.gift?.tier;
        g.tier =
          explicitTier === 'classic' || explicitTier === 'featured' || explicitTier === 'royal'
            ? explicitTier
            : resolveGiftSectionByValue(nextPrice);
        if (typeof payload.gift?.enabled === 'boolean') {
          g.enabled = payload.gift.enabled;
        }
        g.displayMode = g.videoUrl
          ? 'cinematic_vip'
          : g.tier === 'classic'
            ? 'combo_banner'
            : 'cinematic_vip';
        catalogUpdated = true;
        this.pushAudit(actorUid, 'تعديل هدية', `${prevSummary} -> ${g.name} (${g.price} ${g.currency === 'gems' ? 'جوهرة' : 'ذهب'})`);
        break;
      }
      case 'add_gift': {
        if (!payload.gift?.name?.trim() || !payload.gift?.price) {
          return { ok: false, error: 'بيانات الهدية ناقصة.' };
        }
        const imageCheck = validateMediaUrlInput(payload.gift.imageUrl);
        if (!imageCheck.valid) {
          return { ok: false, error: 'رابط صورة الهدية غير صالح.' };
        }
        const videoCheck = validateMediaUrlInput(payload.gift.videoUrl);
        if (!videoCheck.valid) {
          return { ok: false, error: 'رابط فيديو الهدية غير صالح.' };
        }
        const price = Math.max(1, Math.min(1_000_000, Math.floor(Number(payload.gift.price))));
        if (!Number.isFinite(price) || price < 1) {
          return { ok: false, error: 'سعر الهدية غير صالح.' };
        }
        const giftCurrency: CurrencyType = payload.gift.currency === 'gems' ? 'gems' : 'coins';
        const explicitCreateTier = payload.gift.tier;
        const sectionTier: GiftItem['tier'] =
          explicitCreateTier === 'classic' ||
          explicitCreateTier === 'featured' ||
          explicitCreateTier === 'royal'
            ? explicitCreateTier
            : resolveGiftSectionByValue(price);
        const accentHex =
          payload.gift.accentHex && /^#[0-9a-fA-F]{6}$/.test(payload.gift.accentHex.trim())
            ? payload.gift.accentHex.trim()
            : '#F59E0B';
        const videoUrl = videoCheck.value || undefined;
        const imageUrl = imageCheck.value || undefined;
        const created: GiftItem = {
          id: `gift_custom_${Date.now()}`,
          name: payload.gift.name.trim().slice(0, 40),
          subtitle: (payload.gift.subtitle || 'هدية مضافة من الإدارة').trim().slice(0, 80),
          price,
          currency: giftCurrency,
          tier: sectionTier,
          accentHex,
          displayMode: videoUrl
            ? 'cinematic_vip'
            : sectionTier === 'classic'
              ? 'combo_banner'
              : 'cinematic_vip',
          imageUrl,
          videoUrl,
          enabled: typeof payload.gift.enabled === 'boolean' ? payload.gift.enabled : true,
        };
        this.data.giftCatalog.push(created);
        catalogUpdated = true;
        this.pushAudit(actorUid, 'إضافة هدية جديدة', `${created.name} (${created.price} ${giftCurrency === 'gems' ? 'جوهرة' : 'ذهب'})`);
        break;
      }
      case 'delete_gift': {
        const idx = this.data.giftCatalog.findIndex((item) => item.id === payload.targetId);
        if (idx === -1) return { ok: false, error: 'الهدية غير موجودة.' };
        const target = this.data.giftCatalog[idx];
        if (!target.id.startsWith('gift_custom_')) {
          return { ok: false, error: 'الهدايا الأساسية يمكن تعطيلها فقط، الحذف النهائي متاح للهدايا المضافة.' };
        }
        this.data.giftCatalog.splice(idx, 1);
        this.data.deletedGiftIds = Array.from(
          new Set([...(this.data.deletedGiftIds ?? []), target.id])
        ).slice(-500);
        catalogUpdated = true;
        this.pushAudit(actorUid, 'حذف هدية مخصصة', target.name);
        break;
      }
      case 'add_category': {
        const cat = (payload.categoryName || '').trim().slice(0, 32) as Exclude<RoomCategory, 'الكل'>;
        if (!cat) return { ok: false, error: 'اسم التصنيف مطلوب.' };
        if (!this.data.categories.includes(cat)) {
          this.data.categories.push(cat);
          this.pushAudit(actorUid, 'إضافة تصنيف', cat);
        }
        break;
      }
      case 'resolve_report':
      case 'dismiss_report': {
        const rep = this.data.reports.find((r) => r.id === payload.targetId);
        if (!rep) return { ok: false, error: 'البلاغ غير موجود.' };
        rep.status = payload.action === 'resolve_report' ? 'resolved' : 'dismissed';
        rep.adminNote = cleanReason || undefined;
        rep.resolvedAt = Date.now();
        rep.resolvedByName = actorUser?.displayName || 'الإدارة العامة';
        if (payload.action === 'resolve_report' && payload.enforceAction === 'close_room' && rep.roomId) {
          const r = this.data.rooms[rep.roomId];
          if (r) {
            r.status = 'ended';
            updatedRoom = r;
          }
        } else if (payload.action === 'resolve_report' && payload.enforceAction === 'delete_content') {
          if (rep.targetType === 'post' || rep.targetType === 'reel') {
            this.data.feedPosts = (this.data.feedPosts ?? []).filter((p) => p.id !== rep.targetId);
          } else if (rep.targetType === 'comment' && rep.evidence?.parentPostId) {
            const p = (this.data.feedPosts ?? []).find((x) => x.id === rep.evidence?.parentPostId);
            if (p) {
              p.comments = p.comments.filter((c) => c.id !== rep.targetId);
            }
          } else if ((rep.targetType === 'message' || rep.targetType === 'room_image') && rep.roomId) {
            const msgs = this.data.messagesByRoom[rep.roomId] ?? [];
            const m = msgs.find((x) => x.id === rep.targetId);
            if (m) {
              m.isDeleted = true;
              m.text = 'تم حذف هذه الرسالة من قِبل الإدارة';
              m.imageUrl = undefined;
              m.stickerUrl = undefined;
            }
          } else if (rep.targetType === 'dm_message') {
            this.data.directMessages = (this.data.directMessages ?? []).filter((m) => m.id !== rep.targetId);
          } else if (rep.targetType === 'room_cover' && rep.roomId && this.data.rooms[rep.roomId]) {
            this.data.rooms[rep.roomId].coverImage = undefined;
            updatedRoom = this.data.rooms[rep.roomId];
          }
        } else if (payload.action === 'resolve_report' && payload.enforceAction === 'ban_user') {
          const banUid = rep.targetUid || (rep.targetType === 'user' ? rep.targetId : undefined);
          if (banUid && !this.isPrimaryAdmin(banUid) && banUid !== actorUid) {
            const targetU = this.data.users[banUid];
            if (targetU) {
              applyBan(targetU, cleanReason || `حظر بناءً على بلاغ: ${rep.reason}`);
              updatedUser = targetU;
              if (targetU.currentRoomId) {
                const prevRid = targetU.currentRoomId;
                this.leaveRoomMember(prevRid, targetU.uid);
                kickedUser = {
                  uid: targetU.uid,
                  roomId: prevRid,
                  reason: targetU.banReason || 'تم حظر الحساب بناءً على بلاغ مُثبت.',
                };
              }
            }
          }
        }
        this.pushAudit(
          actorUid,
          rep.status === 'resolved' ? 'معالجة بلاغ' : 'تجاهل بلاغ',
          `${rep.targetLabel || rep.reason}${cleanReason ? ` · ${cleanReason}` : ''}`
        );
        break;
      }
      case 'reset_game': {
        if (!payload.targetId) return { ok: false, error: 'المباراة غير موجودة.' };
        const g = this.data.gamesById[payload.targetId];
        if (!g) return { ok: false, error: 'المباراة غير موجودة.' };
        g.status = 'finished';
        if (g.roomId) {
          delete this.data.activeGameIdByRoom[g.roomId];
        }
        this.pushAudit(actorUid, 'إنهاء لعبة إدارياً', `${g.gameType} (${g.roomId ?? 'online'})`);
        break;
      }
    }

    this.persistNow();
    return { ok: true, updatedUser, kickedUser, updatedRoom, catalogUpdated };
  }

  hydratePersistentSnapshot(
    payload: {
      rooms?: VoiceRoom[];
      giftCatalog?: GiftItem[];
      deletedRoomIds?: string[];
      deletedGiftIds?: string[];
    },
    giftUploadsDir: string
  ): {
    ok: true;
    changedRooms: boolean;
    changedCatalog: boolean;
    rooms: VoiceRoom[];
    giftCatalog: GiftItem[];
    allGiftCatalog: GiftItem[];
    missingMediaUrls: string[];
  } {
    const seedRoomIds = new Set(INITIAL_ROOMS.map((r) => r.id));
    const mergedDeletedRooms = Array.from(
      new Set([...(this.data.deletedRoomIds ?? []), ...(payload.deletedRoomIds ?? [])])
    ).slice(-500);
    const mergedDeletedGifts = Array.from(
      new Set([...(this.data.deletedGiftIds ?? []), ...(payload.deletedGiftIds ?? [])])
    ).slice(-500);

    const roomRes = mergeRoomsSnapshots(
      this.data.rooms,
      Array.isArray(payload.rooms) ? payload.rooms : [],
      mergedDeletedRooms,
      seedRoomIds
    );

    if (roomRes.changed) {
      const normalizedRooms: Record<string, VoiceRoom> = {};
      for (const [rid, r] of Object.entries(roomRes.rooms)) {
        const clampedSeats = Math.min(24, Math.max(4, Number(r.maxSeats || 8)));
        if (r.hostId && !this.data.users[r.hostId]) {
          this.identifyOrSyncUser({
            uid: r.hostId,
            displayName: r.hostName || 'مضيف صَوتنا',
            avatarUrl: r.hostAvatar || '',
          });
        }
        const hydratedRoom: VoiceRoom = {
          ...r,
          maxSeats: clampedSeats,
          seats: buildEmptySeats(
            clampedSeats,
            Array.isArray(r.seats) && r.seats.length > 0 ? r.seats : []
          ),
          listeners: Array.isArray(r.listeners) ? r.listeners : [],
          members: Array.isArray(r.members) ? r.members : [],
          micRequests: Array.isArray(r.micRequests) ? r.micRequests : [],
          bans: Array.isArray(r.bans) ? r.bans : [],
        };
        normalizedRooms[rid] = this.normalizeRoom(hydratedRoom);
      }
      this.data.rooms = normalizedRooms;
    }

    const incomingGiftChanges = Array.isArray(payload.giftCatalog) ? payload.giftCatalog : [];
    const currentServerChanges = extractPersistableGiftChanges(this.data.giftCatalog);
    const mergedCatalog = mergeGiftCatalogSnapshots(
      GIFT_REGISTRY,
      [incomingGiftChanges, currentServerChanges],
      mergedDeletedGifts
    );

    const changedCatalog =
      JSON.stringify(mergedCatalog) !== JSON.stringify(this.data.giftCatalog);
    if (changedCatalog) {
      this.data.giftCatalog = mergedCatalog;
    }

    this.data.deletedRoomIds = mergedDeletedRooms;
    this.data.deletedGiftIds = mergedDeletedGifts;

    if (roomRes.changed || changedCatalog) {
      this.persistNow();
    }

    const uploadUrls = collectGiftUploadUrls(this.data.giftCatalog);
    const missingGiftUrls = uploadUrls.filter((url) => {
      const filename = url.slice('/uploads/gifts/'.length);
      if (!filename || filename.includes('..') || filename.includes('/')) return false;
      return !fs.existsSync(path.join(giftUploadsDir, filename));
    });
    const roomUploadsDir = path.resolve(path.dirname(giftUploadsDir), 'rooms');
    const roomUploadUrls = collectRoomUploadUrls(Object.values(this.data.rooms));
    const missingRoomUrls = roomUploadUrls.filter((url) => {
      const filename = url.slice('/uploads/rooms/'.length);
      if (!filename || filename.includes('..') || filename.includes('/')) return false;
      return !fs.existsSync(path.join(roomUploadsDir, filename));
    });
    const missingMediaUrls = Array.from(new Set([...missingGiftUrls, ...missingRoomUrls]));

    const rooms = Object.values(this.data.rooms)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => this.decorateRoom(r));

    return {
      ok: true,
      changedRooms: roomRes.changed,
      changedCatalog,
      rooms,
      giftCatalog: this.data.giftCatalog.filter((g) => g.enabled !== false),
      allGiftCatalog: this.data.giftCatalog,
      missingMediaUrls,
    };
  }

  // ==================== In-Room Events (Wheel & Mystery Boxes) ====================

  private ensureRoomEventsMaps(): {
    events: Record<string, RoomEventState>;
    secrets: Record<string, number>;
  } {
    if (!this.data.activeEventByRoom) {
      this.data.activeEventByRoom = {};
    }
    if (!this.data.secretWinningBoxByEventId) {
      this.data.secretWinningBoxByEventId = {};
    }
    return {
      events: this.data.activeEventByRoom,
      secrets: this.data.secretWinningBoxByEventId,
    };
  }

  private sanitizeRoomEvent(ev: RoomEventState): RoomEventState {
    if (ev.type === 'boxes') {
      const safeBoxes = ev.boxes.map((b) =>
        b.opened
          ? { index: b.index, opened: true, hasGift: Boolean(b.hasGift), openedAt: b.openedAt }
          : { index: b.index, opened: false }
      );
      return {
        ...ev,
        boxes: safeBoxes,
        ...(ev.status === 'finished' && typeof ev.winningBoxIndex === 'number'
          ? { winningBoxIndex: ev.winningBoxIndex }
          : { winningBoxIndex: undefined }),
      };
    }
    if (ev.type === 'pk') {
      return {
        ...ev,
        competitorA: {
          ...ev.competitorA,
          avatarFrame: this.data.users[ev.competitorA.uid]?.equippedAvatarFrame ?? ev.competitorA.avatarFrame,
        },
        competitorB: {
          ...ev.competitorB,
          avatarFrame: this.data.users[ev.competitorB.uid]?.equippedAvatarFrame ?? ev.competitorB.avatarFrame,
        },
      };
    }
    return {
      ...ev,
      participants: ev.participants.map((p) => ({
        ...p,
        avatarFrame: this.data.users[p.uid]?.equippedAvatarFrame ?? p.avatarFrame,
      })),
    };
  }

  private canManageRoomEvent(room: VoiceRoom, uid: string): boolean {
    if (room.hostId === uid) return true;
    if (this.isPrimaryAdmin(uid)) return true;
    const member = room.members?.find((m) => m.uid === uid);
    if (!member) return false;
    return member.role === 'owner' || member.role === 'co_owner' || member.role === 'moderator';
  }

  getActiveEventForRoom(roomId: string): RoomEventState | null {
    const ev = this.data.activeEventByRoom?.[roomId];
    if (!ev) return null;
    if (ev.type === 'pk' && ev.status === 'playing' && Date.now() >= ev.endsAt) {
      this.finishPkBattleEvent(roomId);
      const finished = this.data.activeEventByRoom?.[roomId];
      return finished ? this.sanitizeRoomEvent(finished) : null;
    }
    if (
      ev.type === 'pk' &&
      ev.status === 'finished' &&
      ev.finishedAt &&
      Date.now() - ev.finishedAt >= 8000
    ) {
      if (this.data.activeEventByRoom) {
        delete this.data.activeEventByRoom[roomId];
      }
      this.scheduleSave();
      return null;
    }
    return this.sanitizeRoomEvent(ev);
  }

  clearFinishedPkEvent(roomId: string, expectedEventId: string): boolean {
    const map = this.data.activeEventByRoom;
    const ev = map?.[roomId];
    if (!map || !ev || ev.type !== 'pk' || ev.id !== expectedEventId || ev.status !== 'finished') {
      return false;
    }
    delete map[roomId];
    this.scheduleSave();
    return true;
  }

  finishPkBattleEvent(roomId: string): {
    ok: boolean;
    event?: RoomEventState;
    roomMessage?: RoomMessage;
  } {
    const ev = this.data.activeEventByRoom?.[roomId];
    if (!ev || ev.type !== 'pk' || ev.status === 'finished') {
      return { ok: false };
    }
    const now = Date.now();
    ev.status = 'finished';
    ev.finishedAt = now;
    ev.updatedAt = now;

    let resultText = '';
    if (ev.competitorA.score > ev.competitorB.score) {
      ev.winnerUid = ev.competitorA.uid;
      ev.winnerName = ev.competitorA.displayName;
      ev.isTie = false;
      resultText = `انتهت منافسة الهدايا! الفائز هو ${ev.competitorA.displayName} (${ev.competitorA.score.toLocaleString('en-US')} مقابل ${ev.competitorB.score.toLocaleString('en-US')} نقطة) 🏆`;
    } else if (ev.competitorB.score > ev.competitorA.score) {
      ev.winnerUid = ev.competitorB.uid;
      ev.winnerName = ev.competitorB.displayName;
      ev.isTie = false;
      resultText = `انتهت منافسة الهدايا! الفائز هو ${ev.competitorB.displayName} (${ev.competitorB.score.toLocaleString('en-US')} مقابل ${ev.competitorA.score.toLocaleString('en-US')} نقطة) 🏆`;
    } else {
      ev.isTie = true;
      ev.winnerUid = undefined;
      ev.winnerName = undefined;
      resultText = `انتهت منافسة الهدايا بالتعادل بين ${ev.competitorA.displayName} و ${ev.competitorB.displayName} (${ev.competitorA.score.toLocaleString('en-US')} نقطة لكل منهما)!`;
    }

    const roomMessage = this.appendRoomMessage(roomId, {
      senderId: 'system',
      senderName: 'منافسة الهدايا',
      text: resultText,
      type: 'system',
    });
    this.scheduleSave();
    return { ok: true, event: this.sanitizeRoomEvent(ev), roomMessage };
  }

  createRoomEvent(
    roomId: string,
    actorUid: string,
    payload: {
      type: RoomEventType;
      wheelMode?: 'elimination_4' | 'free_draw';
      fundingMode?: 'host_prize' | 'entry_fee' | 'free';
      amount?: number;
      freeEntries?: Array<{ uid?: string; displayName: string; avatarUrl?: string }>;
      totalBoxes?: number;
      giftId?: string;
      recipientUid?: string;
      competitorAUid?: string;
      competitorBUid?: string;
    }
  ): {
    ok: boolean;
    event?: RoomEventState;
    roomMessage?: RoomMessage;
    syncedUids?: string[];
    error?: string;
  } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!this.canManageRoomEvent(room, actorUid)) {
      return {
        ok: false,
        error: 'تنظيم وإدارة الفعالية متاحة فقط لمالك الغرفة والمشرفين المعينين.',
      };
    }
    const actor = this.data.users[actorUid];
    if (!actor) return { ok: false, error: 'المستخدم غير موجود.' };

    const { events, secrets } = this.ensureRoomEventsMaps();
    const existing = events[roomId];
    if (existing && existing.status !== 'finished') {
      return {
        ok: false,
        error: 'توجد فعالية جارية حالياً، قم بتنظيفها وإنهائها أولاً قبل بدء فعالية جديدة.',
      };
    }

    const now = Date.now();
    const syncedUids: string[] = [];

    if (payload.type === 'wheel') {
      const wheelMode: 'elimination_4' | 'free_draw' =
        payload.wheelMode === 'free_draw' ? 'free_draw' : 'elimination_4';

      if (wheelMode === 'free_draw') {
        const rawEntries = Array.isArray(payload.freeEntries) ? payload.freeEntries : [];
        const cleanEntries = rawEntries
          .map((e, idx) => {
            const name = String(e?.displayName || '').trim().slice(0, 24);
            if (!name) return null;
            const liveUser = e?.uid ? this.data.users[e.uid] : undefined;
            return {
              uid: liveUser ? liveUser.uid : `free_entry_${now}_${idx}`,
              displayName: liveUser ? liveUser.displayName : name,
              avatarUrl: liveUser ? liveUser.avatarUrl : String(e?.avatarUrl || ''),
              avatarFrame: liveUser?.equippedAvatarFrame,
              eliminated: false,
              joinedAt: now,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
          .slice(0, 24);

        if (cleanEntries.length < 2) {
          return { ok: false, error: 'أضف مشاركين اثنين على الأقل لبدء الروليت الحر.' };
        }

        const ev: RoomWheelEvent = {
          type: 'wheel',
          wheelMode: 'free_draw',
          id: `ev_wheel_${now}_${randomBytes(3).toString('hex')}`,
          roomId,
          hostUid: actor.uid,
          hostName: actor.displayName,
          status: 'playing',
          maxPlayers: cleanEntries.length,
          fundingMode: 'free',
          amountPerUnit: 0,
          prizePool: 0,
          appCommissionRate: 0,
          hostShareRate: 0,
          appFee: 0,
          hostFee: 0,
          winnerPrize: 0,
          isAutoSpinning: false,
          participants: cleanEntries,
          round: 0,
          spinSeq: 0,
          createdAt: now,
          updatedAt: now,
        };
        events[roomId] = ev;
        const roomMessage = this.appendRoomMessage(roomId, {
          senderId: 'system',
          senderName: 'روليت الغرفة',
          text: `أطلق ${actor.displayName} روليت السحب الحر بمشاركة ${cleanEntries.length} متسابقين (لفة واحدة بدون جائزة مالية).`,
          type: 'system',
        });
        this.scheduleSave();
        return { ok: true, event: this.sanitizeRoomEvent(ev), roomMessage, syncedUids };
      }

      // Paid 4-player elimination roulette: players pay entryFee -> 10% app commission + 5% room host share + 85% winner
      const fundingMode: 'entry_fee' | 'host_prize' =
        payload.fundingMode === 'host_prize' ? 'host_prize' : 'entry_fee';
      const rawAmount = Math.floor(Number(payload.amount ?? 0));
      if (!Number.isFinite(rawAmount) || rawAmount < 10 || rawAmount > 100000) {
        return { ok: false, error: 'قيمة الاشتراك يجب أن تكون بين 10 و 100,000 ذهب.' };
      }

      if (fundingMode === 'host_prize' && !(actor.hasUnlimitedCoins || this.isPrimaryAdmin(actor.uid))) {
        if (actor.coins < rawAmount) {
          return { ok: false, error: 'رصيدك غير كافٍ لتمويل جائزة الروليت.' };
        }
        actor.coins -= rawAmount;
        this.appendWalletTx(actor.uid, {
          kind: 'game_reward',
          amount: -rawAmount,
          title: `تمويل جائزة روليت الإقصاء في «${room.title}»`,
        });
        syncedUids.push(actor.uid);
      }

      const estimatedPot = fundingMode === 'entry_fee' ? rawAmount * 4 : rawAmount;
      const appFeePreview = fundingMode === 'entry_fee' ? Math.floor(estimatedPot * 0.1) : 0;
      const hostFeePreview = fundingMode === 'entry_fee' ? Math.floor(estimatedPot * 0.05) : 0;
      const winnerPrizePreview = estimatedPot - appFeePreview - hostFeePreview;

      const ev: RoomWheelEvent = {
        type: 'wheel',
        wheelMode: 'elimination_4',
        id: `ev_wheel_${now}_${randomBytes(3).toString('hex')}`,
        roomId,
        hostUid: actor.uid,
        hostName: actor.displayName,
        status: 'waiting',
        maxPlayers: 4,
        fundingMode,
        amountPerUnit: rawAmount,
        prizePool: fundingMode === 'host_prize' ? rawAmount : 0,
        appCommissionRate: fundingMode === 'entry_fee' ? 0.1 : 0,
        hostShareRate: fundingMode === 'entry_fee' ? 0.05 : 0,
        appFee: appFeePreview,
        hostFee: hostFeePreview,
        winnerPrize: winnerPrizePreview,
        isAutoSpinning: false,
        participants: [],
        round: 0,
        spinSeq: 0,
        createdAt: now,
        updatedAt: now,
      };
      events[roomId] = ev;
      const roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'روليت الإقصاء',
        text:
          fundingMode === 'entry_fee'
            ? `بدأ ${actor.displayName} روليت الإقصاء (4 لاعبين) — اشتراك ${rawAmount.toLocaleString()} ذهب! تدور العجلة 3 مرات حتى يبقى الفائز الأخير (5% لمدير الروم بعد عمولة التطبيق).`
            : `بدأ ${actor.displayName} روليت الإقصاء (4 لاعبين) — الجائزة ${rawAmount.toLocaleString()} ذهب!`,
        type: 'system',
      });
      this.scheduleSave();
      return { ok: true, event: this.sanitizeRoomEvent(ev), roomMessage, syncedUids };
    }

    if (payload.type === 'boxes') {
      const allowedCounts = [6, 9, 12, 16];
      const requestedBoxes = Math.floor(Number(payload.totalBoxes ?? 16));
      const totalBoxes = allowedCounts.includes(requestedBoxes) ? requestedBoxes : 16;
      const gift = this.data.giftCatalog.find(
        (g) => g.id === payload.giftId && g.enabled !== false
      );
      if (!gift) {
        return { ok: false, error: 'يرجى اختيار هدية صالحة لإخفائها داخل أحد الصناديق.' };
      }
      if (!Number.isSafeInteger(gift.price) || gift.price < 0) {
        return { ok: false, error: 'سعر الهدية غير صالح.' };
      }
      const giftCurrency: CurrencyType = gift.currency === 'gems' ? 'gems' : 'coins';

      let recipientUid: string | undefined;
      let recipientName: string | undefined;
      if (payload.recipientUid && this.data.users[payload.recipientUid]) {
        recipientUid = payload.recipientUid;
        recipientName = this.data.users[payload.recipientUid].displayName;
      }

      const evId = `ev_boxes_${now}_${randomBytes(3).toString('hex')}`;
      const winningBoxIndex = randomInt(0, totalBoxes);
      secrets[evId] = winningBoxIndex;

      const ev: RoomBoxesEvent = {
        type: 'boxes',
        id: evId,
        roomId,
        hostUid: actor.uid,
        hostName: actor.displayName,
        status: 'playing',
        totalBoxes,
        giftId: gift.id,
        giftName: gift.name,
        giftPrice: gift.price,
        giftCurrency,
        giftImageUrl: gift.imageUrl,
        recipientUid,
        recipientName,
        boxes: Array.from({ length: totalBoxes }, (_, index) => ({ index, opened: false })),
        giftDelivered: false,
        createdAt: now,
        updatedAt: now,
      };
      events[roomId] = ev;
      const roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'فعالية الغرفة',
        text: `بدأ ${actor.displayName} فعالية صناديق الهدايا (${totalBoxes} صندوقاً) — الهدية المختارة «${gift.name}» وتُرسل يدوياً بعد الكشف!`,
        type: 'system',
      });
      this.scheduleSave();
      return { ok: true, event: this.sanitizeRoomEvent(ev), roomMessage, syncedUids };
    }

    if (payload.type === 'pk') {
      const uidA = String(payload.competitorAUid || '').trim();
      const uidB = String(payload.competitorBUid || '').trim();
      if (!uidA || !uidB || uidA === uidB) {
        return { ok: false, error: 'يرجى اختيار عضوين مختلفين لبدء المنافسة.' };
      }
      const resolveCompetitor = (targetUid: string) => {
        const user = this.data.users[targetUid];
        const seat = room.seats.find((s) => s.occupiedByUid === targetUid);
        const listener = room.listeners.find((l) => l.uid === targetUid);
        const member = room.members?.find((m) => m.uid === targetUid);
        const name = user?.displayName || seat?.displayName || listener?.displayName || member?.displayName;
        if (!name) return null;
        return {
          uid: targetUid,
          displayName: name,
          avatarUrl: user?.avatarUrl || seat?.avatarUrl || listener?.avatarUrl || member?.avatarUrl || '',
          avatarFrame: user?.equippedAvatarFrame || seat?.avatarFrame || member?.avatarFrame,
          score: 0,
        };
      };
      const compA = resolveCompetitor(uidA);
      const compB = resolveCompetitor(uidB);
      if (!compA || !compB) {
        return { ok: false, error: 'يجب اختيار عضوين موجودين داخل الغرفة.' };
      }
      const durationSeconds = 120;
      const ev: RoomPkBattleEvent = {
        type: 'pk',
        id: `ev_pk_${now}_${randomBytes(3).toString('hex')}`,
        roomId,
        hostUid: actor.uid,
        hostName: actor.displayName,
        status: 'playing',
        durationSeconds,
        startedAt: now,
        endsAt: now + durationSeconds * 1000,
        competitorA: compA,
        competitorB: compB,
        createdAt: now,
        updatedAt: now,
      };
      events[roomId] = ev;
      const roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'منافسة الهدايا',
        text: `بدأت جولة منافسة الهدايا (دقيقتان) بين ${compA.displayName} و ${compB.displayName}! أكثر شخص يجمع نقاط من الهدايا يفوز 🏆`,
        type: 'system',
      });
      this.scheduleSave();
      return { ok: true, event: this.sanitizeRoomEvent(ev), roomMessage, syncedUids };
    }

    return { ok: false, error: 'نوع الفعالية غير معروف.' };
  }

  joinWheelEvent(
    roomId: string,
    uid: string
  ): {
    ok: boolean;
    event?: RoomEventState;
    roomMessage?: RoomMessage;
    syncedUids?: string[];
    error?: string;
  } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    const { events } = this.ensureRoomEventsMaps();
    const ev = events[roomId];
    if (!ev || ev.type !== 'wheel') {
      return { ok: false, error: 'لا توجد فعالية عجلة نشطة حالياً.' };
    }
    if (ev.status !== 'waiting') {
      return { ok: false, error: 'اكتمل العدد أو بدأت الفعالية بالفعل.' };
    }
    if (ev.participants.some((p) => p.uid === uid)) {
      return { ok: false, error: 'أنت منضم بالفعل إلى العجلة.' };
    }
    if (ev.participants.length >= ev.maxPlayers) {
      return { ok: false, error: 'اكتمل عدد اللاعبين (4/4).' };
    }
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };

    const syncedUids: string[] = [];
    if (ev.fundingMode === 'entry_fee') {
      if (!(user.hasUnlimitedCoins || this.isPrimaryAdmin(user.uid))) {
        if (user.coins < ev.amountPerUnit) {
          return { ok: false, error: 'رصيدك غير كافٍ لدفع رسوم دخول العجلة.' };
        }
        user.coins -= ev.amountPerUnit;
        this.appendWalletTx(user.uid, {
          kind: 'game_reward',
          amount: -ev.amountPerUnit,
          title: `دخول عجلة الإقصاء في «${room.title}»`,
        });
        syncedUids.push(user.uid);
      }
      ev.prizePool += ev.amountPerUnit;
    }

    ev.participants.push({
      uid: user.uid,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      avatarFrame: user.equippedAvatarFrame,
      eliminated: false,
      joinedAt: Date.now(),
    });
    if (ev.participants.length >= ev.maxPlayers) {
      ev.status = 'playing';
    }
    ev.updatedAt = Date.now();

    const roomMessage = this.appendRoomMessage(roomId, {
      senderId: 'system',
      senderName: 'روليت الإقصاء',
      text: `انضم ${user.displayName} إلى الروليت (${ev.participants.length}/${ev.maxPlayers}).`,
      type: 'system',
    });
    this.scheduleSave();
    return {
      ok: true,
      event: this.sanitizeRoomEvent(ev),
      roomMessage,
      syncedUids,
    };
  }

  spinWheelEvent(
    roomId: string,
    actorUid: string,
    options?: { systemAuto?: boolean }
  ): {
    ok: boolean;
    event?: RoomEventState;
    roomMessage?: RoomMessage;
    syncedUids?: string[];
    shouldScheduleNext?: boolean;
    error?: string;
  } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!options?.systemAuto && !this.canManageRoomEvent(room, actorUid)) {
      return {
        ok: false,
        error: 'فقط مالك الغرفة أو المشرفون المعينون يمكنهم تدوير العجلة.',
      };
    }
    const { events } = this.ensureRoomEventsMaps();
    const ev = events[roomId];
    if (!ev || ev.type !== 'wheel') {
      return { ok: false, error: 'لا توجد فعالية عجلة نشطة حالياً.' };
    }
    if (ev.status === 'finished') {
      return { ok: false, error: 'انتهت هذه الفعالية بالفعل.' };
    }

    // ---- Free Single-Spin Draw Mode (any count, 1 winner, NO prize coins) ----
    if (ev.wheelMode === 'free_draw') {
      if (ev.participants.length < 2) {
        return { ok: false, error: 'يجب إضافة مشاركين اثنين على الأقل.' };
      }
      const pick = randomInt(0, ev.participants.length);
      const winner = ev.participants[pick];
      ev.round = 1;
      ev.spinSeq += 1;
      ev.status = 'finished';
      ev.isAutoSpinning = false;
      ev.finishedAt = Date.now();
      ev.updatedAt = Date.now();
      ev.winnerUid = winner.uid;
      ev.winnerName = winner.displayName;
      ev.winnerAvatar = winner.avatarUrl;
      ev.lastEliminatedUid = undefined;
      ev.lastEliminatedName = undefined;

      const roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'روليت الغرفة',
        text: `توقفت العجلة على الفائز: ${winner.displayName}!`,
        type: 'system',
      });
      this.scheduleSave();
      return {
        ok: true,
        event: this.sanitizeRoomEvent(ev),
        roomMessage,
        syncedUids: [],
        shouldScheduleNext: false,
      };
    }

    // ---- 4-Player Elimination Roulette Mode (3 spins, skull on losers, 10% app + 5% host + 85% winner) ----
    const alive = ev.participants.filter((p) => !p.eliminated);
    if (alive.length < 2) {
      return { ok: false, error: 'يجب انضمام لاعبين على الأقل قبل تدوير العجلة.' };
    }

    ev.status = 'playing';
    const elimPick = randomInt(0, alive.length);
    const eliminated = alive[elimPick];
    const alreadyEliminatedCount = ev.participants.filter((p) => p.eliminated).length;
    eliminated.eliminated = true;
    eliminated.eliminatedOrder = alreadyEliminatedCount + 1;

    ev.round += 1;
    ev.spinSeq += 1;
    ev.lastEliminatedUid = eliminated.uid;
    ev.lastEliminatedName = eliminated.displayName;
    ev.updatedAt = Date.now();

    const remaining = ev.participants.filter((p) => !p.eliminated);
    const syncedUids: string[] = [];
    let roomMessage: RoomMessage;
    let shouldScheduleNext = false;

    if (remaining.length === 1) {
      const winner = remaining[0];
      ev.status = 'finished';
      ev.isAutoSpinning = false;
      ev.finishedAt = Date.now();
      ev.winnerUid = winner.uid;
      ev.winnerName = winner.displayName;
      ev.winnerAvatar = winner.avatarUrl;
      ev.runnerUpUid = eliminated.uid;
      ev.runnerUpName = eliminated.displayName;
      ev.runnerUpAvatar = eliminated.avatarUrl;

      const totalPot = ev.prizePool;
      const appFee = ev.fundingMode === 'entry_fee' ? Math.floor(totalPot * 0.1) : 0;
      const hostFee = ev.fundingMode === 'entry_fee' ? Math.floor(totalPot * 0.05) : 0;
      const winnerPrize = Math.max(0, totalPot - appFee - hostFee);

      ev.appFee = appFee;
      ev.hostFee = hostFee;
      ev.winnerPrize = winnerPrize;

      const winnerRecord = this.data.users[winner.uid];
      if (winnerRecord && winnerPrize > 0) {
        winnerRecord.coins += winnerPrize;
        this.appendWalletTx(winner.uid, {
          kind: 'game_reward',
          amount: winnerPrize,
          title: `جائزة الفوز بروليت الإقصاء في «${room.title}»`,
        });
        syncedUids.push(winner.uid);
      }

      const hostRecord = this.data.users[room.hostId];
      if (hostRecord && hostFee > 0) {
        hostRecord.coins += hostFee;
        this.appendWalletTx(room.hostId, {
          kind: 'game_reward',
          amount: hostFee,
          title: `نسبة مدير الروم (5%) من روليت الإقصاء في «${room.title}»`,
        });
        syncedUids.push(room.hostId);
      }

      roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'روليت الإقصاء',
        text:
          ev.fundingMode === 'entry_fee'
            ? `خسر ${eliminated.displayName}! مبروك للفائز ${winner.displayName} بجائزة ${winnerPrize.toLocaleString()} ذهب (حصة مدير الروم 5%: ${hostFee.toLocaleString()} · عمولة التطبيق: ${appFee.toLocaleString()}).`
            : `خسر ${eliminated.displayName}! مبروك للفائز ${winner.displayName} بجائزة ${winnerPrize.toLocaleString()} ذهب!`,
        type: 'system',
      });
    } else {
      ev.isAutoSpinning = true;
      shouldScheduleNext = true;
      roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'روليت الإقصاء',
        text: `الجولة ${ev.round}: خسر ${eliminated.displayName} 💀 — تدور العجلة مجدداً للمتبقين (${remaining.length})!`,
        type: 'system',
      });
    }

    this.scheduleSave();
    return {
      ok: true,
      event: this.sanitizeRoomEvent(ev),
      roomMessage,
      syncedUids,
      shouldScheduleNext,
    };
  }

  openMysteryBox(
    roomId: string,
    actorUid: string,
    boxIndex: number
  ): {
    ok: boolean;
    event?: RoomEventState;
    foundGift?: boolean;
    roomMessage?: RoomMessage;
    giftEvent?: GiftEvent;
    error?: string;
  } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    const { events, secrets } = this.ensureRoomEventsMaps();
    const ev = events[roomId];
    if (!ev || ev.type !== 'boxes') {
      return { ok: false, error: 'لا توجد فعالية صناديق نشطة حالياً.' };
    }
    if (actorUid !== ev.hostUid && !this.canManageRoomEvent(room, actorUid)) {
      return {
        ok: false,
        error: 'فقط من بدأ الفعالية أو مالك الغرفة والمشرفون يمكنهم فتح الصناديق.',
      };
    }
    if (ev.status === 'finished') {
      return { ok: false, error: 'تم العثور على الهدية وانتهت الفعالية.' };
    }
    const idx = Math.floor(Number(boxIndex));
    if (!Number.isInteger(idx) || idx < 0 || idx >= ev.totalBoxes) {
      return { ok: false, error: 'رقم الصندوق غير صالح.' };
    }
    const box = ev.boxes[idx];
    if (!box || box.opened) {
      return { ok: false, error: 'هذا الصندوق مفتوح بالفعل.' };
    }

    const secretIdx = secrets[ev.id];
    const isHit = idx === secretIdx;
    box.opened = true;
    box.hasGift = isHit;
    box.openedAt = Date.now();
    ev.updatedAt = Date.now();

    let roomMessage: RoomMessage | undefined;
    let giftEvent: GiftEvent | undefined;

    if (isHit) {
      ev.status = 'finished';
      ev.finishedAt = Date.now();
      ev.winningBoxIndex = idx;
      ev.giftDelivered = false;
      delete secrets[ev.id];

      roomMessage = this.appendRoomMessage(roomId, {
        senderId: 'system',
        senderName: 'فعالية الصناديق',
        text: ev.recipientName
          ? `ظهر الصندوق الذهبي رقم ${idx + 1} وبداخله هدية «${ev.giftName}»! يمكن لصاحب الفعالية أو أعضاء الغرفة إرسالها يدوياً إلى ${ev.recipientName}.`
          : `ظهر الصندوق الذهبي رقم ${idx + 1} وبداخله هدية «${ev.giftName}»! يمكن لصاحب الفعالية أو أعضاء الغرفة اختيار الفائز وإرسالها يدوياً.`,
        type: 'system',
      });
    }

    this.scheduleSave();
    return {
      ok: true,
      event: this.sanitizeRoomEvent(ev),
      foundGift: isHit,
      roomMessage,
      giftEvent,
    };
  }

  awardMysteryBoxGift(
    roomId: string,
    actorUid: string,
    recipientUid: string
  ): {
    ok: boolean;
    event?: RoomEventState;
    giftEvent?: GiftEvent;
    roomMessage?: RoomMessage;
    creditedUsers?: UserProfile[];
    notifications?: AppNotification[];
    syncedUids?: string[];
    error?: string;
  } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    const sender = this.data.users[actorUid];
    if (!sender || sender.isBanned || (room.bans ?? []).some((b) => b.uid === sender.uid)) {
      return { ok: false, error: 'غير مصرح لك بإرسال الهدايا داخل الغرفة حالياً.' };
    }
    const { events } = this.ensureRoomEventsMaps();
    const ev = events[roomId];
    if (!ev || ev.type !== 'boxes' || ev.status !== 'finished') {
      return { ok: false, error: 'لم يتم العثور على الصندوق الفائز بعد.' };
    }
    if (ev.giftDelivered) {
      return { ok: false, error: 'تم إرسال هذه الهدية مسبقاً.' };
    }
    const isSenderAllowed =
      actorUid === ev.hostUid ||
      this.canManageRoomEvent(room, actorUid) ||
      isUserPresentInRoom(room, actorUid, sender.currentRoomId);
    if (!isSenderAllowed) {
      return { ok: false, error: 'يجب التواجد داخل الغرفة لإرسال هدية الصندوق.' };
    }
    const targetUid = String(recipientUid || ev.recipientUid || '').trim();
    const recipient = this.data.users[targetUid];
    if (!recipient || isPracticeBotUid(targetUid)) {
      return { ok: false, error: 'يرجى اختيار فائز صالح لإرسال الهدية.' };
    }
    if (!isUserPresentInRoom(room, targetUid, recipient.currentRoomId)) {
      return { ok: false, error: 'يجب أن يكون المستلم متواجداً داخل الغرفة حالياً.' };
    }
    const gift = this.data.giftCatalog.find((g) => g.id === ev.giftId && g.enabled !== false);
    if (!gift) {
      return { ok: false, error: 'الهدية لم تعد متاحة في الكتالوج.' };
    }
    if (!Number.isSafeInteger(gift.price) || gift.price < 0) {
      return { ok: false, error: 'سعر الهدية غير صالح.' };
    }
    const giftCurrency: CurrencyType = gift.currency === 'gems' ? 'gems' : 'coins';
    const totalCost = gift.price;
    const unitLabel = giftCurrency === 'gems' ? 'جوهرة' : 'ذهب';
    const isUnlimitedSender = this.isPrimaryAdmin(sender.uid);

    if (!isUnlimitedSender) {
      if (giftCurrency === 'gems') {
        const senderGems = Math.max(0, Math.floor(Number(sender.gems) || 0));
        if (senderGems < totalCost) {
          return {
            ok: false,
            error: `رصيد الجواهر غير كافٍ. المطلوب ${totalCost.toLocaleString('en-US')} جوهرة.`,
          };
        }
        sender.gems = Math.max(0, senderGems - totalCost);
      } else {
        const senderCoins = Math.max(0, Math.floor(Number(sender.coins) || 0));
        if (senderCoins < totalCost) {
          return {
            ok: false,
            error: `رصيد الذهب غير كافٍ. المطلوب ${totalCost.toLocaleString('en-US')} ذهب.`,
          };
        }
        sender.coins = Math.max(0, senderCoins - totalCost);
      }
    }

    // Atomic mark delivered before crediting recipients so duplicate calls cannot double-pay
    ev.recipientUid = recipient.uid;
    ev.recipientName = recipient.displayName;
    ev.giftDelivered = true;
    ev.deliveredByUid = sender.uid;
    ev.deliveredByName = sender.displayName;
    ev.giftPrice = totalCost;
    ev.giftCurrency = giftCurrency;
    ev.updatedAt = Date.now();

    sender.totalGiftsSent = (Number(sender.totalGiftsSent) || 0) + totalCost;
    this.awardUserXp(sender.uid, Math.min(50000, Math.max(1, Math.round(totalCost * 0.35))));
    this.recordUserActivity(sender.uid, 'gift_sent', 1);
    room.giftCoinsTotal += totalCost;
    if (totalCost > 0) {
      if (!this.data.roomLeaguePointsByRoom || typeof this.data.roomLeaguePointsByRoom !== 'object') {
        this.data.roomLeaguePointsByRoom = {};
      }
      const prevPts = Math.max(0, Math.floor(Number(this.data.roomLeaguePointsByRoom[room.id]) || 0));
      this.data.roomLeaguePointsByRoom[room.id] = prevPts + totalCost;
    }
    this.awardRoomXp(room.id, Math.max(10, Math.floor(totalCost / 10)));

    this.appendWalletTx(sender.uid, {
      currency: giftCurrency,
      kind: 'gift_sent',
      title: `إرسال هدية فعالية الصناديق (${gift.name}) إلى ${recipient.displayName}`,
      amount: isUnlimitedSender ? 0 : -totalCost,
      balanceAfter: giftCurrency === 'gems' ? sender.gems : sender.coins,
      counterpartyName: recipient.displayName,
    });

    const ownerUser = this.data.users[room.hostId];
    const isRoomOwnerPresent = isUserPresentInRoom(room, room.hostId, ownerUser?.currentRoomId);
    const appAdminUid = this.resolveAppAdminUid();
    const split = calculateGiftSplit({
      totalAmount: totalCost,
      recipientUid: recipient.uid,
      roomOwnerUid: room.hostId,
      isRoomOwnerPresent,
      appAdminUid,
    });

    const ROLE_LABEL_MAP = {
      recipient: 'مستلم',
      room_owner: 'صاحب الغرفة',
      app_admin: 'مدير التطبيق',
    } as const;

    const syncedUidSet = new Set<string>([sender.uid]);
    for (const credit of Object.values(split.creditsByUid)) {
      const creditUser = this.data.users[credit.uid];
      if (!creditUser) continue;
      if (giftCurrency === 'gems') {
        creditUser.gems = Math.max(0, Math.floor((Number(creditUser.gems) || 0) + credit.totalCoins));
      } else {
        creditUser.coins = Math.max(0, Math.floor((Number(creditUser.coins) || 0) + credit.totalCoins));
      }
      creditUser.totalGiftsReceived += credit.totalCoins;
      this.recordUserActivity(credit.uid, 'gift_received', 1);
      syncedUidSet.add(credit.uid);
      const roleLabel = credit.roles.map((r) => ROLE_LABEL_MAP[r]).join(' + ');
      this.appendWalletTx(credit.uid, {
        currency: giftCurrency,
        kind: 'gift_received',
        title: `حصة من هدية صندوق ${gift.name} (${roleLabel})`,
        amount: credit.totalCoins,
        balanceAfter: giftCurrency === 'gems' ? creditUser.gems : creditUser.coins,
        counterpartyName: sender.displayName,
      });
    }

    const giftEvent: GiftEvent = {
      id: `gev_box_${Date.now()}_${randomBytes(3).toString('hex')}`,
      roomId: room.id,
      senderId: sender.uid,
      senderName: sender.displayName,
      senderAvatar: sender.avatarUrl,
      recipientId: recipient.uid,
      recipientName: recipient.displayName,
      recipientAvatar: recipient.avatarUrl,
      gift,
      quantity: 1,
      totalCoins: totalCost,
      currency: giftCurrency,
      createdAt: Date.now(),
    };
    this.data.giftEvents = [giftEvent, ...this.data.giftEvents].slice(0, 300);

    const notifications: AppNotification[] = [];
    if (recipient.uid !== sender.uid) {
      notifications.push(
        this.pushNotification(recipient.uid, {
          type: 'gift',
          title: `أرسل لك ${sender.displayName} هدية صندوق`,
          body: `حصلت على «${gift.name}» (${totalCost.toLocaleString('en-US')} ${unitLabel}) في غرفة ${room.title}`,
          fromUid: sender.uid,
          fromName: sender.displayName,
          roomId: room.id,
        })
      );
    }

    const roomMessage = this.appendRoomMessage(roomId, {
      senderId: 'system',
      senderName: 'فعالية الصناديق',
      text: `أرسل ${sender.displayName} هدية «${gift.name}» (${totalCost.toLocaleString('en-US')} ${unitLabel}) من فعالية الصناديق إلى ${recipient.displayName}!`,
      type: 'system',
    });
    const syncedUids = Array.from(syncedUidSet);
    const creditedUsers = syncedUids
      .map((id) => this.data.users[id])
      .filter((u): u is UserProfile => Boolean(u))
      .map((u) => this.decorateUser(u));

    this.persistNow();
    return {
      ok: true,
      event: this.sanitizeRoomEvent(ev),
      giftEvent,
      roomMessage,
      creditedUsers,
      notifications,
      syncedUids,
    };
  }

  clearRoomEvent(
    roomId: string,
    actorUid: string
  ): {
    ok: boolean;
    roomMessage?: RoomMessage;
    syncedUids?: string[];
    error?: string;
  } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!this.canManageRoomEvent(room, actorUid)) {
      return {
        ok: false,
        error: 'تنظيف وإنهاء الفعالية متاح فقط لمالك الغرفة والمشرفين المعينين.',
      };
    }
    const { events, secrets } = this.ensureRoomEventsMaps();
    const ev = events[roomId];
    if (!ev) {
      return { ok: true };
    }

    const syncedUids: string[] = [];
    // Refund fairly if cleared before completion
    if (ev.status !== 'finished') {
      if (ev.type === 'wheel') {
        if (ev.fundingMode === 'host_prize') {
          const host = this.data.users[ev.hostUid];
          if (host && !(host.hasUnlimitedCoins || this.isPrimaryAdmin(host.uid)) && ev.prizePool > 0) {
            host.coins += ev.prizePool;
            this.appendWalletTx(host.uid, {
              kind: 'topup',
              amount: ev.prizePool,
              title: `استرجاع جائزة عجلة الإقصاء في «${room.title}»`,
            });
            syncedUids.push(host.uid);
          }
        } else {
          for (const p of ev.participants) {
            const u = this.data.users[p.uid];
            if (u && !(u.hasUnlimitedCoins || this.isPrimaryAdmin(u.uid)) && ev.amountPerUnit > 0) {
              u.coins += ev.amountPerUnit;
              this.appendWalletTx(u.uid, {
                kind: 'topup',
                amount: ev.amountPerUnit,
                title: `استرجاع رسوم عجلة الإقصاء في «${room.title}»`,
              });
              syncedUids.push(u.uid);
            }
          }
        }
      } else if (ev.type === 'boxes') {
        const host = this.data.users[ev.hostUid];
        if (host && !(host.hasUnlimitedCoins || this.isPrimaryAdmin(host.uid)) && ev.giftPrice > 0) {
          host.coins += ev.giftPrice;
          this.appendWalletTx(host.uid, {
            kind: 'topup',
            amount: ev.giftPrice,
            title: `استرجاع قيمة هدية فعالية الصناديق في «${room.title}»`,
          });
          syncedUids.push(host.uid);
        }
      }
    }

    delete secrets[ev.id];
    delete events[roomId];

    const actorName = this.data.users[actorUid]?.displayName || 'الإدارة';
    const roomMessage = this.appendRoomMessage(roomId, {
      senderId: 'system',
      senderName: 'فعالية الغرفة',
      text: `تم تنظيف وإنهاء الفعالية بواسطة ${actorName}.`,
      type: 'system',
    });
    this.scheduleSave();
    return { ok: true, roomMessage, syncedUids };
  }

  addRoomCustomSound(
    roomId: string,
    actorUid: string,
    payload: {
      label: string;
      category: SoundboardCategory;
      emoji?: string;
      audioUrl: string;
    }
  ): { ok: boolean; sound?: RoomCustomSound; room?: VoiceRoom; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!this.canManageRoomEvent(room, actorUid)) {
      return {
        ok: false,
        error: 'إضافة أصوات مخصصة للغرفة متاحة فقط لمالك الغرفة والمشرفين المعينين.',
      };
    }
    const cleanUrl = String(payload.audioUrl || '').trim();
    if (!/^\/uploads\/audio\/[a-zA-Z0-9_.\-]+\.(mp3|wav|m4a|ogg|webm|aac)$/i.test(cleanUrl)) {
      return { ok: false, error: 'رابط الملف الصوتي غير صالح.' };
    }
    const cleanLabel = String(payload.label || '').trim().slice(0, 32);
    if (!cleanLabel) {
      return { ok: false, error: 'يرجى كتابة اسم للمؤثر الصوتي.' };
    }
    const allowedCats: SoundboardCategory[] = ['welcome', 'applause', 'reaction', 'events'];
    const category: SoundboardCategory = allowedCats.includes(payload.category)
      ? payload.category
      : 'welcome';
    const current = Array.isArray(room.customSounds) ? room.customSounds : [];
    if (current.length >= 12) {
      return { ok: false, error: 'الحد الأقصى 12 صوتاً مخصصاً لكل غرفة. احذف صوتاً لإضافة غيره.' };
    }
    const user = this.data.users[actorUid];
    const sound: RoomCustomSound = {
      id: `csnd_${Date.now()}_${randomBytes(3).toString('hex')}`,
      label: cleanLabel,
      category,
      emoji:
        String(payload.emoji || '').trim().slice(0, 8) ||
        (category === 'applause' ? '👏' : category === 'reaction' ? '🎉' : category === 'events' ? '🔔' : '👑'),
      audioUrl: cleanUrl,
      uploadedByUid: actorUid,
      uploadedByName: user?.displayName || 'المالك',
      createdAt: Date.now(),
    };
    room.customSounds = [...current, sound];
    this.scheduleSave();
    return { ok: true, sound, room: this.getRoom(roomId) };
  }

  removeRoomCustomSound(
    roomId: string,
    actorUid: string,
    soundId: string
  ): { ok: boolean; removed?: RoomCustomSound; room?: VoiceRoom; error?: string } {
    const room = this.data.rooms[roomId];
    if (!room) return { ok: false, error: 'الغرفة غير موجودة.' };
    if (!this.canManageRoomEvent(room, actorUid)) {
      return {
        ok: false,
        error: 'حذف الأصوات المخصصة متاح فقط لمالك الغرفة والمشرفين المعينين.',
      };
    }
    const current = Array.isArray(room.customSounds) ? room.customSounds : [];
    const target = current.find((s) => s.id === soundId);
    if (!target) {
      return { ok: false, error: 'الصوت غير موجود.' };
    }
    room.customSounds = current.filter((s) => s.id !== soundId);
    this.scheduleSave();
    return { ok: true, removed: target, room: this.getRoom(roomId) };
  }

  /* ==================== SOCIAL FEED, STORIES & FEED GIFTS ==================== */

  private enrichFeedComment(comment: FeedComment): FeedComment {
    const author = this.data.users[comment.authorUid];
    if (!author) return comment;
    return {
      ...comment,
      authorName: author.displayName || comment.authorName,
      authorAvatar: author.avatarUrl || comment.authorAvatar,
      authorFrame: resolveEffectiveAvatarFrame(author),
      authorVerifyBadge: author.equippedVerifyBadge,
      authorIsPrimaryOwner: this.isPrimaryAdmin(author.uid),
    };
  }

  private isAcceptedFriend(uidA: string, uidB: string): boolean {
    if (!uidA || !uidB || uidA === uidB) return false;
    return this.data.friendships.some(
      (fr) =>
        fr.status === 'accepted' &&
        fr.participants.includes(uidA) &&
        fr.participants.includes(uidB)
    );
  }

  private getSavedIdsForUser(uid: string): string[] {
    if (!this.data.savedPostIdsByUser) this.data.savedPostIdsByUser = {};
    const list = this.data.savedPostIdsByUser[uid];
    return Array.isArray(list) ? list : [];
  }

  canViewFeedPost(post: FeedPost, viewerUid: string): boolean {
    if (!viewerUid) return false;
    if (post.authorUid === viewerUid || this.isPrimaryAdmin(viewerUid)) return true;
    const vis = post.visibility || 'public';
    if (vis === 'public') return true;
    if (vis === 'friends') return this.isAcceptedFriend(post.authorUid, viewerUid);
    if (vis === 'selected_friends') {
      const allowed = Array.isArray(post.allowedUids) ? post.allowedUids : [];
      return allowed.includes(viewerUid);
    }
    return false;
  }

  getFeedPostViewerUids(post: FeedPost): string[] {
    const allUids = Object.keys(this.data.users);
    return allUids.filter((u) => this.canViewFeedPost(post, u));
  }

  private normalizeVisibility(
    rawVisibility: unknown,
    rawAllowedUids: unknown,
    authorUid: string
  ): { visibility: 'public' | 'friends' | 'selected_friends'; allowedUids: string[] } {
    const vis =
      rawVisibility === 'friends' || rawVisibility === 'selected_friends'
        ? rawVisibility
        : 'public';
    if (vis !== 'selected_friends') {
      return { visibility: vis, allowedUids: [] };
    }
    const candidateList = Array.isArray(rawAllowedUids) ? rawAllowedUids : [];
    const allowedUids = Array.from(
      new Set(
        candidateList
          .map((id) => String(id || '').trim())
          .filter((id) => id && id !== authorUid && this.isAcceptedFriend(authorUid, id))
      )
    );
    return { visibility: 'selected_friends', allowedUids };
  }

  private enrichFeedPost(post: FeedPost, viewerUid?: string): FeedPost {
    const author = this.data.users[post.authorUid];
    const likeUids = Array.isArray(post.likeUids) ? post.likeUids : [];
    const comments = Array.isArray(post.comments)
      ? post.comments.map((c) => this.enrichFeedComment(c))
      : [];
    const savedIds = viewerUid ? this.getSavedIdsForUser(viewerUid) : [];
    const isAuthorOrAdmin =
      Boolean(viewerUid) && (post.authorUid === viewerUid || this.isPrimaryAdmin(viewerUid!));
    const isOfficialNews = Boolean(post.isNews || post.authorUid === SAWTNA_NEWS_UID);
    return {
      ...post,
      visibility: post.visibility || 'public',
      allowedUids: isAuthorOrAdmin
        ? Array.isArray(post.allowedUids)
          ? post.allowedUids
          : []
        : undefined,
      authorName: isOfficialNews ? SAWTNA_NEWS_NAME : author?.displayName || post.authorName,
      authorAvatar: isOfficialNews ? SAWTNA_NEWS_AVATAR : author?.avatarUrl || post.authorAvatar,
      authorFrame: isOfficialNews
        ? undefined
        : author
          ? resolveEffectiveAvatarFrame(author)
          : post.authorFrame,
      authorVerifyBadge: isOfficialNews
        ? SAWTNA_NEWS_VERIFY_BADGE
        : author?.equippedVerifyBadge ?? post.authorVerifyBadge,
      authorIsPrimaryOwner: isOfficialNews ? false : this.isPrimaryAdmin(post.authorUid),
      likeUids,
      likesCount: likeUids.length,
      likedByMe: viewerUid ? likeUids.includes(viewerUid) : false,
      savedByMe: viewerUid ? savedIds.includes(post.id) : false,
      comments,
      giftsTotal: Number(post.giftsTotal) || 0,
      giftsCount: Number(post.giftsCount) || 0,
    };
  }

  private enrichFeedStory(story: FeedStory, viewerUid?: string): FeedStory {
    const author = this.data.users[story.authorUid];
    const likeUids = Array.isArray(story.likeUids) ? story.likeUids : [];
    return {
      ...story,
      authorName: author?.displayName || story.authorName,
      authorAvatar: author?.avatarUrl || story.authorAvatar,
      authorFrame: author ? resolveEffectiveAvatarFrame(author) : story.authorFrame,
      authorVerifyBadge: author?.equippedVerifyBadge ?? story.authorVerifyBadge,
      authorIsPrimaryOwner: this.isPrimaryAdmin(story.authorUid),
      likeUids,
      likesCount: likeUids.length,
      likedByMe: viewerUid ? likeUids.includes(viewerUid) : false,
    };
  }

  private isSafeFeedMediaUrl(url: string): boolean {
    const clean = String(url || '').trim();
    return clean.startsWith('/uploads/feed/') && !clean.includes('..');
  }

  getFeedSnapshot(viewerUid: string): { posts: FeedPost[]; stories: FeedStory[] } {
    const now = Date.now();
    const rawStories = Array.isArray(this.data.feedStories) ? this.data.feedStories : [];
    const activeStories = rawStories.filter((s) => s.expiresAt > now);
    if (activeStories.length !== rawStories.length) {
      this.data.feedStories = activeStories;
      this.scheduleSave();
    }
    const rawPosts = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const viewable = rawPosts.filter(
      (p) =>
        !(p.isNews && (p.newsScope !== 'sports' || !isOriginalSportsCoverUrl(p.mediaUrl))) &&
        this.canViewFeedPost(p, viewerUid)
    );
    // Protect user posts & reels completely so news volume never crowds them out of the feed snapshot
    const userAndReelPosts = viewable
      .filter((p) => !p.isNews)
      .sort((a, b) => b.createdAt - a.createdAt);
    const reelsAndVideos = userAndReelPosts.filter(
      (p) => p.mediaKind === 'reel' || p.mediaKind === 'video'
    );
    const otherUserPosts = userAndReelPosts.filter(
      (p) => p.mediaKind !== 'reel' && p.mediaKind !== 'video'
    );
    const protectedUserPosts = [...reelsAndVideos, ...otherUserPosts.slice(0, Math.max(0, 220 - reelsAndVideos.length))];
    const sportsNewsPosts = viewable
      .filter((p) => Boolean(p.isNews) && p.newsScope === 'sports')
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20);

    return {
      posts: [...protectedUserPosts, ...sportsNewsPosts]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((p) => this.enrichFeedPost(p, viewerUid)),
      stories: activeStories
        .slice()
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 80)
        .map((s) => this.enrichFeedStory(s, viewerUid)),
    };
  }

  createFeedPost(
    uid: string,
    payload: {
      mediaKind: FeedMediaKind;
      mediaUrl: string;
      caption?: string;
      visibility?: 'public' | 'friends' | 'selected_friends';
      allowedUids?: string[];
      isVideoSummary?: boolean;
      originalVideoDurationSec?: number;
    }
  ): { ok: boolean; post?: FeedPost; viewerUids?: string[]; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) {
      return { ok: false, error: 'حسابك غير مصرح له بالنشر.' };
    }
    if (!this.isSafeFeedMediaUrl(payload.mediaUrl)) {
      return { ok: false, error: 'رابط الملف غير صالح. يرجى رفع صورة أو فيديو من جهازك.' };
    }
    const mediaKind: FeedMediaKind =
      payload.mediaKind === 'reel' || payload.mediaKind === 'video' ? payload.mediaKind : 'image';
    const caption = String(payload.caption || '').trim().slice(0, 600);
    const { visibility, allowedUids } = this.normalizeVisibility(
      payload.visibility,
      payload.allowedUids,
      uid
    );
    const isVideoSummary = Boolean(payload.isVideoSummary) && mediaKind === 'image';
    const originalVideoDurationSec =
      isVideoSummary && Number.isFinite(payload.originalVideoDurationSec) && (payload.originalVideoDurationSec ?? 0) > 0
        ? Math.round(payload.originalVideoDurationSec!)
        : undefined;
    const post: FeedPost = {
      id: `post_${Date.now()}_${randomBytes(3).toString('hex')}`,
      authorUid: uid,
      authorName: user.displayName,
      authorAvatar: user.avatarUrl,
      authorFrame: resolveEffectiveAvatarFrame(user),
      authorVerifyBadge: user.equippedVerifyBadge,
      authorIsPrimaryOwner: this.isPrimaryAdmin(uid),
      mediaKind,
      mediaUrl: payload.mediaUrl.trim(),
      caption,
      visibility,
      allowedUids,
      likeUids: [],
      comments: [],
      giftsTotal: 0,
      giftsCount: 0,
      createdAt: Date.now(),
      ...(isVideoSummary ? { isVideoSummary: true, originalVideoDurationSec } : {}),
    };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const mergedPosts = [post, ...list];
    const keptUserPosts = mergedPosts.filter((p) => !p.isNews).slice(0, 460);
    const keptSportsNews = mergedPosts
      .filter((p) => Boolean(p.isNews) && p.newsScope === 'sports')
      .slice(0, Math.max(0, Math.min(40, 500 - keptUserPosts.length)));
    this.data.feedPosts = [...keptUserPosts, ...keptSportsNews].sort(
      (a, b) => b.createdAt - a.createdAt
    );
    this.recordUserActivity(uid, 'feed_post', 1);
    this.awardUserXp(uid, 25);
    this.persistNow();
    return {
      ok: true,
      post: this.enrichFeedPost(post, uid),
      viewerUids: this.getFeedPostViewerUids(post),
    };
  }

  getExistingNewsKeys(): Set<string> {
    const keys = new Set<string>();
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    for (const p of list) {
      if (p.newsExternalKey) keys.add(p.newsExternalKey);
    }
    return keys;
  }

  getLatestNewsPostTimestamp(): number {
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    let latest = 0;
    for (const p of list) {
      if (p.isNews && p.createdAt > latest) latest = p.createdAt;
    }
    return latest;
  }

  hasImagelessNewsPosts(): boolean {
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    return list.some(
      (p) => p.isNews && !isOriginalSportsCoverUrl(p.mediaUrl)
    );
  }

  pruneImagelessNewsPosts(): string[] {
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const removedIds: string[] = [];
    const kept = list.filter((p) => {
      // Remove any news post still pointing to an external/missing publisher image
      const badNewsImage = p.isNews && !isOriginalSportsCoverUrl(p.mediaUrl);
      if (badNewsImage) {
        removedIds.push(p.id);
        return false;
      }
      return true;
    });
    if (removedIds.length > 0) {
      this.data.feedPosts = kept;
      this.persistNow();
    }
    return removedIds;
  }

  pruneNonSportsNewsPosts(): string[] {
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const removedIds: string[] = [];
    const kept = list.filter((p) => {
      if (p.isNews && p.newsScope !== 'sports') {
        removedIds.push(p.id);
        return false;
      }
      return true;
    });
    if (removedIds.length > 0) {
      this.data.feedPosts = kept;
      this.persistNow();
    }
    return removedIds;
  }

  createNewsBatch(items: NewsFeedItem[]): FeedPost[] {
    // Only store sports news that have been rewritten & use original Sawtna local artwork
    const sportsOnlyItems = items.filter(
      (i) => i.scope === 'sports' && i.rewritten === true && isOriginalSportsCoverUrl(i.imageUrl)
    );
    if (!sportsOnlyItems.length) return [];
    const existingList = Array.isArray(this.data.feedPosts) ? [...this.data.feedPosts] : [];
    const existingKeys = new Set<string>();
    const existingUrls = new Set<string>();
    const existingTitles = new Set<string>();
    for (const p of existingList) {
      if (p.newsExternalKey) existingKeys.add(p.newsExternalKey);
      if (p.newsSourceUrl) {
        existingUrls.add(p.newsSourceUrl.trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, ''));
      }
      if (p.newsTitle) {
        existingTitles.add(p.newsTitle.trim().toLowerCase().replace(/\s+/g, ' '));
      }
    }

    const created: FeedPost[] = [];
    const baseNow = Date.now();
    sportsOnlyItems.forEach((item, idx) => {
      const cleanUrl = (item.sourceUrl || '').trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
      const cleanTitle = (item.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!cleanTitle) return;
      if (existingKeys.has(item.externalKey)) return;
      if (cleanUrl && existingUrls.has(cleanUrl)) return;
      if (existingTitles.has(cleanTitle)) return;

      existingKeys.add(item.externalKey);
      if (cleanUrl) existingUrls.add(cleanUrl);
      existingTitles.add(cleanTitle);

      // Keep timestamps cleanly ordered inside the batch while never drifting far into the future
      const publishedAt =
        item.publishedAt > 0 && item.publishedAt <= baseNow + 60_000
          ? item.publishedAt
          : baseNow - (items.length - idx) * 1000;

      const post: FeedPost = {
        id: `news_${baseNow}_${randomBytes(3).toString('hex')}`,
        authorUid: SAWTNA_NEWS_UID,
        authorName: SAWTNA_NEWS_NAME,
        authorAvatar: SAWTNA_NEWS_AVATAR,
        authorVerifyBadge: SAWTNA_NEWS_VERIFY_BADGE,
        authorIsPrimaryOwner: false,
        mediaKind: 'image',
        mediaUrl: item.imageUrl || '',
        caption: item.summary || '',
        visibility: 'public',
        allowedUids: [],
        likeUids: [],
        comments: [],
        giftsTotal: 0,
        giftsCount: 0,
        createdAt: publishedAt,
        isNews: true,
        newsScope: item.scope,
        newsSourceName: item.sourceName,
        newsSourceUrl: item.sourceUrl || undefined,
        newsTitle: item.title,
        newsExternalKey: item.externalKey,
      };
      created.push(post);
    });

    if (created.length === 0) return [];

    // Keep total list capped at 500 posts, strongly prioritizing user posts & reels while capping sports news at 40
    const merged = [...created, ...existingList].sort((a, b) => b.createdAt - a.createdAt);
    const userPosts = merged.filter((p) => !p.isNews).slice(0, 460);
    const newsPosts = merged
      .filter((p) => Boolean(p.isNews) && p.newsScope === 'sports')
      .slice(0, Math.max(0, Math.min(40, 500 - userPosts.length)));
    this.data.feedPosts = [...userPosts, ...newsPosts].sort(
      (a, b) => b.createdAt - a.createdAt
    );
    this.persistNow();

    return created.map((p) => this.enrichFeedPost(p));
  }

  updateFeedPostPrivacy(
    uid: string,
    postId: string,
    rawVisibility: 'public' | 'friends' | 'selected_friends',
    rawAllowedUids?: string[]
  ): { ok: boolean; post?: FeedPost; prevViewerUids?: string[]; nextViewerUids?: string[]; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const target = list.find((p) => p.id === postId);
    if (!target) return { ok: false, error: 'المنشور غير موجود.' };
    if (target.authorUid !== uid && !this.isPrimaryAdmin(uid)) {
      return { ok: false, error: 'يمكنك تعديل خصوصية منشوراتك فقط.' };
    }
    const prevViewerUids = this.getFeedPostViewerUids(target);
    const { visibility, allowedUids } = this.normalizeVisibility(
      rawVisibility,
      rawAllowedUids,
      target.authorUid
    );
    target.visibility = visibility;
    target.allowedUids = allowedUids;
    const nextViewerUids = this.getFeedPostViewerUids(target);
    this.persistNow();
    return {
      ok: true,
      post: this.enrichFeedPost(target, uid),
      prevViewerUids,
      nextViewerUids,
    };
  }

  toggleSaveFeedPost(
    uid: string,
    postId: string
  ): { ok: boolean; saved?: boolean; savedPostIds?: string[]; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'غير مصرح لك بحفظ المنشورات.' };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const target = list.find((p) => p.id === postId);
    if (!target || !this.canViewFeedPost(target, uid)) {
      return { ok: false, error: 'المنشور غير موجود أو غير متاح لك.' };
    }
    if (!this.data.savedPostIdsByUser) this.data.savedPostIdsByUser = {};
    const current = this.getSavedIdsForUser(uid);
    let saved = false;
    let next: string[];
    if (current.includes(postId)) {
      next = current.filter((id) => id !== postId);
      saved = false;
    } else {
      next = [postId, ...current].slice(0, 300);
      saved = true;
    }
    this.data.savedPostIdsByUser[uid] = next;
    this.persistNow();
    return { ok: true, saved, savedPostIds: next };
  }

  getSavedFeedPosts(uid: string): FeedPost[] {
    const savedIds = this.getSavedIdsForUser(uid);
    if (savedIds.length === 0) return [];
    const rawPosts = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const byId = new Map<string, FeedPost>();
    for (const p of rawPosts) {
      if (this.canViewFeedPost(p, uid)) {
        byId.set(p.id, p);
      }
    }
    return savedIds
      .map((id) => byId.get(id))
      .filter((p): p is FeedPost => Boolean(p))
      .map((p) => this.enrichFeedPost(p, uid));
  }

  deleteFeedPost(
    uid: string,
    postId: string
  ): { ok: boolean; deletedUrl?: string; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const target = list.find((p) => p.id === postId);
    if (!target) return { ok: false, error: 'المنشور غير موجود.' };
    if (target.authorUid !== uid && !user.isAdmin && !this.isPrimaryAdmin(uid)) {
      return { ok: false, error: 'لا تملك صلاحية حذف هذا المنشور.' };
    }
    this.data.feedPosts = list.filter((p) => p.id !== postId);
    if (this.data.savedPostIdsByUser) {
      for (const ownerKey of Object.keys(this.data.savedPostIdsByUser)) {
        const savedList = this.data.savedPostIdsByUser[ownerKey];
        if (Array.isArray(savedList) && savedList.includes(postId)) {
          this.data.savedPostIdsByUser[ownerKey] = savedList.filter((id) => id !== postId);
        }
      }
    }
    this.persistNow();
    return { ok: true, deletedUrl: target.mediaUrl };
  }

  toggleFeedPostLike(
    uid: string,
    postId: string
  ): { ok: boolean; post?: FeedPost; notification?: AppNotification; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'غير مصرح لك بالتفاعل.' };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const target = list.find((p) => p.id === postId);
    if (!target) return { ok: false, error: 'المنشور غير موجود.' };
    if (!this.canViewFeedPost(target, uid)) {
      return { ok: false, error: 'ليس لديك صلاحية التفاعل مع هذا المنشور.' };
    }
    const likes = Array.isArray(target.likeUids) ? target.likeUids : [];
    let notification: AppNotification | undefined;
    if (likes.includes(uid)) {
      target.likeUids = likes.filter((id) => id !== uid);
    } else {
      target.likeUids = [...likes, uid];
      if (target.authorUid !== uid && this.data.users[target.authorUid]) {
        const mediaLabel =
          target.mediaKind === 'reel'
            ? 'الريلز'
            : target.mediaKind === 'video'
              ? 'الفيديو'
              : 'منشورك';
        notification = this.pushNotification(target.authorUid, {
          type: 'system',
          title: `أُعجب ${user.displayName} بـ${mediaLabel}`,
          body: target.caption ? `«${target.caption.slice(0, 70)}»` : `تفاعل بإعجاب مع ${mediaLabel}`,
          fromUid: uid,
          fromName: user.displayName,
          postId: target.id,
          targetTab: 'feed',
        });
      }
      this.recordUserActivity(uid, 'feed_interact', 1);
      this.awardUserXp(uid, 4);
    }
    this.persistNow();
    return { ok: true, post: this.enrichFeedPost(target, uid), notification };
  }

  addFeedComment(
    uid: string,
    postId: string,
    rawText: string
  ): { ok: boolean; post?: FeedPost; comment?: FeedComment; notification?: AppNotification; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'حسابك غير مصرح له بالتعليق.' };
    const text = String(rawText || '').trim().slice(0, 320);
    if (!text) return { ok: false, error: 'يرجى كتابة نص التعليق.' };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const target = list.find((p) => p.id === postId);
    if (!target) return { ok: false, error: 'المنشور غير موجود.' };
    const comment: FeedComment = {
      id: `cmt_${Date.now()}_${randomBytes(3).toString('hex')}`,
      authorUid: uid,
      authorName: user.displayName,
      authorAvatar: user.avatarUrl,
      authorFrame: resolveEffectiveAvatarFrame(user),
      authorVerifyBadge: user.equippedVerifyBadge,
      authorIsPrimaryOwner: this.isPrimaryAdmin(uid),
      text,
      createdAt: Date.now(),
    };
    const comments = Array.isArray(target.comments) ? target.comments : [];
    target.comments = [...comments, comment].slice(-200);
    let notification: AppNotification | undefined;
    if (target.authorUid !== uid && this.data.users[target.authorUid]) {
      const mediaLabel =
        target.mediaKind === 'reel'
          ? 'الريلز الخاص بك'
          : target.mediaKind === 'video'
            ? 'الفيديو الخاص بك'
            : 'منشورك';
      notification = this.pushNotification(target.authorUid, {
        type: 'system',
        title: `علّق ${user.displayName} على ${mediaLabel}`,
        body: text.slice(0, 90),
        fromUid: uid,
        fromName: user.displayName,
        postId: target.id,
        commentId: comment.id,
        targetTab: 'feed',
      });
    }
    this.recordUserActivity(uid, 'feed_interact', 1);
    this.awardUserXp(uid, 8);
    this.persistNow();
    return { ok: true, post: this.enrichFeedPost(target, uid), comment, notification };
  }

  deleteFeedComment(
    uid: string,
    postId: string,
    commentId: string
  ): { ok: boolean; post?: FeedPost; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
    const target = list.find((p) => p.id === postId);
    if (!target) return { ok: false, error: 'المنشور غير موجود.' };
    const comments = Array.isArray(target.comments) ? target.comments : [];
    const comment = comments.find((c) => c.id === commentId);
    if (!comment) return { ok: false, error: 'التعليق غير موجود.' };
    const canDelete =
      comment.authorUid === uid ||
      target.authorUid === uid ||
      user.isAdmin ||
      this.isPrimaryAdmin(uid);
    if (!canDelete) return { ok: false, error: 'لا تملك صلاحية حذف هذا التعليق.' };
    target.comments = comments.filter((c) => c.id !== commentId);
    this.persistNow();
    return { ok: true, post: this.enrichFeedPost(target, uid) };
  }

  createFeedStory(
    uid: string,
    payload: {
      mediaKind: 'image' | 'video';
      mediaUrl: string;
      caption?: string;
      isVideoSummary?: boolean;
      originalVideoDurationSec?: number;
    }
  ): { ok: boolean; story?: FeedStory; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'حسابك غير مصرح له بنشر ستوري.' };
    if (!this.isSafeFeedMediaUrl(payload.mediaUrl)) {
      return { ok: false, error: 'رابط الملف غير صالح. يرجى رفع صورة أو فيديو من جهازك.' };
    }
    const isVideoSummary = Boolean(payload.isVideoSummary) && payload.mediaKind !== 'video';
    const originalVideoDurationSec =
      isVideoSummary && Number.isFinite(payload.originalVideoDurationSec) && (payload.originalVideoDurationSec ?? 0) > 0
        ? Math.round(payload.originalVideoDurationSec!)
        : undefined;
    const now = Date.now();
    const story: FeedStory = {
      id: `story_${now}_${randomBytes(3).toString('hex')}`,
      authorUid: uid,
      authorName: user.displayName,
      authorAvatar: user.avatarUrl,
      authorFrame: resolveEffectiveAvatarFrame(user),
      authorVerifyBadge: user.equippedVerifyBadge,
      authorIsPrimaryOwner: this.isPrimaryAdmin(uid),
      mediaKind: payload.mediaKind === 'video' ? 'video' : 'image',
      mediaUrl: payload.mediaUrl.trim(),
      caption: String(payload.caption || '').trim().slice(0, 180),
      likeUids: [],
      createdAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000,
      ...(isVideoSummary ? { isVideoSummary: true, originalVideoDurationSec } : {}),
    };
    const list = (Array.isArray(this.data.feedStories) ? this.data.feedStories : []).filter(
      (s) => s.expiresAt > now
    );
    this.data.feedStories = [story, ...list].slice(0, 120);
    this.recordUserActivity(uid, 'feed_post', 1);
    this.awardUserXp(uid, 15);
    this.persistNow();
    return { ok: true, story: this.enrichFeedStory(story, uid) };
  }

  toggleFeedStoryLike(
    uid: string,
    storyId: string
  ): { ok: boolean; story?: FeedStory; notification?: AppNotification; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'حسابك غير مصرح له بالتفاعل.' };
    const now = Date.now();
    const list = Array.isArray(this.data.feedStories) ? this.data.feedStories : [];
    const target = list.find((s) => s.id === storyId && s.expiresAt > now);
    if (!target) return { ok: false, error: 'الستوري غير موجود أو منتهي.' };
    const likes = Array.isArray(target.likeUids) ? [...target.likeUids] : [];
    let notification: AppNotification | undefined;
    if (likes.includes(uid)) {
      target.likeUids = likes.filter((id) => id !== uid);
    } else {
      target.likeUids = [...likes, uid];
      if (target.authorUid !== uid && this.data.users[target.authorUid]) {
        notification = this.pushNotification(target.authorUid, {
          type: 'system',
          title: `أُعجب ${user.displayName} بقصتك`,
          body: target.caption ? `«${target.caption.slice(0, 60)}»` : 'تفاعل بإعجاب مع قصتك المنشورة',
          fromUid: uid,
          fromName: user.displayName,
          storyId: target.id,
          targetTab: 'feed',
        });
      }
      this.recordUserActivity(uid, 'feed_interact', 1);
      this.awardUserXp(uid, 3);
    }
    this.persistNow();
    return { ok: true, story: this.enrichFeedStory(target, uid), notification };
  }

  replyToFeedStory(
    uid: string,
    storyId: string,
    rawText: string
  ): { ok: boolean; message?: DirectMessage; notification?: AppNotification; error?: string } {
    const user = this.data.users[uid];
    if (!user || user.isBanned) return { ok: false, error: 'حسابك غير مصرح له بالتعليق.' };
    const cleanText = String(rawText || '').trim().slice(0, 320);
    if (!cleanText) return { ok: false, error: 'يرجى كتابة تعليقك على القصة.' };
    const now = Date.now();
    const list = Array.isArray(this.data.feedStories) ? this.data.feedStories : [];
    const target = list.find((s) => s.id === storyId && s.expiresAt > now);
    if (!target) return { ok: false, error: 'القصة غير موجودة أو انتهت مدتها.' };
    if (target.authorUid === uid) {
      return { ok: false, error: 'لا يمكنك إرسال رد خاص على قصتك.' };
    }
    if (this.isBlockedEitherWay(uid, target.authorUid)) {
      return { ok: false, error: 'لا يمكن مراسلة صاحب القصة بسبب وجود حظر.' };
    }
    const captionSnippet = target.caption ? ` («${target.caption.slice(0, 45)}»)` : '';
    const msg: DirectMessage = {
      id: `dm_${now}_${randomBytes(3).toString('hex')}`,
      friendUid: target.authorUid,
      senderUid: uid,
      senderName: user.displayName,
      senderChatFrame: user.equippedChatFrame,
      text: `↩ تعليق على قصتك${captionSnippet}: ${cleanText}`,
      createdAt: now,
    };
    this.data.directMessages.push(msg);
    if (this.data.directMessages.length > 600) {
      this.data.directMessages = this.data.directMessages.slice(-600);
    }
    const notification = this.pushNotification(target.authorUid, {
      type: 'message',
      title: `علّق ${user.displayName} على قصتك`,
      body: cleanText.slice(0, 90),
      fromUid: uid,
      fromName: user.displayName,
      storyId: target.id,
      targetTab: 'friends',
    });
    this.recordUserActivity(uid, 'feed_interact', 1);
    this.awardUserXp(uid, 5);
    this.persistNow();
    return { ok: true, message: msg, notification };
  }

  deleteFeedStory(
    uid: string,
    storyId: string
  ): { ok: boolean; deletedUrl?: string; error?: string } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    const list = Array.isArray(this.data.feedStories) ? this.data.feedStories : [];
    const target = list.find((s) => s.id === storyId);
    if (!target) return { ok: false, error: 'الستوري غير موجود.' };
    if (target.authorUid !== uid && !user.isAdmin && !this.isPrimaryAdmin(uid)) {
      return { ok: false, error: 'لا تملك صلاحية حذف هذا الستوري.' };
    }
    this.data.feedStories = list.filter((s) => s.id !== storyId);
    this.persistNow();
    return { ok: true, deletedUrl: target.mediaUrl };
  }

  sendFeedGift(payload: {
    senderUid: string;
    recipientUid: string;
    giftId: string;
    quantity: number;
    postId?: string;
    storyId?: string;
  }): {
    ok: boolean;
    sender?: UserProfile;
    recipient?: UserProfile;
    post?: FeedPost;
    gift?: GiftItem;
    totalCost?: number;
    notification?: AppNotification;
    error?: string;
  } {
    const sender = this.data.users[payload.senderUid];
    if (!sender || sender.isBanned) return { ok: false, error: 'حسابك غير مصرح له بإرسال الهدايا.' };
    const recipient = this.data.users[payload.recipientUid];
    if (!recipient) return { ok: false, error: 'صاحب المنشور غير موجود.' };
    if (sender.uid === recipient.uid) {
      return { ok: false, error: 'لا يمكنك إرسال هدية لنفسك.' };
    }
    const gift = this.data.giftCatalog.find((g) => g.id === payload.giftId && g.enabled !== false);
    if (!gift) return { ok: false, error: 'الهدية غير متاحة حالياً.' };
    if (!Number.isSafeInteger(gift.price) || gift.price < 0) {
      return { ok: false, error: 'سعر الهدية غير صالح.' };
    }
    const qty = Number(payload.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return { ok: false, error: 'الكمية يجب أن تكون بين 1 و 99.' };
    }
    const totalCost = Math.floor(gift.price) * qty;
    if (!Number.isSafeInteger(totalCost) || totalCost < 0) {
      return { ok: false, error: 'قيمة العملية المالية غير صالحة.' };
    }
    const giftCurrency: CurrencyType = gift.currency === 'gems' ? 'gems' : 'coins';
    const recipientShare = Math.floor(totalCost / 3);
    const unitLabel = giftCurrency === 'gems' ? 'جوهرة' : 'ذهب';
    const isUnlimited = this.isPrimaryAdmin(sender.uid);
    if (!isUnlimited) {
      if (giftCurrency === 'gems') {
        const senderGems = Math.max(0, Math.floor(Number(sender.gems) || 0));
        if (senderGems < totalCost) {
          return { ok: false, error: 'رصيد الجواهر لا يكفي لإرسال هذه الهدية.' };
        }
        sender.gems = Math.max(0, senderGems - totalCost);
      } else {
        const senderCoins = Math.max(0, Math.floor(Number(sender.coins) || 0));
        if (senderCoins < totalCost) {
          return { ok: false, error: 'رصيد الذهب لا يكفي لإرسال هذه الهدية.' };
        }
        sender.coins = Math.max(0, senderCoins - totalCost);
      }
    }
    sender.totalGiftsSent = (Number(sender.totalGiftsSent) || 0) + totalCost;
    this.awardUserXp(sender.uid, Math.min(50000, Math.max(1, Math.round(totalCost * 0.35))));
    this.recordUserActivity(sender.uid, 'gift_sent', 1);
    if (giftCurrency === 'gems') {
      recipient.gems = Math.max(0, Math.floor((Number(recipient.gems) || 0) + recipientShare));
    } else {
      recipient.coins = Math.max(0, Math.floor((Number(recipient.coins) || 0) + recipientShare));
    }
    recipient.totalGiftsReceived = (Number(recipient.totalGiftsReceived) || 0) + recipientShare;
    this.recordUserActivity(recipient.uid, 'gift_received', 1);

    const label = payload.storyId ? 'ستوري' : 'منشور';
    this.appendWalletTx(sender.uid, {
      currency: giftCurrency,
      kind: 'gift_sent',
      title: `هدية ${gift.name} ×${qty} (${unitLabel}) على ${label} ${recipient.displayName}`,
      amount: isUnlimited ? 0 : -totalCost,
      balanceAfter: giftCurrency === 'gems' ? sender.gems : sender.coins,
      counterpartyName: recipient.displayName,
    });
    this.appendWalletTx(recipient.uid, {
      currency: giftCurrency,
      kind: 'gift_received',
      title: `استلمت حصة هدية (÷3) ${gift.name} ×${qty} (${unitLabel}) على ${label}ك من ${sender.displayName}`,
      amount: recipientShare,
      balanceAfter: giftCurrency === 'gems' ? recipient.gems : recipient.coins,
      counterpartyName: sender.displayName,
    });

    let updatedPost: FeedPost | undefined;
    if (payload.postId) {
      const list = Array.isArray(this.data.feedPosts) ? this.data.feedPosts : [];
      const post = list.find((p) => p.id === payload.postId);
      if (post) {
        post.giftsTotal = (Number(post.giftsTotal) || 0) + totalCost;
        post.giftsCount = (Number(post.giftsCount) || 0) + qty;
        updatedPost = this.enrichFeedPost(post, sender.uid);
      }
    }

    const notification = this.pushNotification(recipient.uid, {
      type: 'gift',
      title: `أرسل لك ${sender.displayName} هدية ${gift.name} ×${qty}!`,
      body: `على ${label}ك وحصلت على ${recipientShare.toLocaleString('en-US')} ${unitLabel} (ثلث القيمة)`,
      fromUid: sender.uid,
      fromName: sender.displayName,
      postId: payload.postId,
      storyId: payload.storyId,
      targetTab: 'feed',
    });

    this.persistNow();
    return {
      ok: true,
      sender: this.decorateUser(sender),
      recipient: this.decorateUser(recipient),
      post: updatedPost,
      gift,
      totalCost,
      notification,
    };
  }

  // ==================== GEMS, AGENTS, CODES & AUDIT ====================

  private ensureGemsAgentsStores() {
    if (!this.data.agentsById) this.data.agentsById = {};
    if (!this.data.gemCodesById) this.data.gemCodesById = {};
    if (!this.data.agentLedgerByAgentId) this.data.agentLedgerByAgentId = {};
  }

  private findAgentByUid(uid: string): AgentProfile | undefined {
    this.ensureGemsAgentsStores();
    return Object.values(this.data.agentsById!).find((a) => a.uid === uid);
  }

  private findAgentByCode(rawCode: string): AgentProfile | undefined {
    this.ensureGemsAgentsStores();
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return undefined;
    return Object.values(this.data.agentsById!).find(
      (a) => a.agentCode.trim().toUpperCase() === clean
    );
  }

  private generateUniqueAgentCode(): string {
    this.ensureGemsAgentsStores();
    const used = new Set(
      Object.values(this.data.agentsById!).map((a) => a.agentCode.toUpperCase())
    );
    let idx = Object.keys(this.data.agentsById!).length + 101;
    while (used.has(`AG-${idx}`)) idx += 1;
    return `AG-${idx}`;
  }

  private generateUniqueRechargeCode(): string {
    this.ensureGemsAgentsStores();
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const existing = new Set(
      Object.values(this.data.gemCodesById!).map((c) => c.code.toUpperCase())
    );
    for (let attempt = 0; attempt < 25; attempt++) {
      let partA = '';
      let partB = '';
      for (let i = 0; i < 4; i++) {
        partA += alphabet[randomInt(0, alphabet.length)];
        partB += alphabet[randomInt(0, alphabet.length)];
      }
      const code = `SWTN-${partA}-${partB}`;
      if (!existing.has(code)) return code;
    }
    return `SWTN-${Date.now().toString(36).toUpperCase().slice(-8)}`;
  }

  private appendAgentLedger(
    agent: AgentProfile,
    entry: {
      kind: AgentLedgerKind;
      amount: number;
      counterpartyUid?: string;
      counterpartyName?: string;
      counterpartyCode?: string;
      rechargeCode?: string;
      note?: string;
    }
  ): AgentLedgerEntry {
    this.ensureGemsAgentsStores();
    const record: AgentLedgerEntry = {
      id: `agl_${Date.now()}_${randomBytes(3).toString('hex')}`,
      agentId: agent.id,
      agentCode: agent.agentCode,
      agentName: agent.name,
      kind: entry.kind,
      amount: entry.amount,
      balanceAfter: Math.max(0, Math.floor(Number(agent.gemsBalance) || 0)),
      counterpartyUid: entry.counterpartyUid,
      counterpartyName: entry.counterpartyName,
      counterpartyCode: entry.counterpartyCode,
      rechargeCode: entry.rechargeCode,
      note: entry.note,
      createdAt: Date.now(),
    };
    const list = this.data.agentLedgerByAgentId![agent.id] ?? [];
    this.data.agentLedgerByAgentId![agent.id] = [record, ...list].slice(0, 300);
    return record;
  }

  private resolveUserByQuery(query: string): UserProfile | undefined {
    const clean = String(query || '').trim();
    if (!clean) return undefined;
    if (this.data.users[clean]) return this.data.users[clean];

    const lower = clean.toLowerCase();
    const upper = clean.toUpperCase();
    const byAgent = this.findAgentByCode(upper);
    if (byAgent && this.data.users[byAgent.uid]) {
      return this.data.users[byAgent.uid];
    }

    const strippedCode = clean.replace(/^#/, '').trim();
    for (const u of Object.values(this.data.users)) {
      if (u.userCode && String(u.userCode).trim() === strippedCode) return u;
      if (u.handle && u.handle.toLowerCase() === lower) return u;
      if (u.handle && `@${u.handle.replace(/^@/, '').toLowerCase()}` === lower) return u;
      const email = (this.data.userEmails[u.uid] || u.email || '').trim().toLowerCase();
      if (email && email === lower) return u;
    }
    return undefined;
  }

  getPublicAgents(): { agents: PublicAgentInfo[]; governorates: string[] } {
    this.ensureGemsAgentsStores();
    const agents: PublicAgentInfo[] = Object.values(this.data.agentsById!)
      .filter((a) => a.isActive)
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
      .map((a) => ({
        id: a.id,
        uid: a.uid,
        agentCode: a.agentCode,
        name: a.name,
        phone: a.phone,
        governorate: a.governorate,
        avatarUrl: a.avatarUrl,
        isActive: a.isActive,
      }));
    const governorates = Array.from(
      new Set(agents.map((a) => a.governorate.trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'ar'));
    return { agents, governorates };
  }

  lookupUserPreview(rawQuery: string): LookupUserPreview | null {
    const u = this.resolveUserByQuery(rawQuery);
    if (!u) return null;
    const agent = this.findAgentByUid(u.uid);
    const isActiveAgent = Boolean(agent && agent.isActive);
    return {
      uid: u.uid,
      userCode: u.userCode,
      displayName: u.displayName,
      handle: u.handle,
      avatarUrl: u.avatarUrl,
      isAgent: isActiveAgent,
      agentId: isActiveAgent ? agent!.id : undefined,
      agentCode: isActiveAgent ? agent!.agentCode : undefined,
      agentName: isActiveAgent ? agent!.name : undefined,
      agentGovernorate: isActiveAgent ? agent!.governorate : undefined,
    };
  }

  redeemGemCode(
    uid: string,
    rawCode: string
  ): {
    ok: boolean;
    user?: UserProfile;
    tx?: WalletTransaction;
    gemsAdded?: number;
    agentName?: string;
    code?: string;
    error?: string;
  } {
    this.ensureGemsAgentsStores();
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'الحساب غير موجود.' };
    if (user.isBanned) return { ok: false, error: 'هذا الحساب مقيد حالياً.' };

    const cleanCode = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) return { ok: false, error: 'يرجى إدخال كود الشحن.' };

    const record = Object.values(this.data.gemCodesById!).find(
      (c) => c.code.trim().toUpperCase() === cleanCode
    );
    if (!record) return { ok: false, error: 'كود الشحن غير صحيح أو غير موجود.' };
    if (record.status === 'redeemed') {
      return { ok: false, error: 'تم استخدام هذا الكود مسبقاً.' };
    }
    if (record.status === 'cancelled') {
      return { ok: false, error: 'هذا الكود ملغى ولا يمكن استخدامه.' };
    }
    if (record.expiresAt && record.expiresAt <= Date.now()) {
      return { ok: false, error: 'انتهت صلاحية هذا الكود.' };
    }

    const now = Date.now();
    record.status = 'redeemed';
    record.redeemedByUid = user.uid;
    record.redeemedByName = user.displayName;
    record.redeemedByCode = user.userCode;
    record.redeemedAt = now;

    const currentGems = Math.max(0, Math.floor(Number(user.gems) || 0));
    user.gems = currentGems + record.gemsAmount;

    const agent = this.data.agentsById![record.agentId];
    if (agent) {
      agent.totalCodesSold = (agent.totalCodesSold || 0) + record.gemsAmount;
      agent.updatedAt = now;
      this.appendAgentLedger(agent, {
        kind: 'code_sold',
        amount: 0,
        counterpartyUid: user.uid,
        counterpartyName: user.displayName,
        counterpartyCode: user.userCode,
        rechargeCode: record.code,
        note: `تفعيل كود بقيمة ${record.gemsAmount.toLocaleString('en-US')} جوهرة`,
      });
    }

    const tx = this.appendWalletTx(user.uid, {
      currency: 'gems',
      kind: 'gem_code_redeem',
      title: `شحن جواهر بكود من الوكيل ${record.agentName}`,
      amount: record.gemsAmount,
      balanceAfter: user.gems,
      agentId: record.agentId,
      agentCode: record.agentCode,
      agentName: record.agentName,
      rechargeCode: record.code,
      grossAmount: record.gemsAmount,
      feeAmount: 0,
    });

    this.pushNotification(user.uid, {
      type: 'system',
      title: `تم شحن ${record.gemsAmount.toLocaleString('en-US')} جوهرة`,
      body: `بواسطة كود ${record.code} من الوكيل ${record.agentName}`,
    });

    this.persistNow();
    return {
      ok: true,
      user: this.decorateUser(user),
      tx,
      gemsAdded: record.gemsAmount,
      agentName: record.agentName,
      code: record.code,
    };
  }

  transferGems(
    senderUid: string,
    targetIdentifier: string,
    rawAmount: number,
    rawNote?: string
  ): {
    ok: boolean;
    sender?: UserProfile;
    recipient?: UserProfile;
    agent?: AgentProfile;
    isToAgent?: boolean;
    grossAmount?: number;
    feeAmount?: number;
    netAmount?: number;
    tx?: WalletTransaction;
    error?: string;
  } {
    this.ensureGemsAgentsStores();
    const sender = this.data.users[senderUid];
    if (!sender) return { ok: false, error: 'حساب المرسل غير موجود.' };
    if (sender.isBanned) return { ok: false, error: 'هذا الحساب مقيد حالياً.' };

    const amount = Math.floor(Number(rawAmount));
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 10_000_000) {
      return { ok: false, error: 'أدخل كمية جواهر صحيحة أكبر من صفر.' };
    }

    const recipient = this.resolveUserByQuery(targetIdentifier);
    if (!recipient) {
      return { ok: false, error: 'لم يتم العثور على المستلم. تحقق من رمز الأيدي.' };
    }
    if (recipient.uid === sender.uid) {
      return { ok: false, error: 'لا يمكنك تحويل الجواهر إلى حسابك نفسه.' };
    }

    const senderGems = Math.max(0, Math.floor(Number(sender.gems) || 0));
    if (senderGems < amount) {
      return {
        ok: false,
        error: `رصيد الجواهر غير كافٍ. المتاح ${senderGems.toLocaleString('en-US')} جوهرة.`,
      };
    }

    const cleanNote = String(rawNote || '').trim().slice(0, 120);
    const targetAgent = this.findAgentByUid(recipient.uid);
    const isToAgent = Boolean(targetAgent && targetAgent.isActive);

    if (isToAgent && targetAgent) {
      // 0% commission when transferring to an active approved agent
      sender.gems = senderGems - amount;
      targetAgent.gemsBalance = Math.max(0, Math.floor(Number(targetAgent.gemsBalance) || 0)) + amount;
      targetAgent.totalReceivedFromUsers = (targetAgent.totalReceivedFromUsers || 0) + amount;
      targetAgent.updatedAt = Date.now();

      const tx = this.appendWalletTx(sender.uid, {
        currency: 'gems',
        kind: 'gem_transfer_to_agent',
        title: `تحويل جواهر إلى الوكيل ${targetAgent.name} (بدون عمولة)`,
        amount: -amount,
        balanceAfter: sender.gems,
        agentId: targetAgent.id,
        agentCode: targetAgent.agentCode,
        agentName: targetAgent.name,
        counterpartyUid: recipient.uid,
        counterpartyName: targetAgent.name,
        counterpartyCode: targetAgent.agentCode,
        grossAmount: amount,
        feeAmount: 0,
        note: cleanNote || undefined,
      });

      this.appendAgentLedger(targetAgent, {
        kind: 'user_transfer_in',
        amount,
        counterpartyUid: sender.uid,
        counterpartyName: sender.displayName,
        counterpartyCode: sender.userCode,
        note: cleanNote || 'تحويل وارد من مستخدم (بدون عمولة)',
      });

      this.pushNotification(recipient.uid, {
        type: 'system',
        title: `استلمت ${amount.toLocaleString('en-US')} جوهرة في رصيد الوكالة`,
        body: `من ${sender.displayName} (#${sender.userCode || ''}) بدون عمولة`,
        fromUid: sender.uid,
        fromName: sender.displayName,
      });

      this.persistNow();
      return {
        ok: true,
        sender: this.decorateUser(sender),
        recipient: this.decorateUser(recipient),
        agent: targetAgent,
        isToAgent: true,
        grossAmount: amount,
        feeAmount: 0,
        netAmount: amount,
        tx,
      };
    }

    // Regular user-to-user transfer: 10% commission deducted
    if (amount < 2) {
      return { ok: false, error: 'الحد الأدنى للتحويل بين المستخدمين هو جوهرتان.' };
    }
    const feeAmount = Math.max(1, Math.ceil(amount * 0.1));
    const netAmount = Math.max(0, amount - feeAmount);
    if (netAmount <= 0) {
      return { ok: false, error: 'المبلغ صغير جداً بعد احتساب عمولة 10%.' };
    }

    sender.gems = senderGems - amount;
    const recGems = Math.max(0, Math.floor(Number(recipient.gems) || 0));
    recipient.gems = recGems + netAmount;

    const tx = this.appendWalletTx(sender.uid, {
      currency: 'gems',
      kind: 'gem_transfer_sent',
      title: `إرسال جواهر إلى ${recipient.displayName} (عمولة 10%)`,
      amount: -amount,
      balanceAfter: sender.gems,
      counterpartyUid: recipient.uid,
      counterpartyName: recipient.displayName,
      counterpartyCode: recipient.userCode,
      grossAmount: amount,
      feeAmount,
      note: cleanNote || undefined,
    });

    this.appendWalletTx(recipient.uid, {
      currency: 'gems',
      kind: 'gem_transfer_received',
      title: `استلام جواهر من ${sender.displayName} (بعد عمولة 10%)`,
      amount: netAmount,
      balanceAfter: recipient.gems,
      counterpartyUid: sender.uid,
      counterpartyName: sender.displayName,
      counterpartyCode: sender.userCode,
      grossAmount: amount,
      feeAmount,
      note: cleanNote || undefined,
    });

    this.pushNotification(recipient.uid, {
      type: 'system',
      title: `وصلتك ${netAmount.toLocaleString('en-US')} جوهرة`,
      body: `من ${sender.displayName} (أُرسلت ${amount.toLocaleString('en-US')} · عمولة ${feeAmount.toLocaleString('en-US')})`,
      fromUid: sender.uid,
      fromName: sender.displayName,
    });

    this.persistNow();
    return {
      ok: true,
      sender: this.decorateUser(sender),
      recipient: this.decorateUser(recipient),
      isToAgent: false,
      grossAmount: amount,
      feeAmount,
      netAmount,
      tx,
    };
  }

  getAgentPortalData(uid: string): { ok: boolean; data?: AgentPortalPayload; error?: string } {
    this.ensureGemsAgentsStores();
    const agent = this.findAgentByUid(uid);
    if (!agent || !agent.isActive) {
      return { ok: false, error: 'هذا الحساب ليس وكيلاً معتمداً نشطاً.' };
    }
    const codes = Object.values(this.data.gemCodesById!)
      .filter((c) => c.agentId === agent.id)
      .sort((a, b) => b.createdAt - a.createdAt);
    const ledger = (this.data.agentLedgerByAgentId![agent.id] ?? []).slice(0, 200);
    const availableCodes = codes.filter((c) => c.status === 'available');
    const redeemedCodes = codes.filter((c) => c.status === 'redeemed');
    return {
      ok: true,
      data: {
        agent: { ...agent },
        codes,
        ledger,
        summary: {
          availableCodesCount: availableCodes.length,
          availableCodesValue: availableCodes.reduce((sum, c) => sum + c.gemsAmount, 0),
          redeemedCodesCount: redeemedCodes.length,
          redeemedCodesValue: redeemedCodes.reduce((sum, c) => sum + c.gemsAmount, 0),
          totalDirectCharged: agent.totalDirectCharged || 0,
          totalReceivedFromUsers: agent.totalReceivedFromUsers || 0,
        },
      },
    };
  }

  agentDirectChargeUser(
    actorUid: string,
    targetIdentifier: string,
    rawAmount: number,
    rawNote?: string
  ): {
    ok: boolean;
    agent?: AgentProfile;
    targetUser?: UserProfile;
    tx?: WalletTransaction;
    error?: string;
  } {
    this.ensureGemsAgentsStores();
    const agent = this.findAgentByUid(actorUid);
    if (!agent || !agent.isActive) {
      return { ok: false, error: 'غير مصرح لك بتنفيذ الشحن المباشر.' };
    }

    const amount = Math.floor(Number(rawAmount));
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 10_000_000) {
      return { ok: false, error: 'أدخل كمية جواهر صحيحة أكبر من صفر.' };
    }

    const target = this.resolveUserByQuery(targetIdentifier);
    if (!target) {
      return { ok: false, error: 'لم يتم العثور على المستخدم المطلوب شحنه.' };
    }
    if (agent.gemsBalance < amount) {
      return {
        ok: false,
        error: `رصيد الوكالة غير كافٍ. المتاح ${agent.gemsBalance.toLocaleString('en-US')} جوهرة.`,
      };
    }

    const cleanNote = String(rawNote || '').trim().slice(0, 120);
    agent.gemsBalance = Math.max(0, agent.gemsBalance - amount);
    agent.totalDirectCharged = (agent.totalDirectCharged || 0) + amount;
    agent.updatedAt = Date.now();

    const targetGems = Math.max(0, Math.floor(Number(target.gems) || 0));
    target.gems = targetGems + amount;

    this.appendAgentLedger(agent, {
      kind: 'direct_charge',
      amount: -amount,
      counterpartyUid: target.uid,
      counterpartyName: target.displayName,
      counterpartyCode: target.userCode,
      note: cleanNote || 'شحن مباشر للمستخدم',
    });

    const tx = this.appendWalletTx(target.uid, {
      currency: 'gems',
      kind: 'gem_agent_direct',
      title: `شحن مباشر من الوكيل ${agent.name}`,
      amount,
      balanceAfter: target.gems,
      agentId: agent.id,
      agentCode: agent.agentCode,
      agentName: agent.name,
      counterpartyUid: agent.uid,
      counterpartyName: agent.name,
      counterpartyCode: agent.agentCode,
      grossAmount: amount,
      feeAmount: 0,
      note: cleanNote || undefined,
    });

    this.pushNotification(target.uid, {
      type: 'system',
      title: `تم شحن حسابك بـ ${amount.toLocaleString('en-US')} جوهرة`,
      body: `شحن مباشر من الوكيل المعتمد ${agent.name} (${agent.agentCode})`,
      fromUid: agent.uid,
      fromName: agent.name,
    });

    this.persistNow();
    return {
      ok: true,
      agent: { ...agent },
      targetUser: this.decorateUser(target),
      tx,
    };
  }

  getAdminAgentsOverview(): AdminAgentsOverview {
    this.ensureGemsAgentsStores();
    const allCodes = Object.values(this.data.gemCodesById!).sort(
      (a, b) => b.createdAt - a.createdAt
    );
    const allAgents = Object.values(this.data.agentsById!)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((a) => {
        const u = this.data.users[a.uid];
        const agentCodes = allCodes.filter((c) => c.agentId === a.id);
        return {
          ...a,
          userHandle: u?.handle,
          userCode: u?.userCode,
          userEmail: this.data.userEmails[a.uid] || u?.email,
          availableCodesCount: agentCodes.filter((c) => c.status === 'available').length,
          redeemedCodesCount: agentCodes.filter((c) => c.status === 'redeemed').length,
        };
      });

    const ledger: AgentLedgerEntry[] = [];
    for (const entries of Object.values(this.data.agentLedgerByAgentId!)) {
      ledger.push(...entries);
    }
    ledger.sort((a, b) => b.createdAt - a.createdAt);

    const availableCodes = allCodes.filter((c) => c.status === 'available');
    return {
      agents: allAgents,
      codes: allCodes.slice(0, 400),
      ledger: ledger.slice(0, 300),
      totals: {
        totalAgents: allAgents.length,
        activeAgents: allAgents.filter((a) => a.isActive).length,
        totalAgentBalance: allAgents.reduce((s, a) => s + (a.gemsBalance || 0), 0),
        totalCodesAvailable: availableCodes.length,
        totalCodesAvailableValue: availableCodes.reduce((s, c) => s + c.gemsAmount, 0),
        totalCodesSoldValue: allAgents.reduce((s, a) => s + (a.totalCodesSold || 0), 0),
        totalDirectChargedValue: allAgents.reduce((s, a) => s + (a.totalDirectCharged || 0), 0),
        totalReceivedFromUsersValue: allAgents.reduce(
          (s, a) => s + (a.totalReceivedFromUsers || 0),
          0
        ),
      },
    };
  }

  adminUpsertAgent(
    actorUid: string,
    payload: {
      agentId?: string;
      userIdentifier?: string;
      name: string;
      phone: string;
      governorate: string;
      avatarUrl?: string;
      agentCode?: string;
      isActive?: boolean;
      initialBalance?: number;
    }
  ): { ok: boolean; agent?: AgentProfile; user?: UserProfile; error?: string } {
    this.ensureGemsAgentsStores();
    const name = String(payload.name || '').trim().slice(0, 60);
    const phone = String(payload.phone || '').trim().slice(0, 32);
    const governorate = String(payload.governorate || '').trim().slice(0, 40);
    const avatarUrl = String(payload.avatarUrl || '').trim().slice(0, 400);

    if (!name || !phone || !governorate) {
      return { ok: false, error: 'الاسم ورقم الهاتف والمحافظة حقول إلزامية.' };
    }

    const now = Date.now();
    if (payload.agentId && this.data.agentsById![payload.agentId]) {
      const existing = this.data.agentsById![payload.agentId];
      const requestedCode = String(payload.agentCode || existing.agentCode)
        .trim()
        .toUpperCase()
        .slice(0, 20);
      const duplicate = Object.values(this.data.agentsById!).find(
        (a) => a.id !== existing.id && a.agentCode.toUpperCase() === requestedCode
      );
      if (duplicate) {
        return { ok: false, error: 'رمز الوكيل مستخدم بالفعل لوكيل آخر.' };
      }
      existing.name = name;
      existing.phone = phone;
      existing.governorate = governorate;
      if (avatarUrl) existing.avatarUrl = avatarUrl;
      existing.agentCode = requestedCode || existing.agentCode;
      if (typeof payload.isActive === 'boolean') existing.isActive = payload.isActive;
      existing.updatedAt = now;

      const linkedUser = this.data.users[existing.uid];
      if (linkedUser) {
        linkedUser.isAgent = existing.isActive;
        linkedUser.agentId = existing.id;
      }

      this.pushAudit(actorUid, 'تعديل بيانات وكيل', `${existing.name} (${existing.agentCode})`);
      this.persistNow();
      return {
        ok: true,
        agent: { ...existing },
        user: linkedUser ? this.decorateUser(linkedUser) : undefined,
      };
    }

    const targetUser = this.resolveUserByQuery(payload.userIdentifier || '');
    if (!targetUser) {
      return { ok: false, error: 'لم يتم العثور على المستخدم لتعيينه كوكيل.' };
    }
    const alreadyAgent = this.findAgentByUid(targetUser.uid);
    if (alreadyAgent) {
      return { ok: false, error: 'هذا المستخدم معيّن كوكيل مسبقاً. يمكنك تعديل بياناته من القائمة.' };
    }

    const agentCode = payload.agentCode
      ? String(payload.agentCode).trim().toUpperCase().slice(0, 20)
      : this.generateUniqueAgentCode();
    if (this.findAgentByCode(agentCode)) {
      return { ok: false, error: 'رمز الوكيل مستخدم مسبقاً. اختر رمزاً آخر.' };
    }

    const initialBalance = Math.max(0, Math.floor(Number(payload.initialBalance) || 0));
    const id = `agent_${Date.now()}_${randomBytes(3).toString('hex')}`;
    const agent: AgentProfile = {
      id,
      uid: targetUser.uid,
      agentCode,
      name,
      phone,
      governorate,
      avatarUrl: avatarUrl || targetUser.avatarUrl,
      gemsBalance: initialBalance,
      totalCodesIssued: 0,
      totalCodesSold: 0,
      totalDirectCharged: 0,
      totalReceivedFromUsers: 0,
      isActive: payload.isActive !== false,
      createdAt: now,
      updatedAt: now,
    };

    this.data.agentsById![id] = agent;
    targetUser.isAgent = agent.isActive;
    targetUser.agentId = id;

    if (initialBalance > 0) {
      this.appendAgentLedger(agent, {
        kind: 'admin_topup',
        amount: initialBalance,
        counterpartyUid: actorUid,
        counterpartyName: this.data.users[actorUid]?.displayName || 'مدير النظام',
        note: 'رصيد افتتاحي عند تعيين الوكيل',
      });
    }

    this.pushNotification(targetUser.uid, {
      type: 'system',
      title: 'تم تعيينك كوكيل معتمد!',
      body: `رمز الوكالة: ${agent.agentCode} · يمكنك الآن فتح بوابة الوكيل من ملفك الشخصي.`,
    });

    this.pushAudit(actorUid, 'تعيين وكيل جديد', `${agent.name} (${agent.agentCode}) · ${agent.governorate}`);
    this.persistNow();
    return { ok: true, agent: { ...agent }, user: this.decorateUser(targetUser) };
  }

  adminAdjustAgentBalance(
    actorUid: string,
    agentId: string,
    rawDelta: number,
    rawNote?: string
  ): { ok: boolean; agent?: AgentProfile; entry?: AgentLedgerEntry; error?: string } {
    this.ensureGemsAgentsStores();
    const agent = this.data.agentsById![agentId];
    if (!agent) return { ok: false, error: 'الوكيل غير موجود.' };

    const delta = Math.floor(Number(rawDelta));
    if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 50_000_000) {
      return { ok: false, error: 'أدخل مبلغاً صحيحاً غير صفري.' };
    }
    if (agent.gemsBalance + delta < 0) {
      return { ok: false, error: 'لا يمكن خصم مبلغ يتجاوز رصيد الوكيل المتاح.' };
    }

    const cleanNote = String(rawNote || '').trim().slice(0, 140);
    agent.gemsBalance += delta;
    agent.updatedAt = Date.now();

    const entry = this.appendAgentLedger(agent, {
      kind: delta > 0 ? 'admin_topup' : 'admin_deduct',
      amount: delta,
      counterpartyUid: actorUid,
      counterpartyName: this.data.users[actorUid]?.displayName || 'مدير النظام',
      note: cleanNote || (delta > 0 ? 'تزويد رصيد من المدير' : 'خصم رصيد من المدير'),
    });

    this.pushNotification(agent.uid, {
      type: 'system',
      title:
        delta > 0
          ? `تم إضافة ${delta.toLocaleString('en-US')} جوهرة لرصيد الوكالة`
          : `تم خصم ${Math.abs(delta).toLocaleString('en-US')} جوهرة من رصيد الوكالة`,
      body: cleanNote || '',
    });

    this.pushAudit(
      actorUid,
      `تعديل رصيد وكيل (${delta > 0 ? `+${delta}` : delta})`,
      `${agent.name} (${agent.agentCode})${cleanNote ? ` · ${cleanNote}` : ''}`
    );
    this.persistNow();
    return { ok: true, agent: { ...agent }, entry };
  }

  adminCreateGemCodes(
    actorUid: string,
    payload: {
      agentId: string;
      gemsAmount: number;
      count: number;
      expiresInDays?: number;
      deductFromAgent?: boolean;
      note?: string;
    }
  ): { ok: boolean; codes?: GemRechargeCode[]; agent?: AgentProfile; error?: string } {
    this.ensureGemsAgentsStores();
    const agent = this.data.agentsById![payload.agentId];
    if (!agent) return { ok: false, error: 'الوكيل المختار غير موجود.' };

    const gemsAmount = Math.floor(Number(payload.gemsAmount));
    const count = Math.floor(Number(payload.count));
    if (!Number.isSafeInteger(gemsAmount) || gemsAmount <= 0 || gemsAmount > 5_000_000) {
      return { ok: false, error: 'قيمة كل كود يجب أن تكون عدداً صحيحاً موجباً.' };
    }
    if (!Number.isSafeInteger(count) || count < 1 || count > 50) {
      return { ok: false, error: 'عدد الأكواد يجب أن يكون بين 1 و 50.' };
    }

    const totalCost = gemsAmount * count;
    const deductFromAgent = payload.deductFromAgent !== false;
    if (deductFromAgent && agent.gemsBalance < totalCost) {
      return {
        ok: false,
        error: `رصيد الوكيل (${agent.gemsBalance.toLocaleString('en-US')}) غير كافٍ لخصم إجمالي الأكواد (${totalCost.toLocaleString('en-US')} جوهرة).`,
      };
    }

    const now = Date.now();
    const expiresInDays = Number(payload.expiresInDays || 0);
    const expiresAt =
      Number.isFinite(expiresInDays) && expiresInDays > 0
        ? now + Math.floor(expiresInDays) * 24 * 60 * 60 * 1000
        : undefined;
    const cleanNote = String(payload.note || '').trim().slice(0, 120);

    if (deductFromAgent) {
      agent.gemsBalance -= totalCost;
    }
    agent.totalCodesIssued = (agent.totalCodesIssued || 0) + count;
    agent.updatedAt = now;

    const created: GemRechargeCode[] = [];
    for (let i = 0; i < count; i++) {
      const codeStr = this.generateUniqueRechargeCode();
      const id = `gcode_${now}_${i}_${randomBytes(3).toString('hex')}`;
      const record: GemRechargeCode = {
        id,
        code: codeStr,
        gemsAmount,
        agentId: agent.id,
        agentCode: agent.agentCode,
        agentName: agent.name,
        deductedFromAgent: deductFromAgent,
        status: 'available',
        createdByUid: actorUid,
        createdAt: now,
        expiresAt,
        note: cleanNote || undefined,
      };
      this.data.gemCodesById![id] = record;
      created.push(record);
    }

    this.appendAgentLedger(agent, {
      kind: 'code_issued',
      amount: deductFromAgent ? -totalCost : 0,
      counterpartyUid: actorUid,
      counterpartyName: this.data.users[actorUid]?.displayName || 'مدير النظام',
      rechargeCode: created.length === 1 ? created[0].code : `${count} أكواد`,
      note: cleanNote || `إصدار ${count} كود بقيمة ${gemsAmount.toLocaleString('en-US')} جوهرة لكل كود`,
    });

    this.pushNotification(agent.uid, {
      type: 'system',
      title: `تم إضافة ${count} كود شحن جديد بلوحة الوكيل`,
      body: `قيمة كل كود: ${gemsAmount.toLocaleString('en-US')} جوهرة`,
    });

    this.pushAudit(
      actorUid,
      `إصدار ${count} كود جواهر`,
      `${agent.name} (${agent.agentCode}) · ${gemsAmount}×${count}`
    );
    this.persistNow();
    return { ok: true, codes: created, agent: { ...agent } };
  }

  adminCancelGemCode(
    actorUid: string,
    codeId: string
  ): { ok: boolean; code?: GemRechargeCode; agent?: AgentProfile; error?: string } {
    this.ensureGemsAgentsStores();
    const record = this.data.gemCodesById![codeId];
    if (!record) return { ok: false, error: 'الكود غير موجود.' };
    if (record.status !== 'available') {
      return { ok: false, error: 'يمكن إلغاء الأكواد المتاحة فقط.' };
    }

    record.status = 'cancelled';
    record.cancelledAt = Date.now();

    const agent = this.data.agentsById![record.agentId];
    if (agent && record.deductedFromAgent) {
      agent.gemsBalance += record.gemsAmount;
      agent.updatedAt = Date.now();
      this.appendAgentLedger(agent, {
        kind: 'code_cancelled_refund',
        amount: record.gemsAmount,
        counterpartyUid: actorUid,
        counterpartyName: this.data.users[actorUid]?.displayName || 'مدير النظام',
        rechargeCode: record.code,
        note: 'استرجاع رصيد كود شحن ملغى من المدير',
      });
    }

    this.pushAudit(actorUid, 'إلغاء كود شحن جواهر', `${record.code} · ${record.agentName}`);
    this.persistNow();
    return { ok: true, code: { ...record }, agent: agent ? { ...agent } : undefined };
  }

  private getWalletSourceLabel(kind: string): string {
    switch (kind) {
      case 'gift_sent':
        return 'هدايا مرسلة';
      case 'gift_received':
        return 'هدايا مستلمة';
      case 'topup':
        return 'شحن / تعبئة رصيد';
      case 'daily_reward':
        return 'مكافآت يومية ومهام';
      case 'game_reward':
        return 'مكافآت الألعاب';
      case 'theme_purchase':
        return 'شراء خلفيات غرف';
      case 'vip_purchase':
        return 'شراء باقات VIP';
      case 'cosmetic_purchase':
        return 'شراء عناصر المتجر';
      case 'admin_adjust':
        return 'تعديل مدير النظام';
      case 'gem_code_redeem':
        return 'شحن عبر كود وكيل';
      case 'gem_agent_direct':
        return 'شحن مباشر من وكيل';
      case 'gem_transfer_sent':
        return 'تحويل لمستخدم (عمولة 10%)';
      case 'gem_transfer_received':
        return 'استلام تحويل من مستخدم';
      case 'gem_transfer_to_agent':
        return 'تحويل إلى وكيل (بدون عمولة)';
      case 'gem_purchase':
        return 'مشتريات المتجر بالجواهر';
      case 'game_commission':
        return 'رسوم الطاولات (10%)';
      case 'match_vote_stake':
        return 'تصويت على مباراة (جواهر)';
      case 'match_vote_payout':
        return 'أرباح تصويت مباراة (جواهر)';
      case 'match_vote_refund':
        return 'استرجاع تصويت مباراة ملغاة';
      case 'room_league_prize':
        return 'جائزة دوري الغرف (جواهر)';
      case 'game_league_prize':
        return 'جائزة دوري الألعاب (جواهر)';
      default:
        return kind || 'حركة أخرى';
    }
  }

  getAdminUserCurrencyAudit(targetUid: string): {
    ok: boolean;
    audit?: UserCurrencyAuditResponse;
    error?: string;
  } {
    const user = this.data.users[targetUid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };

    const txs = (this.data.walletTransactionsByUser[targetUid] ?? []).slice().sort(
      (a, b) => b.createdAt - a.createdAt
    );

    const buildBreakdown = (currency: CurrencyType): UserCurrencySourceBreakdown => {
      const relevant = txs.filter((t) => (t.currency || 'coins') === currency);
      const map = new Map<string, CurrencySourceSummaryItem>();
      let totalIn = 0;
      let totalOut = 0;
      for (const tx of relevant) {
        const amt = Number(tx.amount) || 0;
        if (amt >= 0) totalIn += amt;
        else totalOut += Math.abs(amt);
        const existing = map.get(tx.kind) ?? {
          kind: tx.kind,
          label: this.getWalletSourceLabel(tx.kind),
          totalIn: 0,
          totalOut: 0,
          count: 0,
        };
        if (amt >= 0) existing.totalIn += amt;
        else existing.totalOut += Math.abs(amt);
        existing.count += 1;
        map.set(tx.kind, existing);
      }
      const bySource = Array.from(map.values()).sort(
        (a, b) => b.totalIn + b.totalOut - (a.totalIn + a.totalOut)
      );
      return {
        currency,
        balance:
          currency === 'gems'
            ? Math.max(0, Math.floor(Number(user.gems) || 0))
            : Math.max(0, Math.floor(Number(user.coins) || 0)),
        totalIn,
        totalOut,
        bySource,
      };
    };

    return {
      ok: true,
      audit: {
        user: this.decorateUser(user),
        coinsSummary: buildBreakdown('coins'),
        gemsSummary: buildBreakdown('gems'),
        transactions: txs,
      },
    };
  }

  /* ==================== REAL MATCH VOTING (GEMS PARIMUTUEL POOL) ==================== */

  private getVotingMatchesMap(): Record<string, VotingMatch> {
    if (!this.data.votingMatches) this.data.votingMatches = {};
    return this.data.votingMatches;
  }

  private getMatchVotesList(): MatchVote[] {
    if (!Array.isArray(this.data.matchVotes)) this.data.matchVotes = [];
    return this.data.matchVotes;
  }

  private recomputeMatchTotals(match: VotingMatch): void {
    const votes = this.getMatchVotesList().filter((v) => v.matchId === match.id);
    let home = 0;
    let draw = 0;
    let away = 0;
    const voters = new Set<string>();
    for (const v of votes) {
      voters.add(v.uid);
      if (v.choice === 'home') home += v.amountGems;
      else if (v.choice === 'draw') draw += v.amountGems;
      else if (v.choice === 'away') away += v.amountGems;
    }
    match.poolHomeGems = home;
    match.poolDrawGems = draw;
    match.poolAwayGems = away;
    match.totalPoolGems = home + draw + away;
    match.votersCount = voters.size;
  }

  private resolveEffectiveMatchStatus(match: VotingMatch, now = Date.now()): VotingMatchStatus {
    if (match.status === 'finished' || match.status === 'cancelled' || match.settledAt) {
      return match.status;
    }
    if (now >= match.kickoffAt) {
      return 'live';
    }
    return match.status;
  }

  applySyncedFixtures(
    fixtures: SyncedFixture[],
    fetchedAt: number
  ): {
    added: number;
    updated: number;
    settledMatchIds: string[];
    affectedUids: string[];
    notifications: AppNotification[];
  } {
    const matches = this.getVotingMatchesMap();
    let added = 0;
    let updated = 0;
    const settledMatchIds: string[] = [];
    const affectedUidsSet = new Set<string>();
    const notifications: AppNotification[] = [];
    const now = Date.now();

    for (const f of fixtures) {
      const existing = Object.values(matches).find((m) => m.externalId === f.externalId);
      if (!existing) {
        const id = `vm_${f.externalId.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        matches[id] = {
          id,
          externalId: f.externalId,
          leagueSlug: f.leagueSlug,
          leagueName: f.leagueName,
          homeTeam: f.homeTeam,
          homeLogo: f.homeLogo,
          awayTeam: f.awayTeam,
          awayLogo: f.awayLogo,
          kickoffAt: f.kickoffAt,
          status: f.status,
          ...(typeof f.scoreHome === 'number' ? { scoreHome: f.scoreHome } : {}),
          ...(typeof f.scoreAway === 'number' ? { scoreAway: f.scoreAway } : {}),
          ...(f.result ? { result: f.result } : {}),
          poolHomeGems: 0,
          poolDrawGems: 0,
          poolAwayGems: 0,
          totalPoolGems: 0,
          votersCount: 0,
          source: 'auto',
          manualOverride: false,
          createdAt: now,
          updatedAt: now,
        };
        added += 1;
        continue;
      }

      if (existing.manualOverride || existing.settledAt) {
        continue;
      }

      let changed = false;
      if (existing.kickoffAt !== f.kickoffAt) {
        existing.kickoffAt = f.kickoffAt;
        changed = true;
      }
      if (existing.homeTeam !== f.homeTeam) {
        existing.homeTeam = f.homeTeam;
        changed = true;
      }
      if (existing.awayTeam !== f.awayTeam) {
        existing.awayTeam = f.awayTeam;
        changed = true;
      }
      if (f.homeLogo && existing.homeLogo !== f.homeLogo) {
        existing.homeLogo = f.homeLogo;
        changed = true;
      }
      if (f.awayLogo && existing.awayLogo !== f.awayLogo) {
        existing.awayLogo = f.awayLogo;
        changed = true;
      }
      if (typeof f.scoreHome === 'number' && existing.scoreHome !== f.scoreHome) {
        existing.scoreHome = f.scoreHome;
        changed = true;
      }
      if (typeof f.scoreAway === 'number' && existing.scoreAway !== f.scoreAway) {
        existing.scoreAway = f.scoreAway;
        changed = true;
      }
      if (existing.status !== f.status) {
        existing.status = f.status;
        changed = true;
      }
      if (changed) {
        existing.updatedAt = now;
        updated += 1;
      }

      if (f.status === 'cancelled' && !existing.settledAt) {
        const settled = this.settleVotingMatch(null, existing.id, 'cancelled');
        if (settled.ok) {
          settledMatchIds.push(existing.id);
          settled.affectedUids?.forEach((uid) => affectedUidsSet.add(uid));
          if (settled.notifications) notifications.push(...settled.notifications);
        }
      } else if (f.status === 'finished' && f.result && !existing.settledAt) {
        const settled = this.settleVotingMatch(
          null,
          existing.id,
          f.result,
          f.scoreHome,
          f.scoreAway
        );
        if (settled.ok) {
          settledMatchIds.push(existing.id);
          settled.affectedUids?.forEach((uid) => affectedUidsSet.add(uid));
          if (settled.notifications) notifications.push(...settled.notifications);
        }
      }
    }

    this.data.lastMatchSyncAt = fetchedAt;
    if (added > 0 || updated > 0 || settledMatchIds.length > 0) {
      this.persistNow();
    }
    return {
      added,
      updated,
      settledMatchIds,
      affectedUids: Array.from(affectedUidsSet),
      notifications,
    };
  }

  getMatchVotingSnapshot(viewerUid: string): {
    matches: VotingMatchWithMyVote[];
    myVotes: MatchVote[];
    lastMatchSyncAt: number;
  } {
    const now = Date.now();
    const matchesMap = this.getVotingMatchesMap();
    const allVotes = this.getMatchVotesList();
    const myVotesByMatch = new Map<string, MatchVote>();
    const myVotes: MatchVote[] = [];

    for (const v of allVotes) {
      if (v.uid === viewerUid) {
        myVotes.push(v);
        myVotesByMatch.set(v.matchId, v);
      }
    }

    const matches: VotingMatchWithMyVote[] = Object.values(matchesMap)
      .map((m) => ({
        ...m,
        status: this.resolveEffectiveMatchStatus(m, now),
        myVote: myVotesByMatch.get(m.id) ?? null,
      }))
      .sort((a, b) => {
        const rank = (s: VotingMatchStatus) =>
          s === 'upcoming' ? 0 : s === 'live' ? 1 : s === 'finished' ? 2 : 3;
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        return a.status === 'upcoming' ? a.kickoffAt - b.kickoffAt : b.kickoffAt - a.kickoffAt;
      });

    return {
      matches,
      myVotes: myVotes.sort((a, b) => b.createdAt - a.createdAt),
      lastMatchSyncAt: this.data.lastMatchSyncAt ?? 0,
    };
  }

  placeMatchVote(
    uid: string,
    matchId: string,
    choice: VotingMatchOutcome,
    amount: number
  ): {
    ok: boolean;
    match?: VotingMatchWithMyVote;
    vote?: MatchVote;
    user?: UserProfile;
    error?: string;
  } {
    const user = this.data.users[uid];
    if (!user) return { ok: false, error: 'المستخدم غير موجود.' };
    if (choice !== 'home' && choice !== 'draw' && choice !== 'away') {
      return { ok: false, error: 'خيار التصويت غير صالح.' };
    }
    const stake = Math.floor(Number(amount));
    const allowedVoteStakes = new Set([100, 1000, 3000]);
    if (!Number.isFinite(stake) || !allowedVoteStakes.has(stake)) {
      return { ok: false, error: 'اختر مبلغ تصويت صالح: 100 أو 1000 أو 3000 ذهب.' };
    }
    const matches = this.getVotingMatchesMap();
    const match = matches[matchId];
    if (!match) return { ok: false, error: 'المباراة غير موجودة.' };

    const now = Date.now();
    if (match.settledAt || match.status === 'finished' || match.status === 'cancelled') {
      return { ok: false, error: 'انتهت هذه المباراة ولا يمكن التصويت عليها.' };
    }
    if (now >= match.kickoffAt || match.status === 'live') {
      return { ok: false, error: 'أُغلق التصويت لأن المباراة بدأت بالفعل.' };
    }

    const votes = this.getMatchVotesList();
    const existingVote = votes.find((v) => v.matchId === matchId && v.uid === uid);
    if (existingVote && existingVote.choice !== choice) {
      return {
        ok: false,
        error: 'لا يمكن تغيير اختيارك في نفس المباراة، يمكنك زيادة الذهب على نفس الاختيار فقط.',
      };
    }

    // Always deduct real gold (coins) from every voter
    const currentCoins = Math.max(0, Math.floor(Number(user.coins) || 0));
    if (currentCoins < stake) {
      return {
        ok: false,
        error: `رصيد الذهب غير كافٍ (${currentCoins.toLocaleString('en-US')} ذهب متاح).`,
      };
    }
    user.coins = currentCoins - stake;

    const choiceLabel =
      choice === 'home'
        ? `فوز ${match.homeTeam}`
        : choice === 'away'
          ? `فوز ${match.awayTeam}`
          : 'تعادل';

    this.appendWalletTx(uid, {
      currency: 'coins',
      kind: 'match_vote_stake',
      title: `تصويت على مباراة ${match.homeTeam} × ${match.awayTeam} (${choiceLabel})`,
      amount: -stake,
      balanceAfter: Math.max(0, Math.floor(Number(user.coins) || 0)),
    });

    let vote: MatchVote;
    if (existingVote) {
      existingVote.amountGems += stake;
      existingVote.updatedAt = now;
      vote = existingVote;
    } else {
      vote = {
        id: `mv_${now}_${Math.random().toString(36).slice(2, 7)}`,
        matchId,
        uid,
        displayName: user.displayName,
        choice,
        amountGems: stake,
        payoutGems: 0,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      votes.push(vote);
    }

    this.recomputeMatchTotals(match);
    match.updatedAt = now;
    this.persistNow();

    return {
      ok: true,
      match: {
        ...match,
        status: this.resolveEffectiveMatchStatus(match, now),
        myVote: { ...vote },
      },
      vote: { ...vote },
      user: this.decorateUser(user),
    };
  }

  upsertManualVotingMatch(
    actorUid: string,
    payload: {
      id?: string;
      leagueName: string;
      homeTeam: string;
      awayTeam: string;
      homeLogo?: string;
      awayLogo?: string;
      kickoffAt: number;
      status?: VotingMatchStatus;
      scoreHome?: number;
      scoreAway?: number;
    }
  ): { ok: boolean; match?: VotingMatch; error?: string } {
    const leagueName = String(payload.leagueName || '').trim();
    const homeTeam = String(payload.homeTeam || '').trim();
    const awayTeam = String(payload.awayTeam || '').trim();
    const kickoffAt = Number(payload.kickoffAt);
    if (!leagueName || !homeTeam || !awayTeam || !Number.isFinite(kickoffAt)) {
      return { ok: false, error: 'يرجى تعبئة اسم البطولة والفريقين وتاريخ بداية المباراة.' };
    }

    const matches = this.getVotingMatchesMap();
    const now = Date.now();
    const safeHomeLogo = validateMediaUrlInput(payload.homeLogo);
    const safeAwayLogo = validateMediaUrlInput(payload.awayLogo);
    if (!safeHomeLogo.valid || !safeAwayLogo.valid) {
      return { ok: false, error: 'رابط شعار أحد الفريقين غير صالح.' };
    }

    if (payload.id && matches[payload.id]) {
      const existing = matches[payload.id];
      existing.leagueName = leagueName;
      existing.homeTeam = homeTeam;
      existing.awayTeam = awayTeam;
      if (payload.homeLogo !== undefined) existing.homeLogo = safeHomeLogo.value || undefined;
      if (payload.awayLogo !== undefined) existing.awayLogo = safeAwayLogo.value || undefined;
      existing.kickoffAt = kickoffAt;
      if (payload.status && ['upcoming', 'live', 'finished', 'cancelled'].includes(payload.status)) {
        existing.status = payload.status;
      }
      if (typeof payload.scoreHome === 'number' && Number.isFinite(payload.scoreHome)) {
        existing.scoreHome = Math.max(0, Math.floor(payload.scoreHome));
      }
      if (typeof payload.scoreAway === 'number' && Number.isFinite(payload.scoreAway)) {
        existing.scoreAway = Math.max(0, Math.floor(payload.scoreAway));
      }
      existing.manualOverride = true;
      existing.updatedAt = now;
      this.pushAudit(actorUid, 'تعديل مباراة تصويت', `${homeTeam} × ${awayTeam}`);
      this.persistNow();
      return { ok: true, match: { ...existing } };
    }

    const id = `vm_manual_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const created: VotingMatch = {
      id,
      leagueSlug: 'manual',
      leagueName,
      homeTeam,
      awayTeam,
      ...(safeHomeLogo.value ? { homeLogo: safeHomeLogo.value } : {}),
      ...(safeAwayLogo.value ? { awayLogo: safeAwayLogo.value } : {}),
      kickoffAt,
      status: payload.status && ['upcoming', 'live'].includes(payload.status) ? payload.status : 'upcoming',
      ...(typeof payload.scoreHome === 'number' && Number.isFinite(payload.scoreHome)
        ? { scoreHome: Math.max(0, Math.floor(payload.scoreHome)) }
        : {}),
      ...(typeof payload.scoreAway === 'number' && Number.isFinite(payload.scoreAway)
        ? { scoreAway: Math.max(0, Math.floor(payload.scoreAway)) }
        : {}),
      poolHomeGems: 0,
      poolDrawGems: 0,
      poolAwayGems: 0,
      totalPoolGems: 0,
      votersCount: 0,
      source: 'manual',
      manualOverride: true,
      createdAt: now,
      updatedAt: now,
    };
    matches[id] = created;
    this.pushAudit(actorUid, 'إضافة مباراة تصويت', `${homeTeam} × ${awayTeam}`);
    this.persistNow();
    return { ok: true, match: { ...created } };
  }

  settleVotingMatch(
    actorUid: string | null,
    matchId: string,
    decision: VotingMatchOutcome | 'cancelled',
    scoreHome?: number,
    scoreAway?: number
  ): {
    ok: boolean;
    match?: VotingMatch;
    affectedUids?: string[];
    notifications?: AppNotification[];
    error?: string;
  } {
    const matches = this.getVotingMatchesMap();
    const match = matches[matchId];
    if (!match) return { ok: false, error: 'المباراة غير موجودة.' };
    if (match.settledAt) {
      return { ok: false, error: 'تمت تسوية هذه المباراة وتوزيع جوائزها مسبقاً.' };
    }

    const now = Date.now();
    const votes = this.getMatchVotesList().filter((v) => v.matchId === matchId && v.status === 'pending');
    const affectedUids: string[] = [];
    const notifications: AppNotification[] = [];

    if (typeof scoreHome === 'number' && Number.isFinite(scoreHome)) {
      match.scoreHome = Math.max(0, Math.floor(scoreHome));
    }
    if (typeof scoreAway === 'number' && Number.isFinite(scoreAway)) {
      match.scoreAway = Math.max(0, Math.floor(scoreAway));
    }

    if (decision === 'cancelled') {
      match.status = 'cancelled';
      match.result = undefined;
      match.settledAt = now;
      match.updatedAt = now;
      if (actorUid) match.manualOverride = true;

      for (const v of votes) {
        v.status = 'refunded';
        v.payoutGems = v.amountGems;
        v.updatedAt = now;
        const u = this.data.users[v.uid];
        if (!u) continue;
        u.coins = Math.max(0, Math.floor((Number(u.coins) || 0) + v.amountGems));
        this.appendWalletTx(v.uid, {
          currency: 'coins',
          kind: 'match_vote_refund',
          title: `استرجاع ذهب تصويت مباراة ملغاة: ${match.homeTeam} × ${match.awayTeam}`,
          amount: v.amountGems,
          balanceAfter: Math.max(0, Math.floor(Number(u.coins) || 0)),
        });
        notifications.push(
          this.pushNotification(v.uid, {
            type: 'system',
            title: 'استرجاع ذهب المباراة الملغاة',
            body: `تم إلغاء مباراة ${match.homeTeam} × ${match.awayTeam} وإرجاع ${v.amountGems.toLocaleString('en-US')} ذهب إلى رصيدك.`,
            matchId: match.id,
            targetTab: 'voting',
          })
        );
        if (!affectedUids.includes(v.uid)) affectedUids.push(v.uid);
      }

      if (actorUid) {
        this.pushAudit(actorUid, 'إلغاء مباراة تصويت واسترجاع الذهب', `${match.homeTeam} × ${match.awayTeam}`);
      }
      this.persistNow();
      return { ok: true, match: { ...match }, affectedUids, notifications };
    }

    // Finished with home | draw | away outcome (10% fee credited to primary owner silently)
    match.status = 'finished';
    match.result = decision;
    match.settledAt = now;
    match.updatedAt = now;
    if (actorUid) match.manualOverride = true;

    const totalPool = votes.reduce((acc, v) => acc + v.amountGems, 0);
    const winningVotes = votes.filter((v) => v.choice === decision);
    const winPool = winningVotes.reduce((acc, v) => acc + v.amountGems, 0);
    const resultLabel =
      decision === 'home'
        ? `فوز ${match.homeTeam}`
        : decision === 'away'
          ? `فوز ${match.awayTeam}`
          : 'تعادل';

    if (winPool > 0 && winningVotes.length > 0) {
      const commissionAmount = Math.floor(totalPool * 0.1);
      const distributablePool = Math.max(0, totalPool - commissionAmount);

      let distributed = 0;
      const payouts = winningVotes.map((v) => {
        const share = Math.floor((v.amountGems / winPool) * distributablePool);
        distributed += share;
        return { vote: v, share };
      });
      const remainder = Math.max(0, distributablePool - distributed);
      if (remainder > 0) {
        payouts.sort((a, b) => b.vote.amountGems - a.vote.amountGems);
        payouts[0].share += remainder;
      }

      for (const { vote: v, share } of payouts) {
        v.status = 'won';
        v.payoutGems = share;
        v.updatedAt = now;
        const u = this.data.users[v.uid];
        if (!u) continue;
        // Credit payout (includes original vote stake + profit) in gold (coins) to every winning voter
        u.coins = Math.max(0, Math.floor((Number(u.coins) || 0) + share));
        this.appendWalletTx(v.uid, {
          currency: 'coins',
          kind: 'match_vote_payout',
          title: `أرباح توقع صحيح (${resultLabel}): ${match.homeTeam} × ${match.awayTeam}`,
          amount: share,
          grossAmount: totalPool,
          feeAmount: commissionAmount,
          balanceAfter: Math.max(0, Math.floor(Number(u.coins) || 0)),
        });
        notifications.push(
          this.pushNotification(v.uid, {
            type: 'system',
            title: 'مبروك! توقعك للمباراة صحيح',
            body: `ربحت ${share.toLocaleString('en-US')} ذهب (تشمل مبلغ تصويتك ${v.amountGems.toLocaleString('en-US')} ذهب) من مباراة ${match.homeTeam} × ${match.awayTeam} (${resultLabel}).`,
            matchId: match.id,
            targetTab: 'voting',
          })
        );
        if (!affectedUids.includes(v.uid)) affectedUids.push(v.uid);
      }

      // Credit 10% commission in gold (coins) to the primary owner account
      if (commissionAmount > 0) {
        const ownerUid = this.getPrimaryOwnerUid();
        if (ownerUid) {
          const owner = this.data.users[ownerUid];
          const commTxId = `wt_vote_comm_${match.id}`;
          const prevOwnerTx = this.data.walletTransactionsByUser[ownerUid] ?? [];
          if (owner && !prevOwnerTx.some((t) => t.id === commTxId)) {
            owner.coins = Math.max(0, Math.floor((Number(owner.coins) || 0) + commissionAmount));
            this.data.walletTransactionsByUser[ownerUid] = [
              {
                id: commTxId,
                uid: ownerUid,
                currency: 'coins' as const,
                kind: 'game_commission' as const,
                title: `عائد تصويت مباراة ${match.homeTeam} × ${match.awayTeam} (10%)`,
                amount: commissionAmount,
                grossAmount: totalPool,
                balanceAfter: owner.coins,
                createdAt: now,
              },
              ...prevOwnerTx,
            ].slice(0, 400);
            if (!affectedUids.includes(ownerUid)) affectedUids.push(ownerUid);
          }
        }
      }

      for (const v of votes) {
        if (v.choice === decision) continue;
        v.status = 'lost';
        v.payoutGems = 0;
        v.updatedAt = now;
        notifications.push(
          this.pushNotification(v.uid, {
            type: 'system',
            title: 'انتهت نتيجة مباراة التصويت',
            body: `انتهت مباراة ${match.homeTeam} × ${match.awayTeam} بنتيجة ${resultLabel}. حظاً أوفر في المباريات القادمة.`,
            matchId: match.id,
            targetTab: 'voting',
          })
        );
        if (!affectedUids.includes(v.uid)) affectedUids.push(v.uid);
      }
    } else {
      // Per explicit requirement: if NO ONE voted for the winning outcome, voters lose their gems (no refund)
      for (const v of votes) {
        v.status = 'lost';
        v.payoutGems = 0;
        v.updatedAt = now;
        notifications.push(
          this.pushNotification(v.uid, {
            type: 'system',
            title: 'نتيجة مباراة التصويت',
            body: `انتهت مباراة ${match.homeTeam} × ${match.awayTeam} بنتيجة ${resultLabel} ولم يصوّت أحد على النتيجة الصحيحة.`,
            matchId: match.id,
            targetTab: 'voting',
          })
        );
        if (!affectedUids.includes(v.uid)) affectedUids.push(v.uid);
      }
    }

    if (actorUid) {
      this.pushAudit(actorUid, 'تسوية مباراة تصويت', `${match.homeTeam} × ${match.awayTeam} -> ${resultLabel}`);
    }
    this.persistNow();
    return { ok: true, match: { ...match }, affectedUids, notifications };
  }

  deleteVotingMatch(
    actorUid: string,
    matchId: string
  ): { ok: boolean; affectedUids?: string[]; error?: string } {
    const matches = this.getVotingMatchesMap();
    const match = matches[matchId];
    if (!match) return { ok: false, error: 'المباراة غير موجودة.' };

    let affectedUids: string[] = [];
    if (!match.settledAt) {
      const refunded = this.settleVotingMatch(actorUid, matchId, 'cancelled');
      affectedUids = refunded.affectedUids ?? [];
    }
    delete matches[matchId];
    this.data.matchVotes = this.getMatchVotesList().filter((v) => v.matchId !== matchId);
    this.pushAudit(actorUid, 'حذف مباراة تصويت', `${match.homeTeam} × ${match.awayTeam}`);
    this.persistNow();
    return { ok: true, affectedUids };
  }

  // ==================== VIP Packages Admin Editor ====================
  updateStoreVipPackage(
    actorUid: string,
    payload: { id: string; priceCoins: number; currency: CurrencyType }
  ): { ok: boolean; vipPackages?: VipPackage[]; error?: string } {
    const cleanId = String(payload.id || '').trim();
    const current = this.getStoreVipPackagesCatalog();
    const idx = current.findIndex((p) => p.id === cleanId);
    if (idx === -1) return { ok: false, error: 'باقة VIP غير موجودة.' };

    const price = Math.floor(Number(payload.priceCoins));
    if (!Number.isSafeInteger(price) || price < 0) {
      return { ok: false, error: 'السعر غير صالح.' };
    }
    const currency: CurrencyType = payload.currency === 'gems' ? 'gems' : 'coins';

    const next = current.map((p, i) => (i === idx ? { ...p, priceCoins: price, currency } : p));
    this.data.storeVipPackages = next;
    this.pushAudit(
      actorUid,
      'تعديل باقة VIP',
      `${next[idx].name} -> ${price.toLocaleString('en-US')} ${currency === 'gems' ? 'جوهرة' : 'ذهب'}`
    );
    this.persistNow();
    return { ok: true, vipPackages: next };
  }

  // ==================== Room League (Top 3 Gifted Rooms — Weekly Friday 12:00 AM UTC+3) ====================
  private getNextFridayMidnightMs(fromMs: number = Date.now()): number {
    // Iraq/Riyadh/Gulf timezone (UTC+3, no DST): resets every Friday at 00:00 (12:00 AM)
    const UTC_PLUS_3_MS = 3 * 60 * 60 * 1000;
    const shifted = new Date(fromMs + UTC_PLUS_3_MS);
    const dow = shifted.getUTCDay(); // 0=Sun .. 5=Fri .. 6=Sat
    const daysAhead = dow === 5 ? 7 : (5 - dow + 7) % 7;
    const targetUtc3Midnight = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() + daysAhead,
      0,
      0,
      0,
      0
    );
    return targetUtc3Midnight - UTC_PLUS_3_MS;
  }

  private ensureRoomLeagueConfig(): RoomLeagueConfig {
    const now = Date.now();
    if (!this.data.roomLeagueConfig) {
      this.data.roomLeagueConfig = {
        title: 'دوري الغرف الملكي',
        roundNumber: 1,
        prizesGems: [5000, 3000, 1500],
        roundStartedAt: now,
        roundEndsAt: this.getNextFridayMidnightMs(now),
        updatedAt: now,
      };
    } else if (!this.data.roomLeagueConfig.roundEndsAt || !Number.isFinite(this.data.roomLeagueConfig.roundEndsAt)) {
      this.data.roomLeagueConfig.roundEndsAt = this.getNextFridayMidnightMs(now);
    }
    return this.data.roomLeagueConfig;
  }

  getRoomLeagueSnapshot(): RoomLeagueSnapshot {
    const config = this.ensureRoomLeagueConfig();
    const pointsMap = this.data.roomLeaguePointsByRoom ?? {};
    const allRooms = Object.values(this.data.rooms ?? {});
    const ranked = allRooms
      .map((room) => {
        const pts = Math.max(0, Math.floor(Number(pointsMap[room.id]) || 0));
        const host = this.data.users[room.hostId];
        return {
          room,
          host,
          points: pts,
        };
      })
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        return (b.room.giftCoinsTotal ?? 0) - (a.room.giftCoinsTotal ?? 0);
      })
      .slice(0, 20);

    const standings: RoomLeagueStandingEntry[] = ranked.map((entry, idx) => ({
      rank: idx + 1,
      roomId: entry.room.id,
      roomCode: entry.room.roomNumber != null ? String(entry.room.roomNumber) : undefined,
      roomTitle: entry.room.title,
      coverImage: entry.room.coverImage,
      hostId: entry.room.hostId,
      hostName: entry.host?.displayName || entry.room.hostName || 'المضيف',
      hostAvatar: entry.host?.avatarUrl || entry.room.hostAvatar,
      points: entry.points,
      prizeGems: idx < 3 ? Math.max(0, Math.floor(Number(config.prizesGems[idx]) || 0)) : 0,
    }));

    return {
      config: {
        ...config,
        roundEndsAt: config.roundEndsAt ?? this.getNextFridayMidnightMs(Date.now()),
        prizesGems: [config.prizesGems[0], config.prizesGems[1], config.prizesGems[2]],
      },
      standings,
      history: (this.data.roomLeagueHistory ?? []).slice(0, 20),
    };
  }

  updateRoomLeagueConfig(
    actorUid: string,
    payload: { title?: string; prizesGems?: number[] }
  ): { ok: boolean; league?: RoomLeagueSnapshot; error?: string } {
    const config = this.ensureRoomLeagueConfig();
    if (typeof payload.title === 'string') {
      const cleanTitle = payload.title.trim().slice(0, 60);
      if (cleanTitle) config.title = cleanTitle;
    }
    if (Array.isArray(payload.prizesGems) && payload.prizesGems.length === 3) {
      const nextPrizes: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        const val = Math.floor(Number(payload.prizesGems[i]));
        if (!Number.isSafeInteger(val) || val < 0 || val > 100_000_000) {
          return { ok: false, error: 'قيمة جائزة الجواهر غير صالحة.' };
        }
        nextPrizes[i] = val;
      }
      config.prizesGems = nextPrizes;
    }
    config.updatedAt = Date.now();
    this.pushAudit(
      actorUid,
      'تعديل جوائز دوري الغرف',
      `${config.title}: ${config.prizesGems.join(' / ')} جوهرة`
    );
    this.persistNow();
    return { ok: true, league: this.getRoomLeagueSnapshot() };
  }

  checkAndAutoRotateRoomLeague(): {
    rotated: boolean;
    league?: RoomLeagueSnapshot;
    historyEntry?: RoomLeagueHistoryEntry;
    affectedUids?: string[];
    notifications?: AppNotification[];
  } {
    const cfg = this.ensureRoomLeagueConfig();
    const now = Date.now();
    const endsAt = cfg.roundEndsAt ?? this.getNextFridayMidnightMs(now);
    if (now < endsAt) {
      return { rotated: false };
    }

    const res = this.distributeRoomLeaguePrizesInternal(null, true);
    return {
      rotated: true,
      league: res.league,
      historyEntry: res.historyEntry,
      affectedUids: res.affectedUids,
      notifications: res.notifications,
    };
  }

  distributeRoomLeaguePrizes(actorUid: string): {
    ok: boolean;
    league?: RoomLeagueSnapshot;
    historyEntry?: RoomLeagueHistoryEntry;
    affectedUids?: string[];
    notifications?: AppNotification[];
    error?: string;
  } {
    return this.distributeRoomLeaguePrizesInternal(actorUid, false);
  }

  private distributeRoomLeaguePrizesInternal(
    actorUid: string | null,
    isAutoWeekly: boolean
  ): {
    ok: boolean;
    league?: RoomLeagueSnapshot;
    historyEntry?: RoomLeagueHistoryEntry;
    affectedUids?: string[];
    notifications?: AppNotification[];
    error?: string;
  } {
    const snapshot = this.getRoomLeagueSnapshot();
    const eligible = snapshot.standings.slice(0, 3).filter((s) => s.points > 0 && s.prizeGems > 0);
    if (!isAutoWeekly && eligible.length === 0) {
      return {
        ok: false,
        error: 'لا توجد غرف بنقاط هدايا في الجولة الحالية لتوزيع الجوائز عليها.',
      };
    }

    const now = Date.now();
    const actor = actorUid ? this.data.users[actorUid] : undefined;
    const affectedUids: string[] = [];
    const notifications: AppNotification[] = [];
    const winners: RoomLeagueHistoryWinner[] = [];

    for (const entry of eligible) {
      const host = this.data.users[entry.hostId];
      if (!host) continue;
      host.gems = Math.max(0, Math.floor((Number(host.gems) || 0) + entry.prizeGems));
      this.appendWalletTx(host.uid, {
        currency: 'gems',
        kind: 'room_league_prize',
        title: `جائزة المركز ${entry.rank} في ${snapshot.config.title} (الجولة ${snapshot.config.roundNumber}) — غرفة ${entry.roomTitle}`,
        amount: entry.prizeGems,
        balanceAfter: Math.max(0, Math.floor(Number(host.gems) || 0)),
      });
      const notif = this.pushNotification(host.uid, {
        type: 'system',
        title: `🏆 مبارك! المركز ${entry.rank} في دوري الغرف`,
        body: `فازت غرفتك "${entry.roomTitle}" بالمركز ${entry.rank} في ${snapshot.config.title} وحصلت على ${entry.prizeGems.toLocaleString('en-US')} جوهرة!`,
        roomId: entry.roomId,
      });
      notifications.push(notif);
      if (!affectedUids.includes(host.uid)) affectedUids.push(host.uid);
      winners.push({
        rank: entry.rank as 1 | 2 | 3,
        roomId: entry.roomId,
        roomTitle: entry.roomTitle,
        hostId: host.uid,
        hostName: host.displayName,
        points: entry.points,
        prizeGems: entry.prizeGems,
      });
    }

    let historyEntry: RoomLeagueHistoryEntry | undefined;
    if (winners.length > 0) {
      historyEntry = {
        id: `rlh_${now}_${Math.random().toString(36).slice(2, 6)}`,
        roundNumber: snapshot.config.roundNumber,
        title: snapshot.config.title,
        distributedAt: now,
        distributedByUid: actorUid || 'system',
        distributedByName: isAutoWeekly
          ? 'التوزيع الأسبوعي التلقائي (الجمعة 12:00 ص)'
          : (actor?.displayName || 'الإدارة'),
        winners,
      };
      this.data.roomLeagueHistory = [historyEntry, ...(this.data.roomLeagueHistory ?? [])].slice(0, 50);
    }

    // Reset points and start next round ending next Friday at 12:00 AM (UTC+3)
    this.data.roomLeaguePointsByRoom = {};
    const cfg = this.ensureRoomLeagueConfig();
    cfg.roundNumber = (cfg.roundNumber || 1) + 1;
    cfg.roundStartedAt = now;
    cfg.roundEndsAt = this.getNextFridayMidnightMs(now);
    cfg.updatedAt = now;

    if (actorUid) {
      this.pushAudit(
        actorUid,
        'توزيع جوائز دوري الغرف',
        `الجولة ${snapshot.config.roundNumber} · الفائزون: ${winners.map((w) => `#${w.rank} ${w.roomTitle} (${w.prizeGems} جوهرة)`).join(' | ')}`
      );
    } else if (winners.length > 0) {
      console.log(
        `[RoomLeague] Auto-rotated round #${snapshot.config.roundNumber} -> #${cfg.roundNumber}. Winners: ${winners.length}`
      );
    } else {
      console.log(
        `[RoomLeague] Auto-rotated empty round #${snapshot.config.roundNumber} -> #${cfg.roundNumber}. Next reset: ${new Date(cfg.roundEndsAt).toISOString()}`
      );
    }
    this.persistNow();

    return {
      ok: true,
      league: this.getRoomLeagueSnapshot(),
      historyEntry,
      affectedUids,
      notifications,
    };
  }

  // ==================== Per-Game Weekly Leagues ====================

  static readonly ALL_GAME_TYPES: ReadonlyArray<RoomGameType> = [
    'uno',
    'domino',
    'snakes_ladders',
    'chess',
    'tuk_tuk_shove',
  ];

  private getDefaultGameLeagueMeta(gameType: RoomGameType): {
    title: string;
    prizesGems: [number, number, number];
  } {
    switch (gameType) {
      case 'uno':
        return { title: 'دوري أونو الملكي', prizesGems: [3000, 1500, 750] };
      case 'domino':
        return { title: 'دوري الدومينو الملكي', prizesGems: [3000, 1500, 750] };
      case 'snakes_ladders':
        return { title: 'دوري الحية والدرج', prizesGems: [2500, 1200, 600] };
      case 'chess':
        return { title: 'دوري الشطرنج الملكي', prizesGems: [3500, 1750, 850] };
      case 'tuk_tuk_shove':
        return { title: 'دوري دفرة التكتك', prizesGems: [3000, 1500, 750] };
    }
  }

  private ensureGameLeagueConfig(gameType: RoomGameType): GameLeagueConfig {
    const now = Date.now();
    if (!this.data.gameLeagueConfigs) {
      this.data.gameLeagueConfigs = {};
    }
    const existing = this.data.gameLeagueConfigs[gameType];
    if (!existing) {
      const defaults = this.getDefaultGameLeagueMeta(gameType);
      const created: GameLeagueConfig = {
        gameType,
        title: defaults.title,
        roundNumber: 1,
        prizesGems: [...defaults.prizesGems] as [number, number, number],
        roundStartedAt: now,
        roundEndsAt: this.getNextFridayMidnightMs(now),
        updatedAt: now,
      };
      this.data.gameLeagueConfigs[gameType] = created;
      return created;
    }
    if (!existing.roundEndsAt || !Number.isFinite(existing.roundEndsAt)) {
      existing.roundEndsAt = this.getNextFridayMidnightMs(now);
    }
    return existing;
  }

  recordGameLeagueResult(game: RoomGameState, matchResult: MatchSummaryResult): boolean {
    if (!SawtnaStore.ALL_GAME_TYPES.includes(game.gameType)) return false;
    // Do not award league points for practice/bot matches
    const hasBot = game.players.some((p) => isPracticeBotUid(p.uid));
    if (hasBot || game.players.length < 2) return false;

    if (!this.data.gameLeagueStatsByGame) {
      this.data.gameLeagueStatsByGame = {};
    }
    if (!this.data.gameLeagueStatsByGame[game.gameType]) {
      this.data.gameLeagueStatsByGame[game.gameType] = {};
    }
    const statsMap = this.data.gameLeagueStatsByGame[game.gameType]!;
    let changed = false;

    for (const outcome of matchResult.outcomes) {
      if (!outcome.uid || isPracticeBotUid(outcome.uid)) continue;
      if (!this.data.users[outcome.uid]) continue;
      const prev: GameLeaguePlayerStats = statsMap[outcome.uid] ?? {
        uid: outcome.uid,
        points: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        gamesPlayed: 0,
      };
      const deltaPoints =
        outcome.result === 'winner' ? 30 : outcome.result === 'draw' ? 10 : 5;
      prev.points = Math.max(0, Math.floor(prev.points + deltaPoints));
      prev.gamesPlayed += 1;
      if (outcome.result === 'winner') prev.wins += 1;
      else if (outcome.result === 'draw') prev.draws += 1;
      else prev.losses += 1;
      statsMap[outcome.uid] = prev;
      changed = true;
    }
    return changed;
  }

  getGameLeagueSnapshot(gameType: RoomGameType, viewerUid?: string): GameLeagueSnapshot {
    const config = this.ensureGameLeagueConfig(gameType);
    const statsMap = this.data.gameLeagueStatsByGame?.[gameType] ?? {};
    const sortedEntries = Object.values(statsMap)
      .filter((s) => s.points > 0 && Boolean(this.data.users[s.uid]))
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.gamesPlayed - a.gamesPlayed;
      });

    const toStanding = (s: GameLeaguePlayerStats, rank: number): GameLeagueStandingEntry => {
      const u = this.data.users[s.uid];
      return {
        rank,
        uid: s.uid,
        displayName: u?.displayName || 'لاعب',
        avatarUrl: u?.avatarUrl,
        avatarFrame: u?.equippedAvatarFrame,
        level: u?.level ?? 1,
        points: s.points,
        wins: s.wins,
        draws: s.draws,
        losses: s.losses,
        gamesPlayed: s.gamesPlayed,
        prizeGems: rank >= 1 && rank <= 3 ? Math.max(0, Math.floor(Number(config.prizesGems[rank - 1]) || 0)) : 0,
      };
    };

    const standings = sortedEntries.slice(0, 20).map((s, idx) => toStanding(s, idx + 1));
    let myEntry: GameLeagueStandingEntry | null = null;
    if (viewerUid) {
      const myIdx = sortedEntries.findIndex((s) => s.uid === viewerUid);
      if (myIdx >= 0) {
        myEntry = toStanding(sortedEntries[myIdx], myIdx + 1);
      }
    }

    return {
      gameType,
      config: {
        ...config,
        prizesGems: [config.prizesGems[0], config.prizesGems[1], config.prizesGems[2]],
      },
      standings,
      myEntry,
      history: (this.data.gameLeagueHistoryByGame?.[gameType] ?? []).slice(0, 20),
    };
  }

  getAllGameLeaguesSnapshot(viewerUid?: string): Record<RoomGameType, GameLeagueSnapshot> {
    return {
      uno: this.getGameLeagueSnapshot('uno', viewerUid),
      domino: this.getGameLeagueSnapshot('domino', viewerUid),
      snakes_ladders: this.getGameLeagueSnapshot('snakes_ladders', viewerUid),
      chess: this.getGameLeagueSnapshot('chess', viewerUid),
      tuk_tuk_shove: this.getGameLeagueSnapshot('tuk_tuk_shove', viewerUid),
    };
  }

  updateGameLeagueConfig(
    actorUid: string,
    gameType: RoomGameType,
    payload: { title?: string; prizesGems?: number[] }
  ): { ok: boolean; league?: GameLeagueSnapshot; error?: string } {
    if (!SawtnaStore.ALL_GAME_TYPES.includes(gameType)) {
      return { ok: false, error: 'نوع اللعبة غير صالح.' };
    }
    const config = this.ensureGameLeagueConfig(gameType);
    if (typeof payload.title === 'string') {
      const cleanTitle = payload.title.trim().slice(0, 60);
      if (cleanTitle) config.title = cleanTitle;
    }
    if (Array.isArray(payload.prizesGems) && payload.prizesGems.length === 3) {
      const nextPrizes: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        const val = Math.floor(Number(payload.prizesGems[i]));
        if (!Number.isSafeInteger(val) || val < 0 || val > 100_000_000) {
          return { ok: false, error: 'قيمة جائزة الجواهر غير صالحة.' };
        }
        nextPrizes[i] = val;
      }
      config.prizesGems = nextPrizes;
    }
    config.updatedAt = Date.now();
    this.pushAudit(
      actorUid,
      `تعديل جوائز ${config.title}`,
      `${config.title}: ${config.prizesGems.join(' / ')} جوهرة`
    );
    this.persistNow();
    return { ok: true, league: this.getGameLeagueSnapshot(gameType) };
  }

  checkAndAutoRotateGameLeagues(): {
    rotatedGames: RoomGameType[];
    affectedUids: string[];
    notifications: AppNotification[];
  } {
    const now = Date.now();
    const rotatedGames: RoomGameType[] = [];
    const affectedUids: string[] = [];
    const notifications: AppNotification[] = [];

    for (const gameType of SawtnaStore.ALL_GAME_TYPES) {
      const cfg = this.ensureGameLeagueConfig(gameType);
      const endsAt = cfg.roundEndsAt ?? this.getNextFridayMidnightMs(now);
      if (now < endsAt) continue;
      const res = this.distributeGameLeaguePrizesInternal(gameType, null, true);
      if (res.ok) {
        rotatedGames.push(gameType);
        for (const uid of res.affectedUids ?? []) {
          if (!affectedUids.includes(uid)) affectedUids.push(uid);
        }
        notifications.push(...(res.notifications ?? []));
      }
    }
    return { rotatedGames, affectedUids, notifications };
  }

  distributeGameLeaguePrizes(
    actorUid: string,
    gameType: RoomGameType
  ): {
    ok: boolean;
    league?: GameLeagueSnapshot;
    historyEntry?: GameLeagueHistoryEntry;
    affectedUids?: string[];
    notifications?: AppNotification[];
    error?: string;
  } {
    if (!SawtnaStore.ALL_GAME_TYPES.includes(gameType)) {
      return { ok: false, error: 'نوع اللعبة غير صالح.' };
    }
    return this.distributeGameLeaguePrizesInternal(gameType, actorUid, false);
  }

  private distributeGameLeaguePrizesInternal(
    gameType: RoomGameType,
    actorUid: string | null,
    isAutoWeekly: boolean
  ): {
    ok: boolean;
    league?: GameLeagueSnapshot;
    historyEntry?: GameLeagueHistoryEntry;
    affectedUids?: string[];
    notifications?: AppNotification[];
    error?: string;
  } {
    const snapshot = this.getGameLeagueSnapshot(gameType);
    const eligible = snapshot.standings.slice(0, 3).filter((s) => s.points > 0 && s.prizeGems > 0);
    if (!isAutoWeekly && eligible.length === 0) {
      return {
        ok: false,
        error: 'لا يوجد لاعبون بنقاط في الجولة الحالية لهذا الدوري.',
      };
    }

    const now = Date.now();
    const actor = actorUid ? this.data.users[actorUid] : undefined;
    const affectedUids: string[] = [];
    const notifications: AppNotification[] = [];
    const winners: GameLeagueHistoryWinner[] = [];

    for (const entry of eligible) {
      const player = this.data.users[entry.uid];
      if (!player) continue;
      player.gems = Math.max(0, Math.floor((Number(player.gems) || 0) + entry.prizeGems));
      this.appendWalletTx(player.uid, {
        currency: 'gems',
        kind: 'game_league_prize',
        title: `جائزة المركز ${entry.rank} في ${snapshot.config.title} (الجولة ${snapshot.config.roundNumber})`,
        amount: entry.prizeGems,
        balanceAfter: Math.max(0, Math.floor(Number(player.gems) || 0)),
      });
      const notif = this.pushNotification(player.uid, {
        type: 'system',
        title: `🏆 مبارك! المركز ${entry.rank} في ${snapshot.config.title}`,
        body: `حققت المركز ${entry.rank} في ${snapshot.config.title} بمجموع ${entry.points.toLocaleString('en-US')} نقطة وفزت بـ ${entry.prizeGems.toLocaleString('en-US')} جوهرة!`,
      });
      notifications.push(notif);
      if (!affectedUids.includes(player.uid)) affectedUids.push(player.uid);
      winners.push({
        rank: entry.rank as 1 | 2 | 3,
        uid: player.uid,
        displayName: player.displayName,
        points: entry.points,
        wins: entry.wins,
        prizeGems: entry.prizeGems,
      });
    }

    let historyEntry: GameLeagueHistoryEntry | undefined;
    if (winners.length > 0) {
      historyEntry = {
        id: `glh_${gameType}_${now}_${Math.random().toString(36).slice(2, 6)}`,
        gameType,
        roundNumber: snapshot.config.roundNumber,
        title: snapshot.config.title,
        distributedAt: now,
        distributedByUid: actorUid || 'system',
        distributedByName: isAutoWeekly
          ? 'التوزيع الأسبوعي التلقائي (الجمعة 12:00 ص)'
          : (actor?.displayName || 'الإدارة'),
        winners,
      };
      if (!this.data.gameLeagueHistoryByGame) {
        this.data.gameLeagueHistoryByGame = {};
      }
      this.data.gameLeagueHistoryByGame[gameType] = [
        historyEntry,
        ...(this.data.gameLeagueHistoryByGame[gameType] ?? []),
      ].slice(0, 50);
    }

    if (!this.data.gameLeagueStatsByGame) {
      this.data.gameLeagueStatsByGame = {};
    }
    this.data.gameLeagueStatsByGame[gameType] = {};

    const cfg = this.ensureGameLeagueConfig(gameType);
    cfg.roundNumber = (cfg.roundNumber || 1) + 1;
    cfg.roundStartedAt = now;
    cfg.roundEndsAt = this.getNextFridayMidnightMs(now);
    cfg.updatedAt = now;

    if (actorUid) {
      this.pushAudit(
        actorUid,
        `توزيع جوائز ${snapshot.config.title}`,
        `الجولة ${snapshot.config.roundNumber} · الفائزون: ${winners.map((w) => `#${w.rank} ${w.displayName} (${w.prizeGems} جوهرة)`).join(' | ')}`
      );
    } else if (winners.length > 0) {
      console.log(
        `[GameLeague:${gameType}] Auto-rotated round #${snapshot.config.roundNumber} -> #${cfg.roundNumber}. Winners: ${winners.length}`
      );
    }

    this.persistNow();
    return {
      ok: true,
      league: this.getGameLeagueSnapshot(gameType),
      historyEntry,
      affectedUids,
      notifications,
    };
  }
}

export const sawtnaStore = new SawtnaStore();
