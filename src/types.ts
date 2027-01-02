export type AppTab = 'rooms' | 'friends' | 'games' | 'feed' | 'store' | 'profile' | 'admin';

export type RoomCategory =
  | 'الكل'
  | 'موسيقى وطرب'
  | 'دردشة'
  | 'ألعاب'
  | 'شعر وثقافة'
  | 'تقنية وريادة'
  | 'شِعر'
  | 'ألعاب وسوالف'
  | 'ثقافة وأدب';

export type RoomPrivacy = 'public' | 'private';
export type RoomLanguage = 'ar' | 'en' | 'mixed';

export type RoomRole = 'owner' | 'co_owner' | 'moderator' | 'vip_member' | 'speaker' | 'listener';

export type ModeratorPermission =
  | 'mute_speakers'
  | 'kick_users'
  | 'ban_users'
  | 'lock_seats'
  | 'manage_mic_requests'
  | 'manage_messages'
  | 'edit_room';

export type AudioConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'denied';

export interface UserProfile {
  uid: string;
  userCode?: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  bio: string;
  coins: number;
  gems?: number;
  isAgent?: boolean;
  agentId?: string;
  totalGiftsSent: number;
  totalGiftsReceived: number;
  level: number;
  userXp?: number;
  vipTier?: 'none' | 'silver' | 'gold' | 'royal';
  isAdmin?: boolean;
  isPrimaryOwner?: boolean;
  hasUnlimitedCoins?: boolean;
  isDemoAccount?: boolean;
  email?: string;
  isBanned?: boolean;
  banReason?: string;
  banExpiresAt?: number | null;
  bannedAt?: number;
  bannedByName?: string;
  ownedThemes?: string[];
  ownedCosmetics?: string[];
  equippedAvatarFrame?: string;
  tempAvatarFrameId?: string;
  tempAvatarFrameExpiresAt?: number;
  equippedVerifyBadge?: string;
  equippedTitles?: string[];
  equippedChatFrame?: string;
  equippedChatWallpaper?: string;
  equippedEntryBanner?: string;
  equippedDominoBoard?: string;
  equippedDominoBack?: string;
  equippedUnoBoard?: string;
  favoriteRoomIds?: string[];
  isOnline?: boolean;
  currentRoomId?: string | null;
  currentRoomTitle?: string | null;
  allowFriendRoomFollow?: boolean;
  allowFriendGameSpectate?: boolean;
  blockedUids?: string[];
}

export interface RoomSeat {
  seatIndex: number;
  occupiedByUid: string;
  displayName: string;
  avatarUrl: string;
  isMuted: boolean;
  isLocked: boolean;
  isSpeaking?: boolean;
  isHost?: boolean;
  isModerator?: boolean;
  roomRole?: RoomRole;
  isPrimaryOwner?: boolean;
  avatarFrame?: string;
  tempAvatarFrameId?: string;
  tempAvatarFrameExpiresAt?: number;
  verifyBadge?: string;
  charmCoins?: number;
  audioStatus?: AudioConnectionStatus;
}

export interface RoomMemberInfo {
  uid: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  role: RoomRole;
  permissions: ModeratorPermission[];
  isMutedByMod: boolean;
  isPrimaryOwner?: boolean;
  avatarFrame?: string;
  tempAvatarFrameId?: string;
  tempAvatarFrameExpiresAt?: number;
  verifyBadge?: string;
  audioStatus: AudioConnectionStatus;
  joinedAt: number;
}

export interface MicRequestItem {
  id: string;
  uid: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
}

export interface RoomBanRecord {
  uid: string;
  displayName: string;
  bannedBy: string;
  reason: string;
  createdAt: number;
}

export type RoomMicLayout = 'default' | 'two_top_eight_bottom' | 'grid_4' | 'rounds_pk';

export interface RoomRolePermissions {
  co_owner?: ModeratorPermission[];
  moderator?: ModeratorPermission[];
}

export interface VoiceRoom {
  id: string;
  roomNumber?: number;
  title: string;
  category: Exclude<RoomCategory, 'الكل'>;
  description: string;
  coverImage?: string;
  backgroundId?: string;
  announcement?: string;
  privacy?: RoomPrivacy;
  hasPassword?: boolean;
  language?: RoomLanguage;
  isFeatured?: boolean;
  isLiveBroadcast?: boolean;
  hostId: string;
  hostName: string;
  hostAvatar: string;
  hostAvatarFrame?: string;
  maxSeats: 0 | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 20 | 24 | number;
  micLayout?: RoomMicLayout;
  rolePermissions?: RoomRolePermissions;
  roomLevel?: number;
  roomXp?: number;
  maxListeners?: number;
  micAccessMode?: 'open' | 'request_only';
  isPermanent?: boolean;
  status: 'live' | 'ended';
  listenerCount: number;
  giftCoinsTotal: number;
  seats: RoomSeat[];
  listeners: UserProfile[];
  members?: RoomMemberInfo[];
  micRequests?: MicRequestItem[];
  bans?: RoomBanRecord[];
  customSounds?: RoomCustomSound[];
  createdAt: number;
}

export type SoundboardCategory = 'welcome' | 'applause' | 'reaction' | 'events';

export interface RoomCustomSound {
  id: string;
  label: string;
  category: SoundboardCategory;
  emoji: string;
  audioUrl: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt: number;
}

export interface SoundboardPlayEvent {
  playId: string;
  roomId: string;
  soundId: string;
  label: string;
  emoji: string;
  category: SoundboardCategory;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  audioUrl?: string;
  createdAt: number;
}

export interface RoomMessageReply {
  messageId: string;
  senderId?: string;
  senderName: string;
  text: string;
  type?: RoomMessage['type'];
}

export interface RoomMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  senderLevel?: number;
  senderVipTier?: 'none' | 'silver' | 'gold' | 'royal';
  senderAvatarFrame?: string;
  senderVerifyBadge?: string;
  senderChatFrame?: string;
  senderEntryBanner?: string;
  isPrimaryOwner?: boolean;
  text: string;
  type: 'chat' | 'image' | 'gift' | 'system' | 'join' | 'leave' | 'announcement';
  imageUrl?: string;
  stickerUrl?: string;
  smileyId?: string;
  giftId?: string;
  giftName?: string;
  giftCoins?: number;
  giftQuantity?: number;
  recipientId?: string;
  recipientName?: string;
  recipientAvatar?: string;
  recipientAvatarFrame?: string;
  replyTo?: RoomMessageReply;
  isDeleted?: boolean;
  createdAt: number;
}

export type GiftTier =
  | 'classic'
  | 'featured'
  | 'royal'
  | 'medium'
  | 'gold'
  | 'diamond'
  | 'luxury'
  | 'signature'
  | '3d'
  | 'vip';

export type GiftDisplayMode = 'combo_banner' | 'cinematic_vip';

export type GiftMotionType = 'float_ribbon' | 'orbit_pulse' | 'soar_arc' | 'royal_descend';

export type GiftSoundEffect =
  | 'soft_chime'
  | 'oud_pluck'
  | 'sparkle_fanfare'
  | 'royal_horn'
  | 'engine_whoosh';

export interface RoyalGiftBannerEvent {
  id: string;
  roomId: string;
  roomTitle: string;
  senderName: string;
  senderAvatar?: string;
  recipientName: string;
  giftName: string;
  giftImageUrl?: string;
  quantity: number;
  createdAt: number;
}

export interface GiftItem {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  currency?: CurrencyType;
  tier: GiftTier;
  accentHex: string;
  displayMode?: GiftDisplayMode;
  motionType?: GiftMotionType;
  durationMs?: number;
  soundEffect?: GiftSoundEffect;
  soundPeakDelayMs?: number;
  priority?: number;
  imageUrl?: string;
  videoUrl?: string;
  enabled?: boolean;
}

export interface GiftEvent {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  recipientId: string;
  recipientName: string;
  recipientAvatar?: string;
  gift: GiftItem;
  quantity: number;
  totalCoins: number;
  currency?: CurrencyType;
  createdAt: number;
}

export interface GiftPreferences {
  sfxMuted: boolean;
  reducedEffects: boolean;
  sfxVolume: number;
}

export type AnimatedRoomThemeVariant =
  | 'aurora_palace'
  | 'starlight_cosmos'
  | 'golden_ember'
  | 'crystal_lagoon'
  | 'royal_sakura'
  | 'emerald_mist';

export interface RoomThemeItem {
  id: string;
  name: string;
  category: 'gallery' | 'premium' | 'customize';
  price: number;
  currency?: CurrencyType;
  gradientCss: string;
  imageUrl?: string;
  accentHex: string;
  isAnimated?: boolean;
  animatedVariant?: AnimatedRoomThemeVariant;
  enabled?: boolean;
  isCustom?: boolean;
}

export interface VipPackage {
  id: string;
  tier: 'silver' | 'gold' | 'royal';
  name: string;
  priceCoins: number;
  currency?: CurrencyType;
  badgeColor: string;
  perks: string[];
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  recipientId: string;
  requesterName: string;
  requesterAvatar?: string;
  recipientName: string;
  recipientAvatar?: string;
  status: 'pending' | 'accepted' | 'declined';
  participants: [string, string];
  createdAt: number;
}

export type CosmeticCategory =
  | 'avatar_frame'
  | 'verify_badge'
  | 'chat_frame'
  | 'chat_wallpaper'
  | 'entry_banner'
  | 'sticker_pack'
  | 'domino_board'
  | 'domino_back'
  | 'uno_board';

export interface CosmeticItem {
  id: string;
  category: CosmeticCategory;
  name: string;
  description: string;
  price: number;
  currency?: CurrencyType;
  accentHex: string;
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
  entryStyle?:
    | 'phoenix_flame'
    | 'aurora_galaxy'
    | 'royal_lightning'
    | 'sakura_bloom'
    | 'diamond_frost'
    | 'emerald_dragon';
  imageUrl?: string;
  stickers?: string[];
  enabled?: boolean;
  isCustom?: boolean;
}

export interface RecentOpponent {
  uid: string;
  userCode?: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  level?: number;
  equippedAvatarFrame?: string;
  equippedVerifyBadge?: string;
  isOnline?: boolean;
  isPrimaryOwner?: boolean;
  gameType: string;
  result?: 'winner' | 'loser' | 'draw';
  playedAt: number;
}

export interface DirectMessage {
  id: string;
  friendUid: string;
  senderUid: string;
  senderName: string;
  senderChatFrame?: string;
  text: string;
  imageUrl?: string;
  stickerUrl?: string;
  inviteRoomId?: string;
  inviteRoomTitle?: string;
  createdAt: number;
}

export type CurrencyType = 'coins' | 'gems';

export type WalletTxKind =
  | 'gift_sent'
  | 'gift_received'
  | 'topup'
  | 'daily_reward'
  | 'game_reward'
  | 'theme_purchase'
  | 'vip_purchase'
  | 'cosmetic_purchase'
  | 'admin_adjust'
  | 'gem_code_redeem'
  | 'gem_agent_direct'
  | 'gem_transfer_sent'
  | 'gem_transfer_received'
  | 'gem_transfer_to_agent'
  | 'gem_purchase'
  | 'game_commission'
  | 'match_vote_stake'
  | 'match_vote_payout'
  | 'match_vote_refund'
  | 'room_league_prize'
  | 'game_league_prize';

export interface WalletTransaction {
  id: string;
  uid?: string;
  currency?: CurrencyType;
  kind: WalletTxKind;
  title: string;
  amount: number;
  balanceAfter?: number;
  counterpartyUid?: string;
  counterpartyName?: string;
  counterpartyCode?: string;
  agentId?: string;
  agentCode?: string;
  agentName?: string;
  rechargeCode?: string;
  grossAmount?: number;
  feeAmount?: number;
  note?: string;
  idempotencyKey?: string;
  createdAt: number;
}

export interface PublicUserGiftSummary {
  giftId: string;
  giftName: string;
  imageUrl?: string;
  accentHex?: string;
  count: number;
}

export interface PublicUserProfile {
  uid: string;
  userCode?: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  bio: string;
  level: number;
  vipTier?: 'none' | 'silver' | 'gold' | 'royal';
  equippedAvatarFrame?: string;
  equippedVerifyBadge?: string;
  equippedTitles?: string[];
  equippedChatFrame?: string;
  isOnline?: boolean;
  isPrimaryOwner?: boolean;
  totalGiftsSent: number;
  totalGiftsReceived: number;
  currentRoomId?: string;
  currentRoomTitle?: string;
  currentRoomIsPublic?: boolean;
  ownedRoom?: {
    id: string;
    roomNumber?: number;
    title: string;
    listenerCount: number;
    isLiveBroadcast?: boolean;
    privacy: RoomPrivacy;
  } | null;
  recentGiftsReceived: PublicUserGiftSummary[];
  friendshipStatus: 'self' | 'none' | 'pending_sent' | 'pending_received' | 'accepted';
  friendshipId?: string;
  isBlockedByMe?: boolean;
}

export type UserActivityCategory = 'all' | 'wallet' | 'games' | 'rooms' | 'social' | 'account';

export interface UserActivityEntry {
  id: string;
  uid: string;
  category: Exclude<UserActivityCategory, 'all'>;
  action: string;
  title: string;
  detail?: string;
  amount?: number;
  createdAt: number;
}

export type NotificationType =
  | 'invite'
  | 'gift'
  | 'message'
  | 'mic_accepted'
  | 'friend_joined'
  | 'favorite_live'
  | 'moderator_assigned'
  | 'system';

export interface AppNotification {
  id: string;
  recipientUid: string;
  type: NotificationType;
  title: string;
  body: string;
  roomId?: string;
  fromUid?: string;
  fromName?: string;
  postId?: string;
  commentId?: string;
  storyId?: string;
  gameId?: string;
  matchId?: string;
  targetTab?: 'rooms' | 'feed' | 'games' | 'voting' | 'friends' | 'profile';
  isRead: boolean;
  createdAt: number;
}

export type ModerationReportTargetType =
  | 'user'
  | 'room'
  | 'message'
  | 'dm_message'
  | 'room_image'
  | 'room_cover'
  | 'post'
  | 'reel'
  | 'comment';

export interface ReportContextMessage {
  id: string;
  senderUid?: string;
  senderName: string;
  text: string;
  imageUrl?: string;
  stickerUrl?: string;
  createdAt: number;
  isReported?: boolean;
}

export interface ReportEvidence {
  reportedText?: string;
  mediaUrl?: string;
  mediaKind?: 'image' | 'video' | 'reel' | 'sticker';
  caption?: string;
  parentPostId?: string;
  commentId?: string;
  messageId?: string;
  roomTitle?: string;
  roomCoverUrl?: string;
  roomDescription?: string;
  contextMessages?: ReportContextMessage[];
  capturedAt: number;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: ModerationReportTargetType;
  targetId: string;
  targetUid?: string;
  targetName?: string;
  targetLabel?: string;
  roomId?: string;
  reason: string;
  evidence?: ReportEvidence;
  adminNote?: string;
  resolvedAt?: number;
  resolvedByName?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  target: string;
  createdAt: number;
}

export type RoomGameType = 'domino' | 'snakes_ladders' | 'chess' | 'uno' | 'tuk_tuk_shove';

export type GameScope = 'room' | 'online';

export type TukTukColor = 'yellow' | 'red' | 'green' | 'blue';

export type TukTukGameMode = 'fast' | 'classic';

export interface TukTukEntityState {
  uid: string;
  color: TukTukColor;
  team?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  eliminatedAt?: number;
  respawnAt?: number;
  spawnShieldUntil?: number;
  fallProgress?: number;
  kos: number;
  lastLaunchAt: number;
  lastHitByUid?: string;
  lastHitAt?: number;
}

export interface TukTukVfxEvent {
  seq: number;
  type: 'launch' | 'collision' | 'splash' | 'shrink_warn' | 'shrink';
  x: number;
  y: number;
  intensity: number;
  uid?: string;
  targetUid?: string;
  at: number;
}

export interface TukTukShoveState {
  mode: TukTukGameMode;
  targetFalls: number;
  playerFalls: Record<string, number>;
  teamFalls: Record<number, number>;
  entities: Record<string, TukTukEntityState>;
  bridgeRadius: number;
  targetBridgeRadius: number;
  initialBridgeRadius: number;
  minBridgeRadius: number;
  shrinkLevel: number;
  maxShrinkLevels: number;
  shrinkIntervalMs: number;
  shrinkWarningMs: number;
  nextShrinkAt: number;
  warningActive: boolean;
  startedAt: number;
  lastTickAt: number;
  elapsedMs: number;
  eventSeq: number;
  events: TukTukVfxEvent[];
  eliminatedOrder: string[];
  lastEvent: string;
  launchCooldownMs: number;
}

export type DominoMatchMode = 'single_round' | 'points';

export interface DominoRoundRecord {
  roundNumber: number;
  winnerUid: string;
  winnerName: string;
  pointsAwarded: number;
  reason: 'domino' | 'blocked';
  scoresSnapshot: Record<string, number>;
  pipTotals: Record<string, number>;
  handsSnapshot?: Record<string, Array<{ id: string; a: number; b: number }>>;
  endedAt: number;
}

export interface RoomGamePlayer {
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
  tempAvatarFrameId?: string;
  tempAvatarFrameExpiresAt?: number;
  dominoBoardCover?: string;
  dominoTileBack?: string;
  unoBoardCover?: string;
  bio?: string;
  seat: number;
  team?: number;
  color?: 'red' | 'green' | 'yellow' | 'blue' | 'white' | 'black';
}

export interface GameSpectatorInfo {
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
}

export interface MatchPlayerOutcome {
  uid: string;
  displayName: string;
  avatarUrl: string;
  result: 'winner' | 'loser' | 'draw';
  rank?: number;
  coinsDelta: number;
  currency?: CurrencyType;
  message: string;
}

export interface MatchSummaryResult {
  prizePoolCoins: number;
  commissionAmount?: number;
  netPrizePool?: number;
  winnerCoins: number;
  loserCoins: number;
  currency?: CurrencyType;
  winnerMessage: string;
  loserMessage: string;
  reasonText?: string;
  isPractice: boolean;
  outcomes: MatchPlayerOutcome[];
  awardedAt: number;
}

export interface RoomGameState {
  id: string;
  scope: GameScope;
  roomId?: string;
  visibility?: 'public' | 'friends' | 'private';
  invitedUids?: string[];
  gameType: RoomGameType;
  maxPlayers?: 2 | 4;
  teamMode?: 'solo' | 'teams';
  teamMatchStage?: 'partner_invite' | 'searching_opponents';
  teamPartnerUid?: string;
  matchMode?: DominoMatchMode;
  targetPoints?: number;
  tukTukMode?: TukTukGameMode;
  entryFee?: number;
  stakeCurrency?: CurrencyType;
  status: 'waiting' | 'playing' | 'finished';
  hostUid: string;
  players: RoomGamePlayer[];
  currentTurnUid: string;
  winnerUid?: string;
  winnerName?: string;
  forfeitedUids?: string[];
  forfeitResults?: Record<string, MatchSummaryResult>;
  matchResult?: MatchSummaryResult;
  state: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface OnlineGameInvite {
  id: string;
  gameId: string;
  gameType: RoomGameType;
  fromUid: string;
  fromName: string;
  fromAvatar?: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  isTeamPartnerInvite?: boolean;
  entryFee?: number;
  stakeCurrency?: CurrencyType;
  createdAt: number;
}

export interface GameChatMessage {
  id: string;
  gameId: string;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  stickerUrl?: string;
  type: 'chat' | 'gift' | 'system';
  createdAt: number;
}

export interface ThrowablePlayEvent {
  throwId: string;
  scope: 'room' | 'game';
  scopeId: string;
  actionId: string;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  targetUid: string;
  targetName: string;
  createdAt: number;
}

export interface PinnedThrowState {
  throwId: string;
  actionId: string;
  senderUid: string;
  senderName: string;
  targetUid: string;
  createdAt: number;
}

export type RoomEventType = 'wheel' | 'boxes' | 'pk';

export type RoomWheelMode = 'elimination_4' | 'free_draw';

export interface WheelParticipant {
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
  eliminated: boolean;
  eliminatedOrder?: number;
  joinedAt: number;
}

export interface RoomWheelEvent {
  type: 'wheel';
  wheelMode: RoomWheelMode;
  id: string;
  roomId: string;
  hostUid: string;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  fundingMode: 'host_prize' | 'entry_fee' | 'free';
  amountPerUnit: number;
  prizePool: number;
  appCommissionRate?: number;
  hostShareRate?: number;
  appFee?: number;
  hostFee?: number;
  winnerPrize?: number;
  isAutoSpinning?: boolean;
  participants: WheelParticipant[];
  round: number;
  spinSeq: number;
  lastEliminatedUid?: string;
  lastEliminatedName?: string;
  runnerUpUid?: string;
  runnerUpName?: string;
  runnerUpAvatar?: string;
  winnerUid?: string;
  winnerName?: string;
  winnerAvatar?: string;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

export interface MysteryBoxItem {
  index: number;
  opened: boolean;
  hasGift?: boolean;
  openedAt?: number;
}

export interface RoomBoxesEvent {
  type: 'boxes';
  id: string;
  roomId: string;
  hostUid: string;
  hostName: string;
  status: 'playing' | 'finished';
  totalBoxes: number;
  giftId: string;
  giftName: string;
  giftPrice: number;
  giftCurrency?: CurrencyType;
  giftImageUrl?: string;
  recipientUid?: string;
  recipientName?: string;
  deliveredByUid?: string;
  deliveredByName?: string;
  boxes: MysteryBoxItem[];
  winningBoxIndex?: number;
  giftDelivered: boolean;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

export interface PkCompetitor {
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
  score: number;
}

export interface RoomPkBattleEvent {
  type: 'pk';
  id: string;
  roomId: string;
  hostUid: string;
  hostName: string;
  status: 'playing' | 'finished';
  durationSeconds: number;
  startedAt: number;
  endsAt: number;
  competitorA: PkCompetitor;
  competitorB: PkCompetitor;
  winnerUid?: string;
  winnerName?: string;
  isTie?: boolean;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

export type RoomEventState = RoomWheelEvent | RoomBoxesEvent | RoomPkBattleEvent;

export type FeedMediaKind = 'image' | 'video' | 'reel';
export type FeedPostVisibility = 'public' | 'friends' | 'selected_friends';

export interface FeedComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  authorFrame?: string;
  authorVerifyBadge?: string;
  authorIsPrimaryOwner?: boolean;
  text: string;
  createdAt: number;
}

export interface FeedPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  authorFrame?: string;
  authorVerifyBadge?: string;
  authorIsPrimaryOwner?: boolean;
  mediaKind: FeedMediaKind;
  mediaUrl: string;
  caption: string;
  visibility?: FeedPostVisibility;
  allowedUids?: string[];
  likeUids: string[];
  likedByMe?: boolean;
  savedByMe?: boolean;
  likesCount?: number;
  comments: FeedComment[];
  giftsTotal: number;
  giftsCount: number;
  createdAt: number;
  isNews?: boolean;
  newsScope?: 'iraq' | 'world' | 'sports';
  newsSourceName?: string;
  newsSourceUrl?: string;
  newsTitle?: string;
  newsExternalKey?: string;
  isVideoSummary?: boolean;
  originalVideoDurationSec?: number;
}

export interface FeedStory {
  id: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  authorFrame?: string;
  authorVerifyBadge?: string;
  authorIsPrimaryOwner?: boolean;
  mediaKind: 'image' | 'video';
  mediaUrl: string;
  caption: string;
  likeUids?: string[];
  likesCount?: number;
  likedByMe?: boolean;
  createdAt: number;
  expiresAt: number;
  isVideoSummary?: boolean;
  originalVideoDurationSec?: number;
}

export interface UserProgressState {
  dailyDate: string;
  dailyCounts: Record<string, number>;
  dailyClaimedIds: string[];
  totals: Record<string, number>;
  achievementsClaimedIds: string[];
  achievementTiersClaimed?: Record<string, number>;
}

export interface DailyTaskStatus {
  id: string;
  title: string;
  description: string;
  icon: 'checkin' | 'mic' | 'chat' | 'camera' | 'heart' | 'gift' | 'gamepad';
  current: number;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  completed: boolean;
  claimed: boolean;
}

export interface AchievementRewardOverride {
  baseRewardCoins: number;
  stageBonusCoins: number;
  maxRewardCoins: number;
  baseRewardXp: number;
  stageBonusXp: number;
  maxRewardXp: number;
  rewardCurrency: CurrencyType;
}

export interface AchievementConfigItem {
  id: string;
  title: string;
  metric: string;
  baseTarget: number;
  maxTarget?: number;
  progressionMode: 'multiply' | 'add';
  stepValue: number;
  baseRewardCoins: number;
  stageBonusCoins: number;
  maxRewardCoins: number;
  baseRewardXp: number;
  stageBonusXp: number;
  maxRewardXp: number;
  rewardCurrency: CurrencyType;
  previewStage1Coins: number;
  previewStage20Coins: number;
  previewMaxStageLabel: string;
  isCustomized: boolean;
}

export interface AchievementStatus {
  id: string;
  title: string;
  description: string;
  icon: 'mic' | 'chat' | 'camera' | 'sparkles' | 'heart' | 'gift' | 'crown' | 'gamepad' | 'star' | 'trophy';
  tier: 'bronze' | 'silver' | 'gold' | 'royal';
  current: number;
  target: number;
  stage?: number;
  nextTarget?: number;
  rewardCoins: number;
  rewardXp: number;
  rewardCurrency?: CurrencyType;
  maxReached?: boolean;
  unlocked?: boolean;
  completed: boolean;
  claimed: boolean;
}

export interface ProgressionSnapshot {
  dailyDate: string;
  nextResetAt?: number;
  dailyGiftCoins?: number;
  dailyGiftClaimed?: boolean;
  level: number;
  xp: number;
  currentLevelMinXp: number;
  nextLevelXp: number | null;
  xpToNextLevel: number;
  progressPct: number;
  rankTitle: string;
  rankColor: string;
  dailyTasks: DailyTaskStatus[];
  achievements: AchievementStatus[];
  unlockedTitles?: Array<{ id: string; label: string; tier: AchievementStatus['tier'] }>;
  equippedTitles?: string[];
  unclaimedDailyCount: number;
  unclaimedAchievementsCount: number;
  unclaimedTotalCount: number;
}

export interface AgentProfile {
  id: string;
  uid: string;
  agentCode: string;
  name: string;
  phone: string;
  governorate: string;
  avatarUrl: string;
  gemsBalance: number;
  totalCodesIssued: number;
  totalCodesSold: number;
  totalDirectCharged: number;
  totalReceivedFromUsers: number;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PublicAgentInfo {
  id: string;
  uid: string;
  agentCode: string;
  name: string;
  phone: string;
  governorate: string;
  avatarUrl: string;
  isActive: boolean;
}

export type GemCodeStatus = 'available' | 'redeemed' | 'cancelled';

export interface GemRechargeCode {
  id: string;
  code: string;
  gemsAmount: number;
  agentId: string;
  agentCode: string;
  agentName: string;
  deductedFromAgent: boolean;
  status: GemCodeStatus;
  createdByUid: string;
  createdAt: number;
  expiresAt?: number;
  redeemedByUid?: string;
  redeemedByName?: string;
  redeemedByCode?: string;
  redeemedAt?: number;
  cancelledAt?: number;
  note?: string;
}

export type AgentLedgerKind =
  | 'admin_topup'
  | 'admin_deduct'
  | 'code_issued'
  | 'code_cancelled_refund'
  | 'code_sold'
  | 'direct_charge'
  | 'user_transfer_in';

export interface AgentLedgerEntry {
  id: string;
  agentId: string;
  agentCode: string;
  agentName: string;
  kind: AgentLedgerKind;
  amount: number;
  balanceAfter: number;
  counterpartyUid?: string;
  counterpartyName?: string;
  counterpartyCode?: string;
  rechargeCode?: string;
  note?: string;
  createdAt: number;
}

export interface AgentPortalPayload {
  agent: AgentProfile;
  codes: GemRechargeCode[];
  ledger: AgentLedgerEntry[];
  summary: {
    availableCodesCount: number;
    availableCodesValue: number;
    redeemedCodesCount: number;
    redeemedCodesValue: number;
    totalDirectCharged: number;
    totalReceivedFromUsers: number;
  };
}

export interface AdminAgentsOverview {
  agents: Array<
    AgentProfile & {
      userHandle?: string;
      userCode?: string;
      userEmail?: string;
      availableCodesCount: number;
      redeemedCodesCount: number;
    }
  >;
  codes: GemRechargeCode[];
  ledger: AgentLedgerEntry[];
  totals: {
    totalAgents: number;
    activeAgents: number;
    totalAgentBalance: number;
    totalCodesAvailable: number;
    totalCodesAvailableValue: number;
    totalCodesSoldValue: number;
    totalDirectChargedValue: number;
    totalReceivedFromUsersValue: number;
  };
}

export interface LookupUserPreview {
  uid: string;
  userCode?: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  isAgent: boolean;
  agentId?: string;
  agentCode?: string;
  agentName?: string;
  agentGovernorate?: string;
}

export interface CurrencySourceSummaryItem {
  kind: string;
  label: string;
  totalIn: number;
  totalOut: number;
  count: number;
}

export interface UserCurrencySourceBreakdown {
  currency: CurrencyType;
  balance: number;
  totalIn: number;
  totalOut: number;
  bySource: CurrencySourceSummaryItem[];
}

export interface UserCurrencyAuditResponse {
  user: UserProfile;
  coinsSummary: UserCurrencySourceBreakdown;
  gemsSummary: UserCurrencySourceBreakdown;
  transactions: WalletTransaction[];
}

export type MemberActivityCategory =
  | 'auth'
  | 'room'
  | 'chat'
  | 'gift'
  | 'economy'
  | 'social'
  | 'feed'
  | 'game'
  | 'report'
  | 'admin';

export interface MemberActivityEntry {
  id: string;
  category: MemberActivityCategory;
  actorUid: string;
  actorName: string;
  actorCode?: string;
  actorAvatar?: string;
  action: string;
  details: string;
  targetUid?: string;
  targetName?: string;
  roomId?: string;
  roomTitle?: string;
  meta?: Record<string, string | number | boolean>;
  createdAt: number;
}

export type VotingMatchStatus = 'upcoming' | 'live' | 'finished' | 'cancelled';
export type VotingMatchOutcome = 'home' | 'draw' | 'away';

export interface VotingMatch {
  id: string;
  source: 'auto' | 'manual';
  externalId?: string;
  leagueSlug?: string;
  leagueName: string;
  homeTeam: string;
  homeLogo?: string;
  awayTeam: string;
  awayLogo?: string;
  kickoffAt: number;
  status: VotingMatchStatus;
  scoreHome?: number;
  scoreAway?: number;
  result?: VotingMatchOutcome;
  manualOverride?: boolean;
  poolHomeGems: number;
  poolDrawGems: number;
  poolAwayGems: number;
  totalPoolGems: number;
  votersCount: number;
  settledAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type MatchVoteStatus = 'pending' | 'won' | 'lost' | 'refunded';

export interface MatchVote {
  id: string;
  matchId: string;
  uid: string;
  displayName: string;
  choice: VotingMatchOutcome;
  amountGems: number;
  status: MatchVoteStatus;
  payoutGems: number;
  createdAt: number;
  updatedAt: number;
  settledAt?: number;
}

export interface VotingMatchWithMyVote extends VotingMatch {
  myVote: MatchVote | null;
}

export interface RoomLeagueConfig {
  title: string;
  roundNumber: number;
  prizesGems: [number, number, number];
  roundStartedAt: number;
  roundEndsAt?: number;
  updatedAt: number;
}

export interface RoomLeagueStandingEntry {
  rank: number;
  roomId: string;
  roomCode?: string;
  roomTitle: string;
  coverImage?: string;
  hostId: string;
  hostName: string;
  hostAvatar?: string;
  points: number;
  prizeGems: number;
}

export interface RoomLeagueHistoryWinner {
  rank: 1 | 2 | 3;
  roomId: string;
  roomTitle: string;
  hostId: string;
  hostName: string;
  points: number;
  prizeGems: number;
}

export interface RoomLeagueHistoryEntry {
  id: string;
  roundNumber: number;
  title: string;
  distributedAt: number;
  distributedByUid: string;
  distributedByName: string;
  winners: RoomLeagueHistoryWinner[];
}

export interface RoomLeagueSnapshot {
  config: RoomLeagueConfig;
  standings: RoomLeagueStandingEntry[];
  history: RoomLeagueHistoryEntry[];
}

export interface GameLeaguePlayerStats {
  uid: string;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  gamesPlayed: number;
}

export interface GameLeagueConfig {
  gameType: RoomGameType;
  title: string;
  roundNumber: number;
  prizesGems: [number, number, number];
  roundStartedAt: number;
  roundEndsAt: number;
  updatedAt: number;
}

export interface GameLeagueStandingEntry {
  rank: number;
  uid: string;
  displayName: string;
  avatarUrl?: string;
  avatarFrame?: string;
  level: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  gamesPlayed: number;
  prizeGems: number;
}

export interface GameLeagueHistoryWinner {
  rank: 1 | 2 | 3;
  uid: string;
  displayName: string;
  points: number;
  wins: number;
  prizeGems: number;
}

export interface GameLeagueHistoryEntry {
  id: string;
  gameType: RoomGameType;
  roundNumber: number;
  title: string;
  distributedAt: number;
  distributedByUid: string;
  distributedByName: string;
  winners: GameLeagueHistoryWinner[];
}

export interface GameLeagueSnapshot {
  gameType: RoomGameType;
  config: GameLeagueConfig;
  standings: GameLeagueStandingEntry[];
  myEntry: GameLeagueStandingEntry | null;
  history: GameLeagueHistoryEntry[];
}

