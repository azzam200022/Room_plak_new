import type {
  AdminAgentsOverview,
  AgentLedgerEntry,
  AgentPortalPayload,
  AgentProfile,
  AppNotification,
  CosmeticCategory,
  CosmeticItem,
  CurrencyType,
  DirectMessage,
  DominoMatchMode,
  FeedComment,
  FeedMediaKind,
  FeedPost,
  FeedPostVisibility,
  FeedStory,
  FriendshipRecord,
  GameChatMessage,
  GemRechargeCode,
  GiftItem,
  LookupUserPreview,
  ModerationReport,
  ModeratorPermission,
  OnlineGameInvite,
  PublicAgentInfo,
  PublicUserProfile,
  RecentOpponent,
  RoomCategory,
  RoomEventState,
  RoomEventType,
  GameLeagueHistoryEntry,
  GameLeagueSnapshot,
  RoomGameState,
  RoomGameType,
  RoomLanguage,
  RoomLeagueHistoryEntry,
  RoomLeagueSnapshot,
  RoomMessage,
  RoomPrivacy,
  RoomThemeItem,
  UserCurrencyAuditResponse,
  UserProfile,
  VipPackage,
  VoiceRoom,
  VotingMatch,
  VotingMatchOutcome,
  VotingMatchStatus,
  VotingMatchWithMyVote,
  MatchVote,
  WalletTransaction,
} from '../types';

async function apiFetch<T>(url: string, uid: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-sawtna-uid': uid,
      ...(init?.headers ?? {}),
    },
  });
  const rawText = await res.text();
  let data: (T & { ok?: boolean; error?: string }) | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T & { ok?: boolean; error?: string };
    } catch {
      data = null;
    }
  }
  if (!res.ok || !data || data.ok === false) {
    if (res.status >= 502 && res.status <= 504) {
      throw new Error('الخادم غير متاح مؤقتاً أو قيد إعادة التشغيل، يرجى المحاولة بعد لحظات.');
    }
    throw new Error(data?.error || 'تعذر تنفيذ العملية على الخادم.');
  }
  return data;
}

export interface BootstrapResponse {
  ok: true;
  currentUser: UserProfile;
  communityUsers: UserProfile[];
  rooms: VoiceRoom[];
  messagesByRoom: Record<string, RoomMessage[]>;
  giftCatalog: GiftItem[];
  storeCosmetics?: CosmeticItem[];
  storeThemes?: RoomThemeItem[];
  storeVipPackages?: VipPackage[];
  roomLeague?: RoomLeagueSnapshot;
  recentOpponents?: RecentOpponent[];
  categories: Exclude<RoomCategory, 'الكل'>[];
  walletTransactions: WalletTransaction[];
  dailyClaimed: boolean;
  friendships: FriendshipRecord[];
  directMessages: DirectMessage[];
  notifications: AppNotification[];
  activeGamesByRoom: Record<string, RoomGameState>;
  activeEventsByRoom?: Record<string, RoomEventState>;
  onlineGames?: RoomGameState[];
  openOnlineGames?: RoomGameState[];
  friendOnlineGames?: RoomGameState[];
  onlineInvites?: OnlineGameInvite[];
  deletedRoomIds?: string[];
  deletedGiftIds?: string[];
}

export function fetchBootstrap(uid: string): Promise<BootstrapResponse> {
  return apiFetch<BootstrapResponse>(`/api/bootstrap?uid=${encodeURIComponent(uid)}`, uid);
}

export function syncSessionApi(payload: {
  uid: string;
  displayName?: string;
  handle?: string;
  avatarUrl?: string;
  email?: string;
  bio?: string;
}): Promise<{ ok: true; user: UserProfile }> {
  return apiFetch('/api/auth/session', payload.uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function registerWithEmailApi(payload: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ ok: true; user: UserProfile }> {
  return apiFetch('/api/auth/register', 'guest_samar_user', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithEmailApi(payload: {
  email: string;
  password: string;
}): Promise<{ ok: true; user: UserProfile }> {
  return apiFetch('/api/auth/login', 'guest_samar_user', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProfileApi(
  uid: string,
  displayName: string,
  bio: string,
  avatarUrl?: string
): Promise<{ ok: true; user: UserProfile }> {
  return apiFetch('/api/profile', uid, {
    method: 'PATCH',
    body: JSON.stringify({ displayName, bio, ...(avatarUrl ? { avatarUrl } : {}) }),
  });
}

export function createRoomApi(
  uid: string,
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
): Promise<{ ok: true; room: VoiceRoom; systemMessage?: RoomMessage }> {
  return apiFetch('/api/rooms', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyRoomPasswordApi(uid: string, roomId: string, password: string): Promise<{ ok: true }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/verify-password`, uid, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function updateRoomApi(
  uid: string,
  roomId: string,
  patch: Record<string, unknown>
): Promise<{ ok: true; room: VoiceRoom; systemMessage?: RoomMessage }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}`, uid, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function deleteRoomApi(uid: string, roomId: string): Promise<{ ok: true }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}`, uid, {
    method: 'DELETE',
  });
}

export function requestMicApi(uid: string, roomId: string): Promise<{ ok: true; room: VoiceRoom }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/mic-requests`, uid, {
    method: 'POST',
  });
}

export function decideMicRequestApi(
  uid: string,
  roomId: string,
  reqId: string,
  decision: 'accepted' | 'rejected'
): Promise<{ ok: true; room: VoiceRoom }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/mic-requests/${encodeURIComponent(reqId)}`, uid, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export function moderateMemberApi(
  uid: string,
  roomId: string,
  payload: {
    action: 'kick' | 'ban' | 'unban' | 'set_moderator' | 'revoke_moderator' | 'set_rank';
    targetUid: string;
    role?: 'co_owner' | 'moderator' | 'vip_member' | 'listener';
    permissions?: ModeratorPermission[];
    reason?: string;
  }
): Promise<{ ok: true; room: VoiceRoom }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/moderation`, uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteMessageApi(uid: string, roomId: string, msgId: string): Promise<{ ok: true }> {
  return apiFetch(`/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(msgId)}`, uid, {
    method: 'DELETE',
  });
}

export function sendGiftApi(
  uid: string,
  payload: {
    roomId?: string;
    gameId?: string;
    giftId: string;
    recipientUid: string;
    quantity: number;
    idempotencyKey: string;
  }
) {
  return apiFetch<{
    ok: true;
    sender: UserProfile;
    room?: VoiceRoom;
    events: unknown[];
    gameChatMessages?: GameChatMessage[];
    walletTransactions: WalletTransaction[];
    deductedAmount?: number;
    remainingCoins?: number;
  }>('/api/gifts/send', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function sendFrameGiftApi(
  uid: string,
  payload: {
    roomId?: string;
    gameId?: string;
    frameId: string;
    recipientUid: string;
    idempotencyKey: string;
  }
) {
  return apiFetch<{
    ok: true;
    sender: UserProfile;
    room?: VoiceRoom;
    events: unknown[];
    gameChatMessages?: GameChatMessage[];
    walletTransactions: WalletTransaction[];
    deductedAmount?: number;
    remainingCoins?: number;
    expiresAt?: number;
  }>('/api/gifts/send-frame', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function claimDailyRewardApi(uid: string) {
  return apiFetch<{
    ok: true;
    user: UserProfile;
    tx: WalletTransaction;
    remainingCoins?: number;
  }>('/api/wallet/daily-reward', uid, {
    method: 'POST',
  });
}

export function purchaseThemeApi(
  uid: string,
  themeId: string,
  roomId?: string
) {
  return apiFetch<{
    ok: true;
    user: UserProfile;
    room?: VoiceRoom;
    tx?: WalletTransaction;
    deductedAmount?: number;
    remainingCoins?: number;
    remainingGems?: number;
  }>('/api/themes/purchase', uid, {
    method: 'POST',
    body: JSON.stringify({ themeId, roomId }),
  });
}

export function purchaseVipApi(
  uid: string,
  packageId: string
) {
  return apiFetch<{
    ok: true;
    user: UserProfile;
    tx?: WalletTransaction;
    deductedAmount?: number;
    remainingCoins?: number;
    remainingGems?: number;
  }>('/api/vip/purchase', uid, {
    method: 'POST',
    body: JSON.stringify({ packageId }),
  });
}

export function purchaseCosmeticApi(
  uid: string,
  itemId: string
) {
  return apiFetch<{
    ok: true;
    user: UserProfile;
    tx?: WalletTransaction;
    deductedAmount?: number;
    remainingCoins?: number;
    remainingGems?: number;
  }>('/api/cosmetics/purchase', uid, {
    method: 'POST',
    body: JSON.stringify({ itemId }),
  });
}

export function equipCosmeticApi(
  uid: string,
  category: 'avatar_frame' | 'verify_badge' | 'chat_frame' | 'chat_wallpaper' | 'entry_banner' | 'domino_board' | 'domino_back' | 'uno_board',
  itemId: string
) {
  return apiFetch<{
    ok: true;
    user: UserProfile;
  }>('/api/cosmetics/equip', uid, {
    method: 'POST',
    body: JSON.stringify({ category, itemId }),
  });
}

export function fetchPublicProfileApi(viewerUid: string, targetUid: string) {
  return apiFetch<{ ok: true; profile: PublicUserProfile }>(
    `/api/users/${encodeURIComponent(targetUid)}/public-profile`,
    viewerUid
  );
}

export function markNotificationsReadApi(uid: string, notifId?: string) {
  return apiFetch<{ ok: true; notifications: AppNotification[] }>('/api/notifications/read', uid, {
    method: 'POST',
    body: JSON.stringify({ notifId }),
  });
}

export function sendFriendRequestApi(uid: string, recipientUid: string) {
  return apiFetch<{ ok: true; friendship: FriendshipRecord }>('/api/friends/request', uid, {
    method: 'POST',
    body: JSON.stringify({ recipientUid }),
  });
}

export function respondFriendRequestApi(uid: string, friendshipId: string, decision: 'accepted' | 'declined') {
  return apiFetch<{ ok: true; friendship: FriendshipRecord }>('/api/friends/respond', uid, {
    method: 'POST',
    body: JSON.stringify({ friendshipId, decision }),
  });
}

export function sendDirectMessageApi(
  uid: string,
  friendUid: string,
  text: string,
  inviteRoomId?: string,
  imageUrl?: string,
  stickerUrl?: string
) {
  return apiFetch<{ ok: true; message: DirectMessage }>('/api/direct-messages', uid, {
    method: 'POST',
    body: JSON.stringify({ friendUid, text, inviteRoomId, imageUrl, stickerUrl }),
  });
}

export function submitReportApi(
  uid: string,
  payload: {
    targetType: import('../types').ModerationReportTargetType;
    targetId: string;
    targetUid?: string;
    targetName?: string;
    targetLabel?: string;
    roomId?: string;
    reason: string;
    evidence?: Partial<import('../types').ReportEvidence>;
  }
) {
  return apiFetch<{ ok: true; report: ModerationReport }>('/api/reports', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createGameApi(
  uid: string,
  roomId: string,
  gameType: RoomGameType,
  maxPlayers?: 2 | 4,
  matchConfig?: {
    matchMode?: DominoMatchMode;
    targetPoints?: number;
    teamMode?: 'solo' | 'teams';
    tukTukMode?: 'fast' | 'classic';
  }
) {
  return apiFetch<{ ok: true; game: RoomGameState }>(`/api/rooms/${encodeURIComponent(roomId)}/games`, uid, {
    method: 'POST',
    body: JSON.stringify({ gameType, maxPlayers, ...matchConfig }),
  });
}

export function joinGameApi(uid: string, gameId: string) {
  return apiFetch<{ ok: true; game: RoomGameState }>(`/api/games/${encodeURIComponent(gameId)}/join`, uid, {
    method: 'POST',
  });
}

export function startGameApi(uid: string, gameId: string) {
  return apiFetch<{ ok: true; game: RoomGameState }>(`/api/games/${encodeURIComponent(gameId)}/start`, uid, {
    method: 'POST',
  });
}

export function performGameActionApi(uid: string, gameId: string, action: Record<string, unknown>) {
  return apiFetch<{ ok: true; game: RoomGameState; userCoins?: number }>(
    `/api/games/${encodeURIComponent(gameId)}/action`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify(action),
    }
  );
}

export function closeGameApi(uid: string, gameId: string) {
  return apiFetch<{ ok: true }>(`/api/games/${encodeURIComponent(gameId)}`, uid, {
    method: 'DELETE',
  });
}

export function fetchGameViewApi(uid: string, gameId: string) {
  return apiFetch<{
    ok: true;
    game: RoomGameState;
    chatMessages: GameChatMessage[];
    spectatorCount: number;
    spectators?: import('../types').GameSpectatorInfo[];
  }>(`/api/games/${encodeURIComponent(gameId)}/view`, uid);
}

export function sendGameChatApi(uid: string, gameId: string, text: string, stickerUrl?: string) {
  return apiFetch<{ ok: true; message: GameChatMessage }>(
    `/api/games/${encodeURIComponent(gameId)}/chat`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ text, stickerUrl }),
    }
  );
}

export function fetchOnlineGamesApi(uid: string) {
  return apiFetch<{
    ok: true;
    myGames: RoomGameState[];
    openTables: RoomGameState[];
    friendGames?: RoomGameState[];
    invites: OnlineGameInvite[];
  }>('/api/online-games', uid);
}

export function matchmakeOnlineGameApi(
  uid: string,
  gameType: RoomGameType,
  mode: 'matchmake' | 'create_public' = 'matchmake',
  maxPlayers?: 2 | 4,
  matchConfig?: {
    matchMode?: DominoMatchMode;
    targetPoints?: number;
    teamMode?: 'solo' | 'teams';
    tukTukMode?: 'fast' | 'classic';
    stakeCurrency?: 'coins';
    entryFee?: number;
  }
) {
  return apiFetch<{ ok: true; matched: boolean; game: RoomGameState }>(
    '/api/online-games/matchmake',
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ gameType, mode, maxPlayers, ...matchConfig }),
    }
  );
}

export function startOnlinePracticeGameApi(
  uid: string,
  gameType: RoomGameType,
  maxPlayers?: 2 | 4,
  matchConfig?: {
    matchMode?: DominoMatchMode;
    targetPoints?: number;
    teamMode?: 'solo' | 'teams';
    tukTukMode?: 'fast' | 'classic';
  }
) {
  return apiFetch<{ ok: true; game: RoomGameState }>(
    '/api/online-games/practice',
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ gameType, maxPlayers, ...matchConfig }),
    }
  );
}

export function startPracticeForTableApi(uid: string, gameId: string) {
  return apiFetch<{ ok: true; game: RoomGameState }>(
    `/api/games/${encodeURIComponent(gameId)}/practice`,
    uid,
    {
      method: 'POST',
    }
  );
}

export function challengeFriendGameApi(
  uid: string,
  gameType: RoomGameType,
  friendUid: string,
  maxPlayers?: 2 | 4,
  matchConfig?: {
    matchMode?: DominoMatchMode;
    targetPoints?: number;
    teamMode?: 'solo' | 'teams';
    tukTukMode?: 'fast' | 'classic';
    stakeCurrency?: CurrencyType;
    entryFee?: number;
    isTeamPartnerInvite?: boolean;
  }
) {
  return apiFetch<{ ok: true; invite: OnlineGameInvite; game: RoomGameState; user?: UserProfile }>(
    '/api/online-games/challenge',
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ gameType, friendUid, maxPlayers, ...matchConfig }),
    }
  );
}

export function inviteFriendToOnlineGameApi(
  uid: string,
  gameId: string,
  friendUid: string
) {
  return apiFetch<{ ok: true; invite: OnlineGameInvite; game: RoomGameState }>(
    `/api/online-games/${encodeURIComponent(gameId)}/invite`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ friendUid }),
    }
  );
}

export function updateOnlineGameVisibilityApi(
  uid: string,
  gameId: string,
  visibility: 'public' | 'friends'
) {
  return apiFetch<{ ok: true; game: RoomGameState }>(
    `/api/online-games/${encodeURIComponent(gameId)}/visibility`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ visibility }),
    }
  );
}

export function respondOnlineGameInviteApi(
  uid: string,
  inviteId: string,
  decision: 'accepted' | 'declined'
) {
  return apiFetch<{
    ok: true;
    invite: OnlineGameInvite;
    game?: RoomGameState;
    mergedFromGameId?: string;
    user?: UserProfile;
  }>(
    `/api/online-games/invites/${encodeURIComponent(inviteId)}/respond`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }
  );
}

export interface AdminDashboardUser extends UserProfile {
  email?: string;
  isPrimaryOwner?: boolean;
}

export interface AdminDashboardPayload {
  ok: true;
  primaryOwnerEmail?: string;
  primaryOwnerUid?: string;
  isActorPrimaryOwner?: boolean;
  stats: Record<string, number>;
  users: AdminDashboardUser[];
  rooms: VoiceRoom[];
  categories: Exclude<RoomCategory, 'الكل'>[];
  giftCatalog: GiftItem[];
  storeCosmetics?: CosmeticItem[];
  storeThemes?: RoomThemeItem[];
  storeVipPackages?: VipPackage[];
  roomLeague?: RoomLeagueSnapshot;
  reports: ModerationReport[];
  games: RoomGameState[];
  auditLogs: Array<{
    id: string;
    actorUid?: string;
    actorName: string;
    action: string;
    target: string;
    createdAt: number;
  }>;
  activityLogs?: import('../types').MemberActivityEntry[];
}

export function fetchAdminSecurityStatusApi(uid: string, adminToken?: string) {
  return apiFetch<{
    ok: true;
    isAdmin: boolean;
    hasConfiguredPin: boolean;
    source: 'env' | 'claimed' | 'unset';
    unlocked: boolean;
  }>('/api/admin/security-status', uid, {
    headers: adminToken ? { 'x-admin-token': adminToken } : undefined,
  });
}

export function setupAdminPinApi(uid: string, pin: string) {
  return apiFetch<{ ok: true; token: string; expiresAt: number }>(
    '/api/admin/security/setup',
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }
  );
}

export function verifyAdminPinApi(uid: string, pin: string) {
  return apiFetch<{ ok: true; token: string; expiresAt: number }>(
    '/api/admin/security/verify',
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }
  );
}

export function fetchAdminDashboardApi(uid: string, adminToken: string) {
  return apiFetch<AdminDashboardPayload>('/api/admin/dashboard', uid, {
    headers: { 'x-admin-token': adminToken },
  });
}

export function fetchAdminActivityLogsApi(
  uid: string,
  adminToken: string,
  opts?: { category?: string; targetUid?: string; q?: string; limit?: number }
) {
  const params = new URLSearchParams();
  if (opts?.category && opts.category !== 'all') params.set('category', opts.category);
  if (opts?.targetUid) params.set('uid', opts.targetUid);
  if (opts?.q) params.set('q', opts.q);
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  return apiFetch<{ ok: true; logs: import('../types').MemberActivityEntry[] }>(
    `/api/admin/activity-logs${qs ? `?${qs}` : ''}`,
    uid,
    {
      headers: { 'x-admin-token': adminToken },
    }
  );
}

export interface AdminReportDetailsResponse {
  ok: true;
  report: ModerationReport;
  targetUser: UserProfile | null;
  targetUserPosts: import('../types').FeedPost[];
  targetUserRooms: Array<{
    id: string;
    title: string;
    coverImage?: string;
    description?: string;
    status: string;
    listenerCount: number;
  }>;
  recentRoomMessages: import('../types').RoomMessage[];
  recentDirectMessages: import('../types').DirectMessage[];
}

export function fetchAdminReportDetailsApi(
  uid: string,
  adminToken: string,
  reportId: string
) {
  return apiFetch<AdminReportDetailsResponse>(
    `/api/admin/reports/${encodeURIComponent(reportId)}/details`,
    uid,
    {
      headers: { 'x-admin-token': adminToken },
    }
  );
}

export function executeAdminActionApi(
  uid: string,
  adminToken: string,
  payload: Record<string, unknown>
) {
  return apiFetch<{ ok: true; dashboard: AdminDashboardPayload }>(
    '/api/admin/action',
    uid,
    {
      method: 'POST',
      headers: { 'x-admin-token': adminToken },
      body: JSON.stringify(payload),
    }
  );
}

function inferUploadMimeType(file: File): string {
  const raw = (file.type || '').trim().toLowerCase();
  if (raw && raw !== 'application/octet-stream') return raw;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
  };
  return map[ext] || 'application/octet-stream';
}

export async function uploadAdminMediaApi(
  uid: string,
  adminToken: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ ok: true; url: string; persistedToDb?: boolean }> {
  const contentType = inferUploadMimeType(file);
  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/upload-media', true);
    xhr.timeout = 75_000;
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('x-sawtna-uid', uid);
    xhr.setRequestHeader('x-admin-token', adminToken);

    xhr.upload.onprogress = (ev) => {
      if (!onProgress || !ev.lengthComputable || ev.total <= 0) return;
      onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
    };

    xhr.onload = () => {
      let data: { ok?: boolean; url?: string; persistedToDb?: boolean; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as typeof data;
      } catch {
        // Non-JSON proxy/gateway response (e.g. 502/504/413 HTML)
      }
      if (xhr.status < 200 || xhr.status >= 300 || data.ok === false || !data.url) {
        if (xhr.status === 413) {
          reject(new Error('حجم الملف كبير جداً على الخادم. يرجى ضغط الفيديو لأقل من 25 ميجابايت.'));
          return;
        }
        if (xhr.status === 502 || xhr.status === 504) {
          reject(new Error('انتهت مهلة استجابة الخادم أثناء معالجة الفيديو. جرّب فيديو أصغر حجماً.'));
          return;
        }
        reject(new Error(data.error || `تعذر رفع الملف إلى الخادم (رمز ${xhr.status}).`));
        return;
      }
      resolve({ ok: true, url: data.url, persistedToDb: data.persistedToDb });
    };

    xhr.onerror = () => {
      reject(new Error('تعذر الاتصال بالخادم أثناء رفع الملف. تحقق من الإنترنت وحاول مجدداً.'));
    };
    xhr.ontimeout = () => {
      reject(new Error('انتهت مهلة رفع أو معالجة الفيديو (75 ثانية). جرّب فيديو أصغر حجماً بصيغة MP4.'));
    };
    xhr.onabort = () => {
      reject(new Error('تم إلغاء رفع الملف.'));
    };

    xhr.send(file);
  });
}

export async function optimizeAdminGiftVideosApi(
  uid: string,
  adminToken: string
): Promise<{
  ok: true;
  total: number;
  optimized: number;
  skipped: number;
  bytesBefore: number;
  bytesAfter: number;
}> {
  const res = await fetch('/api/admin/optimize-gift-videos', {
    method: 'POST',
    headers: {
      'x-sawtna-uid': uid,
      'x-admin-token': adminToken,
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    total?: number;
    optimized?: number;
    skipped?: number;
    bytesBefore?: number;
    bytesAfter?: number;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'تعذر تحسين جودة فيديوهات الهدايا.');
  }
  return {
    ok: true,
    total: Number(data.total ?? 0),
    optimized: Number(data.optimized ?? 0),
    skipped: Number(data.skipped ?? 0),
    bytesBefore: Number(data.bytesBefore ?? 0),
    bytesAfter: Number(data.bytesAfter ?? 0),
  };
}

export async function uploadUserImageApi(
  uid: string,
  file: File,
  kind: 'room' | 'chat'
): Promise<{ ok: true; url: string }> {
  const res = await fetch('/api/uploads/image', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-sawtna-uid': uid,
      'x-upload-kind': kind,
    },
    body: file,
  });
  const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
  if (!res.ok || data.ok === false || !data.url) {
    throw new Error(data.error || 'تعذر رفع الصورة إلى الخادم.');
  }
  return { ok: true, url: data.url };
}

export async function uploadRoomCustomSoundApi(
  uid: string,
  roomId: string,
  file: File,
  meta: {
    label: string;
    category: import('../types').SoundboardCategory;
    emoji?: string;
  }
): Promise<{
  ok: true;
  sound: import('../types').RoomCustomSound;
  room?: VoiceRoom;
}> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/soundboard`, {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-sawtna-uid': uid,
      'x-sound-label': encodeURIComponent(meta.label),
      'x-sound-category': meta.category,
      'x-sound-emoji': encodeURIComponent(meta.emoji || ''),
    },
    body: file,
  });
  const data = (await res.json()) as {
    ok?: boolean;
    sound?: import('../types').RoomCustomSound;
    room?: VoiceRoom;
    error?: string;
  };
  if (!res.ok || data.ok === false || !data.sound) {
    throw new Error(data.error || 'تعذر رفع الملف الصوتي إلى الغرفة.');
  }
  return { ok: true, sound: data.sound, room: data.room };
}

export function deleteRoomCustomSoundApi(uid: string, roomId: string, soundId: string) {
  return apiFetch<{ ok: true; room?: VoiceRoom }>(
    `/api/rooms/${encodeURIComponent(roomId)}/soundboard/${encodeURIComponent(soundId)}`,
    uid,
    { method: 'DELETE' }
  );
}

export function hydratePersistenceApi(
  uid: string,
  payload: {
    rooms: VoiceRoom[];
    giftCatalog: GiftItem[];
    deletedRoomIds: string[];
    deletedGiftIds: string[];
  }
) {
  return apiFetch<{
    ok: true;
    changedRooms: boolean;
    changedCatalog: boolean;
    rooms: VoiceRoom[];
    giftCatalog: GiftItem[];
    allGiftCatalog: GiftItem[];
    missingMediaUrls: string[];
  }>('/api/persistence/hydrate', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function hydrateGiftMediaApi(
  uid: string,
  mediaUrl: string,
  mimeType: string,
  bytes: ArrayBuffer
): Promise<{ ok: true; url: string }> {
  const res = await fetch('/api/persistence/hydrate-media', {
    method: 'POST',
    headers: {
      'Content-Type': mimeType,
      'x-sawtna-uid': uid,
      'x-media-url': mediaUrl,
    },
    body: bytes,
  });
  const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || 'تعذر استعادة ملف الهدية.');
  }
  return { ok: true, url: data.url || mediaUrl };
}

export interface AgoraSessionResponse {
  ok: true;
  appId: string;
  channel: string;
  uid: number;
  accountUid: string;
  token: string | null;
  expiresAt: number | null;
  mode: 'token' | 'app_id';
}

export function fetchAgoraSessionApi(
  uid: string,
  roomId: string,
  role: 'publisher' | 'subscriber' = 'publisher'
): Promise<AgoraSessionResponse> {
  return apiFetch<AgoraSessionResponse>('/api/agora/token', uid, {
    method: 'POST',
    body: JSON.stringify({ roomId, role }),
  });
}

export function searchUsersApi(uid: string, query: string) {
  return apiFetch<{ ok: true; users: UserProfile[] }>(
    `/api/users/search?q=${encodeURIComponent(query)}`,
    uid
  );
}

export function fetchRecentOpponentsApi(uid: string) {
  return apiFetch<{ ok: true; opponents: RecentOpponent[] }>(
    '/api/friends/recent-opponents',
    uid
  );
}

export function upsertAdminCosmeticApi(
  uid: string,
  adminToken: string,
  payload: Partial<CosmeticItem> & { category: CosmeticCategory; name: string; price: number }
) {
  return apiFetch<{
    ok: true;
    item: CosmeticItem;
    storeCosmetics: CosmeticItem[];
    storeThemes: RoomThemeItem[];
  }>('/api/admin/store/cosmetics', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function deleteAdminCosmeticApi(uid: string, adminToken: string, itemId: string) {
  return apiFetch<{
    ok: true;
    storeCosmetics: CosmeticItem[];
    storeThemes: RoomThemeItem[];
  }>(`/api/admin/store/cosmetics/${encodeURIComponent(itemId)}`, uid, {
    method: 'DELETE',
    headers: { 'x-admin-token': adminToken },
  });
}

export function upsertAdminThemeApi(
  uid: string,
  adminToken: string,
  payload: Partial<RoomThemeItem> & { name: string; price: number }
) {
  return apiFetch<{
    ok: true;
    item: RoomThemeItem;
    storeCosmetics: CosmeticItem[];
    storeThemes: RoomThemeItem[];
  }>('/api/admin/store/themes', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function deleteAdminThemeApi(uid: string, adminToken: string, themeId: string) {
  return apiFetch<{
    ok: true;
    storeCosmetics: CosmeticItem[];
    storeThemes: RoomThemeItem[];
  }>(`/api/admin/store/themes/${encodeURIComponent(themeId)}`, uid, {
    method: 'DELETE',
    headers: { 'x-admin-token': adminToken },
  });
}

export function createRoomEventApi(
  uid: string,
  roomId: string,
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
): Promise<{ ok: true; event: RoomEventState }> {
  return apiFetch<{ ok: true; event: RoomEventState }>(
    `/api/rooms/${encodeURIComponent(roomId)}/events/create`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function joinWheelEventApi(
  uid: string,
  roomId: string
): Promise<{ ok: true; event: RoomEventState }> {
  return apiFetch<{ ok: true; event: RoomEventState }>(
    `/api/rooms/${encodeURIComponent(roomId)}/events/join`,
    uid,
    { method: 'POST' }
  );
}

export function spinWheelEventApi(
  uid: string,
  roomId: string
): Promise<{ ok: true; event: RoomEventState }> {
  return apiFetch<{ ok: true; event: RoomEventState }>(
    `/api/rooms/${encodeURIComponent(roomId)}/events/spin`,
    uid,
    { method: 'POST' }
  );
}

export function openMysteryBoxApi(
  uid: string,
  roomId: string,
  boxIndex: number
): Promise<{ ok: true; event: RoomEventState; foundGift: boolean }> {
  return apiFetch<{ ok: true; event: RoomEventState; foundGift: boolean }>(
    `/api/rooms/${encodeURIComponent(roomId)}/events/open-box`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ boxIndex }),
    }
  );
}

export function awardMysteryBoxGiftApi(
  uid: string,
  roomId: string,
  recipientUid: string
): Promise<{ ok: true; event: RoomEventState }> {
  return apiFetch<{ ok: true; event: RoomEventState }>(
    `/api/rooms/${encodeURIComponent(roomId)}/events/award-gift`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ recipientUid }),
    }
  );
}

export function clearRoomEventApi(uid: string, roomId: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(
    `/api/rooms/${encodeURIComponent(roomId)}/events`,
    uid,
    { method: 'DELETE' }
  );
}

/* ==================== SOCIAL FEED, STORIES & FEED GIFTS ==================== */

export async function uploadFeedMediaApi(
  uid: string,
  file: File
): Promise<{ ok: true; url: string; kind: 'image' | 'video' }> {
  const res = await fetch('/api/uploads/media', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-sawtna-uid': uid,
    },
    body: file,
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    url?: string;
    kind?: 'image' | 'video';
    error?: string;
  } | null;
  if (!res.ok || !data?.ok || !data.url) {
    throw new Error(data?.error || 'فشل رفع الملف، يرجى المحاولة مرة أخرى.');
  }
  return { ok: true, url: data.url, kind: data.kind === 'video' ? 'video' : 'image' };
}

export function fetchFeedApi(
  uid: string
): Promise<{ ok: true; posts: FeedPost[]; stories: FeedStory[] }> {
  return apiFetch<{ ok: true; posts: FeedPost[]; stories: FeedStory[] }>('/api/feed', uid);
}

export function createFeedPostApi(
  uid: string,
  payload: {
    mediaKind: FeedMediaKind;
    mediaUrl: string;
    caption?: string;
    visibility?: FeedPostVisibility;
    allowedUids?: string[];
    durationSec?: number;
    isVideoSummary?: boolean;
    originalVideoDurationSec?: number;
  }
): Promise<{ ok: true; post: FeedPost }> {
  return apiFetch<{ ok: true; post: FeedPost }>('/api/feed/posts', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateFeedPostPrivacyApi(
  uid: string,
  postId: string,
  payload: { visibility: FeedPostVisibility; allowedUids?: string[] }
): Promise<{ ok: true; post: FeedPost }> {
  return apiFetch<{ ok: true; post: FeedPost }>(
    `/api/feed/posts/${encodeURIComponent(postId)}/privacy`,
    uid,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export function toggleSaveFeedPostApi(
  uid: string,
  postId: string
): Promise<{ ok: true; saved: boolean; savedPostIds: string[] }> {
  return apiFetch<{ ok: true; saved: boolean; savedPostIds: string[] }>(
    `/api/feed/posts/${encodeURIComponent(postId)}/save`,
    uid,
    { method: 'POST' }
  );
}

export function fetchSavedFeedPostsApi(
  uid: string
): Promise<{ ok: true; posts: FeedPost[] }> {
  return apiFetch<{ ok: true; posts: FeedPost[] }>('/api/feed/saved', uid);
}

export function syncFeedNewsApi(
  uid: string
): Promise<{ ok: true; added: number; checkedAt: number; errors: string[] }> {
  return apiFetch<{ ok: true; added: number; checkedAt: number; errors: string[] }>(
    '/api/feed/news/sync',
    uid,
    { method: 'POST' }
  );
}

export function deleteFeedPostApi(uid: string, postId: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/feed/posts/${encodeURIComponent(postId)}`, uid, {
    method: 'DELETE',
  });
}

export function toggleFeedLikeApi(
  uid: string,
  postId: string
): Promise<{ ok: true; post: FeedPost }> {
  return apiFetch<{ ok: true; post: FeedPost }>(
    `/api/feed/posts/${encodeURIComponent(postId)}/like`,
    uid,
    { method: 'POST' }
  );
}

export function addFeedCommentApi(
  uid: string,
  postId: string,
  text: string
): Promise<{ ok: true; post: FeedPost; comment?: FeedComment }> {
  return apiFetch<{ ok: true; post: FeedPost; comment?: FeedComment }>(
    `/api/feed/posts/${encodeURIComponent(postId)}/comments`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    }
  );
}

export function deleteFeedCommentApi(
  uid: string,
  postId: string,
  commentId: string
): Promise<{ ok: true; post: FeedPost }> {
  return apiFetch<{ ok: true; post: FeedPost }>(
    `/api/feed/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    uid,
    { method: 'DELETE' }
  );
}

export function createFeedStoryApi(
  uid: string,
  payload: {
    mediaKind: 'image' | 'video';
    mediaUrl: string;
    caption?: string;
    durationSec?: number;
    isVideoSummary?: boolean;
    originalVideoDurationSec?: number;
  }
): Promise<{ ok: true; story: FeedStory }> {
  return apiFetch<{ ok: true; story: FeedStory }>('/api/feed/stories', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteFeedStoryApi(uid: string, storyId: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/feed/stories/${encodeURIComponent(storyId)}`, uid, {
    method: 'DELETE',
  });
}

export function toggleFeedStoryLikeApi(
  uid: string,
  storyId: string
): Promise<{ ok: true; story: FeedStory }> {
  return apiFetch<{ ok: true; story: FeedStory }>(
    `/api/feed/stories/${encodeURIComponent(storyId)}/like`,
    uid,
    { method: 'POST' }
  );
}

export function replyFeedStoryApi(
  uid: string,
  storyId: string,
  text: string
): Promise<{ ok: true; message: DirectMessage }> {
  return apiFetch<{ ok: true; message: DirectMessage }>(
    `/api/feed/stories/${encodeURIComponent(storyId)}/reply`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    }
  );
}

export function updateRoomRolePermissionsApi(
  uid: string,
  roomId: string,
  role: 'co_owner' | 'moderator',
  permissions: ModeratorPermission[]
): Promise<{ ok: true; room: VoiceRoom }> {
  return apiFetch<{ ok: true; room: VoiceRoom }>(
    `/api/rooms/${encodeURIComponent(roomId)}/role-permissions`,
    uid,
    {
      method: 'POST',
      body: JSON.stringify({ role, permissions }),
    }
  );
}

export function sendFeedGiftApi(
  uid: string,
  payload: {
    recipientUid: string;
    giftId: string;
    quantity: number;
    postId?: string;
    storyId?: string;
  }
): Promise<{ ok: true; sender: UserProfile; post?: FeedPost; totalCost?: number; gift?: GiftItem }> {
  return apiFetch<{
    ok: true;
    sender: UserProfile;
    post?: FeedPost;
    totalCost?: number;
    gift?: GiftItem;
  }>('/api/feed/gift', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function switchAccountEmailApi(
  uid: string,
  payload: { newEmail: string; currentPassword?: string }
): Promise<{ ok: true; user: UserProfile }> {
  return apiFetch<{ ok: true; user: UserProfile }>('/api/account/email', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function changeAccountPasswordApi(
  uid: string,
  payload: { currentPassword?: string; newPassword: string }
): Promise<{ ok: true; user?: UserProfile }> {
  return apiFetch<{ ok: true; user?: UserProfile }>('/api/account/password', uid, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/* ==================== DAILY QUESTS & ACHIEVEMENTS ==================== */

export function fetchProgressionApi(
  uid: string
): Promise<{ ok: true; snapshot: import('../types').ProgressionSnapshot }> {
  return apiFetch<{ ok: true; snapshot: import('../types').ProgressionSnapshot }>(
    '/api/progress',
    uid
  );
}

export function claimDailyTaskApi(
  uid: string,
  taskId: string
): Promise<{
  ok: true;
  user: UserProfile;
  snapshot: import('../types').ProgressionSnapshot;
  rewardCoins: number;
  rewardXp: number;
}> {
  return apiFetch('/api/progress/daily/claim', uid, {
    method: 'POST',
    body: JSON.stringify({ taskId }),
  });
}

export function claimAchievementApi(
  uid: string,
  achievementId: string
): Promise<{
  ok: true;
  user: UserProfile;
  snapshot: import('../types').ProgressionSnapshot;
  rewardCoins: number;
  rewardXp: number;
  rewardCurrency?: CurrencyType;
}> {
  return apiFetch('/api/progress/achievements/claim', uid, {
    method: 'POST',
    body: JSON.stringify({ achievementId }),
  });
}

export function updateEquippedTitlesApi(
  uid: string,
  titleIds: string[]
): Promise<{
  ok: true;
  user: UserProfile;
  snapshot: import('../types').ProgressionSnapshot;
}> {
  return apiFetch('/api/progress/titles', uid, {
    method: 'POST',
    body: JSON.stringify({ titleIds: titleIds.slice(0, 3) }),
  });
}

/* ==================== FRIEND PRIVACY & BLOCK ==================== */

export function updateFriendPrivacyApi(
  uid: string,
  payload: { allowFriendRoomFollow?: boolean; allowFriendGameSpectate?: boolean }
): Promise<{ ok: true; user: UserProfile }> {
  return apiFetch('/api/privacy/friends', uid, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchBlockedUsersApi(
  uid: string
): Promise<{ ok: true; users: UserProfile[]; blockedUids: string[] }> {
  return apiFetch('/api/friends/blocked', uid);
}

export function blockUserApi(
  uid: string,
  targetUid: string
): Promise<{
  ok: true;
  blockedUids: string[];
  removedFriendshipIds: string[];
  user: UserProfile;
}> {
  return apiFetch('/api/friends/block', uid, {
    method: 'POST',
    body: JSON.stringify({ targetUid }),
  });
}

export function unblockUserApi(
  uid: string,
  targetUid: string
): Promise<{ ok: true; blockedUids: string[]; user: UserProfile }> {
  return apiFetch(`/api/friends/block/${encodeURIComponent(targetUid)}`, uid, {
    method: 'DELETE',
  });
}

// ==================== GEMS, AGENTS & CURRENCY AUDIT ====================

export function fetchPublicAgentsApi(
  uid: string
): Promise<{ ok: true; agents: PublicAgentInfo[]; governorates: string[] }> {
  return apiFetch('/api/gems/agents', uid);
}

export function lookupGemUserApi(
  uid: string,
  query: string
): Promise<{ ok: true; user: LookupUserPreview | null }> {
  return apiFetch(`/api/gems/lookup-user?q=${encodeURIComponent(query)}`, uid);
}

export function redeemGemCodeApi(
  uid: string,
  code: string
): Promise<{
  ok: true;
  user: UserProfile;
  tx: WalletTransaction;
  gemsAdded: number;
  agentName: string;
  code: string;
}> {
  return apiFetch('/api/gems/redeem', uid, {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export function transferGemsApi(
  uid: string,
  targetIdentifier: string,
  amount: number,
  note?: string
): Promise<{
  ok: true;
  sender: UserProfile;
  recipient: UserProfile;
  isToAgent: boolean;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  tx: WalletTransaction;
}> {
  return apiFetch('/api/gems/transfer', uid, {
    method: 'POST',
    body: JSON.stringify({ targetIdentifier, amount, note }),
  });
}

export function fetchAgentPortalApi(uid: string): Promise<{ ok: true } & AgentPortalPayload> {
  return apiFetch('/api/agent/portal', uid);
}

export function agentDirectChargeApi(
  uid: string,
  targetIdentifier: string,
  amount: number,
  note?: string
): Promise<{
  ok: true;
  agent: AgentProfile;
  targetUser: UserProfile;
  tx: WalletTransaction;
}> {
  return apiFetch('/api/agent/direct-charge', uid, {
    method: 'POST',
    body: JSON.stringify({ targetIdentifier, amount, note }),
  });
}

export function fetchAdminAgentsApi(
  uid: string,
  adminToken: string
): Promise<{ ok: true } & AdminAgentsOverview> {
  return apiFetch('/api/admin/agents', uid, {
    headers: { 'x-admin-token': adminToken },
  });
}

export function adminUpsertAgentApi(
  uid: string,
  adminToken: string,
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
): Promise<{
  ok: true;
  agent: AgentProfile;
  user?: UserProfile;
  overview: AdminAgentsOverview;
}> {
  return apiFetch('/api/admin/agents', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function adminAdjustAgentBalanceApi(
  uid: string,
  adminToken: string,
  agentId: string,
  amount: number,
  note?: string
): Promise<{
  ok: true;
  agent: AgentProfile;
  entry: AgentLedgerEntry;
  overview: AdminAgentsOverview;
}> {
  return apiFetch(`/api/admin/agents/${encodeURIComponent(agentId)}/balance`, uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify({ amount, note }),
  });
}

export function adminCreateGemCodesApi(
  uid: string,
  adminToken: string,
  payload: {
    agentId: string;
    gemsAmount: number;
    count: number;
    expiresInDays?: number;
    deductFromAgent?: boolean;
    note?: string;
  }
): Promise<{
  ok: true;
  codes: GemRechargeCode[];
  agent: AgentProfile;
  overview: AdminAgentsOverview;
}> {
  return apiFetch('/api/admin/agents/codes', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function adminCancelGemCodeApi(
  uid: string,
  adminToken: string,
  codeId: string
): Promise<{
  ok: true;
  code: GemRechargeCode;
  agent?: AgentProfile;
  overview: AdminAgentsOverview;
}> {
  return apiFetch(`/api/admin/agents/codes/${encodeURIComponent(codeId)}/cancel`, uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
  });
}

export function fetchAdminUserCurrencyAuditApi(
  uid: string,
  adminToken: string,
  targetUid: string
): Promise<{ ok: true; audit: UserCurrencyAuditResponse }> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(targetUid)}/currency-audit`, uid, {
    headers: { 'x-admin-token': adminToken },
  });
}

/* ==================== REAL MATCH VOTING (GEMS ONLY) ==================== */

export interface MatchVotingSnapshot {
  ok: true;
  matches: VotingMatchWithMyVote[];
  myVotes: MatchVote[];
  lastMatchSyncAt: number;
}

export function fetchMatchVotingApi(uid: string): Promise<MatchVotingSnapshot> {
  return apiFetch<MatchVotingSnapshot>('/api/match-voting/matches', uid);
}

export function placeMatchVoteApi(
  uid: string,
  matchId: string,
  choice: VotingMatchOutcome,
  amount: number
): Promise<{
  ok: true;
  match: VotingMatchWithMyVote;
  vote: MatchVote;
  user?: UserProfile;
}> {
  return apiFetch('/api/match-voting/vote', uid, {
    method: 'POST',
    body: JSON.stringify({ matchId, choice, amount }),
  });
}

export function syncAdminMatchVotingApi(
  uid: string,
  adminToken: string
): Promise<
  MatchVotingSnapshot & {
    sourceOk: boolean;
    added: number;
    updated: number;
    settledCount: number;
  }
> {
  return apiFetch('/api/admin/match-voting/sync', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
  });
}

export function upsertAdminVotingMatchApi(
  uid: string,
  adminToken: string,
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
): Promise<MatchVotingSnapshot & { match: VotingMatch }> {
  return apiFetch('/api/admin/match-voting/matches', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function settleAdminVotingMatchApi(
  uid: string,
  adminToken: string,
  matchId: string,
  decision: VotingMatchOutcome | 'cancelled',
  scoreHome?: number,
  scoreAway?: number
): Promise<MatchVotingSnapshot & { match: VotingMatch }> {
  return apiFetch(`/api/admin/match-voting/matches/${encodeURIComponent(matchId)}/settle`, uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify({ decision, scoreHome, scoreAway }),
  });
}

export function deleteAdminVotingMatchApi(
  uid: string,
  adminToken: string,
  matchId: string
): Promise<MatchVotingSnapshot> {
  return apiFetch(`/api/admin/match-voting/matches/${encodeURIComponent(matchId)}`, uid, {
    method: 'DELETE',
    headers: { 'x-admin-token': adminToken },
  });
}

export function fetchRoomLeagueApi(uid: string): Promise<{ ok: true; roomLeague: RoomLeagueSnapshot }> {
  return apiFetch('/api/room-league', uid);
}

export function updateAdminRoomLeagueConfigApi(
  uid: string,
  adminToken: string,
  payload: { title?: string; prizesGems?: [number, number, number] }
): Promise<{ ok: true; roomLeague: RoomLeagueSnapshot }> {
  return apiFetch('/api/admin/room-league/config', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function distributeAdminRoomLeagueApi(
  uid: string,
  adminToken: string
): Promise<{ ok: true; roomLeague: RoomLeagueSnapshot; historyEntry?: RoomLeagueHistoryEntry }> {
  return apiFetch('/api/admin/room-league/distribute', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
  });
}

export function fetchGameLeaguesApi(
  uid: string
): Promise<{ ok: true; gameLeagues: Record<RoomGameType, GameLeagueSnapshot> }> {
  return apiFetch('/api/game-leagues', uid);
}

export function updateAdminGameLeagueConfigApi(
  uid: string,
  adminToken: string,
  gameType: RoomGameType,
  payload: { title?: string; prizesGems?: [number, number, number] }
): Promise<{ ok: true; gameLeague: GameLeagueSnapshot }> {
  return apiFetch(`/api/admin/game-leagues/${encodeURIComponent(gameType)}/config`, uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function distributeAdminGameLeagueApi(
  uid: string,
  adminToken: string,
  gameType: RoomGameType
): Promise<{ ok: true; gameLeague: GameLeagueSnapshot; historyEntry?: GameLeagueHistoryEntry }> {
  return apiFetch(`/api/admin/game-leagues/${encodeURIComponent(gameType)}/distribute`, uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
  });
}

export function updateAdminVipPackageApi(
  uid: string,
  adminToken: string,
  payload: { id: string; priceCoins: number; currency: CurrencyType }
): Promise<{ ok: true; storeVipPackages: VipPackage[] }> {
  return apiFetch('/api/admin/store/vip-packages', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function fetchAdminAchievementsApi(
  uid: string,
  adminToken: string
): Promise<{ ok: true; items: import('../types').AchievementConfigItem[] }> {
  return apiFetch('/api/admin/achievements', uid, {
    headers: { 'x-admin-token': adminToken },
  });
}

export function updateAdminAchievementApi(
  uid: string,
  adminToken: string,
  payload: {
    id: string;
    baseRewardCoins: number;
    stageBonusCoins: number;
    maxRewardCoins: number;
    baseRewardXp: number;
    stageBonusXp: number;
    maxRewardXp: number;
    rewardCurrency: CurrencyType;
  }
): Promise<{ ok: true; items: import('../types').AchievementConfigItem[] }> {
  return apiFetch('/api/admin/achievements', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify(payload),
  });
}

export function resetAdminAchievementApi(
  uid: string,
  adminToken: string,
  id: string
): Promise<{ ok: true; items: import('../types').AchievementConfigItem[] }> {
  return apiFetch('/api/admin/achievements/reset', uid, {
    method: 'POST',
    headers: { 'x-admin-token': adminToken },
    body: JSON.stringify({ id }),
  });
}
