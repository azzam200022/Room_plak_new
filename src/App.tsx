import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  Bell,
  Clapperboard,
  Coins,
  Crown,
  Gamepad2,
  Gem,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Plus,
  ShoppingBag,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { auth, firebaseProjectId, googleProvider } from './firebase';
import {
  COMMUNITY_USERS,
  createDefaultGuestUser,
  createInitialFriendships,
  INITIAL_DIRECT_MESSAGES,
  INITIAL_MESSAGES_BY_ROOM,
  INITIAL_ROOMS,
  INITIAL_WALLET_TRANSACTIONS,
} from './data/seedData';
import { GIFT_REGISTRY } from './data/giftRegistry';
import { setLiveCosmeticsCatalog } from './data/cosmeticsRegistry';
import { setLiveRoomThemesCatalog, setLiveVipPackagesCatalog } from './data/themesRegistry';
import type {
  AppNotification,
  AppTab,
  CosmeticItem,
  RoomLeagueSnapshot,
  RoyalGiftBannerEvent,
  VipPackage,
  CurrencyType,
  DirectMessage,
  DominoMatchMode,
  FeedPost,
  FeedStory,
  FriendshipRecord,
  GameChatMessage,
  GameSpectatorInfo,
  GiftEvent,
  GiftItem,
  GiftPreferences,
  ModeratorPermission,
  OnlineGameInvite,
  ProgressionSnapshot,
  RecentOpponent,
  RoomCategory,
  RoomGameState,
  RoomGameType,
  RoomLanguage,
  RoomMessage,
  RoomMessageReply,
  RoomPrivacy,
  RoomThemeItem,
  PinnedThrowState,
  SoundboardCategory,
  SoundboardPlayEvent,
  ThrowablePlayEvent,
  UserProfile,
  VoiceRoom,
  WalletTransaction,
} from './types';
import {
  completeActiveVip,
  createInitialGiftQueueState,
  dismissExpiredBanners,
  enqueueGiftEvent,
  syncActiveVipDuration,
  type GiftQueueState,
} from './utils/giftQueue';
import { loadGiftPreferences, saveGiftPreferences } from './utils/giftAudio';
import {
  filterRoomsByCategoryAndSearch,
  releaseSeatInList,
  toggleSeatMuteInList,
} from './utils/roomLogic';
import {
  challengeFriendGameApi,
  claimDailyRewardApi,
  createGameApi,
  createRoomApi,
  decideMicRequestApi,
  deleteMessageApi,
  deleteRoomApi,
  fetchBootstrap,
  fetchFeedApi,
  fetchGameViewApi,
  fetchOnlineGamesApi,
  fetchProgressionApi,
  fetchRecentOpponentsApi,
  changeAccountPasswordApi,
  switchAccountEmailApi,
  hydrateGiftMediaApi,
  hydratePersistenceApi,
  inviteFriendToOnlineGameApi,
  joinGameApi,
  loginWithEmailApi,
  markNotificationsReadApi,
  matchmakeOnlineGameApi,
  moderateMemberApi,
  performGameActionApi,
  purchaseCosmeticApi,
  equipCosmeticApi,
  purchaseThemeApi,
  purchaseVipApi,
  registerWithEmailApi,
  requestMicApi,
  respondFriendRequestApi,
  respondOnlineGameInviteApi,
  sendDirectMessageApi,
  sendFriendRequestApi,
  sendFrameGiftApi,
  sendGameChatApi,
  sendGiftApi,
  startGameApi,
  startOnlinePracticeGameApi,
  startPracticeForTableApi,
  submitReportApi,
  syncSessionApi,
  updateOnlineGameVisibilityApi,
  updateFriendPrivacyApi,
  blockUserApi,
  unblockUserApi,
  updateProfileApi,
  updateRoomApi,
  verifyRoomPasswordApi,
  closeGameApi,
  createRoomEventApi,
  joinWheelEventApi,
  spinWheelEventApi,
  openMysteryBoxApi,
  awardMysteryBoxGiftApi,
  clearRoomEventApi,
  uploadRoomCustomSoundApi,
  deleteRoomCustomSoundApi,
  type BootstrapResponse,
} from './services/apiClient';
import {
  createFirestoreRoom,
  deleteFirestoreRoom,
  fetchFirestoreGiftCatalog,
  fetchFirestoreRooms,
  fetchGiftMediaFromFirestore,
  syncSignedInUserProfile,
  upsertFirestoreGift,
  upsertFirestoreRoom,
} from './services/firestoreService';
import {
  loadMediaBlobBackup,
  readLocalPersistedSnapshot,
  removeLocalPersistedRoom,
  saveLocalPersistedCatalog,
  saveLocalPersistedRoom,
  saveLocalPersistedRoomsBulk,
  saveMediaBlobBackup,
} from './services/localPersistenceBackup';
import {
  extractPersistableGiftChanges,
  isLocalGiftUploadUrl,
  mergeGiftCatalogSnapshots,
  mergeRoomsSnapshots,
} from './utils/persistenceSync';
import { useAgoraAudio } from './hooks/useAgoraAudio';
import { Avatar } from './components/Avatar';
import { GiftCelebrationOverlay } from './components/GiftArtwork';
import { RoomsView } from './components/RoomsView';
import { VoiceRoomStage } from './components/VoiceRoomStage';
import { GiftDrawerModal } from './components/GiftDrawerModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { RoomThemeModal } from './components/RoomThemeModal';
import { GameTableModal } from './components/GameTableModal';
import { RoomEventModal } from './components/RoomEventModal';
import { GamePlayArenaOverlay } from './components/GamePlayArenaOverlay';
import { MatchmakingSearchModal } from './components/MatchmakingSearchModal';
import { gameSoundFx } from './three/soundFx';
import { FriendsView } from './components/FriendsView';
import { FriendChatView } from './components/FriendChatView';
import { GamesHubView } from './components/GamesHubView';
import { SocialFeedView } from './components/SocialFeedView';
import { StoreView } from './components/StoreView';
import { ProfileView } from './components/ProfileView';
import { QuestsAchievementsView } from './components/QuestsAchievementsView';
import { PublicProfileModal } from './components/PublicProfileModal';
import { NotificationsModal } from './components/NotificationsModal';
import { AdminDashboardView } from './components/AdminDashboardView';
import { GemsHubModal } from './components/GemsHubModal';
import { AgentPortalModal } from './components/AgentPortalModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { BannedAccountScreen } from './components/BannedAccountScreen';
import { OwnerEmblem } from './components/OwnerEmblem';
import {
  clearAuthUid,
  isVerifiedAuthenticatedUser,
  readSavedAuthUid,
  saveAuthUid,
} from './utils/authGate';
import {
  formatUserCoins,
  hasUserUnlimitedCoins,
  isUserPrimaryOwner,
} from './utils/ownerPrivileges';
import { formatGiftActionSummary } from './utils/giftCatalogUtils';
import {
  clearUserActivityLog,
  readUserActivityLog,
  recordUserActivity,
} from './utils/userActivityLog';

const DEFAULT_CATEGORIES: Exclude<RoomCategory, 'الكل'>[] = [
  'موسيقى وطرب',
  'دردشة',
  'ألعاب',
  'شعر وثقافة',
  'تقنية وريادة',
];

function readFavoriteRooms(uid: string): string[] {
  try {
    const raw = window.localStorage.getItem(`sawtna_fav_rooms_${uid}`);
    if (raw) return JSON.parse(raw) as string[];
  } catch {
    // Ignore
  }
  return [];
}

function writeFavoriteRooms(uid: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`sawtna_fav_rooms_${uid}`, JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

function AppShell() {
  const [activeUid, setActiveUid] = useState<string>(readSavedAuthUid);
  const [isFirebaseSignedIn, setIsFirebaseSignedIn] = useState(false);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');
  const isFirebaseSignedInRef = useRef(false);
  isFirebaseSignedInRef.current = isFirebaseSignedIn;
  const isGuestSessionRef = useRef(false);

  const [currentUser, setCurrentUser] = useState<UserProfile>(createDefaultGuestUser);
  const [communityUsers, setCommunityUsers] = useState<UserProfile[]>(COMMUNITY_USERS);
  const [rooms, setRooms] = useState<VoiceRoom[]>(INITIAL_ROOMS);
  const [messagesByRoom, setMessagesByRoom] =
    useState<Record<string, RoomMessage[]>>(INITIAL_MESSAGES_BY_ROOM);
  const [giftCatalog, setGiftCatalog] = useState<GiftItem[]>(GIFT_REGISTRY);
  const [storeCosmetics, setStoreCosmetics] = useState<CosmeticItem[]>([]);
  const [storeThemes, setStoreThemes] = useState<RoomThemeItem[]>([]);
  const [storeVipPackages, setStoreVipPackages] = useState<VipPackage[]>([]);
  const [roomLeague, setRoomLeague] = useState<RoomLeagueSnapshot | null>(null);
  const [recentOpponents, setRecentOpponents] = useState<RecentOpponent[]>([]);
  const [feedPosts, setFeedPosts] = useState<FeedPost[]>([]);
  const [feedStories, setFeedStories] = useState<FeedStory[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [progressionSnapshot, setProgressionSnapshot] = useState<ProgressionSnapshot | null>(null);
  const [showQuestsModal, setShowQuestsModal] = useState(false);
  const [showGemsHubModal, setShowGemsHubModal] = useState(false);
  const [showAgentPortalModal, setShowAgentPortalModal] = useState(false);
  const [agentsRefreshTick, setAgentsRefreshTick] = useState(0);
  const [matchVotingRefreshTick, setMatchVotingRefreshTick] = useState(0);
  const [gameLeagueRefreshTick, setGameLeagueRefreshTick] = useState(0);
  const [agentPortalRefreshTick, setAgentPortalRefreshTick] = useState(0);
  const [latestAdminActivity, setLatestAdminActivity] = useState<import('./types').MemberActivityEntry | null>(null);
  const [categories, setCategories] = useState<Exclude<RoomCategory, 'الكل'>[]>(DEFAULT_CATEGORIES);
  const [walletTransactions, setWalletTransactions] =
    useState<WalletTransaction[]>(INITIAL_WALLET_TRANSACTIONS);
  const [dailyClaimed, setDailyClaimed] = useState(false);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>(() =>
    createInitialFriendships('guest_samar_user')
  );
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>(INITIAL_DIRECT_MESSAGES);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activityEntries, setActivityEntries] = useState<import('./types').UserActivityEntry[]>(() =>
    readUserActivityLog(readSavedAuthUid() || 'guest_samar_user')
  );
  const [activeGamesByRoom, setActiveGamesByRoom] = useState<Record<string, RoomGameState>>({});
  const [activeEventsByRoom, setActiveEventsByRoom] = useState<
    Record<string, import('./types').RoomEventState>
  >({});
  const [latestSoundboardByRoom, setLatestSoundboardByRoom] = useState<
    Record<string, SoundboardPlayEvent>
  >({});
  const [latestRoomThrowByRoom, setLatestRoomThrowByRoom] = useState<
    Record<string, ThrowablePlayEvent>
  >({});
  const [latestGameThrowByGameId, setLatestGameThrowByGameId] = useState<
    Record<string, ThrowablePlayEvent>
  >({});
  const [pinnedThrowsByRoom, setPinnedThrowsByRoom] = useState<
    Record<string, Record<string, PinnedThrowState>>
  >({});
  const [pinnedThrowsByGame, setPinnedThrowsByGame] = useState<
    Record<string, Record<string, PinnedThrowState>>
  >({});
  const [onlineGames, setOnlineGames] = useState<RoomGameState[]>([]);
  const [openOnlineGames, setOpenOnlineGames] = useState<RoomGameState[]>([]);
  const [friendOnlineGames, setFriendOnlineGames] = useState<RoomGameState[]>([]);
  const [onlineInvites, setOnlineInvites] = useState<OnlineGameInvite[]>([]);
  const [activeOnlineGameId, setActiveOnlineGameId] = useState<string | null>(null);
  const [searchingOnlineGameId, setSearchingOnlineGameId] = useState<string | null>(null);
  const [spectatingGame, setSpectatingGame] = useState<RoomGameState | null>(null);
  const [gameChatByGameId, setGameChatByGameId] = useState<Record<string, GameChatMessage[]>>({});
  const [spectatorCountByGameId, setSpectatorCountByGameId] = useState<Record<string, number>>({});
  const [spectatorsByGameId, setSpectatorsByGameId] = useState<Record<string, GameSpectatorInfo[]>>({});

  const [activeTab, setActiveTab] = useState<AppTab>('rooms');
  const [selectedCategory, setSelectedCategory] = useState<RoomCategory>('الكل');
  const [searchQuery, setSearchQuery] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState<'all' | RoomPrivacy>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | RoomLanguage>('all');

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [showStageScreen, setShowStageScreen] = useState(false);
  const [activeChatFriendUid, setActiveChatFriendUid] = useState<string | null>(null);

  const [showCreateRoomModal, setShowCreateRoomModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showGameModal, setShowGameModal] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);
  const [roomGameModalMode, setRoomGameModalMode] = useState<'arena' | 'lobby'>('arena');
  const [dismissedRoomGameIds, setDismissedRoomGameIds] = useState<Record<string, boolean>>({});
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [feedDeepLink, setFeedDeepLink] = useState<{
    postId?: string;
    commentId?: string;
    openComments?: boolean;
    storyId?: string;
  } | null>(null);
  const [royalGiftBanner, setRoyalGiftBanner] = useState<RoyalGiftBannerEvent | null>(null);
  const [royalBannerConfirm, setRoyalBannerConfirm] = useState<RoyalGiftBannerEvent | null>(null);
  const royalBannerTimerRef = useRef<number | null>(null);
  const [openMatchVotingTick, setOpenMatchVotingTick] = useState(0);
  const clearFeedDeepLink = useCallback(() => setFeedDeepLink(null), []);
  const [giftDrawerState, setGiftDrawerState] = useState<{ open: boolean; recipientUid?: string }>({
    open: false,
  });
  const [viewingProfileUid, setViewingProfileUid] = useState<string | null>(null);

  const [passwordPromptRoom, setPasswordPromptRoom] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordChecking, setPasswordChecking] = useState(false);

  const [giftQueue, setGiftQueue] = useState<GiftQueueState>(createInitialGiftQueueState);
  const [giftPreferences, setGiftPreferences] = useState<GiftPreferences>(loadGiftPreferences);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const [wsReady, setWsReady] = useState(false);
  const seenGiftIdsRef = useRef<Set<string>>(new Set());
  const verifiedRoomsRef = useRef<Set<string>>(new Set());
  const appShellRef = useRef<HTMLDivElement | null>(null);

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const activeOnlineGameIdRef = useRef<string | null>(null);
  activeOnlineGameIdRef.current = activeOnlineGameId;
  const searchingOnlineGameIdRef = useRef<string | null>(null);
  searchingOnlineGameIdRef.current = searchingOnlineGameId;
  const matchmakingInFlightRef = useRef(false);
  const onlineGamesRef = useRef<RoomGameState[]>([]);
  onlineGamesRef.current = onlineGames;
  const watchedGameId =
    spectatingGame?.id ??
    activeOnlineGameId ??
    searchingOnlineGameId ??
    (showGameModal && roomGameModalMode === 'arena' && activeRoomId
      ? activeGamesByRoom[activeRoomId]?.id ?? null
      : null);
  const watchedGameIdRef = useRef<string | null>(null);
  watchedGameIdRef.current = watchedGameId;

  const ongoingRoomGames = useMemo(() => {
    const list: Array<{
      game: RoomGameState;
      roomId: string;
      roomTitle: string;
      spectatorCount: number;
    }> = [];
    for (const [rid, game] of Object.entries(activeGamesByRoom)) {
      if (!game || game.status === 'finished') continue;
      const roomObj = rooms.find((r) => r.id === rid);
      const isPlayer = game.players.some((p) => p.uid === currentUser.uid);
      const isCurrentRoom = activeRoomId === rid;
      const canAccess =
        !roomObj ||
        roomObj.privacy !== 'private' ||
        roomObj.hostId === currentUser.uid ||
        isPlayer ||
        isCurrentRoom ||
        currentUser.isAdmin === true ||
        isUserPrimaryOwner(currentUser);
      if (!canAccess) continue;
      list.push({
        game,
        roomId: rid,
        roomTitle: roomObj?.title || 'غرفة صوتية',
        spectatorCount: spectatorCountByGameId[game.id] ?? 0,
      });
    }
    return list;
  }, [activeGamesByRoom, rooms, spectatorCountByGameId, activeRoomId, currentUser]);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    setActivityEntries(readUserActivityLog(currentUser.uid));
  }, [currentUser.uid]);

  const logUserAction = useCallback(
    (
      entry: Omit<import('./types').UserActivityEntry, 'id' | 'uid' | 'createdAt'>,
      targetUid?: string
    ) => {
      const uid = targetUid || currentUser.uid;
      if (!uid) return;
      const next = recordUserActivity(uid, entry);
      if (uid === currentUser.uid) {
        setActivityEntries(next);
      }
    },
    [currentUser.uid]
  );

  const handleUpdateGiftPreferences = useCallback(
    (next: GiftPreferences) => {
      setGiftPreferences(next);
      saveGiftPreferences(next);
      logUserAction({
        category: 'account',
        action: 'preferences_update',
        title: 'تحديث إعدادات الهدايا والمؤثرات',
        detail: `الصوت: ${next.sfxMuted ? 'مكتوم' : 'مفعّل'} · المؤثرات: ${next.reducedEffects ? 'خفيفة' : 'كاملة'}`,
      });
    },
    [logUserAction]
  );

  const handleToggleGiftSfx = useCallback(() => {
    setGiftPreferences((prev) => {
      const next = { ...prev, sfxMuted: !prev.sfxMuted };
      saveGiftPreferences(next);
      return next;
    });
  }, []);

  const launchCelebration = useCallback((ev: GiftEvent) => {
    if (seenGiftIdsRef.current.has(ev.id)) return;
    seenGiftIdsRef.current.add(ev.id);
    if (seenGiftIdsRef.current.size > 200) {
      const firstKey = seenGiftIdsRef.current.values().next().value;
      if (firstKey) seenGiftIdsRef.current.delete(firstKey);
    }
    setGiftQueue((prev) => enqueueGiftEvent(prev, ev, Date.now()).state);
  }, []);

  const launchCelebrationRef = useRef(launchCelebration);
  launchCelebrationRef.current = launchCelebration;

  useEffect(() => {
    if (!giftQueue.activeVip) return;
    const delayMs = Math.max(300, giftQueue.activeVip.expiresAt - Date.now());
    const timerId = window.setTimeout(() => {
      setGiftQueue((prev) => completeActiveVip(prev, Date.now()));
    }, delayMs);
    return () => window.clearTimeout(timerId);
  }, [giftQueue.activeVip]);

  useEffect(() => {
    if (giftQueue.activeBanners.length === 0 && giftQueue.bannerQueue.length === 0) return;
    const earliestExpiry =
      giftQueue.activeBanners.length > 0
        ? Math.min(...giftQueue.activeBanners.map((b) => b.expiresAt))
        : Date.now() + 200;
    const delayMs = Math.max(120, earliestExpiry - Date.now());
    const timerId = window.setTimeout(() => {
      setGiftQueue((prev) => dismissExpiredBanners(prev, Date.now()));
    }, delayMs);
    return () => window.clearTimeout(timerId);
  }, [giftQueue.activeBanners, giftQueue.bannerQueue]);

  const restoreMissingGiftMedia = useCallback(
    async (uid: string, missingMediaUrls: string[]) => {
      if (missingMediaUrls.length === 0) return;
      let restoredAny = false;
      await Promise.all(
        missingMediaUrls.map(async (mediaUrl) => {
          try {
            let blob = await loadMediaBlobBackup(mediaUrl);
            if (!blob && auth.currentUser?.emailVerified && isLocalGiftUploadUrl(mediaUrl)) {
              blob = await fetchGiftMediaFromFirestore(mediaUrl);
              if (blob) {
                await saveMediaBlobBackup(mediaUrl, blob.mimeType, blob.bytes);
              }
            }
            if (blob) {
              await hydrateGiftMediaApi(uid, mediaUrl, blob.mimeType, blob.bytes);
              restoredAny = true;
            }
          } catch (err) {
            console.error('Media restore failed for', mediaUrl, err);
          }
        })
      );
      if (restoredAny && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sawtna:media-restored'));
      }
    },
    []
  );

  const hydrateAllPersistence = useCallback(
    async (uid: string, data: BootstrapResponse) => {
      const localSnapshot = readLocalPersistedSnapshot();
      const seedRoomIds = new Set(INITIAL_ROOMS.map((r) => r.id));

      const [fsRoomsRes, fsGiftsRes] = await Promise.allSettled([
        fetchFirestoreRooms(),
        fetchFirestoreGiftCatalog(),
      ]);
      const firestoreRooms = fsRoomsRes.status === 'fulfilled' ? fsRoomsRes.value : [];
      const firestoreGifts = fsGiftsRes.status === 'fulfilled' ? fsGiftsRes.value : [];

      const deletedRoomIds = Array.from(
        new Set([...(data.deletedRoomIds ?? []), ...localSnapshot.deletedRoomIds])
      );
      const deletedGiftIds = Array.from(
        new Set([...(data.deletedGiftIds ?? []), ...localSnapshot.deletedGiftIds])
      );

      const serverRoomMap: Record<string, VoiceRoom> = {};
      for (const r of data.rooms) {
        serverRoomMap[r.id] = r;
      }
      const mergedRooms = mergeRoomsSnapshots(
        serverRoomMap,
        [...localSnapshot.rooms, ...firestoreRooms],
        deletedRoomIds,
        seedRoomIds
      );
      const nonSeedRooms = Object.values(mergedRooms.rooms).filter(
        (r) => !seedRoomIds.has(r.id)
      );

      const serverGiftChanges = extractPersistableGiftChanges(data.giftCatalog);
      const mergedCatalogFull = mergeGiftCatalogSnapshots(
        GIFT_REGISTRY,
        [localSnapshot.gifts, firestoreGifts, serverGiftChanges],
        deletedGiftIds
      );
      const persistableGiftChanges = extractPersistableGiftChanges(mergedCatalogFull);

      if (nonSeedRooms.length > 0 || persistableGiftChanges.length > 0 || deletedRoomIds.length > 0 || deletedGiftIds.length > 0) {
        const hydrated = await hydratePersistenceApi(uid, {
          rooms: nonSeedRooms,
          giftCatalog: persistableGiftChanges,
          deletedRoomIds,
          deletedGiftIds,
        });

        if (hydrated.missingMediaUrls.length > 0) {
          await restoreMissingGiftMedia(uid, hydrated.missingMediaUrls);
        }

        setRooms(hydrated.rooms);
        if (hydrated.giftCatalog.length > 0) {
          setGiftCatalog(hydrated.giftCatalog);
        }

        const hydratedNonSeedRooms = hydrated.rooms.filter((r) => !seedRoomIds.has(r.id));
        saveLocalPersistedRoomsBulk(hydratedNonSeedRooms, deletedRoomIds);
        saveLocalPersistedCatalog(
          hydrated.allGiftCatalog ?? hydrated.giftCatalog,
          deletedGiftIds
        );
      } else {
        saveLocalPersistedRoomsBulk(
          data.rooms.filter((r) => !seedRoomIds.has(r.id)),
          deletedRoomIds
        );
        saveLocalPersistedCatalog(data.giftCatalog, deletedGiftIds);
      }
    },
    [restoreMissingGiftMedia]
  );

  const loadBootstrap = useCallback(
    async (uid: string) => {
      if (!uid) return;
      try {
        const data = await fetchBootstrap(uid);
        const savedFavs = readFavoriteRooms(uid);
        const mergedUser: UserProfile = {
          ...data.currentUser,
          favoriteRoomIds: Array.from(
            new Set([...(data.currentUser.favoriteRoomIds ?? []), ...savedFavs])
          ),
        };
        // Keep banned authenticated users stably on the ban screen instead of kicking/flickering
        const hasSignedInSession =
          isFirebaseSignedInRef.current || (!mergedUser.isDemoAccount && Boolean(mergedUser.uid) && !mergedUser.uid.startsWith('guest_'));
        if (mergedUser.isBanned && hasSignedInSession) {
          setCurrentUser(mergedUser);
          setIsAuthenticated(true);
          setAuthInitialized(true);
          return;
        }
        const verified = isVerifiedAuthenticatedUser(
          mergedUser,
          isFirebaseSignedInRef.current
        );
        const allowGuestEntry =
          isGuestSessionRef.current &&
          !mergedUser.isBanned &&
          mergedUser.uid.startsWith('guest_');
        if (!verified && !allowGuestEntry) {
          clearAuthUid();
          setIsAuthenticated(false);
          setActiveUid('');
          setCurrentUser(createDefaultGuestUser());
          setAuthInitialized(true);
          return;
        }

        setCurrentUser(mergedUser);
        setIsAuthenticated(true);
        setAuthInitialized(true);
        setCommunityUsers(data.communityUsers);
        setRooms(data.rooms);
        // Never hydrate old room chat history for users entering/re-entering rooms
        setMessagesByRoom({});
        if (data.giftCatalog.length > 0) setGiftCatalog(data.giftCatalog);
        if (Array.isArray(data.storeCosmetics)) {
          setLiveCosmeticsCatalog(data.storeCosmetics);
          setStoreCosmetics(data.storeCosmetics);
        }
        if (Array.isArray(data.storeThemes)) {
          setLiveRoomThemesCatalog(data.storeThemes);
          setStoreThemes(data.storeThemes);
        }
        if (Array.isArray(data.storeVipPackages)) {
          setLiveVipPackagesCatalog(data.storeVipPackages);
          setStoreVipPackages(data.storeVipPackages);
        }
        if (data.roomLeague) {
          setRoomLeague(data.roomLeague);
        }
        if (Array.isArray(data.recentOpponents)) {
          setRecentOpponents(data.recentOpponents);
        }
        if (data.categories.length > 0) setCategories(data.categories);
        setWalletTransactions(data.walletTransactions);
        setDailyClaimed(data.dailyClaimed);
        setFriendships(data.friendships);
        setDirectMessages(data.directMessages);
        setNotifications(data.notifications);
        setActiveGamesByRoom(data.activeGamesByRoom);
        setActiveEventsByRoom(data.activeEventsByRoom ?? {});
        setOnlineGames(data.onlineGames ?? []);
        setOpenOnlineGames(data.openOnlineGames ?? []);
        setFriendOnlineGames(data.friendOnlineGames ?? []);
        setOnlineInvites(data.onlineInvites ?? []);

        await hydrateAllPersistence(uid, data);
      } catch (err) {
        console.error('Bootstrap error:', err);
        setAuthInitialized(true);
      }
    },
    [hydrateAllPersistence]
  );

  useEffect(() => {
    setAdminToken('');
    if (!activeUid) return;
    void loadBootstrap(activeUid);
  }, [activeUid, loadBootstrap]);

  useEffect(() => {
    void getRedirectResult(auth).catch((err: unknown) => {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err || '');
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `النطاق (${host}) غير مصرح به في مشروع Firebase (${firebaseProjectId}). تأكد من إضافة "${host}" في Authorized domains لهذا المشروع، أو استخدم تسجيل الدخول بالبريد الإلكتروني أدناه.`
        );
      }
    });
  }, []);

  // Firebase Auth listener (merges Google account cleanly into backend session)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && fbUser.emailVerified) {
        try {
          let displayName = (fbUser.displayName || 'عضو سَمَر').trim().slice(0, 50);
          let handle = (fbUser.email?.split('@')[0] || `samar_${fbUser.uid.slice(0, 6)}`)
            .replace(/[^a-zA-Z0-9_.]/g, '')
            .slice(0, 32) || 'samar.user';
          let avatarUrl = (fbUser.photoURL || '').slice(0, 500);
          let bio = 'مستمع ومتفاعل في غرف صَوتنا الصوتية';

          try {
            const synced = await syncSignedInUserProfile(fbUser);
            displayName = synced.displayName;
            handle = synced.handle;
            avatarUrl = synced.avatarUrl;
            bio = synced.bio;
          } catch {
            // Firestore is optional when using MongoDB backend + custom Firebase Auth project
          }

          const sessionRes = await syncSessionApi({
            uid: fbUser.uid,
            displayName,
            handle,
            avatarUrl,
            email: fbUser.email || undefined,
            bio,
          });
          setCurrentUser((prev) => ({ ...prev, ...sessionRes.user }));
          isFirebaseSignedInRef.current = true;
          setIsFirebaseSignedIn(true);
          setIsAuthenticated(true);
          setAuthInitialized(true);
          saveAuthUid(fbUser.uid);

          // Push any locally created gifts/rooms up to Firestore once verified owner signs in
          const localSnap = readLocalPersistedSnapshot();
          if ((fbUser.email || '').trim().toLowerCase() === 'zzam8160@gmail.com') {
            for (const g of localSnap.gifts) {
              void upsertFirestoreGift(g).catch(() => {});
            }
          }
          for (const r of localSnap.rooms) {
            if (r.hostId === fbUser.uid) {
              void upsertFirestoreRoom(r).catch(() => {});
            }
          }

          if (sessionRes.user.isBanned) {
            setActiveUid(fbUser.uid);
            return;
          }

          if (fbUser.uid === activeUid) {
            await loadBootstrap(fbUser.uid);
          } else {
            setActiveUid(fbUser.uid);
          }
        } catch (err) {
          console.error(err);
          setAuthInitialized(true);
        }
      } else {
        isFirebaseSignedInRef.current = false;
        setIsFirebaseSignedIn(false);
        if (!readSavedAuthUid() && !isGuestSessionRef.current) {
          setIsAuthenticated(false);
          setAuthInitialized(true);
        }
      }
    });
    return unsubscribe;
  }, [activeUid, loadBootstrap]);

  // Real-Time WebSocket Client with Auto-Reconnect & State Resync
  useEffect(() => {
    if (!isAuthenticated || !activeUid || currentUser.isBanned) {
      setWsReady(false);
      return;
    }
    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let activeSocket: WebSocket | null = null;
    let hasConnectedOnce = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      activeSocket = ws;
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (disposed) {
          ws.close();
          return;
        }
        const reconnected = hasConnectedOnce;
        hasConnectedOnce = true;
        reconnectAttempt = 0;
        setWsReady(true);

        const u = currentUserRef.current;
        ws.send(
          JSON.stringify({
            type: 'auth:identify',
            user: {
              uid: activeUid,
              displayName: u.displayName,
              avatarUrl: u.avatarUrl,
              level: u.level,
            },
          })
        );
        if (activeRoomIdRef.current) {
          ws.send(JSON.stringify({ type: 'room:join', roomId: activeRoomIdRef.current }));
        }
        if (watchedGameIdRef.current) {
          ws.send(JSON.stringify({ type: 'game:watch', gameId: watchedGameIdRef.current }));
        }
        if (reconnected) {
          void loadBootstrap(activeUid);
        }
      });

      ws.addEventListener('close', () => {
        setWsReady(false);
        if (wsRef.current === ws) wsRef.current = null;
        if (!disposed) {
          const delay = Math.min(8000, 800 * Math.pow(1.6, reconnectAttempt));
          reconnectAttempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      });

      ws.addEventListener('error', () => {
        // Close listener handles reconnect backoff
      });

      ws.addEventListener('message', (event) => {
        try {
          const data = JSON.parse(String(event.data)) as Record<string, unknown>;
          const type = String(data.type || '');

          if (type === 'room:state' && data.room) {
            const updatedRoom = data.room as VoiceRoom;
            setRooms((prev) => {
              const exists = prev.some((r) => r.id === updatedRoom.id);
              if (!exists) return [updatedRoom, ...prev];
              return prev.map((r) => (r.id === updatedRoom.id ? updatedRoom : r));
            });
          } else if (type === 'room:summary' && data.room) {
            const updatedRoom = data.room as VoiceRoom;
            setRooms((prev) => prev.map((r) => (r.id === updatedRoom.id ? updatedRoom : r)));
          } else if (type === 'room:created' && data.room) {
            const created = data.room as VoiceRoom;
            setRooms((prev) => (prev.some((r) => r.id === created.id) ? prev : [created, ...prev]));
          } else if (type === 'room:deleted' && data.roomId) {
            const deletedId = String(data.roomId);
            setRooms((prev) => prev.filter((r) => r.id !== deletedId));
            if (activeRoomIdRef.current === deletedId) {
              setMessagesByRoom((prev) => ({ ...prev, [deletedId]: [] }));
              setActiveRoomId(null);
              setShowStageScreen(false);
              showToastRef.current('تم إغلاق وحذف هذه الغرفة من قِبل المضيف.');
            }
          } else if (type === 'room:kicked' && data.roomId) {
            const kickedRoomId = String(data.roomId);
            if (activeRoomIdRef.current === kickedRoomId) {
              setMessagesByRoom((prev) => ({ ...prev, [kickedRoomId]: [] }));
              setActiveRoomId(null);
              setShowStageScreen(false);
              showToastRef.current(String(data.reason || 'تم إخراجك من الغرفة.'));
            }
          } else if (type === 'room:error' && data.error) {
            showToastRef.current(String(data.error));
          } else if (type === 'chat:message' && data.message) {
            const msg = data.message as RoomMessage;
            if (activeRoomIdRef.current !== msg.roomId) return;
            setMessagesByRoom((prev) => {
              const list = prev[msg.roomId] ?? [];
              if (list.some((m) => m.id === msg.id)) return prev;
              return { ...prev, [msg.roomId]: [...list, msg] };
            });
          } else if (type === 'chat:deleted' && data.roomId && data.messageId) {
            const rid = String(data.roomId);
            const mid = String(data.messageId);
            const updatedMsg = data.message as RoomMessage | undefined;
            setMessagesByRoom((prev) => ({
              ...prev,
              [rid]: (prev[rid] ?? []).map((m) =>
                m.id === mid
                  ? updatedMsg
                    ? { ...m, ...updatedMsg, isDeleted: true, text: 'تم مسح الرسالة' }
                    : {
                        ...m,
                        isDeleted: true,
                        text: 'تم مسح الرسالة',
                        type: 'chat' as const,
                        imageUrl: undefined,
                        stickerUrl: undefined,
                        smileyId: undefined,
                        replyTo: undefined,
                      }
                  : m
              ),
            }));
          } else if (type === 'gift:received' && data.giftEvent) {
            launchCelebrationRef.current(data.giftEvent as GiftEvent);
          } else if (type === 'game:state' && data.roomId && data.game) {
            const rid = String(data.roomId);
            const game = data.game as RoomGameState;
            setActiveGamesByRoom((prev) => ({ ...prev, [rid]: game }));
            if (typeof data.spectatorCount === 'number') {
              const countVal = data.spectatorCount;
              setSpectatorCountByGameId((prev) => ({ ...prev, [game.id]: countVal }));
            }
            if (Array.isArray(data.spectators)) {
              setSpectatorsByGameId((prev) => ({
                ...prev,
                [game.id]: data.spectators as GameSpectatorInfo[],
              }));
            }
          } else if (type === 'game:closed' && data.roomId) {
            const rid = String(data.roomId);
            setActiveGamesByRoom((prev) => {
              const copy = { ...prev };
              delete copy[rid];
              return copy;
            });
          } else if (type === 'event:state' && data.roomId && data.event) {
            const rid = String(data.roomId);
            const ev = data.event as import('./types').RoomEventState;
            setActiveEventsByRoom((prev) => ({ ...prev, [rid]: ev }));
          } else if (type === 'event:cleared' && data.roomId) {
            const rid = String(data.roomId);
            setActiveEventsByRoom((prev) => {
              const copy = { ...prev };
              delete copy[rid];
              return copy;
            });
          } else if (type === 'soundboard:played' && data.roomId && data.event) {
            const rid = String(data.roomId);
            const ev = data.event as SoundboardPlayEvent;
            setLatestSoundboardByRoom((prev) => ({ ...prev, [rid]: ev }));
          } else if (type === 'room:thrown' && data.roomId && data.event) {
            const rid = String(data.roomId);
            const ev = data.event as ThrowablePlayEvent;
            setLatestRoomThrowByRoom((prev) => ({ ...prev, [rid]: ev }));
          } else if (type === 'room:pinned-throws' && data.roomId) {
            const rid = String(data.roomId);
            const map = (data.pinnedByUid ?? {}) as Record<string, PinnedThrowState>;
            setPinnedThrowsByRoom((prev) => ({ ...prev, [rid]: map }));
          } else if (type === 'game:thrown' && data.gameId && data.event) {
            const gid = String(data.gameId);
            const ev = data.event as ThrowablePlayEvent;
            setLatestGameThrowByGameId((prev) => ({ ...prev, [gid]: ev }));
          } else if (type === 'game:pinned-throws' && data.gameId) {
            const gid = String(data.gameId);
            const map = (data.pinnedByUid ?? {}) as Record<string, PinnedThrowState>;
            setPinnedThrowsByGame((prev) => ({ ...prev, [gid]: map }));
          } else if (type === 'online-game:state' && data.game) {
            const g = data.game as RoomGameState;
            setOnlineGames((prev) => {
              const exists = prev.some((x) => x.id === g.id);
              if (!exists) return [g, ...prev];
              return prev.map((x) => (x.id === g.id ? g : x));
            });
            setOpenOnlineGames((prev) => prev.filter((x) => x.id !== g.id));
            if (typeof data.spectatorCount === 'number') {
              const countVal = data.spectatorCount;
              setSpectatorCountByGameId((prev) => ({ ...prev, [g.id]: countVal }));
            }
            if (Array.isArray(data.spectators)) {
              setSpectatorsByGameId((prev) => ({
                ...prev,
                [g.id]: data.spectators as GameSpectatorInfo[],
              }));
            }
            if (searchingOnlineGameIdRef.current === g.id && g.status === 'playing') {
              setSearchingOnlineGameId(null);
              setActiveOnlineGameId(g.id);
              gameSoundFx.playTurnChime();
              showToastRef.current('اكتمل عدد اللاعبين! بدأت المباراة الآن.');
            }
          } else if (type === 'online-game:closed' && data.gameId) {
            const gid = String(data.gameId);
            if (searchingOnlineGameIdRef.current === gid) {
              setSearchingOnlineGameId(null);
            }
            const openFinished =
              activeOnlineGameIdRef.current === gid &&
              onlineGamesRef.current.some((x) => x.id === gid && x.status === 'finished');
            if (!openFinished) {
              setOnlineGames((prev) => prev.filter((x) => x.id !== gid));
              setActiveOnlineGameId((prev) => (prev === gid ? null : prev));
            }
          } else if (type === 'game:chat' && data.gameId && data.message) {
            const gid = String(data.gameId);
            const chatMsg = data.message as GameChatMessage;
            setGameChatByGameId((prev) => {
              const existing = prev[gid] ?? [];
              if (existing.some((m) => m.id === chatMsg.id)) return prev;
              return { ...prev, [gid]: [...existing, chatMsg].slice(-120) };
            });
          } else if (type === 'spectate:sync' && data.game) {
            const g = data.game as RoomGameState;
            setSpectatingGame((prev) => (prev && prev.id === g.id ? g : prev));
            if (Array.isArray(data.chatMessages)) {
              setGameChatByGameId((prev) => ({
                ...prev,
                [g.id]: (data.chatMessages as GameChatMessage[]).slice(-120),
              }));
            }
            if (typeof data.spectatorCount === 'number') {
              const countVal = data.spectatorCount;
              setSpectatorCountByGameId((prev) => ({ ...prev, [g.id]: countVal }));
            }
            if (Array.isArray(data.spectators)) {
              setSpectatorsByGameId((prev) => ({
                ...prev,
                [g.id]: data.spectators as GameSpectatorInfo[],
              }));
            }
          } else if (type === 'spectate:state' && data.game) {
            const g = data.game as RoomGameState;
            setSpectatingGame((prev) => (prev && prev.id === g.id ? g : prev));
            if (typeof data.spectatorCount === 'number') {
              const countVal = data.spectatorCount;
              setSpectatorCountByGameId((prev) => ({ ...prev, [g.id]: countVal }));
            }
            if (Array.isArray(data.spectators)) {
              setSpectatorsByGameId((prev) => ({
                ...prev,
                [g.id]: data.spectators as GameSpectatorInfo[],
              }));
            }
          } else if (type === 'spectate:count' && data.gameId && typeof data.spectatorCount === 'number') {
            const gid = String(data.gameId);
            const countVal = data.spectatorCount;
            setSpectatorCountByGameId((prev) => ({ ...prev, [gid]: countVal }));
            if (Array.isArray(data.spectators)) {
              setSpectatorsByGameId((prev) => ({
                ...prev,
                [gid]: data.spectators as GameSpectatorInfo[],
              }));
            }
          } else if (type === 'spectate:closed' && data.gameId) {
            const gid = String(data.gameId);
            setSpectatingGame((prev) => {
              if (prev && prev.id === gid) {
                if (prev.status === 'finished') {
                  return prev;
                }
                showToastRef.current('انتهت المباراة التي كنت تشاهدها.');
                return null;
              }
              return prev;
            });
          } else if (type === 'online-game:invite' && data.invite) {
            const inv = data.invite as OnlineGameInvite;
            setOnlineInvites((prev) =>
              prev.some((i) => i.id === inv.id) ? prev : [inv, ...prev]
            );
            showToastRef.current(`تحدي أونلاين جديد من ${inv.fromName}!`);
          } else if (type === 'online-game:invite-responded' && data.invite) {
            const inv = data.invite as OnlineGameInvite;
            setOnlineInvites((prev) => prev.filter((i) => i.id !== inv.id));
            if (inv.status === 'accepted') {
              showToastRef.current('قبل صديقك التحدي! بدأت المباراة الآن.');
            } else {
              showToastRef.current('تم رفض دعوة التحدي.');
            }
          } else if (type === 'wallet:sync' && typeof data.coins === 'number') {
            const nextCoins = data.coins;
            setCurrentUser((prev) => ({ ...prev, coins: nextCoins }));
            if (Array.isArray(data.transactions)) {
              setWalletTransactions(data.transactions as WalletTransaction[]);
            }
          } else if (type === 'online-game:lobby-refresh') {
            void fetchOnlineGamesApi(currentUserRef.current.uid)
              .then((snap) => {
                setOnlineGames((prev) => {
                  const openId = activeOnlineGameIdRef.current;
                  if (!openId || snap.myGames.some((g) => g.id === openId)) {
                    return snap.myGames;
                  }
                  const openGame = prev.find((g) => g.id === openId);
                  return openGame ? [openGame, ...snap.myGames] : snap.myGames;
                });
                setOpenOnlineGames(snap.openTables);
                setFriendOnlineGames(snap.friendGames ?? []);
                setOnlineInvites(snap.invites);
              })
              .catch(() => {});
          } else if (type === 'notification:new' && data.notification) {
            const notif = data.notification as AppNotification;
            setNotifications((prev) =>
              prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]
            );
            showToastRef.current(notif.title);
          } else if (type === 'feed:post-created' && data.post) {
            const incoming = data.post as FeedPost;
            const myUid = currentUserRef.current.uid;
            setFeedPosts((prev) =>
              prev.some((p) => p.id === incoming.id)
                ? prev
                : [
                    {
                      ...incoming,
                      likedByMe: incoming.likeUids?.includes(myUid) ?? false,
                      savedByMe: Boolean(incoming.savedByMe),
                    },
                    ...prev,
                  ]
            );
          } else if (type === 'feed:post-updated' && data.post) {
            const incoming = data.post as FeedPost;
            const myUid = currentUserRef.current.uid;
            setFeedPosts((prev) =>
              prev.map((p) =>
                p.id === incoming.id
                  ? {
                      ...incoming,
                      likedByMe: incoming.likeUids?.includes(myUid) ?? false,
                      savedByMe: p.savedByMe ?? incoming.savedByMe ?? false,
                      allowedUids:
                        incoming.authorUid === myUid
                          ? incoming.allowedUids ?? p.allowedUids
                          : undefined,
                    }
                  : p
              )
            );
          } else if (type === 'feed:post-deleted' && typeof data.postId === 'string') {
            setFeedPosts((prev) => prev.filter((p) => p.id !== data.postId));
          } else if (type === 'feed:story-created' && data.story) {
            const incoming = data.story as FeedStory;
            setFeedStories((prev) =>
              prev.some((s) => s.id === incoming.id) ? prev : [incoming, ...prev]
            );
          } else if (type === 'feed:story-updated' && data.story) {
            const incoming = data.story as FeedStory;
            const myUid = currentUserRef.current.uid;
            setFeedStories((prev) =>
              prev.map((s) =>
                s.id === incoming.id
                  ? {
                      ...incoming,
                      likedByMe: Array.isArray(incoming.likeUids)
                        ? incoming.likeUids.includes(myUid)
                        : s.likedByMe,
                    }
                  : s
              )
            );
          } else if (type === 'feed:story-deleted' && typeof data.storyId === 'string') {
            setFeedStories((prev) => prev.filter((s) => s.id !== data.storyId));
          } else if (type === 'dm:new' && data.message) {
            const dm = data.message as DirectMessage;
            setDirectMessages((prev) => (prev.some((d) => d.id === dm.id) ? prev : [...prev, dm]));
            showToastRef.current(`رسالة خاصة جديدة من ${dm.senderName}`);
          } else if (type === 'friend:invite') {
            const fromName = String(data.fromName || 'صديق');
            const roomTitle = String(data.roomTitle || 'غرفة صوتية');
            showToastRef.current(`دعوة جديدة من ${fromName} للانضمام إلى ${roomTitle}`);
          } else if (type === 'friendship:removed') {
            const otherUid = typeof data.otherUid === 'string' ? data.otherUid : '';
            const removedIds = Array.isArray(data.removedFriendshipIds)
              ? new Set(data.removedFriendshipIds.map(String))
              : null;
            setFriendships((prev) =>
              prev.filter((f) => {
                if (removedIds && removedIds.has(f.id)) return false;
                if (otherUid && f.participants.includes(otherUid)) return false;
                return true;
              })
            );
            if (otherUid) {
              setActiveChatFriendUid((curr) => (curr === otherUid ? null : curr));
              setFriendOnlineGames((prev) =>
                prev.filter((g) => !g.players.some((p) => p.uid === otherUid))
              );
            }
          } else if (type === 'friend:privacy-updated' && typeof data.uid === 'string') {
            const targetUid = data.uid;
            const allowFollow = data.allowFriendRoomFollow !== false;
            const allowSpectate = data.allowFriendGameSpectate !== false;
            setCommunityUsers((prev) =>
              prev.map((u) =>
                u.uid === targetUid
                  ? {
                      ...u,
                      allowFriendRoomFollow: allowFollow,
                      allowFriendGameSpectate: allowSpectate,
                      ...(allowFollow ? {} : { currentRoomId: null, currentRoomTitle: null }),
                    }
                  : u
              )
            );
            if (!allowSpectate) {
              setFriendOnlineGames((prev) =>
                prev.filter((g) => !g.players.some((p) => p.uid === targetUid))
              );
            }
            if (targetUid !== currentUserRef.current.uid) {
              void loadBootstrap(currentUserRef.current.uid);
            }
          } else if (type === 'user:updated' && data.user) {
            const updatedUser = data.user as UserProfile;
            if (updatedUser.uid === currentUserRef.current.uid) {
              setCurrentUser((prev) => ({ ...prev, ...updatedUser }));
            }
          } else if (type === 'gems:agents-updated') {
            setAgentsRefreshTick((t) => t + 1);
          } else if (type === 'agent:portal-updated') {
            setAgentPortalRefreshTick((t) => t + 1);
          } else if (type === 'match_voting:updated') {
            setMatchVotingRefreshTick((t) => t + 1);
          } else if (type === 'room_league:updated' && data.roomLeague) {
            setRoomLeague(data.roomLeague as RoomLeagueSnapshot);
          } else if (type === 'game_league:updated') {
            setGameLeagueRefreshTick((t) => t + 1);
          } else if (type === 'admin:activity' && data.entry) {
            setLatestAdminActivity(data.entry as import('./types').MemberActivityEntry);
          } else if (type === 'catalog:updated' && Array.isArray(data.giftCatalog)) {
            setGiftCatalog(data.giftCatalog as GiftItem[]);
          } else if (type === 'store:updated') {
            if (Array.isArray(data.storeCosmetics)) {
              const nextCosmetics = data.storeCosmetics as CosmeticItem[];
              setLiveCosmeticsCatalog(nextCosmetics);
              setStoreCosmetics(nextCosmetics);
            }
            if (Array.isArray(data.storeThemes)) {
              const nextThemes = data.storeThemes as RoomThemeItem[];
              setLiveRoomThemesCatalog(nextThemes);
              setStoreThemes(nextThemes);
            }
            if (Array.isArray(data.storeVipPackages)) {
              const nextVip = data.storeVipPackages as VipPackage[];
              setLiveVipPackagesCatalog(nextVip);
              setStoreVipPackages(nextVip);
            }
          } else if (type === 'room:royal-gift-banner' && data.banner) {
            const banner = data.banner as RoyalGiftBannerEvent;
            setRoyalGiftBanner(banner);
            if (royalBannerTimerRef.current) window.clearTimeout(royalBannerTimerRef.current);
            royalBannerTimerRef.current = window.setTimeout(() => {
              setRoyalGiftBanner((curr) => (curr?.id === banner.id ? null : curr));
              royalBannerTimerRef.current = null;
            }, 10500);
          }
        } catch {
          // Ignore invalid socket payloads
        }
      });
    };

    connect();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadBootstrap(activeUid);
        if (!activeSocket || activeSocket.readyState === WebSocket.CLOSED) {
          if (reconnectTimer !== null) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          reconnectAttempt = 0;
          connect();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      setWsReady(false);
      activeSocket?.close();
      wsRef.current = null;
    };
  }, [activeUid, isAuthenticated, currentUser.isBanned, loadBootstrap]);

  // Fallback reconciliation while a game view is open and WebSocket is temporarily offline
  useEffect(() => {
    if (!isAuthenticated || !activeUid) return;
    const hasOpenGame = Boolean(
      spectatingGame ||
        activeOnlineGameId ||
        (showGameModal && activeRoomId && activeGamesByRoom[activeRoomId])
    );
    if (wsReady || !hasOpenGame) return;
    const timer = window.setInterval(() => {
      void loadBootstrap(activeUid);
      if (watchedGameId) {
        void fetchGameViewApi(activeUid, watchedGameId)
          .then((view) => {
            setGameChatByGameId((prev) => ({ ...prev, [watchedGameId]: view.chatMessages }));
            setSpectatorCountByGameId((prev) => ({
              ...prev,
              [watchedGameId]: view.spectatorCount,
            }));
            if (Array.isArray(view.spectators)) {
              setSpectatorsByGameId((prev) => ({
                ...prev,
                [watchedGameId]: view.spectators ?? [],
              }));
            }
            setSpectatingGame((prev) =>
              prev && prev.id === watchedGameId ? view.game : prev
            );
          })
          .catch(() => {});
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [
    isAuthenticated,
    wsReady,
    spectatingGame,
    activeOnlineGameId,
    showGameModal,
    activeRoomId,
    activeGamesByRoom,
    activeUid,
    watchedGameId,
    loadBootstrap,
  ]);

  // Subscribe & hydrate live chat + spectator count for whichever game arena is currently open
  useEffect(() => {
    if (!watchedGameId) return;
    let cancelled = false;
    void fetchGameViewApi(activeUid, watchedGameId)
      .then((view) => {
        if (cancelled) return;
        setGameChatByGameId((prev) => ({ ...prev, [watchedGameId]: view.chatMessages }));
        setSpectatorCountByGameId((prev) => ({
          ...prev,
          [watchedGameId]: view.spectatorCount,
        }));
        if (Array.isArray(view.spectators)) {
          setSpectatorsByGameId((prev) => ({
            ...prev,
            [watchedGameId]: view.spectators ?? [],
          }));
        }
      })
      .catch(() => {});

    if (wsReady && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'game:watch', gameId: watchedGameId }));
    }
    return () => {
      cancelled = true;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'game:unwatch' }));
      }
    };
  }, [watchedGameId, activeUid, wsReady]);

  // Re-identify socket metadata if user profile changes without recreating WS
  useEffect(() => {
    if (!wsReady || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'auth:identify',
        user: {
          uid: currentUser.uid,
          displayName: currentUser.displayName,
          avatarUrl: currentUser.avatarUrl,
          level: currentUser.level,
        },
      })
    );
  }, [wsReady, currentUser.uid, currentUser.displayName, currentUser.avatarUrl, currentUser.level]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  const myActiveSeat = useMemo(
    () => activeRoom?.seats.find((s) => s.occupiedByUid === currentUser.uid) ?? null,
    [activeRoom, currentUser.uid]
  );

  const handleSpeakingChange = useCallback(
    (speaking: boolean) => {
      if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const seat = rooms
        .find((r) => r.id === activeRoomId)
        ?.seats.find((s) => s.occupiedByUid === currentUser.uid);
      if (!seat) return;
      wsRef.current.send(
        JSON.stringify({
          type: 'seat:update',
          roomId: activeRoomId,
          seatIndex: seat.seatIndex,
          action: 'speaking',
          isSpeaking: speaking,
        })
      );
    },
    [activeRoomId, rooms, currentUser.uid]
  );

  const isTrialDemoUser = useMemo(() => {
    if (currentUser.isAdmin || currentUser.isPrimaryOwner || isFirebaseSignedIn) {
      return false;
    }
    if (currentUser.uid.startsWith('user_')) {
      return false;
    }
    return Boolean(
      currentUser.isDemoAccount ||
        currentUser.uid === 'guest_samar_user' ||
        currentUser.uid.startsWith('guest_') ||
        ['host_tariq', 'host_noura', 'member_faisal', 'member_reem', 'member_omar', 'member_dana'].includes(
          currentUser.uid
        )
    );
  }, [currentUser.isAdmin, currentUser.isDemoAccount, currentUser.isPrimaryOwner, currentUser.uid, isFirebaseSignedIn]);

  const {
    audioStatus,
    channelJoined,
    connectedPeersCount,
    micLevel,
    isSpeaking: isMicSpeaking,
    hasActiveSpeaker: agoraHasActiveSpeaker,
    micPermission,
    joinAudioChannel,
    leaveAudioChannel,
    setMusicStreamTrack,
  } = useAgoraAudio({
    roomId: activeRoomId,
    selfUid: currentUser.uid,
    ws: wsRef.current,
    wsReady,
    isSeated: Boolean(myActiveSeat),
    isMuted: Boolean(myActiveSeat?.isMuted ?? true),
    isDeafened: Boolean(giftPreferences.sfxMuted),
    allowMicCapture: !isTrialDemoUser,
    onSpeakingChange: handleSpeakingChange,
    onAudioError: showToast,
  });

  const handleToggleAudioChannel = useCallback(() => {
    if (!activeRoomId) return;
    if (isTrialDemoUser && !channelJoined) {
      showToast('تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ سجّل الدخول بحساب حقيقي.');
      return;
    }
    if (channelJoined || audioStatus === 'connecting') {
      leaveAudioChannel();
      showToast('تم فصل القناة الصوتية (لا تزال داخل الغرفة النصية)');
    } else {
      void joinAudioChannel(activeRoomId);
      showToast('جاري الاتصال بالقناة الصوتية الحية');
    }
  }, [activeRoomId, audioStatus, channelJoined, isTrialDemoUser, joinAudioChannel, leaveAudioChannel, showToast]);

  const ownedRooms = useMemo(
    () => rooms.filter((r) => r.hostId === currentUser.uid),
    [rooms, currentUser.uid]
  );

  const filteredRooms = useMemo(
    () =>
      filterRoomsByCategoryAndSearch(rooms, selectedCategory, searchQuery, {
        privacy: privacyFilter,
        language: languageFilter,
      }),
    [rooms, selectedCategory, searchQuery, privacyFilter, languageFilter]
  );

  const friendsList = useMemo(() => {
    const uids = new Set(
      friendships
        .filter((f) => f.status === 'accepted')
        .map((f) => (f.requesterId === currentUser.uid ? f.recipientId : f.requesterId))
    );
    return Array.from(uids).map(
      (uid) =>
        communityUsers.find((u) => u.uid === uid) ?? {
          uid,
          displayName: 'صديق صَوتنا',
          handle: 'sawtna.friend',
          avatarUrl: '',
          bio: '',
          coins: 0,
          totalGiftsSent: 0,
          totalGiftsReceived: 0,
          level: 5,
          isOnline: true,
        }
    );
  }, [friendships, communityUsers, currentUser.uid]);

  const activeChatFriend = useMemo(() => {
    if (!activeChatFriendUid) return null;
    const matched =
      friendsList.find((f) => f.uid === activeChatFriendUid) ??
      communityUsers.find((u) => u.uid === activeChatFriendUid);
    if (matched) return matched;
    const fr = friendships.find((f) => f.participants.includes(activeChatFriendUid));
    if (!fr) return null;
    return {
      uid: activeChatFriendUid,
      displayName:
        fr.requesterId === activeChatFriendUid
          ? fr.requesterName
          : fr.recipientName || 'صديق صَوتنا',
      handle: 'sawtna.friend',
      avatarUrl:
        fr.requesterId === activeChatFriendUid
          ? fr.requesterAvatar || ''
          : fr.recipientAvatar || '',
      bio: 'صديق متصل على صَوتنا',
      coins: 0,
      totalGiftsSent: 0,
      totalGiftsReceived: 0,
      level: 5,
      isOnline: true,
    } satisfies UserProfile;
  }, [activeChatFriendUid, friendsList, communityUsers, friendships]);

  const activeChatMessages = useMemo(() => {
    if (!activeChatFriend) return [];
    return directMessages.filter(
      (m) =>
        (m.senderUid === currentUser.uid && m.friendUid === activeChatFriend.uid) ||
        (m.senderUid === activeChatFriend.uid && m.friendUid === currentUser.uid) ||
        (m.friendUid === activeChatFriend.uid && m.senderUid === activeChatFriend.uid)
    );
  }, [directMessages, currentUser.uid, activeChatFriend]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const finalizeEnterRoom = useCallback(
    (roomId: string) => {
      // Clear any previous local chat for this room so joining/re-joining always starts fresh
      setMessagesByRoom((prev) => ({ ...prev, [roomId]: [] }));
      setActiveRoomId(roomId);
      setShowStageScreen(true);
      setActiveChatFriendUid(null);
      setActiveTab('rooms');
      appShellRef.current?.scrollTo({ top: 0 });

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'room:join', roomId }));
      }
      if (!isTrialDemoUser) {
        void joinAudioChannel(roomId);
      }
      const joinedRoom = rooms.find((r) => r.id === roomId);
      logUserAction({
        category: 'rooms',
        action: 'room_join',
        title: 'دخول غرفة صوتية',
        detail: joinedRoom ? joinedRoom.title : `غرفة #${roomId}`,
      });
    },
    [isTrialDemoUser, joinAudioChannel, logUserAction, rooms]
  );

  const handleRequestEnterRoom = useCallback(
    (roomId: string) => {
      const target = rooms.find((r) => r.id === roomId);
      if (!target) {
        showToast('الغرفة غير موجودة أو تم إغلاقها.');
        return;
      }
      if (target.bans?.some((b) => b.uid === currentUser.uid)) {
        showToast('أنت محظور من دخول هذه الغرفة.');
        return;
      }
      const needsPrompt =
        target.hasPassword &&
        target.hostId !== currentUser.uid &&
        !currentUser.isAdmin &&
        !verifiedRoomsRef.current.has(roomId);

      if (needsPrompt) {
        setPasswordInput('');
        setPasswordError('');
        setPasswordPromptRoom({ id: target.id, title: target.title });
        return;
      }
      finalizeEnterRoom(roomId);
    },
    [currentUser.isAdmin, currentUser.uid, finalizeEnterRoom, rooms, showToast]
  );

  const handleVerifyRoomPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordPromptRoom) return;
    setPasswordChecking(true);
    setPasswordError('');
    try {
      await verifyRoomPasswordApi(currentUser.uid, passwordPromptRoom.id, passwordInput);
      verifiedRoomsRef.current.add(passwordPromptRoom.id);
      const rid = passwordPromptRoom.id;
      setPasswordPromptRoom(null);
      setPasswordInput('');
      finalizeEnterRoom(rid);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'كلمة المرور غير صحيحة.');
    } finally {
      setPasswordChecking(false);
    }
  };

  const handleLeaveRoom = () => {
    if (!activeRoomId) return;
    const leavingId = activeRoomId;
    leaveAudioChannel();
    setRooms((prev) =>
      prev.map((r) => {
        if (r.id !== leavingId) return r;
        const nextListeners = r.listeners.filter((l) => l.uid !== currentUser.uid);
        return {
          ...r,
          seats: releaseSeatInList(r.seats, currentUser.uid),
          listeners: nextListeners,
          listenerCount: nextListeners.length,
        };
      })
    );
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave', roomId: leavingId }));
    }
    const leavingRoom = rooms.find((r) => r.id === leavingId);
    logUserAction({
      category: 'rooms',
      action: 'room_leave',
      title: 'مغادرة غرفة صوتية',
      detail: leavingRoom ? leavingRoom.title : `غرفة #${leavingId}`,
    });
    setMessagesByRoom((prev) => ({ ...prev, [leavingId]: [] }));
    setActiveRoomId(null);
    setShowStageScreen(false);
  };

  const handleClaimSeat = (seatIndex: number) => {
    if (!activeRoomId) return;
    if (isTrialDemoUser) {
      showToast('تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ سجّل الدخول بحساب حقيقي.');
      return;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'seat:update',
          roomId: activeRoomId,
          seatIndex,
          action: 'claim',
          isMuted: false,
        })
      );
    }
    if (!channelJoined) {
      void joinAudioChannel(activeRoomId);
    }
  };

  const handleVacateSeat = () => {
    if (!activeRoomId) return;
    const seatIdx = myActiveSeat?.seatIndex ?? -1;
    if (seatIdx >= 0 && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'seat:update',
          roomId: activeRoomId,
          seatIndex: seatIdx,
          action: 'leave',
        })
      );
    }
  };

  const handleToggleMute = () => {
    if (!activeRoomId || !myActiveSeat) return;
    const nextMuted = !myActiveSeat.isMuted;
    if (isTrialDemoUser && !nextMuted) {
      showToast('تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ سجّل الدخول بحساب حقيقي.');
      return;
    }
    setRooms((prev) =>
      prev.map((r) =>
        r.id === activeRoomId ? { ...r, seats: toggleSeatMuteInList(r.seats, currentUser.uid) } : r
      )
    );
    if (!nextMuted && !channelJoined) {
      void joinAudioChannel(activeRoomId);
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'seat:update',
          roomId: activeRoomId,
          seatIndex: myActiveSeat.seatIndex,
          action: 'mute',
          isMuted: nextMuted,
        })
      );
    }
  };

  const handleToggleSeatLock = (seatIndex: number) => {
    if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const target = activeRoom?.seats.find((s) => s.seatIndex === seatIndex);
    wsRef.current.send(
      JSON.stringify({
        type: 'seat:update',
        roomId: activeRoomId,
        seatIndex,
        action: 'lock',
        isLocked: !(target?.isLocked ?? false),
      })
    );
  };

  const handleLockAllEmptySeats = () => {
    if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'seat:update',
        roomId: activeRoomId,
        action: 'lock_all_empty',
      })
    );
    showToast('تم قفل جميع المايكات الفارغة');
  };

  const handleUnlockAllSeats = () => {
    if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'seat:update',
        roomId: activeRoomId,
        action: 'unlock_all',
      })
    );
    showToast('تم فتح جميع المايكات ليستخدمها الجميع');
  };

  const handleModMuteSpeaker = (targetUid: string, isMuted: boolean) => {
    if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'seat:update',
        roomId: activeRoomId,
        action: 'mod_mute',
        targetUid,
        isMuted,
      })
    );
  };

  const handleDemoteSpeaker = (targetUid: string) => {
    if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'seat:update',
        roomId: activeRoomId,
        action: 'demote',
        targetUid,
      })
    );
  };

  const handleRequestMic = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!activeRoomId) return { ok: false, error: 'لا توجد غرفة نشطة.' };
    if (isTrialDemoUser) {
      const msg = 'تشغيل المايكات غير متاح للحسابات التجريبية حالياً؛ سجّل الدخول بحساب حقيقي.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    try {
      const res = await requestMicApi(currentUser.uid, activeRoomId);
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      showToast('تم إرسال طلب الصعود إلى المايك للإدارة');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إرسال الطلب.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleDecideMicRequest = async (reqId: string, decision: 'accepted' | 'rejected') => {
    if (!activeRoomId) return;
    try {
      const res = await decideMicRequestApi(currentUser.uid, activeRoomId, reqId, decision);
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      showToast(decision === 'accepted' ? 'تم قبول طلب المايك وإصعاد العضو' : 'تم رفض الطلب');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تنفيذ الطلب');
    }
  };

  const handleModerateMember = async (payload: {
    action: 'kick' | 'ban' | 'unban' | 'set_moderator' | 'revoke_moderator' | 'set_rank';
    targetUid: string;
    role?: 'co_owner' | 'moderator' | 'vip_member' | 'listener';
    permissions?: ModeratorPermission[];
    reason?: string;
  }) => {
    if (!activeRoomId) return;
    try {
      const res = await moderateMemberApi(currentUser.uid, activeRoomId, payload);
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      if (payload.action === 'set_rank') {
        const labelMap: Record<string, string> = {
          co_owner: 'نائب مدير',
          moderator: 'مشرف',
          vip_member: 'عضو مميز',
          listener: 'عضو',
        };
        showToast(`تم تغيير رتبة العضو إلى "${labelMap[payload.role || 'listener'] || 'عضو'}"`);
      } else {
        showToast('تم تحديث صلاحيات وإدارة العضو');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تنفيذ الإجراء');
    }
  };

  const handleUpdateRoomSettings = async (
    patch: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!activeRoomId) return { ok: false, error: 'لا توجد غرفة نشطة.' };
    try {
      const res = await updateRoomApi(currentUser.uid, activeRoomId, patch);
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      saveLocalPersistedRoom(res.room);
      if (auth.currentUser?.emailVerified) {
        void upsertFirestoreRoom(res.room).catch((err) =>
          console.error('Firestore room update sync failed:', err)
        );
      }
      showToast('تم تحديث إعدادات الغرفة');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleReopenRoom = async (roomId: string) => {
    try {
      const res = await updateRoomApi(currentUser.uid, roomId, { status: 'live' });
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      saveLocalPersistedRoom(res.room);
      if (auth.currentUser?.emailVerified) {
        void upsertFirestoreRoom(res.room).catch((err) =>
          console.error('Firestore room reopen sync failed:', err)
        );
      }
      finalizeEnterRoom(roomId);
      logUserAction({
        category: 'rooms',
        action: 'room_reopen',
        title: 'إعادة فتح الغرفة الدائمة',
        detail: res.room.title,
      });
      showToast('تم إعادة فتح غرفتك المحفوظة');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إعادة فتح الغرفة');
    }
  };

  const handleDeleteRoom = async () => {
    if (!activeRoomId) return;
    const rid = activeRoomId;
    try {
      await deleteRoomApi(currentUser.uid, rid);
      leaveAudioChannel();
      setRooms((prev) => prev.filter((r) => r.id !== rid));
      removeLocalPersistedRoom(rid);
      if (auth.currentUser?.emailVerified) {
        void deleteFirestoreRoom(rid).catch((err) =>
          console.error('Firestore room delete failed:', err)
        );
      }
      setActiveRoomId(null);
      setShowStageScreen(false);
      showToast('تم حذف الغرفة بنجاح');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر حذف الغرفة');
    }
  };

  const handleSendRoomMessage = (
    text: string,
    replyTo?: RoomMessageReply,
    imageUrl?: string,
    stickerUrl?: string,
    smileyMeta?: { smileyId: string; recipientId?: string; recipientName?: string }
  ) => {
    if (!activeRoomId) return;
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'chat:send',
          roomId: activeRoomId,
          id: msgId,
          text,
          imageUrl,
          stickerUrl,
          smileyId: smileyMeta?.smileyId,
          recipientId: smileyMeta?.recipientId,
          recipientName: smileyMeta?.recipientName,
          replyTo,
        })
      );
    } else {
      const localMsg: RoomMessage = {
        id: msgId,
        roomId: activeRoomId,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderAvatar: currentUser.avatarUrl,
        senderAvatarFrame: currentUser.equippedAvatarFrame,
        senderVerifyBadge: currentUser.equippedVerifyBadge,
        senderChatFrame: currentUser.equippedChatFrame,
        isPrimaryOwner: isUserPrimaryOwner(currentUser),
        text,
        type: imageUrl ? 'image' : 'chat',
        imageUrl,
        stickerUrl,
        smileyId: smileyMeta?.smileyId,
        recipientId: smileyMeta?.recipientId,
        recipientName: smileyMeta?.recipientName,
        replyTo,
        createdAt: Date.now(),
      };
      setMessagesByRoom((prev) => ({
        ...prev,
        [activeRoomId]: [...(prev[activeRoomId] ?? []), localMsg],
      }));
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!activeRoomId) return;
    try {
      await deleteMessageApi(currentUser.uid, activeRoomId, msgId);
      setMessagesByRoom((prev) => ({
        ...prev,
        [activeRoomId]: (prev[activeRoomId] ?? []).map((m) =>
          m.id === msgId
            ? {
                ...m,
                isDeleted: true,
                text: 'تم مسح الرسالة',
                type: 'chat' as const,
                imageUrl: undefined,
                stickerUrl: undefined,
                smileyId: undefined,
                replyTo: undefined,
              }
            : m
        ),
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر حذف الرسالة');
    }
  };

  const handleSubmitReport = async (payload: {
    targetType: import('./types').ModerationReportTargetType;
    targetId: string;
    targetUid?: string;
    targetName?: string;
    targetLabel?: string;
    roomId?: string;
    reason: string;
    evidence?: Partial<import('./types').ReportEvidence>;
  }) => {
    try {
      await submitReportApi(currentUser.uid, payload);
      showToast('تم رفع البلاغ للإدارة بنجاح');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إرسال البلاغ');
    }
  };

  const handleSendGift = async (
    gift: GiftItem,
    recipientUid: string,
    recipientName: string,
    quantity: number
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }> => {
    if (!activeRoomId) return { ok: false, error: 'لا توجد غرفة نشطة.' };
    try {
      const idempotencyKey = `gift_${currentUser.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await sendGiftApi(currentUser.uid, {
        roomId: activeRoomId,
        giftId: gift.id,
        recipientUid,
        quantity,
        idempotencyKey,
      });
      setCurrentUser(res.sender);
      if (res.room) {
        setRooms((prev) => prev.map((r) => (r.id === res.room!.id ? res.room! : r)));
      }
      setWalletTransactions(res.walletTransactions);
      for (const ev of res.events as GiftEvent[]) {
        launchCelebration(ev);
      }
      const deductedAmount =
        typeof res.deductedAmount === 'number'
          ? res.deductedAmount
          : hasUserUnlimitedCoins(res.sender)
            ? 0
            : Math.max(0, gift.price * quantity);
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.sender.coins;
      showToast(`تم إرسال ${gift.name} إلى ${recipientName}`);
      return { ok: true, deductedAmount, remainingCoins };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إرسال الهدية.' };
    }
  };

  const handleSendFrameGift = async (
    frame: CosmeticItem,
    recipientUid: string,
    recipientName: string
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }> => {
    if (!activeRoomId) return { ok: false, error: 'لا توجد غرفة نشطة.' };
    try {
      const idempotencyKey = `fgift_${currentUser.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await sendFrameGiftApi(currentUser.uid, {
        roomId: activeRoomId,
        frameId: frame.id,
        recipientUid,
        idempotencyKey,
      });
      setCurrentUser(res.sender);
      if (res.room) {
        setRooms((prev) => prev.map((r) => (r.id === res.room!.id ? res.room! : r)));
      }
      setWalletTransactions(res.walletTransactions);
      for (const ev of res.events as GiftEvent[]) {
        launchCelebration(ev);
      }
      const deductedAmount =
        typeof res.deductedAmount === 'number'
          ? res.deductedAmount
          : hasUserUnlimitedCoins(res.sender)
            ? 0
            : Math.max(0, frame.price);
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.sender.coins;
      showToast(`تم إهداء إطار ${frame.name} (3 دقائق) إلى ${recipientName}`);
      return { ok: true, deductedAmount, remainingCoins };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إهداء الإطار.' };
    }
  };

  useEffect(() => {
    const expiresAt = currentUser.tempAvatarFrameExpiresAt;
    if (!expiresAt) return;
    const delay = expiresAt - Date.now();
    if (delay <= 0) {
      setCurrentUser((prev) =>
        prev.tempAvatarFrameExpiresAt === expiresAt
          ? { ...prev, tempAvatarFrameId: undefined, tempAvatarFrameExpiresAt: undefined }
          : prev
      );
      return;
    }
    const timer = window.setTimeout(() => {
      setCurrentUser((prev) =>
        prev.tempAvatarFrameExpiresAt === expiresAt
          ? { ...prev, tempAvatarFrameId: undefined, tempAvatarFrameExpiresAt: undefined }
          : prev
      );
      showToast('انتهت مدة الإطار المؤقت المهداة (3 دقائق)');
    }, delay + 150);
    return () => window.clearTimeout(timer);
  }, [currentUser.tempAvatarFrameExpiresAt, showToast]);

  const handleSendMatchChat = async (
    gameId: string,
    text: string,
    stickerUrl?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await sendGameChatApi(currentUser.uid, gameId, text, stickerUrl);
      setGameChatByGameId((prev) => {
        const existing = prev[gameId] ?? [];
        if (existing.some((m) => m.id === res.message.id)) return prev;
        return { ...prev, [gameId]: [...existing, res.message].slice(-120) };
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إرسال الرسالة.' };
    }
  };

  const handleSendRoomThrow = useCallback(
    (payload: { roomId: string; actionId: string; targetUid: string; targetName: string }) => {
      const now = Date.now();
      const ev: ThrowablePlayEvent = {
        throwId: `thr_${now}_${Math.random().toString(36).slice(2, 7)}`,
        scope: 'room',
        scopeId: payload.roomId,
        actionId: payload.actionId,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        senderAvatar: currentUser.avatarUrl,
        targetUid: payload.targetUid,
        targetName: payload.targetName,
        createdAt: now,
      };
      setLatestRoomThrowByRoom((prev) => ({ ...prev, [payload.roomId]: ev }));
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'room:throw',
            roomId: payload.roomId,
            throwId: ev.throwId,
            actionId: payload.actionId,
            targetUid: payload.targetUid,
            targetName: payload.targetName,
          })
        );
      }
    },
    [currentUser.uid, currentUser.displayName, currentUser.avatarUrl]
  );

  const handleSendGameThrow = useCallback(
    (payload: { gameId: string; actionId: string; targetUid: string; targetName: string }) => {
      const now = Date.now();
      const ev: ThrowablePlayEvent = {
        throwId: `gthr_${now}_${Math.random().toString(36).slice(2, 7)}`,
        scope: 'game',
        scopeId: payload.gameId,
        actionId: payload.actionId,
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        senderAvatar: currentUser.avatarUrl,
        targetUid: payload.targetUid,
        targetName: payload.targetName,
        createdAt: now,
      };
      setLatestGameThrowByGameId((prev) => ({ ...prev, [payload.gameId]: ev }));
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'game:throw',
            gameId: payload.gameId,
            throwId: ev.throwId,
            actionId: payload.actionId,
            targetUid: payload.targetUid,
            targetName: payload.targetName,
          })
        );
      }
    },
    [currentUser.uid, currentUser.displayName, currentUser.avatarUrl]
  );

  const handlePinThrowOnImpact = useCallback(
    (scope: 'room' | 'game', scopeId: string, event: ThrowablePlayEvent) => {
      if (!scopeId || !event.targetUid) return;
      const entry: PinnedThrowState = {
        throwId: event.throwId,
        actionId: event.actionId,
        senderUid: event.senderUid,
        senderName: event.senderName,
        targetUid: event.targetUid,
        createdAt: event.createdAt,
      };
      const setter = scope === 'room' ? setPinnedThrowsByRoom : setPinnedThrowsByGame;
      setter((prev) => {
        const current = prev[scopeId] ?? {};
        const existing = current[event.targetUid];
        if (existing && existing.createdAt > entry.createdAt) return prev;
        return {
          ...prev,
          [scopeId]: {
            ...current,
            [event.targetUid]: entry,
          },
        };
      });
    },
    []
  );

  const handleSendMatchGift = async (
    gameId: string,
    gift: GiftItem,
    recipientUid: string,
    recipientName: string,
    quantity: number
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }> => {
    try {
      const idempotencyKey = `mgift_${currentUser.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const matchedGame =
        spectatingGame?.id === gameId
          ? spectatingGame
          : onlineGames.find((g) => g.id === gameId) ??
            Object.values(activeGamesByRoom).find((g) => g.id === gameId);
      const res = await sendGiftApi(currentUser.uid, {
        roomId: matchedGame?.roomId,
        gameId,
        giftId: gift.id,
        recipientUid,
        quantity,
        idempotencyKey,
      });
      setCurrentUser(res.sender);
      if (res.room) {
        setRooms((prev) => prev.map((r) => (r.id === res.room!.id ? res.room! : r)));
      }
      setWalletTransactions(res.walletTransactions);
      if (res.gameChatMessages) {
        setGameChatByGameId((prev) => ({
          ...prev,
          [gameId]: res.gameChatMessages!.slice(-120),
        }));
      }
      for (const ev of res.events as GiftEvent[]) {
        launchCelebration(ev);
      }
      const deductedAmount =
        typeof res.deductedAmount === 'number'
          ? res.deductedAmount
          : hasUserUnlimitedCoins(res.sender)
            ? 0
            : Math.max(0, gift.price * quantity);
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.sender.coins;
      showToast(`تم إرسال ${gift.name} إلى ${recipientName}`);
      return { ok: true, deductedAmount, remainingCoins };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إرسال الهدية.' };
    }
  };

  const handleSpectateGame = async (gameId: string) => {
    try {
      const view = await fetchGameViewApi(currentUser.uid, gameId);
      setSpectatingGame(view.game);
      setGameChatByGameId((prev) => ({ ...prev, [gameId]: view.chatMessages }));
      setSpectatorCountByGameId((prev) => ({ ...prev, [gameId]: view.spectatorCount }));
      if (Array.isArray(view.spectators)) {
        setSpectatorsByGameId((prev) => ({ ...prev, [gameId]: view.spectators ?? [] }));
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'game:watch', gameId }));
      }
      logUserAction({
        category: 'games',
        action: 'game_spectate',
        title: 'مشاهدة مباراة مباشرة',
        detail: `نوع اللعبة: ${view.game.gameType}`,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر فتح مشاهدة المباراة');
    }
  };

  const handleCloseSpectate = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'game:unwatch' }));
    }
    setSpectatingGame(null);
  };

  const handlePreviewGift = (
    gift: GiftItem,
    recipientUid = communityUsers[0]?.uid || 'host_tariq',
    recipientName = communityUsers[0]?.displayName || 'طارق المنصور',
    quantity = 1,
    recipientAvatar = communityUsers[0]?.avatarUrl || ''
  ) => {
    const resolvedAvatar =
      recipientAvatar || communityUsers.find((u) => u.uid === recipientUid)?.avatarUrl || '';
    launchCelebration({
      id: `preview_${Date.now()}`,
      roomId: activeRoomId || 'preview',
      senderId: currentUser.uid,
      senderName: currentUser.displayName,
      senderAvatar: currentUser.avatarUrl,
      recipientId: recipientUid,
      recipientName,
      recipientAvatar: resolvedAvatar,
      gift,
      quantity,
      totalCoins: gift.price * quantity,
      createdAt: Date.now(),
    });
    logUserAction({
      category: 'wallet',
      action: 'gift_preview',
      title: `معاينة هدية: ${gift.name}`,
      detail: `القيمة: ${gift.price.toLocaleString('en-US')} ذهب`,
    });
  };

  const handleCreateRoom = async (payload: {
    title: string;
    category: Exclude<RoomCategory, 'الكل'>;
    description: string;
    maxSeats: 8;
    privacy: RoomPrivacy;
    password?: string;
    language: RoomLanguage;
    backgroundId: string;
    coverImage?: string;
    announcement: string;
    isLiveBroadcast: boolean;
    micAccessMode: 'open' | 'request_only';
  }): Promise<{ ok: boolean; error?: string }> => {
    if (ownedRooms.length > 0) {
      return { ok: false, error: 'لديك غرفتك الدائمة بالفعل ولا يمكن إنشاء غرفة أخرى.' };
    }
    try {
      const res = await createRoomApi(currentUser.uid, payload);
      setRooms((prev) => (prev.some((r) => r.id === res.room.id) ? prev : [res.room, ...prev]));
      saveLocalPersistedRoom(res.room);
      if (auth.currentUser?.emailVerified) {
        void createFirestoreRoom(res.room).catch((err) =>
          console.error('Firestore create room sync failed:', err)
        );
      }
      if (res.systemMessage) {
        setMessagesByRoom((prev) => ({
          ...prev,
          [res.room.id]: [res.systemMessage!],
        }));
      }
      verifiedRoomsRef.current.add(res.room.id);
      setShowCreateRoomModal(false);
      logUserAction({
        category: 'rooms',
        action: 'room_create',
        title: 'إنشاء غرفتك الدائمة',
        detail: res.room.title,
      });
      finalizeEnterRoom(res.room.id);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إنشاء الغرفة.' };
    }
  };

  const handleSelectOrPurchaseTheme = async (
    theme: RoomThemeItem
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }> => {
    try {
      const res = await purchaseThemeApi(currentUser.uid, theme.id, activeRoomId || undefined);
      setCurrentUser(res.user);
      if (res.room) {
        setRooms((prev) => prev.map((r) => (r.id === res.room!.id ? res.room! : r)));
        saveLocalPersistedRoom(res.room);
        if (auth.currentUser?.emailVerified) {
          void upsertFirestoreRoom(res.room).catch((err) =>
            console.error('Firestore room theme sync failed:', err)
          );
        }
      }
      if (res.tx) {
        setWalletTransactions((prev) => [res.tx!, ...prev]);
      }
      const deductedAmount = typeof res.deductedAmount === 'number' ? res.deductedAmount : 0;
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.user.coins;
      showToast(
        deductedAmount > 0
          ? formatGiftActionSummary({
              actionLabel: `تم تفعيل خلفية "${theme.name}"`,
              deductedAmount,
              remainingCoins,
              hasUnlimitedCoins: hasUserUnlimitedCoins(res.user),
            })
          : `تم تفعيل خلفية "${theme.name}" بنجاح`
      );
      return { ok: true, deductedAmount, remainingCoins };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر تفعيل الخلفية.' };
    }
  };

  const handlePurchaseVip = async (
    packageId: string
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number; remainingGems?: number; currency?: CurrencyType }> => {
    try {
      const res = await purchaseVipApi(currentUser.uid, packageId);
      setCurrentUser(res.user);
      if (res.tx) {
        setWalletTransactions((prev) => [res.tx!, ...prev]);
      }
      const chargedCurrency: CurrencyType = res.tx?.currency === 'gems' ? 'gems' : 'coins';
      const deductedAmount = typeof res.deductedAmount === 'number' ? res.deductedAmount : 0;
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.user.coins;
      const remainingGems =
        typeof res.remainingGems === 'number' ? res.remainingGems : res.user.gems ?? 0;
      showToast(
        chargedCurrency === 'gems' && !hasUserUnlimitedCoins(res.user)
          ? `مبارك! تم تفعيل باقة VIP · المتبقي: ${remainingGems.toLocaleString('en-US')} جوهرة`
          : formatGiftActionSummary({
              actionLabel: 'مبارك! تم تفعيل باقة VIP',
              deductedAmount,
              remainingCoins,
              hasUnlimitedCoins: hasUserUnlimitedCoins(res.user),
            })
      );
      return { ok: true, deductedAmount, remainingCoins, remainingGems, currency: chargedCurrency };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر شراء الباقة.' };
    }
  };

  const handlePurchaseThemeFromStore = async (
    themeId: string
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number; remainingGems?: number; currency?: CurrencyType }> => {
    try {
      const res = await purchaseThemeApi(currentUser.uid, themeId, undefined);
      setCurrentUser(res.user);
      if (res.tx) {
        setWalletTransactions((prev) => [res.tx!, ...prev]);
      }
      const chargedCurrency: CurrencyType = res.tx?.currency === 'gems' ? 'gems' : 'coins';
      const deductedAmount = typeof res.deductedAmount === 'number' ? res.deductedAmount : 0;
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.user.coins;
      const remainingGems =
        typeof res.remainingGems === 'number' ? res.remainingGems : res.user.gems ?? 0;
      showToast(
        chargedCurrency === 'gems' && !hasUserUnlimitedCoins(res.user)
          ? `تم شراء الخلفية · المتبقي: ${remainingGems.toLocaleString('en-US')} جوهرة`
          : formatGiftActionSummary({
              actionLabel: 'تم شراء الخلفية وإضافتها إلى مجموعتك',
              deductedAmount,
              remainingCoins,
              hasUnlimitedCoins: hasUserUnlimitedCoins(res.user),
            })
      );
      return { ok: true, deductedAmount, remainingCoins, remainingGems, currency: chargedCurrency };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر شراء الخلفية.' };
    }
  };

  const handlePurchaseCosmetic = async (
    itemId: string
  ): Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number; remainingGems?: number; currency?: CurrencyType }> => {
    try {
      const res = await purchaseCosmeticApi(currentUser.uid, itemId);
      setCurrentUser(res.user);
      if (res.tx) {
        setWalletTransactions((prev) => [res.tx!, ...prev]);
      }
      const chargedCurrency: CurrencyType = res.tx?.currency === 'gems' ? 'gems' : 'coins';
      const deductedAmount = typeof res.deductedAmount === 'number' ? res.deductedAmount : 0;
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.user.coins;
      const remainingGems =
        typeof res.remainingGems === 'number' ? res.remainingGems : res.user.gems ?? 0;
      showToast(
        chargedCurrency === 'gems' && !hasUserUnlimitedCoins(res.user)
          ? `تم الشراء وتفعيل العنصر · المتبقي: ${remainingGems.toLocaleString('en-US')} جوهرة`
          : formatGiftActionSummary({
              actionLabel: 'تمت إضافة العنصر إلى مجموعتك وتفعيله بنجاح',
              deductedAmount,
              remainingCoins,
              hasUnlimitedCoins: hasUserUnlimitedCoins(res.user),
            })
      );
      return { ok: true, deductedAmount, remainingCoins, remainingGems, currency: chargedCurrency };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إتمام الشراء.' };
    }
  };

  const handleEquipCosmetic = async (
    category: 'avatar_frame' | 'verify_badge' | 'chat_frame' | 'chat_wallpaper' | 'entry_banner' | 'domino_board' | 'domino_back' | 'uno_board',
    itemId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await equipCosmeticApi(currentUser.uid, category, itemId);
      setCurrentUser(res.user);
      showToast(itemId ? 'تم تطبيق المظهر بنجاح' : 'تمت إزالة المظهر');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر تحديث المظهر.' };
    }
  };

  const handleClaimDailyReward = async () => {
    if (dailyClaimed) return;
    try {
      const res = await claimDailyRewardApi(currentUser.uid);
      setDailyClaimed(true);
      setCurrentUser(res.user);
      setWalletTransactions((prev) => [res.tx, ...prev]);
      const remainingCoins =
        typeof res.remainingCoins === 'number' ? res.remainingCoins : res.user.coins;
      logUserAction({
        category: 'wallet',
        action: 'daily_reward',
        title: 'استلام المكافأة اليومية',
        detail: `إضافة 300 ذهب مجانية · الرصيد: ${remainingCoins.toLocaleString('en-US')} ذهب`,
        amount: 300,
      });
      showToast(
        hasUserUnlimitedCoins(res.user)
          ? 'تم استلام المكافأة اليومية · الرصيد: ∞ بلا حدود'
          : `تم استلام 300 ذهب مكافأة يومية · رصيدك الحالي: ${remainingCoins.toLocaleString('en-US')} ذهب`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تم استلام المكافأة مسبقاً');
    }
  };

  const handleToggleFavoriteRoom = (roomId: string) => {
    setCurrentUser((prev) => {
      const currentFavs = prev.favoriteRoomIds ?? [];
      const exists = currentFavs.includes(roomId);
      const nextFavs = exists ? currentFavs.filter((id) => id !== roomId) : [...currentFavs, roomId];
      writeFavoriteRooms(prev.uid, nextFavs);
      showToast(exists ? 'تمت إزالة الغرفة من المفضلة' : 'تم حفظ الغرفة في المفضلة');
      return { ...prev, favoriteRoomIds: nextFavs };
    });
  };

  const handleSendFriendRequest = async (recipient: UserProfile) => {
    try {
      const res = await sendFriendRequestApi(currentUser.uid, recipient.uid);
      setFriendships((prev) => [res.friendship, ...prev.filter((f) => f.id !== res.friendship.id)]);
      logUserAction({
        category: 'social',
        action: 'friend_request',
        title: 'إرسال طلب صداقة',
        detail: `إلى ${recipient.displayName}`,
      });
      showToast(`تم إرسال طلب صداقة إلى ${recipient.displayName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إرسال الطلب');
    }
  };

  const handleRespondFriendRequest = async (
    friendshipId: string,
    decision: 'accepted' | 'declined'
  ) => {
    try {
      const res = await respondFriendRequestApi(currentUser.uid, friendshipId, decision);
      setFriendships((prev) => prev.map((f) => (f.id === friendshipId ? res.friendship : f)));
      showToast(decision === 'accepted' ? 'تم قبول طلب الصداقة' : 'تم رفض الطلب');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الرد على الطلب');
    }
  };

  const handleUpdateFriendPrivacy = async (patch: {
    allowFriendRoomFollow?: boolean;
    allowFriendGameSpectate?: boolean;
  }) => {
    try {
      const res = await updateFriendPrivacyApi(currentUser.uid, patch);
      setCurrentUser((prev) => ({ ...prev, ...res.user }));
      if (typeof patch.allowFriendRoomFollow === 'boolean') {
        showToast(
          patch.allowFriendRoomFollow
            ? 'أصبح بإمكان أصدقائك رؤية الغرفة التي تتواجد بها'
            : 'تم إلغاء التتبع — لن يرى أصدقاؤك الغرفة التي تتواجد بها'
        );
      } else if (typeof patch.allowFriendGameSpectate === 'boolean') {
        showToast(
          patch.allowFriendGameSpectate
            ? 'أصبح بإمكان أصدقائك مشاهدة مبارياتك'
            : 'تم إلغاء المشاهدة — لن يتمكن أصدقاؤك من مشاهدة مبارياتك'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تحديث إعدادات الخصوصية');
    }
  };

  const handleBlockUser = async (targetUid: string, targetName?: string) => {
    try {
      const res = await blockUserApi(currentUser.uid, targetUid);
      setCurrentUser((prev) => ({
        ...prev,
        ...res.user,
        blockedUids: res.blockedUids,
      }));
      setFriendships((prev) =>
        prev.filter((f) => !f.participants.includes(targetUid))
      );
      setFriendOnlineGames((prev) =>
        prev.filter((g) => !g.players.some((p) => p.uid === targetUid))
      );
      if (activeChatFriendUid === targetUid) {
        setActiveChatFriendUid(null);
      }
      showToast(targetName ? `تم حظر ${targetName}` : 'تم حظر المستخدم');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر حظر المستخدم');
    }
  };

  const handleUnblockUser = async (targetUid: string, targetName?: string) => {
    try {
      const res = await unblockUserApi(currentUser.uid, targetUid);
      setCurrentUser((prev) => ({
        ...prev,
        ...res.user,
        blockedUids: res.blockedUids,
      }));
      showToast(targetName ? `تم إلغاء حظر ${targetName}` : 'تم إلغاء الحظر');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إلغاء الحظر');
    }
  };

  const handleSendDirectMessage = async (
    friendUid: string,
    text: string,
    inviteRoom?: VoiceRoom | null,
    imageUrl?: string,
    stickerUrl?: string
  ) => {
    try {
      const res = await sendDirectMessageApi(
        currentUser.uid,
        friendUid,
        text,
        inviteRoom?.id,
        imageUrl,
        stickerUrl
      );
      setDirectMessages((prev) => [...prev, res.message]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إرسال الرسالة');
    }
  };

  const handleMarkNotificationsRead = async (notifId?: string) => {
    try {
      const res = await markNotificationsReadApi(currentUser.uid, notifId);
      setNotifications(res.notifications);
    } catch {
      // Ignore error
    }
  };

  const refreshOnlineLobby = useCallback(async () => {
    try {
      const snap = await fetchOnlineGamesApi(currentUser.uid);
      setOnlineGames((prev) => {
        const openId = activeOnlineGameIdRef.current;
        if (!openId || snap.myGames.some((g) => g.id === openId)) {
          return snap.myGames;
        }
        const openGame = prev.find((g) => g.id === openId);
        return openGame ? [openGame, ...snap.myGames] : snap.myGames;
      });
      setOpenOnlineGames(snap.openTables);
      setFriendOnlineGames(snap.friendGames ?? []);
      setOnlineInvites(snap.invites);
    } catch {
      // Ignore refresh error
    }
  }, [currentUser.uid]);

  useEffect(() => {
    if (!searchingOnlineGameId) return;
    const found = onlineGames.find((g) => g.id === searchingOnlineGameId);
    if (found && found.status === 'playing') {
      setSearchingOnlineGameId(null);
      setActiveOnlineGameId(found.id);
      gameSoundFx.playTurnChime();
      showToast('اكتمل عدد اللاعبين! بدأت المباراة الآن.');
    }
  }, [onlineGames, searchingOnlineGameId, showToast]);

  const handleMatchmakeOnlineGame = async (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      stakeCurrency?: 'coins' | 'gems';
      entryFee?: number;
    }
  ) => {
    if (matchmakingInFlightRef.current) return;
    matchmakingInFlightRef.current = true;
    try {
      const res = await matchmakeOnlineGameApi(
        currentUser.uid,
        gameType,
        'matchmake',
        maxPlayers,
        matchConfig
      );
      setOnlineGames((prev) => {
        const exists = prev.some((g) => g.id === res.game.id);
        return exists ? prev.map((g) => (g.id === res.game.id ? res.game : g)) : [res.game, ...prev];
      });
      if (res.game.status === 'playing') {
        setSearchingOnlineGameId(null);
        setActiveOnlineGameId(res.game.id);
        showToast('اكتمل العدد! بدأت المباراة 3D الآن');
      } else {
        setActiveOnlineGameId(null);
        setSearchingOnlineGameId(res.game.id);
      }
      logUserAction({
        category: 'games',
        action: 'game_matchmake',
        title: 'دخول مطابقة أونلاين',
        detail: `اللعبة: ${gameType} (${res.game.players.length} لاعبين)`,
      });
      void refreshOnlineLobby();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر بدء المطابقة الأونلاين');
    } finally {
      matchmakingInFlightRef.current = false;
    }
  };

  const handlePracticeOnlineGame = async (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
    }
  ) => {
    try {
      const res = await startOnlinePracticeGameApi(
        currentUser.uid,
        gameType,
        maxPlayers,
        matchConfig
      );
      setOnlineGames((prev) => [res.game, ...prev.filter((g) => g.id !== res.game.id)]);
      setSearchingOnlineGameId(null);
      setActiveOnlineGameId(res.game.id);
      logUserAction({
        category: 'games',
        action: 'game_practice',
        title: 'بدء جولة تدريب ضد البوت',
        detail: `اللعبة: ${gameType}`,
      });
      showToast('بدأت جولة تجريبية 3D ضد البوت الآن!');
      void refreshOnlineLobby();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر بدء اللعب التجريبي');
    }
  };

  const handleChallengeFriendGame = async (
    gameType: RoomGameType,
    friendUid: string,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      stakeCurrency?: 'coins' | 'gems';
      entryFee?: number;
    }
  ) => {
    try {
      const res = await challengeFriendGameApi(
        currentUser.uid,
        gameType,
        friendUid,
        maxPlayers,
        matchConfig
      );
      if (res.user) setCurrentUser((prev) => ({ ...prev, ...res.user }));
      setOnlineGames((prev) => [res.game, ...prev.filter((g) => g.id !== res.game.id)]);
      setActiveOnlineGameId(null);
      setSearchingOnlineGameId(res.game.id);
      logUserAction({
        category: 'games',
        action: 'game_challenge',
        title: 'إرسال تحدي لصديق',
        detail: `اللعبة: ${gameType}`,
      });
      showToast('تم إرسال دعوة التحدي — بانتظار انضمام اللاعبين');
      void refreshOnlineLobby();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إرسال التحدي');
    }
  };

  const handleJoinOnlineGame = async (gameId: string) => {
    try {
      const res = await joinGameApi(currentUser.uid, gameId);
      setOnlineGames((prev) => [res.game, ...prev.filter((g) => g.id !== res.game.id)]);
      if (res.game.status === 'playing') {
        setSearchingOnlineGameId(null);
        setActiveOnlineGameId(res.game.id);
      } else {
        setActiveOnlineGameId(null);
        setSearchingOnlineGameId(res.game.id);
      }
      logUserAction({
        category: 'games',
        action: 'game_join',
        title: 'الانضمام إلى طاولة لعبة',
        detail: `اللعبة: ${res.game.gameType}`,
      });
      void refreshOnlineLobby();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الانضمام للطاولة');
    }
  };

  const handleRespondOnlineInvite = async (
    inviteId: string,
    decision: 'accepted' | 'declined'
  ) => {
    try {
      const res = await respondOnlineGameInviteApi(currentUser.uid, inviteId, decision);
      setOnlineInvites((prev) => prev.filter((i) => i.id !== inviteId));
      if (decision === 'accepted' && res.game) {
        const acceptedGame = res.game;
        setOnlineGames((prev) => [
          acceptedGame,
          ...prev.filter((g) => g.id !== acceptedGame.id),
        ]);
        if (acceptedGame.status === 'playing') {
          setSearchingOnlineGameId(null);
          setActiveOnlineGameId(acceptedGame.id);
        } else {
          setActiveOnlineGameId(null);
          setSearchingOnlineGameId(acceptedGame.id);
        }
      }
      void refreshOnlineLobby();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الرد على الدعوة');
    }
  };

  const handleInviteFriendToOnlineGame = async (gameId: string, friendUid: string) => {
    try {
      const res = await inviteFriendToOnlineGameApi(currentUser.uid, gameId, friendUid);
      setOnlineGames((prev) => prev.map((g) => (g.id === res.game.id ? res.game : g)));
      showToast('تم إرسال الدعوة لصديقك');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'تعذر إرسال الدعوة' };
    }
  };

  const handleUpdateProfile = async (displayName: string, bio: string, avatarUrl?: string) => {
    try {
      const res = await updateProfileApi(currentUser.uid, displayName, bio, avatarUrl);
      setCurrentUser(res.user);
      logUserAction({
        category: 'account',
        action: 'profile_update',
        title: 'تحديث بيانات الملف الشخصي',
        detail: `الاسم: ${displayName}`,
      });
      showToast('تم تحديث بيانات ملفك الشخصي');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تحديث الملف الشخصي');
    }
  };

  const handleSwitchAccount = (uid: string) => {
    if (uid === activeUid) return;
    if (activeRoomId) {
      handleLeaveRoom();
    }
    setAdminToken('');
    saveAuthUid(uid);
    setActiveUid(uid);
    setActiveTab('rooms');
    showToast('تم تبديل الحساب بنجاح');
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      isGuestSessionRef.current = false;
      showToast('تم تسجيل الدخول بحساب Google بنجاح');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل الدخول.';
      if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          const redirMsg = redirErr instanceof Error ? redirErr.message : msg;
          setAuthError(redirMsg);
          return;
        }
      }
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `النطاق (${host}) غير مصرح به في مشروع Firebase (${firebaseProjectId}). أضف "${host}" إلى Authorized domains في هذا المشروع أو استخدم الدخول بالبريد الإلكتروني.`
        );
        return;
      }
      setAuthError(msg);
    }
  };

  const handleEmailRegister = async (displayName: string, email: string, password: string) => {
    setAuthError('');
    const res = await registerWithEmailApi({ displayName, email, password });
    if (activeRoomId) {
      handleLeaveRoom();
    }
    setAdminToken('');
    isGuestSessionRef.current = false;
    setCurrentUser(res.user);
    saveAuthUid(res.user.uid);
    setIsAuthenticated(true);
    setAuthInitialized(true);
    setActiveUid(res.user.uid);
    setActiveTab('rooms');
    logUserAction(
      {
        category: 'account',
        action: 'register',
        title: 'إنشاء حساب جديد وتسجيل الدخول',
        detail: email,
      },
      res.user.uid
    );
    showToast('تم إنشاء الحساب وتسجيل الدخول بنجاح');
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setAuthError('');
    const res = await loginWithEmailApi({ email, password });
    if (activeRoomId) {
      handleLeaveRoom();
    }
    setAdminToken('');
    isGuestSessionRef.current = false;
    setCurrentUser(res.user);
    saveAuthUid(res.user.uid);
    setIsAuthenticated(true);
    setAuthInitialized(true);
    setActiveUid(res.user.uid);
    setActiveTab('rooms');
    logUserAction(
      {
        category: 'account',
        action: 'login',
        title: 'تسجيل الدخول بالبريد الإلكتروني',
        detail: email,
      },
      res.user.uid
    );
    showToast('تم تسجيل الدخول بنجاح');
  };

  const handleGuestSignIn = async () => {
    setAuthError('');
    if (activeRoomId) {
      handleLeaveRoom();
    }
    const guestUser = createDefaultGuestUser();
    setAdminToken('');
    clearAuthUid();
    isGuestSessionRef.current = true;
    setCurrentUser(guestUser);
    setActiveUid(guestUser.uid);
    setIsAuthenticated(true);
    setAuthInitialized(true);
    setActiveTab('rooms');
    await loadBootstrap(guestUser.uid);
    showToast('تم الدخول كزائر بنجاح — بعض ميزات المايك والحفظ تتطلب حساباً');
  };

  const handleSignOut = async () => {
    if (activeRoomId) {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'room:leave', roomId: activeRoomId }));
      }
      leaveAudioChannel();
    }
    setActiveRoomId(null);
    setShowStageScreen(false);
    setActiveChatFriendUid(null);
    setActiveOnlineGameId(null);
    setSearchingOnlineGameId(null);
    setSpectatingGame(null);
    setShowGameModal(false);
    setShowCreateRoomModal(false);
    setShowThemeModal(false);
    setShowNotificationsModal(false);
    setGiftDrawerState({ open: false });

    await signOut(auth).catch(() => {});
    clearAuthUid();
    isGuestSessionRef.current = false;
    isFirebaseSignedInRef.current = false;
    setIsFirebaseSignedIn(false);
    setIsAuthenticated(false);
    setAuthInitialized(true);
    setAdminToken('');
    setActiveUid('');
    setCurrentUser(createDefaultGuestUser());
    setActiveTab('rooms');
    showToast('تم تسجيل الخروج بنجاح');
  };

  const bottomTabs: {
    id: AppTab;
    label: string;
    Icon: typeof Headphones;
    iconUrl?: string;
  }[] = [
    { id: 'games', label: 'الألعاب', Icon: Gamepad2, iconUrl: '/assets/games-hub/ui/nav_games.webp' },
    { id: 'friends', label: 'الأصدقاء', Icon: Users, iconUrl: '/assets/games-hub/ui/nav_friends.webp' },
    { id: 'rooms', label: 'الغرف', Icon: Headphones, iconUrl: '/assets/games-hub/ui/nav_rooms.webp' },
    { id: 'feed', label: 'اللحظات', Icon: Clapperboard },
    { id: 'profile', label: 'الملف الشخصي', Icon: User, iconUrl: '/assets/games-hub/ui/nav_profile.webp' },
  ];

  const refreshRecentOpponents = useCallback(() => {
    const uid = currentUserRef.current.uid;
    if (!uid) return;
    void fetchRecentOpponentsApi(uid)
      .then((res) => setRecentOpponents(res.opponents))
      .catch(() => {});
  }, []);

  const refreshFeed = useCallback(() => {
    const uid = currentUserRef.current.uid;
    if (!uid) return;
    setFeedLoading(true);
    void fetchFeedApi(uid)
      .then((res) => {
        setFeedPosts(res.posts);
        setFeedStories(res.stories);
      })
      .catch(() => {})
      .finally(() => setFeedLoading(false));
  }, []);

  useEffect(() => {
    if (activeTab === 'feed' && currentUser.uid) {
      refreshFeed();
    }
  }, [activeTab, currentUser.uid, refreshFeed]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser.uid) return;
    let active = true;
    const loadProgress = () => {
      void fetchProgressionApi(currentUser.uid)
        .then((res) => {
          if (active) setProgressionSnapshot(res.snapshot);
        })
        .catch(() => {});
    };
    loadProgress();
    const timer = window.setInterval(loadProgress, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAuthenticated, currentUser.uid, activeTab]);

  const handleSelectBottomTab = (tabId: AppTab) => {
    setActiveTab(tabId);
    setShowStageScreen(false);
    setActiveChatFriendUid(null);
    if (tabId === 'friends') {
      refreshRecentOpponents();
    } else if (tabId === 'feed') {
      refreshFeed();
    }
    appShellRef.current?.scrollTo({ top: 0 });
  };

  const isFullPageFriendChat = Boolean(activeTab === 'friends' && activeChatFriend && !showStageScreen);

  if (!authInitialized || !isAuthenticated) {
    return (
      <>
        <LoginScreen
          isCheckingSession={!authInitialized}
          authError={authError}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailLogin={handleEmailLogin}
          onEmailRegister={handleEmailRegister}
          onGuestSignIn={handleGuestSignIn}
        />
        {toastNotice && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-8 left-1/2 z-50 max-w-[390px] -translate-x-1/2 rounded-xl border border-amber-300/35 bg-[#240d49]/95 px-4 py-2.5 text-xs font-medium text-amber-50 shadow-2xl backdrop-blur-md"
          >
            {toastNotice}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#0e0420] bg-[radial-gradient(ellipse_75%_55%_at_50%_0%,rgba(124,58,237,0.28),transparent_70%),radial-gradient(ellipse_60%_45%_at_50%_100%,rgba(245,158,11,0.10),transparent_68%)] flex justify-center md:items-center md:p-4">
      {/* Authentic Smartphone Viewport Shell */}
      <div
        ref={appShellRef}
        data-testid="mobile-app-shell"
        className={`relative flex h-[100dvh] w-full max-w-[430px] flex-col bg-[#190836] bg-[radial-gradient(ellipse_90%_50%_at_50%_18%,rgba(124,58,237,0.34),transparent_68%),radial-gradient(ellipse_75%_45%_at_50%_85%,rgba(88,28,135,0.42),transparent_70%),radial-gradient(circle_at_50%_0%,rgba(251,191,36,0.16),transparent_48%),linear-gradient(180deg,#250d4d_0%,#170733_52%,#110528_100%)] text-[#F8F7FC] md:h-[min(860px,calc(100dvh-2rem))] md:rounded-[2.25rem] md:border md:border-amber-200/25 md:shadow-[0_32px_96px_rgba(4,2,18,0.92)] ${
          (showStageScreen && activeRoom) || isFullPageFriendChat ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden'
        }`}
      >
        {showStageScreen && activeRoom ? (
          <VoiceRoomStage
            room={activeRoom}
            currentUser={currentUser}
            messages={messagesByRoom[activeRoom.id] ?? []}
            friends={friendsList}
            friendships={friendships}
            categories={categories}
            micLevel={micLevel}
            isMicSpeaking={isMicSpeaking}
            micPermission={micPermission}
            audioStatus={audioStatus}
            audioChannelJoined={channelJoined}
            connectedAudioPeersCount={connectedPeersCount}
            activeGame={activeGamesByRoom[activeRoom.id] ?? null}
            activeGameSpectatorCount={
              activeGamesByRoom[activeRoom.id]?.id
                ? spectatorCountByGameId[activeGamesByRoom[activeRoom.id].id] ?? 0
                : 0
            }
            isActiveGameDismissed={Boolean(
              activeGamesByRoom[activeRoom.id]?.id &&
                dismissedRoomGameIds[activeGamesByRoom[activeRoom.id].id]
            )}
            onDismissActiveGame={(gameId) =>
              setDismissedRoomGameIds((prev) => ({ ...prev, [gameId]: true }))
            }
            onWatchActiveGame={() => {
              setRoomGameModalMode('arena');
              setShowGameModal(true);
            }}
            activeEvent={activeEventsByRoom[activeRoom.id] ?? null}
            canManageRoomEvents={Boolean(
              activeRoom.hostId === currentUser.uid ||
                isUserPrimaryOwner(currentUser) ||
                currentUser.isAdmin === true ||
                activeRoom.members?.some(
                  (m) =>
                    m.uid === currentUser.uid &&
                    (m.role === 'owner' || m.role === 'moderator')
                )
            )}
            onOpenEventModal={() => setShowEventModal(true)}
            onJoinWheelEvent={async () => {
              try {
                const res = await joinWheelEventApi(currentUser.uid, activeRoom.id);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر الانضمام للعجلة.',
                };
              }
            }}
            onSpinWheelEvent={async () => {
              try {
                const res = await spinWheelEventApi(currentUser.uid, activeRoom.id);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر تدوير العجلة.',
                };
              }
            }}
            onOpenMysteryBox={async (boxIndex) => {
              try {
                const res = await openMysteryBoxApi(currentUser.uid, activeRoom.id, boxIndex);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true, foundGift: res.foundGift };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر فتح الصندوق.',
                };
              }
            }}
            onAwardMysteryBoxGift={async (recipientUid) => {
              try {
                const res = await awardMysteryBoxGiftApi(currentUser.uid, activeRoom.id, recipientUid);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر تسليم الهدية.',
                };
              }
            }}
            onClearRoomEvent={async () => {
              try {
                await clearRoomEventApi(currentUser.uid, activeRoom.id);
                setActiveEventsByRoom((prev) => {
                  const copy = { ...prev };
                  delete copy[activeRoom.id];
                  return copy;
                });
                return { ok: true };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر تنظيف الفعالية.',
                };
              }
            }}
            latestSoundboardEvent={latestSoundboardByRoom[activeRoom.id] ?? null}
            latestThrowEvent={latestRoomThrowByRoom[activeRoom.id] ?? null}
            pinnedThrowsByUid={pinnedThrowsByRoom[activeRoom.id] ?? {}}
            onThrowImpact={(ev) => handlePinThrowOnImpact('room', activeRoom.id, ev)}
            onSendThrow={(payload) =>
              handleSendRoomThrow({
                roomId: activeRoom.id,
                actionId: payload.actionId,
                targetUid: payload.targetUid,
                targetName: payload.targetName,
              })
            }
            onPlaySoundboard={(payload) => {
              const ws = wsRef.current;
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'soundboard:play',
                    roomId: activeRoom.id,
                    playId: payload.playId,
                    soundId: payload.soundId,
                    label: payload.label,
                    emoji: payload.emoji,
                    category: payload.category,
                    audioUrl: payload.audioUrl,
                  })
                );
              }
            }}
            onUploadCustomSound={async (
              file: File,
              meta: { label: string; category: SoundboardCategory; emoji: string }
            ) => {
              try {
                const res = await uploadRoomCustomSoundApi(
                  currentUser.uid,
                  activeRoom.id,
                  file,
                  meta
                );
                if (res.room) {
                  setRooms((prev) =>
                    prev.map((r) => (r.id === res.room!.id ? res.room! : r))
                  );
                }
                showToast(`تمت إضافة الصوت «${res.sound.label}» إلى الغرفة.`);
                return { ok: true };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر رفع الملف الصوتي.',
                };
              }
            }}
            onDeleteCustomSound={async (soundId: string) => {
              try {
                const res = await deleteRoomCustomSoundApi(
                  currentUser.uid,
                  activeRoom.id,
                  soundId
                );
                if (res.room) {
                  setRooms((prev) =>
                    prev.map((r) => (r.id === res.room!.id ? res.room! : r))
                  );
                }
                showToast('تم حذف الصوت المخصص من الغرفة.');
                return { ok: true };
              } catch (err) {
                return {
                  ok: false,
                  error: err instanceof Error ? err.message : 'تعذر حذف الصوت المخصص.',
                };
              }
            }}
            giftCatalog={giftCatalog}
            giftPreferences={giftPreferences}
            isGiftShowcaseActive={Boolean(giftQueue.activeVip)}
            royalGiftBanner={royalGiftBanner}
            onClickRoyalGiftBanner={(banner) => {
              if (banner.roomId === activeRoom.id) {
                showToast('أنت بالفعل داخل نفس الغرفة');
                return;
              }
              setRoyalBannerConfirm(banner);
            }}
            onToggleGiftSfx={handleToggleGiftSfx}
            onToggleAudioChannel={handleToggleAudioChannel}
            onBackToLobby={() => setShowStageScreen(false)}
            onLeaveRoom={handleLeaveRoom}
            onClaimSeat={handleClaimSeat}
            onVacateSeat={handleVacateSeat}
            onToggleMute={handleToggleMute}
            onToggleSeatLock={handleToggleSeatLock}
            onLockAllEmptySeats={handleLockAllEmptySeats}
            onUnlockAllSeats={handleUnlockAllSeats}
            onModMuteSpeaker={handleModMuteSpeaker}
            onDemoteSpeaker={handleDemoteSpeaker}
            onRequestMic={handleRequestMic}
            onDecideMicRequest={handleDecideMicRequest}
            onModerateMember={handleModerateMember}
            onUpdateRoomSettings={handleUpdateRoomSettings}
            onDeleteRoom={handleDeleteRoom}
            onOpenThemeModal={() => setShowThemeModal(true)}
            onOpenGameModal={() => {
              const roomGame = activeGamesByRoom[activeRoom.id];
              const amInRoomGame = Boolean(
                roomGame &&
                  roomGame.status !== 'finished' &&
                  roomGame.players.some((p) => p.uid === currentUser.uid)
              );
              setRoomGameModalMode(amInRoomGame ? 'arena' : 'lobby');
              setShowGameModal(true);
            }}
            onSendMessage={handleSendRoomMessage}
            onDeleteMessage={handleDeleteMessage}
            onSubmitReport={handleSubmitReport}
            onOpenGiftDrawer={(recipientUid) => setGiftDrawerState({ open: true, recipientUid })}
            onSendFriendRequest={handleSendFriendRequest}
            onInviteFriend={(friend) => {
              void handleSendDirectMessage(
                friend.uid,
                `أدعوك للانضمام معي إلى غرفة "${activeRoom.title}"`,
                activeRoom
              );
              showToast(`تم إرسال دعوة إلى ${friend.displayName}`);
            }}
            onVisitProfile={(uid) => setViewingProfileUid(uid)}
            onMusicStreamTrackChange={setMusicStreamTrack}
          />
        ) : isFullPageFriendChat && activeChatFriend ? (
          <FriendChatView
            currentUser={currentUser}
            friend={activeChatFriend}
            messages={activeChatMessages}
            friendRoom={
              activeChatFriend.currentRoomId
                ? rooms.find((r) => r.id === activeChatFriend.currentRoomId) ?? null
                : null
            }
            activeRoom={activeRoom}
            onBack={() => setActiveChatFriendUid(null)}
            onSendMessage={(friendUid, text, inviteRoom, imageUrl, stickerUrl) =>
              handleSendDirectMessage(friendUid, text, inviteRoom, imageUrl, stickerUrl)
            }
            onJoinRoom={handleRequestEnterRoom}
            onVisitProfile={(uid) => setViewingProfileUid(uid)}
            onEquipWallpaper={(wallpaperId) => handleEquipCosmetic('chat_wallpaper', wallpaperId)}
          />
        ) : (
          <>
            {/* Mobile Top App Bar (54px) logo on right, icons on left, strictly fitted to phone edges */}
            <header className="sticky top-0 z-30 w-full shrink-0 overflow-hidden border-b border-amber-300/45 bg-gradient-to-b from-[#361669] via-[#270f4f] to-[#1a0836] shadow-[0_6px_22px_rgba(251,191,36,0.14)] backdrop-blur-md">
              <div className="flex h-[54px] w-full items-center justify-between gap-1.5 overflow-hidden px-2">
                <button
                  type="button"
                  onClick={() => handleSelectBottomTab('rooms')}
                  className="flex shrink-0 items-center gap-1 rounded-lg font-display text-[13.5px] font-black tracking-tight whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <img
                    src="/assets/games-hub/ui/logo_sawtna.webp"
                    alt="صوتنا"
                    className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(251,191,36,0.45)]"
                    draggable={false}
                  />
                  <span className="bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
                    صوتنا
                  </span>
                </button>

                <div className="flex min-w-0 items-center justify-end gap-1 overflow-hidden">
                  <button
                    type="button"
                    data-testid="topbar-gems-btn"
                    onClick={() => setShowGemsHubModal(true)}
                    aria-label="رصيد الجواهر وشحن الوكلاء"
                    className="inline-flex h-[28px] max-w-[92px] min-w-0 shrink items-center gap-1 rounded-full border border-teal-300/55 bg-[#0c222e]/95 pl-0.5 pr-1 text-[10px] font-extrabold text-teal-100 shadow-[inset_0_2px_6px_rgba(0,0,0,0.4)] transition-colors hover:border-teal-300 whitespace-nowrap"
                  >
                    <span className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-200 via-cyan-400 to-sky-600 text-[#04262e]">
                      <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                    <span
                      className="min-w-0 truncate font-mono-num tabular-nums text-[10px] font-black tracking-tight"
                      data-testid="topbar-gems-balance"
                    >
                      {Math.max(0, Math.floor(Number(currentUser.gems) || 0)).toLocaleString('en-US')}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-teal-200 to-cyan-500 text-[#04262e]"
                    >
                      <Plus className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectBottomTab('store')}
                    aria-label="رصيد الذهب والمتجر"
                    className="inline-flex h-[28px] max-w-[82px] min-w-0 shrink items-center gap-1 rounded-full border border-amber-300/50 bg-[#180734]/95 pl-1.5 pr-1 text-[10px] font-extrabold text-amber-100 shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)] transition-colors hover:border-amber-300/80 whitespace-nowrap"
                  >
                    {isUserPrimaryOwner(currentUser) ? (
                      <OwnerEmblem variant="icon" />
                    ) : (
                      <span className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 text-[#451d02]">
                        <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    )}
                    <span
                      className="min-w-0 truncate font-mono-num tabular-nums text-[10px] font-black tracking-tight"
                      data-testid="topbar-coins-balance"
                    >
                      {formatUserCoins(currentUser)}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="topbar-quests-btn"
                    onClick={() => setShowQuestsModal(true)}
                    aria-label="المهام والإنجازات"
                    title="المهام والإنجازات"
                    className="relative flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full border border-amber-300/35 bg-[#180734]/85 text-amber-300 transition-all hover:scale-105 hover:border-amber-300/70 active:scale-95"
                  >
                    <Trophy className="h-[14px] w-[14px]" aria-hidden="true" />
                    {(progressionSnapshot?.unclaimedTotalCount ?? 0) > 0 && (
                      <span className="font-mono-num absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full border border-[#230c47] bg-rose-500 px-0.5 text-[8px] font-black text-white shadow">
                        {progressionSnapshot?.unclaimedTotalCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="topbar-store-btn"
                    onClick={() => handleSelectBottomTab('store')}
                    aria-label="المتجر"
                    title="المتجر"
                    className={`relative flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full border transition-all hover:scale-105 active:scale-95 ${
                      activeTab === 'store'
                        ? 'border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                        : 'border-amber-300/35 bg-[#180734]/85 text-amber-300 hover:border-amber-300/70'
                    }`}
                  >
                    <ShoppingBag className="h-[14px] w-[14px]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    data-testid="open-notifications-btn"
                    onClick={() => setShowNotificationsModal(true)}
                    aria-label="الإشعارات"
                    className="relative flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full text-amber-300 transition-transform hover:scale-105 active:scale-95"
                  >
                    <Bell className="h-[16px] w-[16px] fill-amber-300/85 text-amber-200 drop-shadow-[0_2px_6px_rgba(251,191,36,0.45)]" aria-hidden="true" />
                    {unreadNotificationsCount > 0 && (
                      <span className="font-mono-num absolute right-0 top-0 flex h-3.5 min-w-[14px] items-center justify-center rounded-full border border-[#230c47] bg-rose-500 px-0.5 text-[8px] font-black text-white shadow">
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -bottom-[1px] h-[2px] bg-gradient-to-r from-transparent via-amber-200 to-transparent opacity-85"
              />
            </header>

            {/* Scrollable Phone Content */}
            <main
              className={
                activeTab === 'games'
                  ? 'flex min-h-0 flex-1 flex-col px-2.5 pt-3 pb-3'
                  : 'flex-1 px-4 py-4 pb-6'
              }
            >
              {activeTab === 'rooms' ? (
                <RoomsView
                  currentUserUid={currentUser.uid}
                  rooms={filteredRooms}
                  allRooms={rooms}
                  categories={categories}
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  privacyFilter={privacyFilter}
                  onPrivacyFilterChange={setPrivacyFilter}
                  languageFilter={languageFilter}
                  onLanguageFilterChange={setLanguageFilter}
                  favoriteRoomIds={currentUser.favoriteRoomIds ?? []}
                  onToggleFavoriteRoom={handleToggleFavoriteRoom}
                  onEnterRoom={handleRequestEnterRoom}
                  onReopenRoom={handleReopenRoom}
                  onOpenCreateRoom={() => setShowCreateRoomModal(true)}
                  canCreateRoom={ownedRooms.length === 0}
                  activeRoomId={activeRoomId}
                  roomLeague={roomLeague}
                />
              ) : activeTab === 'friends' ? (
                <FriendsView
                  currentUser={currentUser}
                  communityUsers={communityUsers}
                  friendships={friendships}
                  directMessages={directMessages}
                  rooms={rooms}
                  friendGames={friendOnlineGames}
                  recentOpponents={recentOpponents}
                  onRefreshRecentOpponents={refreshRecentOpponents}
                  onAcceptRequest={(id) => void handleRespondFriendRequest(id, 'accepted')}
                  onDeclineRequest={(id) => void handleRespondFriendRequest(id, 'declined')}
                  onSendFriendRequest={(user) => void handleSendFriendRequest(user)}
                  onOpenFriendChat={(friendUid) => setActiveChatFriendUid(friendUid)}
                  onJoinRoom={handleRequestEnterRoom}
                  onSpectateGame={(gameId) => void handleSpectateGame(gameId)}
                  onVisitProfile={(uid) => setViewingProfileUid(uid)}
                  onBlockUser={(uid, name) => void handleBlockUser(uid, name)}
                  onUnblockUser={(uid, name) => void handleUnblockUser(uid, name)}
                />
              ) : activeTab === 'games' ? (
                <GamesHubView
                  currentUser={currentUser}
                  friends={friendsList}
                  communityUsers={communityUsers}
                  myOnlineGames={onlineGames.filter((g) => g.status !== 'finished')}
                  openOnlineGames={openOnlineGames}
                  friendGames={friendOnlineGames}
                  ongoingRoomGames={ongoingRoomGames}
                  onlineInvites={onlineInvites}
                  onOpenQuests={() => setShowQuestsModal(true)}
                  onMatchmake={handleMatchmakeOnlineGame}
                  onStartPractice={handlePracticeOnlineGame}
                  onChallengeFriend={handleChallengeFriendGame}
                  onJoinOnlineGame={handleJoinOnlineGame}
                  onOpenOnlineGame={(gid) => {
                    const target = onlineGames.find((g) => g.id === gid);
                    if (target && target.status === 'waiting') {
                      setActiveOnlineGameId(null);
                      setSearchingOnlineGameId(gid);
                    } else {
                      setSearchingOnlineGameId(null);
                      setActiveOnlineGameId(gid);
                    }
                  }}
                  onSpectateGame={(gameId) => handleSpectateGame(gameId)}
                  onRespondInvite={handleRespondOnlineInvite}
                  onUserUpdated={(u) => setCurrentUser((prev) => ({ ...prev, ...u }))}
                  matchVotingRefreshTick={matchVotingRefreshTick}
                  gameLeagueRefreshTick={gameLeagueRefreshTick}
                  openMatchVotingTick={openMatchVotingTick}
                />
              ) : activeTab === 'feed' ? (
                <SocialFeedView
                  currentUser={currentUser}
                  posts={feedPosts}
                  stories={feedStories}
                  loading={feedLoading}
                  giftCatalog={giftCatalog}
                  onPostsChange={setFeedPosts}
                  onStoriesChange={setFeedStories}
                  onUserUpdated={(updated) =>
                    setCurrentUser((prev) => ({ ...prev, ...updated }))
                  }
                  onVisitProfile={(uid) => setViewingProfileUid(uid)}
                  onShowToast={showToast}
                  onRefresh={refreshFeed}
                  friends={friendsList}
                  deepLinkPostId={feedDeepLink?.postId ?? null}
                  deepLinkCommentId={feedDeepLink?.commentId ?? null}
                  deepLinkOpenComments={Boolean(feedDeepLink?.openComments)}
                  deepLinkStoryId={feedDeepLink?.storyId ?? null}
                  onDeepLinkConsumed={clearFeedDeepLink}
                />
              ) : activeTab === 'store' ? (
                <StoreView
                  currentUser={currentUser}
                  storeCosmetics={storeCosmetics}
                  storeThemes={storeThemes}
                  storeVipPackages={storeVipPackages}
                  onPurchaseVip={handlePurchaseVip}
                  onPurchaseTheme={handlePurchaseThemeFromStore}
                  onPurchaseCosmetic={handlePurchaseCosmetic}
                  onEquipCosmetic={handleEquipCosmetic}
                />
              ) : activeTab === 'admin' && currentUser.isAdmin ? (
                <AdminDashboardView
                  currentUser={currentUser}
                  adminToken={adminToken}
                  onAdminTokenChange={setAdminToken}
                  onRefreshBootstrap={() => loadBootstrap(activeUid)}
                  onCatalogSynced={(nextCatalog) => setGiftCatalog(nextCatalog)}
                  onStoreSynced={(nextCosmetics, nextThemes, nextVipPackages) => {
                    setLiveCosmeticsCatalog(nextCosmetics);
                    setStoreCosmetics(nextCosmetics);
                    setLiveRoomThemesCatalog(nextThemes);
                    setStoreThemes(nextThemes);
                    if (Array.isArray(nextVipPackages)) {
                      setLiveVipPackagesCatalog(nextVipPackages);
                      setStoreVipPackages(nextVipPackages);
                    }
                  }}
                  onRoomLeagueSynced={(nextLeague) => setRoomLeague(nextLeague)}
                  onPreviewGift={(gift) => handlePreviewGift(gift)}
                  latestActivity={latestAdminActivity}
                />
              ) : (
                <ProfileView
                  currentUser={currentUser}
                  ownedRooms={ownedRooms}
                  giftCatalog={giftCatalog}
                  isFirebaseSignedIn={isFirebaseSignedIn || isVerifiedAuthenticatedUser(currentUser, isFirebaseSignedIn)}
                  authError={authError}
                  transactions={walletTransactions}
                  activityLog={activityEntries}
                  notifications={notifications}
                  onClearActivityLog={() => {
                    clearUserActivityLog(currentUser.uid);
                    setActivityEntries([]);
                    showToast('تم مسح السجل المحلي');
                  }}
                  dailyClaimed={dailyClaimed}
                  giftPreferences={giftPreferences}
                  onUpdateGiftPreferences={handleUpdateGiftPreferences}
                  onGoogleSignIn={handleGoogleSignIn}
                  onEmailLogin={handleEmailLogin}
                  onEmailRegister={handleEmailRegister}
                  onSignOut={handleSignOut}
                  onSwitchEmail={async ({ newEmail, currentPassword }) => {
                    const res = await switchAccountEmailApi(currentUser.uid, {
                      newEmail,
                      currentPassword,
                    });
                    setCurrentUser((prev) => ({ ...prev, ...res.user }));
                    showToast('تم تبديل البريد الإلكتروني بنجاح');
                  }}
                  onChangePassword={async ({ currentPassword, newPassword }) => {
                    await changeAccountPasswordApi(currentUser.uid, {
                      currentPassword,
                      newPassword,
                    });
                    showToast('تم تحديث كلمة المرور بنجاح');
                  }}
                  onSwitchGoogleAccount={async () => {
                    await handleSignOut();
                    await handleGoogleSignIn();
                  }}
                  onOpenAdminDashboard={
                    currentUser.isAdmin ? () => handleSelectBottomTab('admin') : undefined
                  }
                  onOpenGemsHub={() => setShowGemsHubModal(true)}
                  onOpenAgentPortal={
                    currentUser.isAgent ? () => setShowAgentPortalModal(true) : undefined
                  }
                  onUpdateProfile={(name, bio, avatarUrl) =>
                    void handleUpdateProfile(name, bio, avatarUrl)
                  }
                  onClaimDailyReward={() => void handleClaimDailyReward()}
                  onPreviewGift={(gift) => handlePreviewGift(gift)}
                  onEnterRoom={handleRequestEnterRoom}
                  onReopenRoom={handleReopenRoom}
                  onOpenCreateRoom={() => setShowCreateRoomModal(true)}
                  progressionSnapshot={progressionSnapshot}
                  onProgressionUpdated={setProgressionSnapshot}
                  onUserUpdated={(updated) => setCurrentUser((prev) => ({ ...prev, ...updated }))}
                  storeCosmetics={storeCosmetics}
                  onEquipCosmetic={handleEquipCosmetic}
                  onUpdateFriendPrivacy={(patch) => void handleUpdateFriendPrivacy(patch)}
                  feedPosts={feedPosts}
                  onFeedPostsChange={setFeedPosts}
                  onOpenFeed={() => handleSelectBottomTab('feed')}
                  onNotify={showToast}
                />
              )}
            </main>

            {/* Persistent Mini Room Audio Bar (when browsing away from an active room) */}
            {activeRoom && (
              <div className="sticky bottom-[84px] z-30 mx-3 mb-2 rounded-2xl border border-amber-300/45 bg-[#240d49]/95 px-3.5 py-2.5 shadow-[0_18px_36px_rgba(8,2,22,0.85)] backdrop-blur-md">
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowStageScreen(true)}
                    aria-label={`العودة إلى غرفة ${activeRoom.title}`}
                    className="flex items-center gap-2.5 min-w-0 text-right"
                  >
                    <Avatar src={activeRoom.hostAvatar} name={activeRoom.hostName} size="sm" isSpeaking />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{activeRoom.title}</p>
                      <p className="text-[11px] text-amber-300">
                        {channelJoined ? 'صوت متصل' : 'مستمع نصي'} ·{' '}
                        <span className="font-mono-num">{activeRoom.listenerCount}</span> · العودة للمنصة
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {myActiveSeat && (
                      <button
                        type="button"
                        onClick={handleToggleMute}
                        aria-label={myActiveSeat.isMuted ? 'فتح المايك' : 'كتم المايك'}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-white/15 bg-[#221D44] text-white"
                      >
                        {myActiveSeat.isMuted ? (
                          <MicOff className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                        ) : (
                          <Mic className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLeaveRoom}
                      className="min-h-[36px] rounded-xl bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30"
                    >
                      مغادرة
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Sticky 5-Tab Curved Royal Purple & Gold Bottom Navigation Bar (matching mockup) */}
            <nav
              aria-label="التنقل السفلي"
              data-testid="mobile-bottom-nav"
              className="sticky bottom-0 z-30 mt-auto w-full shrink-0 pt-3 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
            >
              {/* Curved Arched Royal Purple Backdrop with Glowing Gold Rim */}
              <svg
                aria-hidden="true"
                viewBox="0 0 430 84"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-full w-full drop-shadow-[0_-8px_22px_rgba(6,2,18,0.85)]"
              >
                <defs>
                  <linearGradient id="sawtnaBottomBarFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3c1b70" />
                    <stop offset="48%" stopColor="#240e49" />
                    <stop offset="100%" stopColor="#14062b" />
                  </linearGradient>
                  <linearGradient id="sawtnaBottomBarRim" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#b07c26" stopOpacity="0.85" />
                    <stop offset="32%" stopColor="#e6ba58" />
                    <stop offset="50%" stopColor="#fff3b8" />
                    <stop offset="68%" stopColor="#e6ba58" />
                    <stop offset="100%" stopColor="#b07c26" stopOpacity="0.85" />
                  </linearGradient>
                </defs>
                <path
                  d="M0,18 L142,18 C164,18 178,2 215,2 C252,2 266,18 288,18 L430,18 L430,84 L0,84 Z"
                  fill="url(#sawtnaBottomBarFill)"
                />
                <path
                  d="M0,18 L142,18 C164,18 178,2 215,2 C252,2 266,18 288,18 L430,18"
                  fill="none"
                  stroke="url(#sawtnaBottomBarRim)"
                  strokeWidth="2.4"
                />
              </svg>

              {/* Soft golden spotlight under the center arch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-0 h-16 w-28 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(253,224,71,0.42)_0%,rgba(245,158,11,0.16)_46%,transparent_72%)] blur-md"
              />

              <div className="relative z-10 grid w-full grid-cols-5 items-end px-1 pt-1">
                {bottomTabs.map(({ id, label, Icon, iconUrl }) => {
                  const isActive = activeTab === id || (id === 'profile' && activeTab === 'admin');
                  const isCenter = id === 'rooms';
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`nav-tab-${id}`}
                      onClick={() => handleSelectBottomTab(id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative flex min-h-[50px] flex-col items-center justify-end gap-0.5 px-0.5 transition-transform active:scale-95 ${
                        isCenter ? '-mt-2.5 pb-0.5' : 'pb-0.5'
                      }`}
                    >
                      <span
                        className={`relative flex items-center justify-center transition-transform duration-200 ${
                          isCenter ? 'h-[40px] w-[52px]' : 'h-[28px] w-[32px]'
                        } ${isActive ? 'scale-105' : 'opacity-90 group-hover:opacity-100'}`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute rounded-full blur-md ${
                              isCenter
                                ? '-inset-2 bg-amber-300/55'
                                : '-inset-1 bg-amber-300/30'
                            }`}
                          />
                        )}
                        {iconUrl ? (
                          <img
                            src={iconUrl}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className={`relative object-contain transition-all ${
                              isCenter ? 'h-[36px] w-[48px]' : 'h-[26px] w-[28px]'
                            } ${
                              isActive
                                ? 'drop-shadow-[0_0_12px_rgba(253,224,71,0.85)]'
                                : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]'
                            }`}
                          />
                        ) : (
                          <Icon
                            aria-hidden="true"
                            className={`relative transition-all ${
                              isCenter ? 'h-8 w-8' : 'h-[23px] w-[23px]'
                            } ${
                              isActive
                                ? 'text-amber-300 drop-shadow-[0_0_12px_rgba(253,224,71,0.85)]'
                                : 'text-amber-200/85 drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]'
                            }`}
                          />
                        )}
                      </span>
                      <span
                        className={`whitespace-nowrap text-[10.5px] leading-tight transition-colors ${
                          isActive
                            ? 'font-black text-amber-200 drop-shadow-[0_1px_6px_rgba(251,191,36,0.55)]'
                            : 'font-bold text-amber-100/80 group-hover:text-amber-100'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </>
        )}
      </div>

      {/* Modals & Phone-Viewport Overlays */}
      <GiftCelebrationOverlay
        activeVip={giftQueue.activeVip}
        activeBanners={giftQueue.activeBanners}
        vipQueueCount={giftQueue.vipQueue.length}
        preferences={giftPreferences}
        drawerOpen={giftDrawerState.open}
        overGameArena={Boolean(
          activeOnlineGameId ||
            spectatingGame ||
            (showGameModal && roomGameModalMode === 'arena' && activeRoomId && activeGamesByRoom[activeRoomId]) ||
            giftQueue.activeVip?.event.id.startsWith('preview_')
        )}
        onSkipVip={() => setGiftQueue((prev) => completeActiveVip(prev, Date.now()))}
        onSyncVipDuration={(startedAt, actualDurationMs) =>
          setGiftQueue((prev) => syncActiveVipDuration(prev, startedAt, actualDurationMs, Date.now()))
        }
      />

      {activeRoom && (
        <>
          <GiftDrawerModal
            isOpen={giftDrawerState.open}
            onClose={() => setGiftDrawerState({ open: false })}
            currentUserUid={currentUser.uid}
            currentUserCoins={currentUser.coins}
            currentUserGems={Math.max(0, Math.floor(Number(currentUser.gems) || 0))}
            currentUserHasUnlimitedCoins={hasUserUnlimitedCoins(currentUser)}
            speakers={activeRoom.seats}
            listeners={activeRoom.listeners}
            giftCatalog={giftCatalog}
            initialRecipientUid={giftDrawerState.recipientUid}
            giftPreferences={giftPreferences}
            onToggleSfxMute={handleToggleGiftSfx}
            onSendGift={handleSendGift}
            onSendFrameGift={handleSendFrameGift}
            onPreviewGift={handlePreviewGift}
          />

          <RoomThemeModal
            isOpen={showThemeModal}
            onClose={() => setShowThemeModal(false)}
            currentBackgroundId={activeRoom.backgroundId}
            ownedThemes={currentUser.ownedThemes ?? []}
            userCoins={currentUser.coins}
            isRoyalVip={currentUser.vipTier === 'royal' || isUserPrimaryOwner(currentUser)}
            hasUnlimitedCoins={hasUserUnlimitedCoins(currentUser)}
            onSelectOrPurchaseTheme={handleSelectOrPurchaseTheme}
          />

          <RoomEventModal
            isOpen={showEventModal}
            onClose={() => setShowEventModal(false)}
            room={activeRoom}
            currentUser={currentUser}
            giftCatalog={giftCatalog}
            activeEvent={activeEventsByRoom[activeRoom.id] ?? null}
            canManageEvents={Boolean(
              activeRoom.hostId === currentUser.uid ||
                isUserPrimaryOwner(currentUser) ||
                currentUser.isAdmin === true ||
                activeRoom.members?.some(
                  (m) =>
                    m.uid === currentUser.uid &&
                    (m.role === 'owner' || m.role === 'moderator')
                )
            )}
            onCreateEvent={async (payload) => {
              try {
                const res = await createRoomEventApi(currentUser.uid, activeRoom.id, payload);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                setShowEventModal(false);
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر إطلاق الفعالية.' };
              }
            }}
            onJoinWheel={async () => {
              try {
                const res = await joinWheelEventApi(currentUser.uid, activeRoom.id);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر الانضمام للعجلة.' };
              }
            }}
            onSpinWheel={async () => {
              try {
                const res = await spinWheelEventApi(currentUser.uid, activeRoom.id);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر تدوير العجلة.' };
              }
            }}
            onOpenBox={async (boxIndex) => {
              try {
                const res = await openMysteryBoxApi(currentUser.uid, activeRoom.id, boxIndex);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true, foundGift: res.foundGift };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر فتح الصندوق.' };
              }
            }}
            onAwardBoxGift={async (recipientUid) => {
              try {
                const res = await awardMysteryBoxGiftApi(currentUser.uid, activeRoom.id, recipientUid);
                setActiveEventsByRoom((prev) => ({ ...prev, [activeRoom.id]: res.event }));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر تسليم الهدية.' };
              }
            }}
            onGiftUser={(uid) => setGiftDrawerState({ open: true, recipientUid: uid })}
            onClearEvent={async () => {
              try {
                await clearRoomEventApi(currentUser.uid, activeRoom.id);
                setActiveEventsByRoom((prev) => {
                  const copy = { ...prev };
                  delete copy[activeRoom.id];
                  return copy;
                });
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر تنظيف الفعالية.' };
              }
            }}
          />

          <GameTableModal
            isOpen={showGameModal}
            onClose={() => setShowGameModal(false)}
            roomId={activeRoom.id}
            roomTitle={activeRoom.title}
            currentUser={currentUser}
            mySeat={myActiveSeat}
            onToggleMute={handleToggleMute}
            activeGame={activeGamesByRoom[activeRoom.id] ?? null}
            viewMode={roomGameModalMode}
            ongoingRoomGames={ongoingRoomGames}
            onWatchActiveGame={() => setRoomGameModalMode('arena')}
            onSpectateRoomGame={(gid) => {
              setShowGameModal(false);
              void handleSpectateGame(gid);
            }}
            communityUsers={communityUsers}
            friendships={friendships}
            giftCatalog={giftCatalog}
            matchChatMessages={
              activeGamesByRoom[activeRoom.id]?.id
                ? gameChatByGameId[activeGamesByRoom[activeRoom.id].id] ?? []
                : []
            }
            spectatorCount={
              activeGamesByRoom[activeRoom.id]?.id
                ? spectatorCountByGameId[activeGamesByRoom[activeRoom.id].id] ?? 0
                : 0
            }
            spectators={
              activeGamesByRoom[activeRoom.id]?.id
                ? spectatorsByGameId[activeGamesByRoom[activeRoom.id].id] ?? []
                : []
            }
            wsReady={wsReady}
            agoraHasActiveSpeaker={agoraHasActiveSpeaker}
            activeSpeakerUids={Array.from(
              new Set([
                ...(isMicSpeaking ? [currentUser.uid] : []),
                ...activeRoom.seats
                  .filter((s) => s.occupiedByUid && s.isSpeaking)
                  .map((s) => s.occupiedByUid),
              ])
            )}
            onCreateGame={async (gameType, maxPlayers, matchConfig) => {
              try {
                const res = await createGameApi(
                  currentUser.uid,
                  activeRoom.id,
                  gameType,
                  maxPlayers,
                  matchConfig
                );
                setActiveGamesByRoom((prev) => ({ ...prev, [activeRoom.id]: res.game }));
                setRoomGameModalMode('arena');
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر بدء اللعبة.' };
              }
            }}
            onJoinGame={async (gameId) => {
              try {
                const res = await joinGameApi(currentUser.uid, gameId);
                setActiveGamesByRoom((prev) => ({ ...prev, [activeRoom.id]: res.game }));
                setRoomGameModalMode('arena');
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر الانضمام.' };
              }
            }}
            onStartGame={async (gameId) => {
              try {
                const res = await startGameApi(currentUser.uid, gameId);
                setActiveGamesByRoom((prev) => ({ ...prev, [activeRoom.id]: res.game }));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر البدء.' };
              }
            }}
            onStartPractice={async (gameId) => {
              try {
                const res = await startPracticeForTableApi(currentUser.uid, gameId);
                setActiveGamesByRoom((prev) => ({ ...prev, [activeRoom.id]: res.game }));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر بدء اللعب التجريبي.' };
              }
            }}
            onPerformAction={async (gameId, action) => {
              try {
                const res = await performGameActionApi(currentUser.uid, gameId, action);
                setActiveGamesByRoom((prev) => ({ ...prev, [activeRoom.id]: res.game }));
                if (typeof res.userCoins === 'number') {
                  setCurrentUser((prev) => ({ ...prev, coins: res.userCoins as number }));
                }
                if (res.game.status === 'finished') {
                  refreshRecentOpponents();
                }
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'حركة غير صالحة.' };
              }
            }}
            onCloseGame={async (gameId) => {
              try {
                await closeGameApi(currentUser.uid, gameId);
                setActiveGamesByRoom((prev) => {
                  const copy = { ...prev };
                  delete copy[activeRoom.id];
                  return copy;
                });
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'تعذر إنهاء اللعبة');
              }
            }}
            onPlayAgain={async (finishedGame) => {
              try {
                const wasPractice = finishedGame.players.some((p) =>
                  p.uid.startsWith('bot_practice_')
                );
                await closeGameApi(currentUser.uid, finishedGame.id).catch(() => undefined);
                const created = await createGameApi(
                  currentUser.uid,
                  activeRoom.id,
                  finishedGame.gameType,
                  finishedGame.maxPlayers,
                  {
                    ...(finishedGame.gameType === 'domino'
                      ? {
                          matchMode: finishedGame.matchMode,
                          targetPoints: finishedGame.targetPoints,
                        }
                      : {}),
                    teamMode: finishedGame.teamMode,
                  }
                );
                let nextGame = created.game;
                if (wasPractice) {
                  const started = await startPracticeForTableApi(currentUser.uid, nextGame.id);
                  nextGame = started.game;
                }
                setActiveGamesByRoom((prev) => ({ ...prev, [activeRoom.id]: nextGame }));
                setRoomGameModalMode('arena');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'تعذر بدء جولة جديدة');
              }
            }}
            onSendMatchChat={handleSendMatchChat}
            latestThrowEvent={
              activeGamesByRoom[activeRoom.id]?.id
                ? latestGameThrowByGameId[activeGamesByRoom[activeRoom.id].id] ?? null
                : null
            }
            pinnedThrowsByUid={
              activeGamesByRoom[activeRoom.id]?.id
                ? pinnedThrowsByGame[activeGamesByRoom[activeRoom.id].id] ?? {}
                : {}
            }
            onThrowImpact={(ev) => {
              const gid = activeGamesByRoom[activeRoom.id]?.id;
              if (gid) handlePinThrowOnImpact('game', gid, ev);
            }}
            onSendThrow={(payload) =>
              handleSendGameThrow(payload)
            }
            onSendFriendRequest={(user) => void handleSendFriendRequest(user)}
            onRespondFriendRequest={(fid, decision) => void handleRespondFriendRequest(fid, decision)}
            onSendMatchGift={handleSendMatchGift}
            onReportUser={(payload) => void handleSubmitReport(payload)}
          />
        </>
      )}

      {(() => {
        const activeOnlineGame = activeOnlineGameId
          ? onlineGames.find((g) => g.id === activeOnlineGameId) ?? null
          : null;
        if (!activeOnlineGame) return null;
        return (
          <GamePlayArenaOverlay
            game={activeOnlineGame}
            currentUser={currentUser}
            contextTitle="ساحة الألعاب الأونلاين"
            friends={friendsList}
            communityUsers={communityUsers}
            friendships={friendships}
            giftCatalog={giftCatalog}
            matchChatMessages={gameChatByGameId[activeOnlineGame.id] ?? []}
            spectatorCount={spectatorCountByGameId[activeOnlineGame.id] ?? 0}
            spectators={spectatorsByGameId[activeOnlineGame.id] ?? []}
            wsReady={wsReady}
            agoraHasActiveSpeaker={agoraHasActiveSpeaker}
            activeSpeakerUids={isMicSpeaking ? [currentUser.uid] : []}
            onCloseView={() => {
              const closingId = activeOnlineGame.id;
              const isEndedForUser =
                activeOnlineGame.status === 'finished' ||
                Boolean(activeOnlineGame.forfeitedUids?.includes(currentUser.uid));
              setActiveOnlineGameId(null);
              if (isEndedForUser) {
                setOnlineGames((prev) => prev.filter((g) => g.id !== closingId));
              }
            }}
            onJoinGame={async (gameId) => {
              try {
                const res = await joinGameApi(currentUser.uid, gameId);
                setOnlineGames((prev) => prev.map((g) => (g.id === res.game.id ? res.game : g)));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر الانضمام.' };
              }
            }}
            onStartGame={async (gameId) => {
              try {
                const res = await startGameApi(currentUser.uid, gameId);
                setOnlineGames((prev) => prev.map((g) => (g.id === res.game.id ? res.game : g)));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر البدء.' };
              }
            }}
            onStartPractice={async (gameId) => {
              try {
                const res = await startPracticeForTableApi(currentUser.uid, gameId);
                setOnlineGames((prev) => prev.map((g) => (g.id === res.game.id ? res.game : g)));
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'تعذر بدء اللعب التجريبي.' };
              }
            }}
            onPerformAction={async (gameId, action) => {
              try {
                const res = await performGameActionApi(currentUser.uid, gameId, action);
                setOnlineGames((prev) => prev.map((g) => (g.id === res.game.id ? res.game : g)));
                if (typeof res.userCoins === 'number') {
                  setCurrentUser((prev) => ({ ...prev, coins: res.userCoins as number }));
                }
                if (res.game.status === 'finished') {
                  refreshRecentOpponents();
                }
                return { ok: true };
              } catch (err) {
                return { ok: false, error: err instanceof Error ? err.message : 'حركة غير صالحة.' };
              }
            }}
            onCloseGame={async (gameId) => {
              try {
                await closeGameApi(currentUser.uid, gameId);
                setOnlineGames((prev) => prev.filter((g) => g.id !== gameId));
                setActiveOnlineGameId(null);
                void refreshOnlineLobby();
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'تعذر إنهاء اللعبة');
              }
            }}
            onPlayAgain={async (finishedGame) => {
              const wasPractice = finishedGame.players.some((p) =>
                p.uid.startsWith('bot_practice_')
              );
              const targetMax = finishedGame.maxPlayers ?? (finishedGame.gameType === 'chess' ? 2 : 4);
              const matchConfig = {
                ...(finishedGame.gameType === 'domino'
                  ? {
                      matchMode: finishedGame.matchMode,
                      targetPoints: finishedGame.targetPoints,
                    }
                  : {}),
                teamMode: finishedGame.teamMode,
              };
              setOnlineGames((prev) => prev.filter((g) => g.id !== finishedGame.id));
              if (wasPractice) {
                await handlePracticeOnlineGame(finishedGame.gameType, targetMax, matchConfig);
              } else {
                await handleMatchmakeOnlineGame(finishedGame.gameType, targetMax, matchConfig);
              }
            }}
            onInviteFriendToMatch={handleInviteFriendToOnlineGame}
            onSendMatchChat={handleSendMatchChat}
            latestThrowEvent={latestGameThrowByGameId[activeOnlineGame.id] ?? null}
            pinnedThrowsByUid={pinnedThrowsByGame[activeOnlineGame.id] ?? {}}
            onThrowImpact={(ev) => handlePinThrowOnImpact('game', activeOnlineGame.id, ev)}
            onSendThrow={(payload) => handleSendGameThrow(payload)}
            onSendFriendRequest={(user) => void handleSendFriendRequest(user)}
            onRespondFriendRequest={(fid, decision) => void handleRespondFriendRequest(fid, decision)}
            onSendMatchGift={handleSendMatchGift}
            onReportUser={(payload) => void handleSubmitReport(payload)}
          />
        );
      })()}

      {(() => {
        const searchingOnlineGame = searchingOnlineGameId
          ? onlineGames.find((g) => g.id === searchingOnlineGameId) ?? null
          : null;
        if (!searchingOnlineGame || searchingOnlineGame.status !== 'waiting') return null;
        return (
          <MatchmakingSearchModal
            game={searchingOnlineGame}
            currentUser={currentUser}
            friends={friendsList}
            onCancelSearch={async (gameId) => {
              try {
                await closeGameApi(currentUser.uid, gameId);
              } finally {
                setSearchingOnlineGameId(null);
                setOnlineGames((prev) => prev.filter((g) => g.id !== gameId));
                void refreshOnlineLobby();
              }
            }}
            onQuickStartBot={async (gameId) => {
              const res = await startPracticeForTableApi(currentUser.uid, gameId);
              setOnlineGames((prev) =>
                prev.map((g) => (g.id === res.game.id ? res.game : g))
              );
              setSearchingOnlineGameId(null);
              setActiveOnlineGameId(res.game.id);
              gameSoundFx.playTurnChime();
              showToast('تم إكمال المقاعد بالبوت وبدأت المباراة الآن!');
              void refreshOnlineLobby();
            }}
            onStartNow={async (gameId) => {
              const res = await startGameApi(currentUser.uid, gameId);
              setOnlineGames((prev) =>
                prev.map((g) => (g.id === res.game.id ? res.game : g))
              );
              setSearchingOnlineGameId(null);
              setActiveOnlineGameId(res.game.id);
              gameSoundFx.playTurnChime();
              void refreshOnlineLobby();
            }}
            onInviteFriend={async (gameId, friendUid) => {
              await handleInviteFriendToOnlineGame(gameId, friendUid);
            }}
            onChangeVisibility={async (gameId, visibility) => {
              const res = await updateOnlineGameVisibilityApi(currentUser.uid, gameId, visibility);
              setOnlineGames((prev) =>
                prev.map((g) => (g.id === res.game.id ? res.game : g))
              );
              void refreshOnlineLobby();
            }}
            onContinueSearch={async () => {
              await refreshOnlineLobby();
            }}
          />
        );
      })()}

      {spectatingGame && (
        <GamePlayArenaOverlay
          game={spectatingGame}
          currentUser={currentUser}
          contextTitle="مشاهدة مباراة صديق"
          friends={friendsList}
          communityUsers={communityUsers}
          friendships={friendships}
          giftCatalog={giftCatalog}
          matchChatMessages={gameChatByGameId[spectatingGame.id] ?? []}
          spectatorCount={spectatorCountByGameId[spectatingGame.id] ?? 0}
          spectators={spectatorsByGameId[spectatingGame.id] ?? []}
          isSpectating
          wsReady={wsReady}
          agoraHasActiveSpeaker={agoraHasActiveSpeaker}
          activeSpeakerUids={isMicSpeaking ? [currentUser.uid] : []}
          onCloseView={handleCloseSpectate}
          onJoinGame={async () => ({ ok: false, error: 'أنت تشاهد المباراة حالياً.' })}
          onStartGame={async () => ({ ok: false, error: 'أنت تشاهد المباراة حالياً.' })}
          onPerformAction={async () => ({ ok: false, error: 'أنت تشاهد المباراة حالياً.' })}
          onCloseGame={async () => handleCloseSpectate()}
          onSendMatchChat={handleSendMatchChat}
          latestThrowEvent={latestGameThrowByGameId[spectatingGame.id] ?? null}
          pinnedThrowsByUid={pinnedThrowsByGame[spectatingGame.id] ?? {}}
          onThrowImpact={(ev) => handlePinThrowOnImpact('game', spectatingGame.id, ev)}
          onSendThrow={(payload) => handleSendGameThrow(payload)}
          onSendFriendRequest={(user) => void handleSendFriendRequest(user)}
          onRespondFriendRequest={(fid, decision) => void handleRespondFriendRequest(fid, decision)}
          onSendMatchGift={handleSendMatchGift}
          onReportUser={(payload) => void handleSubmitReport(payload)}
        />
      )}

      <CreateRoomModal
        isOpen={showCreateRoomModal}
        currentUserUid={currentUser.uid}
        categories={categories}
        ownedThemes={currentUser.ownedThemes ?? []}
        onClose={() => setShowCreateRoomModal(false)}
        onCreateRoom={handleCreateRoom}
      />

      <NotificationsModal
        isOpen={showNotificationsModal}
        onClose={() => setShowNotificationsModal(false)}
        notifications={notifications}
        onMarkRead={handleMarkNotificationsRead}
        onOpenRoom={(rid) => handleRequestEnterRoom(rid)}
        onSelectNotification={(n) => {
          const isLegacyFeed =
            Boolean(n.title && /^(علّق|علق|أُعجب|اعجب)/.test(n.title.trim())) &&
            !n.title.includes('قصتك');
          const isStoryLike = Boolean(n.storyId && n.title && n.title.includes('أُعجب'));
          const isMatchVoting = Boolean(
            n.matchId || n.targetTab === 'voting' || (n.title && n.title.includes('المباراة'))
          );
          const isFriendNotif = Boolean(
            n.type === 'friend_joined' ||
              (n.title && (n.title.includes('صداقة') || n.title.includes('الصداقة')))
          );

          // 1. Post / video / reel comment, like, or gift -> jump straight to that post/video & comment
          if (n.postId) {
            const openComments = Boolean(
              n.commentId || (n.title && /(علّق|علق|تعليق)/.test(n.title))
            );
            setShowStageScreen(false);
            setActiveTab('feed');
            refreshFeed();
            setFeedDeepLink({
              postId: n.postId,
              commentId: n.commentId,
              openComments,
            });
            return;
          }
          // 2. Story like -> jump straight to that story viewer in Feed
          if (isStoryLike && n.storyId) {
            setShowStageScreen(false);
            setActiveTab('feed');
            refreshFeed();
            setFeedDeepLink({ storyId: n.storyId });
            return;
          }
          // 3. Story comment/reply -> goes to DM chat (where story replies live)
          if (n.storyId && n.fromUid) {
            setShowStageScreen(false);
            setActiveTab('friends');
            setActiveChatFriendUid(n.fromUid);
            return;
          }
          if (n.storyId || isLegacyFeed || n.targetTab === 'feed') {
            setShowStageScreen(false);
            setActiveTab('feed');
            refreshFeed();
            return;
          }
          // 4. Room notifications (invite, mic accepted, moderator, room gift, room league win)
          if (n.roomId) {
            handleRequestEnterRoom(n.roomId);
            return;
          }
          // 5. Match voting results / refunds -> open MatchVotingView directly
          if (isMatchVoting) {
            setShowStageScreen(false);
            setActiveTab('games');
            setOpenMatchVotingTick((t) => t + 1);
            return;
          }
          // 6. Games
          if (n.targetTab === 'games' || n.gameId) {
            setShowStageScreen(false);
            setActiveTab('games');
            return;
          }
          // 7. Friend request / acceptance -> open Friends tab
          if (isFriendNotif) {
            setShowStageScreen(false);
            setActiveTab('friends');
            return;
          }
          // 8. Genuine direct message ONLY
          if (n.type === 'message' && n.fromUid) {
            setShowStageScreen(false);
            setActiveTab('friends');
            setActiveChatFriendUid(n.fromUid);
            return;
          }
          // 9. Gifts / wallet / gems / agent updates -> open Profile
          if (n.type === 'gift' || n.type === 'system') {
            setShowStageScreen(false);
            setActiveTab('profile');
          }
        }}
      />

      {showQuestsModal && (
        <QuestsAchievementsView
          isModal
          currentUser={currentUser}
          initialSnapshot={progressionSnapshot}
          onUserUpdated={(updated) => setCurrentUser((prev) => ({ ...prev, ...updated }))}
          onSnapshotUpdated={setProgressionSnapshot}
          onNotify={showToast}
          onClose={() => setShowQuestsModal(false)}
        />
      )}

      <GemsHubModal
        open={showGemsHubModal}
        currentUser={currentUser}
        transactions={walletTransactions}
        agentsRefreshTick={agentsRefreshTick}
        onClose={() => setShowGemsHubModal(false)}
        onUserUpdated={(updated) => setCurrentUser((prev) => ({ ...prev, ...updated }))}
        onTransactionAdded={(tx) => setWalletTransactions((prev) => [tx, ...prev])}
        onOpenAgentPortal={() => setShowAgentPortalModal(true)}
        showToast={showToast}
      />

      <AgentPortalModal
        open={showAgentPortalModal}
        currentUser={currentUser}
        refreshTick={agentPortalRefreshTick}
        onClose={() => setShowAgentPortalModal(false)}
        showToast={showToast}
      />

      <PublicProfileModal
        viewer={currentUser}
        targetUid={viewingProfileUid}
        fallbackUser={
          viewingProfileUid
            ? viewingProfileUid === currentUser.uid
              ? currentUser
              : communityUsers.find((u) => u.uid === viewingProfileUid) ??
                activeRoom?.listeners.find((u) => u.uid === viewingProfileUid)
            : undefined
        }
        rooms={rooms}
        friendships={friendships}
        activeRoomId={activeRoomId}
        onClose={() => setViewingProfileUid(null)}
        onSendFriendRequest={(user) => void handleSendFriendRequest(user)}
        onAcceptFriendRequest={(fid) => void handleRespondFriendRequest(fid, 'accepted')}
        onOpenChat={(friendUid) => {
          setShowStageScreen(false);
          setActiveTab('friends');
          setActiveChatFriendUid(friendUid);
        }}
        onJoinRoom={(roomId) => handleRequestEnterRoom(roomId)}
        onOpenGiftDrawer={(recipientUid) => {
          if (activeRoomId) {
            setGiftDrawerState({ open: true, recipientUid });
          }
        }}
      />

      {passwordPromptRoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="كلمة مرور الغرفة الخاصة"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPasswordPromptRoom(null)}
        >
          <div
            data-testid="room-password-modal"
            onClick={(e) => e.stopPropagation()}
            className="studio-panel w-full max-w-[380px] rounded-3xl p-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-white">غرفة خاصة محمية</h2>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setPasswordPromptRoom(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-300">
              أدخل كلمة المرور للدخول إلى غرفة <strong className="text-white">{passwordPromptRoom.title}</strong>
            </p>
            <form onSubmit={handleVerifyRoomPassword} className="mt-3 space-y-3">
              <div>
                <label htmlFor="private-room-pwd" className="sr-only">
                  كلمة المرور
                </label>
                <input
                  id="private-room-pwd"
                  type="password"
                  data-testid="room-password-input"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="أدخل كلمة المرور..."
                  className="min-h-[44px] w-full rounded-xl border border-amber-300/25 bg-[#090714] px-3.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  autoFocus
                />
              </div>
              {passwordError && (
                <p data-testid="room-password-error" className="text-xs text-rose-300">
                  {passwordError}
                </p>
              )}
              <button
                type="submit"
                data-testid="room-password-submit"
                disabled={passwordChecking}
                className="luxe-gold-btn min-h-[44px] w-full rounded-xl text-xs font-extrabold"
              >
                {passwordChecking ? 'جاري التحقق...' : 'دخول الغرفة'}
              </button>
            </form>
          </div>
        </div>
      )}

      {toastNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-28 left-1/2 z-50 max-w-[390px] -translate-x-1/2 rounded-xl border border-amber-300/35 bg-[#240d49]/95 px-4 py-2.5 text-xs font-medium text-amber-50 shadow-2xl backdrop-blur-md"
        >
          {toastNotice}
        </div>
      )}

      {royalBannerConfirm && (
        <div
          dir="rtl"
          data-testid="royal-gift-banner-confirm-modal"
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[360px] space-y-4 rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#2f1159] via-[#1c0838] to-[#120426] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-400/20 text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.45)]">
              <Crown className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-black text-amber-100">
                الانتقال إلى الغرفة الملكية
              </h3>
              <p className="text-xs leading-relaxed text-purple-100/90">
                أرسل <span className="font-bold text-amber-300">{royalBannerConfirm.senderName}</span>{' '}
                هدية <span className="font-bold text-amber-200">{royalBannerConfirm.giftName}</span>{' '}
                إلى <span className="font-bold text-rose-200">{royalBannerConfirm.recipientName}</span>{' '}
                في غرفة «{royalBannerConfirm.roomTitle}».
              </p>
              <p className="text-[11px] font-semibold text-purple-200/80">
                هل توافق على مغادرة الغرفة الحالية والانتقال إليها؟
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="royal-banner-accept-btn"
                onClick={() => {
                  const targetRoomId = royalBannerConfirm.roomId;
                  setRoyalBannerConfirm(null);
                  setRoyalGiftBanner(null);
                  handleRequestEnterRoom(targetRoomId);
                }}
                className="luxe-gold-btn min-h-[44px] rounded-xl text-xs font-black"
              >
                موافقة
              </button>
              <button
                type="button"
                data-testid="royal-banner-reject-btn"
                onClick={() => setRoyalBannerConfirm(null)}
                className="min-h-[44px] rounded-xl border border-white/20 bg-white/10 text-xs font-bold text-white transition-colors hover:bg-white/15"
              >
                رفض
              </button>
            </div>
          </div>
        </div>
      )}

      {isAuthenticated && currentUser.isBanned && (
        <BannedAccountScreen
          user={currentUser}
          onRefresh={() => void loadBootstrap(activeUid)}
          onSignOut={() => void handleSignOut()}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
