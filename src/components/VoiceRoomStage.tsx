import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  AtSign,
  AudioLines,
  Ban,
  Check,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Gamepad2,
  Gift,
  Headphones,
  ImagePlus,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Music2,
  Palette,
  PartyPopper,
  Pause,
  Pin,
  Play,
  Radio,
  Reply,
  Send,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  User,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AudioConnectionStatus,
  FriendshipRecord,
  GiftItem,
  GiftPreferences,
  ModeratorPermission,
  RoomCategory,
  RoomEventState,
  RoomGameState,
  RoomLanguage,
  RoomMemberInfo,
  RoomMessage,
  RoomMessageReply,
  RoomMicLayout,
  RoomPrivacy,
  RoomSeat,
  RoyalGiftBannerEvent,
  PinnedThrowState,
  SoundboardCategory,
  SoundboardPlayEvent,
  ThrowablePlayEvent,
  UserProfile,
  VoiceRoom,
} from '../types';
import { resolveRoomTheme } from '../data/themesRegistry';
import { canPerformRoomAction, getMemberRoleInRoom } from '../utils/roomLogic';
import { ASSIGNABLE_ROOM_RANKS, getRoomRankMeta } from '../utils/roomRanks';
import {
  MIN_LEVEL_FOR_MICS,
  ROOM_LEVEL_DEFINITIONS,
  ROOM_SEAT_TIERS,
  calculateRoomLevelFromXp,
  getMinimumLevelForSeats,
} from '../utils/roomLevels';
import { buildReplyTarget, resolveGiftChatMessageDisplay } from '../utils/chatMessageHelpers';
import { updateRoomRolePermissionsApi, uploadUserImageApi } from '../services/apiClient';
import { saveMediaBlobBackup } from '../services/localPersistenceBackup';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';
import { getUserOwnedStickerPacks, resolveEffectiveAvatarFrame } from '../data/cosmeticsRegistry';
import { Avatar } from './Avatar';
import {
  UserVerifyBadge,
  getChatFrameStyle,
} from './CosmeticVisuals';
import { GiftSvg } from './GiftArtwork';
import { OwnerCrestSvg, OwnerEmblem } from './OwnerEmblem';
import {
  CustomEntryBanner,
  VIP_ENTRY_BANNER_CONFIGS,
  VipEntryBanner,
  resolveVipEntryBannerTier,
} from './VipEntryBanner';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { isUserPrimaryOwner } from '../utils/ownerPrivileges';
import { AnimatedRoomBackground } from './AnimatedRoomBackground';
import { ANIMATED_SMILEYS_CATALOG, findAnimatedSmiley } from '../data/animatedSmileys';
import { RoomMusicPlayerModal, type RoomMusicTrack } from './RoomMusicPlayerModal';
import { GameEmblemSvg } from './GameEmblemSvg';
import { RoyalRouletteStage } from './RoyalRouletteStage';
import { RoyalBoxesStage } from './RoyalBoxesStage';
import { RoyalPkBattleBar } from './RoyalPkBattleBar';
import { RoomSoundboardModal } from './RoomSoundboardModal';
import { roomSoundboardEngine } from '../utils/roomSoundboard';
import { BUILT_IN_ANIMATED_STICKERS } from '../data/throwableActions';
import { PinnedThrowBadge, ThrowableActionBar, ThrowableStageOverlay } from './ThrowableStageOverlay';

interface VoiceRoomStageProps {
  room: VoiceRoom;
  currentUser: UserProfile;
  messages: RoomMessage[];
  friends: UserProfile[];
  friendships: FriendshipRecord[];
  categories: Exclude<RoomCategory, 'الكل'>[];
  micLevel: number;
  isMicSpeaking: boolean;
  micPermission: 'idle' | 'granted' | 'denied';
  audioStatus: AudioConnectionStatus;
  audioChannelJoined: boolean;
  connectedAudioPeersCount: number;
  activeGame: RoomGameState | null;
  activeGameSpectatorCount?: number;
  isActiveGameDismissed?: boolean;
  onDismissActiveGame?: (gameId: string) => void;
  onWatchActiveGame?: () => void;
  activeEvent?: RoomEventState | null;
  canManageRoomEvents?: boolean;
  onOpenEventModal?: () => void;
  onJoinWheelEvent?: () => Promise<{ ok: boolean; error?: string }>;
  onSpinWheelEvent?: () => Promise<{ ok: boolean; error?: string }>;
  onOpenMysteryBox?: (boxIndex: number) => Promise<{ ok: boolean; foundGift?: boolean; error?: string }>;
  onAwardMysteryBoxGift?: (recipientUid: string) => Promise<{ ok: boolean; error?: string }>;
  onClearRoomEvent?: () => Promise<{ ok: boolean; error?: string }>;
  latestSoundboardEvent?: SoundboardPlayEvent | null;
  latestThrowEvent?: ThrowablePlayEvent | null;
  pinnedThrowsByUid?: Record<string, PinnedThrowState>;
  onThrowImpact?: (event: ThrowablePlayEvent) => void;
  onSendThrow?: (payload: {
    actionId: string;
    targetUid: string;
    targetName: string;
  }) => void;
  onPlaySoundboard?: (payload: {
    playId: string;
    soundId: string;
    label: string;
    emoji: string;
    category: SoundboardCategory;
    audioUrl?: string;
  }) => void;
  onUploadCustomSound?: (
    file: File,
    meta: { label: string; category: SoundboardCategory; emoji: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteCustomSound?: (soundId: string) => Promise<{ ok: boolean; error?: string }>;
  giftCatalog?: GiftItem[];
  giftPreferences: GiftPreferences;
  isGiftShowcaseActive?: boolean;
  royalGiftBanner?: RoyalGiftBannerEvent | null;
  onClickRoyalGiftBanner?: (banner: RoyalGiftBannerEvent) => void;
  onToggleGiftSfx: () => void;
  onToggleAudioChannel: () => void;
  onBackToLobby: () => void;
  onLeaveRoom: () => void;
  onClaimSeat: (seatIndex: number) => void;
  onVacateSeat: () => void;
  onToggleMute: () => void;
  onToggleSeatLock: (seatIndex: number) => void;
  onLockAllEmptySeats: () => void;
  onUnlockAllSeats: () => void;
  onModMuteSpeaker: (targetUid: string, isMuted: boolean) => void;
  onDemoteSpeaker: (targetUid: string) => void;
  onRequestMic: () => Promise<{ ok: boolean; error?: string }>;
  onDecideMicRequest: (reqId: string, decision: 'accepted' | 'rejected') => Promise<void>;
  onModerateMember: (payload: {
    action: 'kick' | 'ban' | 'unban' | 'set_moderator' | 'revoke_moderator' | 'set_rank';
    targetUid: string;
    role?: 'co_owner' | 'moderator' | 'vip_member' | 'listener';
    permissions?: ModeratorPermission[];
    reason?: string;
  }) => Promise<void>;
  onUpdateRoomSettings: (patch: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRoom: () => Promise<void>;
  onOpenThemeModal: () => void;
  onOpenGameModal: () => void;
  onSendMessage: (
    text: string,
    replyTo?: RoomMessageReply,
    imageUrl?: string,
    stickerUrl?: string,
    smileyMeta?: { smileyId: string; recipientId?: string; recipientName?: string }
  ) => void;
  onDeleteMessage: (msgId: string) => void;
  onSubmitReport: (payload: {
    targetType: import('../types').ModerationReportTargetType;
    targetId: string;
    targetUid?: string;
    targetName?: string;
    targetLabel?: string;
    roomId?: string;
    reason: string;
    evidence?: Partial<import('../types').ReportEvidence>;
  }) => Promise<void>;
  onOpenGiftDrawer: (recipientUid?: string) => void;
  onSendFriendRequest: (user: UserProfile) => void;
  onInviteFriend: (friend: UserProfile) => void;
  onVisitProfile?: (uid: string) => void;
  onMusicStreamTrackChange?: (track: MediaStreamTrack | null) => Promise<void> | void;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  offsetPx: number;
}

interface RoomUserQuickAction {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  avatarFrame?: string;
  isPrimaryOwner?: boolean;
  verifyBadge?: string;
  replyMessage?: RoomMessage;
}

const QUICK_REACTIONS = [
  { emoji: '👏', label: 'تحية للمتحدثين' },
  { emoji: '🔥', label: 'تفاعل وحماس' },
  { emoji: '❤️', label: 'إعجاب بالجلسة' },
];

const CHAT_EMOJIS = ['👋', '🔥', '👑', '💎', '🌹', '🎙️', '🎶', '😂', '🤍', '✨', '🎯', '🤝'];

const MOD_PERMISSION_LABELS: Array<{ id: ModeratorPermission; label: string }> = [
  { id: 'mute_speakers', label: 'كتم المتحدثين' },
  { id: 'lock_seats', label: 'قفل وفتح المقاعد' },
  { id: 'manage_mic_requests', label: 'قبول طلبات المايك' },
  { id: 'manage_messages', label: 'حذف الرسائل' },
  { id: 'kick_users', label: 'طرد الأعضاء وإنزالهم' },
  { id: 'ban_users', label: 'حظر الأعضاء' },
  { id: 'edit_room', label: 'تعديل الغرفة والإعلان' },
];

const SHOW_ROOM_SOUNDBOARD = false;

const AUDIO_STATUS_BADGES: Record<AudioConnectionStatus, { label: string; tone: string }> = {
  disconnected: { label: 'تشغيل الصوت', tone: 'bg-[#1a0d30]/80 text-slate-200 border-white/15' },
  connecting: { label: 'جاري الاتصال...', tone: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
  connected: { label: 'متصل صوتياً', tone: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/70' },
  reconnecting: { label: 'إعادة الاتصال...', tone: 'bg-amber-500/25 text-amber-100 border-amber-300/65' },
  denied: { label: 'استماع فقط', tone: 'bg-violet-500/20 text-violet-200 border-violet-400/40' },
};

function LiveEqBars() {
  return (
    <span aria-hidden="true" className="inline-flex h-3 items-end gap-[2px]">
      <span className="animate-eq-1 h-full w-[2px] rounded-full bg-emerald-300" />
      <span className="animate-eq-2 h-full w-[2px] rounded-full bg-emerald-200" />
      <span className="animate-eq-3 h-full w-[2px] rounded-full bg-emerald-300" />
      <span className="animate-eq-1 h-2/3 w-[2px] rounded-full bg-emerald-300/90" />
    </span>
  );
}

const FILIGREE_PETAL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function MicSeatFiligreeFrame({
  locked = false,
  active = false,
}: {
  locked?: boolean;
  active?: boolean;
}) {
  const outerStroke = locked
    ? 'rgba(148,163,184,0.34)'
    : active
      ? '#fde68a'
      : '#d4af4f';
  const accentStroke = locked
    ? 'rgba(148,163,184,0.22)'
    : active
      ? '#f6d26d'
      : 'rgba(232,193,92,0.72)';

  return (
    <svg
      viewBox="0 0 80 80"
      aria-hidden="true"
      fill="none"
      className={`pointer-events-none absolute -inset-[7px] h-[calc(100%+14px)] w-[calc(100%+14px)] transition-opacity ${
        locked ? 'opacity-55' : 'opacity-100'
      }`}
    >
      {/* Soft warm halo circle */}
      <circle
        cx="40"
        cy="40"
        r="31.5"
        stroke={outerStroke}
        strokeWidth={active ? '1.8' : '1.4'}
      />
      <circle
        cx="40"
        cy="40"
        r="28.2"
        stroke={accentStroke}
        strokeWidth="0.9"
        strokeOpacity="0.85"
      />
      {/* Scalloped baroque gold filigree flourishes around the rim */}
      {FILIGREE_PETAL_ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 40 40)`}>
          <path
            d="M35 8.5C36.8 5.2 43.2 5.2 45 8.5"
            stroke={outerStroke}
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <path
            d="M32 10.2C33.4 7.8 35.6 7.5 37.5 9.2"
            stroke={accentStroke}
            strokeWidth="0.95"
            strokeLinecap="round"
          />
          <path
            d="M48 10.2C46.6 7.8 44.4 7.5 42.5 9.2"
            stroke={accentStroke}
            strokeWidth="0.95"
            strokeLinecap="round"
          />
          <circle cx="40" cy="4.4" r="1.25" fill={outerStroke} />
        </g>
      ))}
    </svg>
  );
}

function GiftCardFiligreeCorner({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      aria-hidden="true"
      fill="none"
      className={`pointer-events-none absolute h-6 w-6 text-[#f0ca66]/85 ${className}`}
    >
      <path
        d="M2 32V12C2 6.477 6.477 2 12 2H32"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M6.5 19C6.5 12 12 6.5 19 6.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
      <circle cx="9.5" cy="9.5" r="1.5" fill="currentColor" fillOpacity="0.85" />
    </svg>
  );
}

export function VoiceRoomStage({
  room,
  currentUser,
  messages,
  friends,
  friendships,
  categories,
  micLevel,
  isMicSpeaking,
  micPermission,
  audioStatus,
  audioChannelJoined,
  connectedAudioPeersCount,
  activeGame,
  activeGameSpectatorCount = 0,
  isActiveGameDismissed = false,
  onDismissActiveGame,
  onWatchActiveGame,
  activeEvent = null,
  canManageRoomEvents = false,
  onOpenEventModal,
  onJoinWheelEvent,
  onSpinWheelEvent,
  onOpenMysteryBox,
  onAwardMysteryBoxGift,
  onClearRoomEvent,
  latestSoundboardEvent = null,
  latestThrowEvent = null,
  pinnedThrowsByUid = {},
  onThrowImpact,
  onSendThrow,
  onPlaySoundboard,
  onUploadCustomSound,
  onDeleteCustomSound,
  giftCatalog,
  giftPreferences,
  isGiftShowcaseActive = false,
  royalGiftBanner = null,
  onClickRoyalGiftBanner,
  onToggleGiftSfx,
  onToggleAudioChannel,
  onBackToLobby,
  onLeaveRoom,
  onClaimSeat,
  onVacateSeat,
  onToggleMute,
  onToggleSeatLock,
  onLockAllEmptySeats,
  onUnlockAllSeats,
  onModMuteSpeaker,
  onDemoteSpeaker,
  onRequestMic,
  onDecideMicRequest,
  onModerateMember,
  onUpdateRoomSettings,
  onDeleteRoom,
  onOpenThemeModal,
  onOpenGameModal,
  onSendMessage,
  onDeleteMessage,
  onSubmitReport,
  onOpenGiftDrawer,
  onSendFriendRequest,
  onInviteFriend,
  onVisitProfile,
  onMusicStreamTrackChange,
}: VoiceRoomStageProps) {
  const [chatText, setChatText] = useState('');
  const [replyingTo, setReplyingTo] = useState<RoomMessage | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emoji' | 'smileys' | 'stickers'>('emoji');
  const [hiddenEventId, setHiddenEventId] = useState<string | null>(null);
  const [smileyTargetUid, setSmileyTargetUid] = useState<string>('');
  const [selectedSpeaker, setSelectedSpeaker] = useState<RoomSeat | null>(null);
  const [selectedUserCard, setSelectedUserCard] = useState<RoomUserQuickAction | null>(null);
  const [selectedEmptySeat, setSelectedEmptySeat] = useState<RoomSeat | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showRoomInfoModal, setShowRoomInfoModal] = useState(false);
  const [showMentionPicker, setShowMentionPicker] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [membersTab, setMembersTab] = useState<'members' | 'requests' | 'bans' | 'ranks'>('members');
  const [selectedRankForPerms, setSelectedRankForPerms] = useState<'co_owner' | 'moderator'>('co_owner');
  const [rankPermsDraft, setRankPermsDraft] = useState<ModeratorPermission[]>(
    room.rolePermissions?.co_owner ?? MOD_PERMISSION_LABELS.map((p) => p.id)
  );
  const [savingRankPerms, setSavingRankPerms] = useState(false);
  const [rankPermsMsg, setRankPermsMsg] = useState('');
  const [editingModMember, setEditingModMember] = useState<RoomMemberInfo | null>(null);
  const [selectedModPerms, setSelectedModPerms] = useState<ModeratorPermission[]>([]);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'members'>('general');
  const [showLevelsModal, setShowLevelsModal] = useState(false);
  const [showMicControlModal, setShowMicControlModal] = useState(false);
  const [showAnnouncementEdit, setShowAnnouncementEdit] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState(room.announcement || '');
  const [reportModal, setReportModal] = useState<{
    targetType: import('../types').ModerationReportTargetType;
    targetId: string;
    targetUid?: string;
    targetName?: string;
    targetLabel: string;
    evidence?: Partial<import('../types').ReportEvidence>;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [showSoundboardModal, setShowSoundboardModal] = useState(false);
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);
  const [activeSoundBanner, setActiveSoundBanner] = useState<SoundboardPlayEvent | null>(null);
  const seenSoundPlayIdsRef = useRef<Set<string>>(new Set());
  const soundBannerTimerRef = useRef<number | null>(null);
  const soundPadTimerRef = useRef<number | null>(null);

  // Settings form state
  const [editTitle, setEditTitle] = useState(room.title);
  const [editCategory, setEditCategory] = useState(room.category);
  const [editDescription, setEditDescription] = useState(room.description);
  const [editPrivacy, setEditPrivacy] = useState<RoomPrivacy>(room.privacy ?? 'public');
  const [editPassword, setEditPassword] = useState('');
  const [editLanguage, setEditLanguage] = useState<RoomLanguage>(room.language ?? 'ar');
  const [editMaxSeats, setEditMaxSeats] = useState<number>(room.maxSeats);
  const [editMicLayout, setEditMicLayout] = useState<RoomMicLayout>(room.micLayout ?? 'default');
  const [editMicAccessMode, setEditMicAccessMode] = useState<'open' | 'request_only'>(
    room.micAccessMode ?? 'open'
  );
  const [editCoverImage, setEditCoverImage] = useState<string>(room.coverImage || '');
  const [uploadingRoomCover, setUploadingRoomCover] = useState(false);
  const [transferUid, setTransferUid] = useState('');
  const [settingsError, setSettingsError] = useState('');

  const [pendingChatImage, setPendingChatImage] = useState<{ url: string; name: string } | null>(null);
  const [uploadingChatImage, setUploadingChatImage] = useState(false);
  const [chatMediaError, setChatMediaError] = useState('');
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [activeEntryBanner, setActiveEntryBanner] = useState<{
    id: string;
    senderName: string;
    senderAvatar?: string;
    level: number;
    vipTier?: 'none' | 'silver' | 'gold' | 'royal';
    entryBannerId?: string;
    isPrimaryOwner?: boolean;
  } | null>(null);
  const entryQueueRef = useRef<
    Array<{
      id: string;
      senderName: string;
      senderAvatar?: string;
      level: number;
      vipTier?: 'none' | 'silver' | 'gold' | 'royal';
      entryBannerId?: string;
      isPrimaryOwner?: boolean;
    }>
  >([]);
  const seenJoinIdsRef = useRef<Set<string>>(new Set());
  const entryTimerRef = useRef<number | null>(null);
  const [activeSeatStickers, setActiveSeatStickers] = useState<
    Record<string, { url: string; id: string }>
  >({});
  const seenStickerIdsRef = useRef<Set<string>>(new Set());
  const stickerInitDoneRef = useRef<boolean>(false);
  const stickerTimersRef = useRef<Record<string, number>>({});
  const [activeSeatSmileys, setActiveSeatSmileys] = useState<
    Record<string, { id: string; emoji: string; animClass: string; glowHex: string; label: string }>
  >({});
  const seenSmileyIdsRef = useRef<Set<string>>(new Set());
  const smileyInitDoneRef = useRef<boolean>(false);
  const smileyTimersRef = useRef<Record<string, number>>({});
  const seenThrowIdsRef = useRef<Set<string>>(new Set());

  // Room Music Player state (available when seated on a mic)
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [musicTracks, setMusicTracks] = useState<RoomMusicTrack[]>([]);
  const [musicIndex, setMusicIndex] = useState(-1);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicTime, setMusicTime] = useState(0);
  const [musicDuration, setMusicDuration] = useState(0);
  const [musicVolume, setMusicVolume] = useState(0.75);
  const [musicRepeat, setMusicRepeat] = useState(false);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicCtxRef = useRef<AudioContext | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const musicDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const musicSourceReadyRef = useRef(false);
  const musicTracksRef = useRef<RoomMusicTrack[]>([]);
  const musicStreamCbRef = useRef(onMusicStreamTrackChange);
  musicTracksRef.current = musicTracks;
  musicStreamCbRef.current = onMusicStreamTrackChange;

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement | null>(null);
  const roomCoverInputRef = useRef<HTMLInputElement | null>(null);

  const mySeat = room.seats.find((s) => s.occupiedByUid === currentUser.uid) ?? null;
  const myRole = getMemberRoleInRoom(room, currentUser.uid);
  const isHost = room.hostId === currentUser.uid || Boolean(currentUser.isAdmin);
  const canEditRoom = isHost || canPerformRoomAction(room, currentUser.uid, 'edit_room');
  const canLockSeats = isHost || canPerformRoomAction(room, currentUser.uid, 'lock_seats');
  const canMuteSpeakers = isHost || canPerformRoomAction(room, currentUser.uid, 'mute_speakers');
  const canManageRequests = isHost || canPerformRoomAction(room, currentUser.uid, 'manage_mic_requests');
  const canManageMessages = isHost || canPerformRoomAction(room, currentUser.uid, 'manage_messages');
  const canKick = isHost || canPerformRoomAction(room, currentUser.uid, 'kick_users');
  const canBan = isHost || canPerformRoomAction(room, currentUser.uid, 'ban_users');

  const pendingRequests = (room.micRequests ?? []).filter((r) => r.status === 'pending');
  const hasPendingMicRequest = pendingRequests.some((r) => r.uid === currentUser.uid);
  const activeTheme = resolveRoomTheme(room.backgroundId);
  const ownedStickerPacks = getUserOwnedStickerPacks(
    currentUser.ownedCosmetics,
    isUserPrimaryOwner(currentUser)
  );
  const isCoOwner = myRole === 'co_owner';
  const canManageRanks = isHost || isCoOwner;
  const savedMembersByUid = new Map((room.members ?? []).map((m) => [m.uid, m]));
  const presentMembersMap = new Map<string, RoomMemberInfo>();
  for (const seat of room.seats) {
    if (!seat.occupiedByUid || presentMembersMap.has(seat.occupiedByUid)) continue;
    const saved = savedMembersByUid.get(seat.occupiedByUid);
    const resolvedRole =
      seat.occupiedByUid === room.hostId
        ? 'owner'
        : saved?.role === 'co_owner' ||
            saved?.role === 'moderator' ||
            saved?.role === 'vip_member'
          ? saved.role
          : seat.roomRole === 'co_owner' ||
              seat.roomRole === 'moderator' ||
              seat.roomRole === 'vip_member'
            ? seat.roomRole
            : 'speaker';
    presentMembersMap.set(seat.occupiedByUid, {
      uid: seat.occupiedByUid,
      displayName: seat.displayName,
      avatarUrl: seat.avatarUrl,
      level: saved?.level ?? 1,
      role: resolvedRole,
      permissions: saved?.permissions ?? [],
      isMutedByMod: saved?.isMutedByMod ?? false,
      isPrimaryOwner: Boolean(seat.isPrimaryOwner || saved?.isPrimaryOwner),
      audioStatus: seat.audioStatus ?? saved?.audioStatus ?? 'disconnected',
      joinedAt: saved?.joinedAt ?? Date.now(),
    });
  }
  for (const listener of room.listeners) {
    if (!listener.uid || presentMembersMap.has(listener.uid)) continue;
    const saved = savedMembersByUid.get(listener.uid);
    presentMembersMap.set(listener.uid, {
      uid: listener.uid,
      displayName: listener.displayName,
      avatarUrl: listener.avatarUrl,
      level: listener.level ?? saved?.level ?? 1,
      role:
        listener.uid === room.hostId
          ? 'owner'
          : saved?.role ?? 'listener',
      permissions: saved?.permissions ?? [],
      isMutedByMod: saved?.isMutedByMod ?? false,
      isPrimaryOwner: Boolean(listener.isPrimaryOwner || saved?.isPrimaryOwner),
      audioStatus: saved?.audioStatus ?? 'disconnected',
      joinedAt: saved?.joinedAt ?? Date.now(),
    });
  }
  const roomMembersList: RoomMemberInfo[] = Array.from(presentMembersMap.values()).sort(
    (a, b) => getRoomRankMeta(a.role).order - getRoomRankMeta(b.role).order
  );
  const hostIsPrimaryOwner =
    (room.hostId === currentUser.uid && isUserPrimaryOwner(currentUser)) ||
    roomMembersList.some((m) => m.uid === room.hostId && Boolean(m.isPrimaryOwner)) ||
    room.seats.some((s) => s.occupiedByUid === room.hostId && Boolean(s.isPrimaryOwner));

  useEffect(() => {
    setReplyingTo(null);
    setPendingChatImage(null);
    setChatMediaError('');
    setLightboxImageUrl(null);
    setShowMentionPicker(false);
    setMentionQuery('');
    setShowRoomInfoModal(false);
    entryQueueRef.current = [];
    seenJoinIdsRef.current.clear();
    if (entryTimerRef.current) {
      window.clearTimeout(entryTimerRef.current);
      entryTimerRef.current = null;
    }
    setActiveEntryBanner(null);
    seenStickerIdsRef.current.clear();
    stickerInitDoneRef.current = false;
    Object.values(stickerTimersRef.current).forEach((t) => window.clearTimeout(t));
    stickerTimersRef.current = {};
    setActiveSeatStickers({});
    seenSmileyIdsRef.current.clear();
    smileyInitDoneRef.current = false;
    Object.values(smileyTimersRef.current).forEach((t) => window.clearTimeout(t));
    smileyTimersRef.current = {};
    setActiveSeatSmileys({});
    seenThrowIdsRef.current.clear();
  }, [room.id]);

  // Queue and animate luxury room entry banners for recent/incoming join messages
  useEffect(() => {
    const showNextBanner = () => {
      if (entryTimerRef.current) {
        window.clearTimeout(entryTimerRef.current);
        entryTimerRef.current = null;
      }
      const next = entryQueueRef.current.shift() ?? null;
      setActiveEntryBanner(next);
      if (next) {
        const tier = resolveVipEntryBannerTier(next.vipTier, next.isPrimaryOwner);
        const displayMs = tier ? VIP_ENTRY_BANNER_CONFIGS[tier].durationMs : 3200;
        entryTimerRef.current = window.setTimeout(() => {
          entryTimerRef.current = null;
          showNextBanner();
        }, displayMs);
      }
    };

    const resolveJoinLevel = (msg: RoomMessage): number => {
      if (typeof msg.senderLevel === 'number' && Number.isFinite(msg.senderLevel) && msg.senderLevel > 0) {
        return Math.floor(msg.senderLevel);
      }
      if (msg.senderId === currentUser.uid && currentUser.level > 0) {
        return Math.floor(currentUser.level);
      }
      const liveMember = presentMembersMap.get(msg.senderId);
      if (liveMember?.level && liveMember.level > 0) return Math.floor(liveMember.level);
      const savedMember = savedMembersByUid.get(msg.senderId);
      if (savedMember?.level && savedMember.level > 0) return Math.floor(savedMember.level);
      return 1;
    };

    const resolveJoinVipTier = (msg: RoomMessage): 'none' | 'silver' | 'gold' | 'royal' => {
      if (msg.isPrimaryOwner) return 'royal';
      if (msg.senderId === currentUser.uid) {
        if (isUserPrimaryOwner(currentUser)) return 'royal';
        if (currentUser.vipTier && currentUser.vipTier !== 'none') return currentUser.vipTier;
      }
      if (msg.senderVipTier && msg.senderVipTier !== 'none') return msg.senderVipTier;
      const listener = room.listeners.find((l) => l.uid === msg.senderId);
      if (listener?.isPrimaryOwner) return 'royal';
      if (listener?.vipTier && listener.vipTier !== 'none') return listener.vipTier;
      return 'none';
    };

    const joinMsgs = messages.filter((m) => m.type === 'join');
    if (seenJoinIdsRef.current.size === 0) {
      // On initial room entry, mark older history as seen and only show the newest join if recent (or current user's own entry)
      const latestJoin = joinMsgs[joinMsgs.length - 1];
      const now = Date.now();
      for (const m of joinMsgs) {
        seenJoinIdsRef.current.add(m.id);
      }
      if (
        latestJoin &&
        (now - latestJoin.createdAt < 15_000 || latestJoin.senderId === currentUser.uid)
      ) {
        entryQueueRef.current.push({
          id: latestJoin.id,
          senderName: latestJoin.senderName || 'عضو',
          senderAvatar: latestJoin.senderAvatar,
          level: resolveJoinLevel(latestJoin),
          vipTier: resolveJoinVipTier(latestJoin),
          entryBannerId:
            latestJoin.senderEntryBanner ||
            (latestJoin.senderId === currentUser.uid ? currentUser.equippedEntryBanner : undefined),
          isPrimaryOwner: latestJoin.isPrimaryOwner,
        });
      }
    } else {
      for (const m of joinMsgs) {
        if (seenJoinIdsRef.current.has(m.id)) continue;
        seenJoinIdsRef.current.add(m.id);
        entryQueueRef.current.push({
          id: m.id,
          senderName: m.senderName || 'عضو',
          senderAvatar: m.senderAvatar,
          level: resolveJoinLevel(m),
          vipTier: resolveJoinVipTier(m),
          entryBannerId:
            m.senderEntryBanner ||
            (m.senderId === currentUser.uid ? currentUser.equippedEntryBanner : undefined),
          isPrimaryOwner: m.isPrimaryOwner,
        });
      }
    }

    if (!entryTimerRef.current && entryQueueRef.current.length > 0) {
      showNextBanner();
    }
  }, [
    messages,
    room.id,
    room.listeners,
    currentUser.uid,
    currentUser.level,
    currentUser.vipTier,
    currentUser.equippedEntryBanner,
  ]);

  useEffect(() => {
    const stickerMsgs = messages.filter((m) => Boolean(m.stickerUrl && m.senderId));
    if (!stickerInitDoneRef.current) {
      stickerInitDoneRef.current = true;
      for (const m of stickerMsgs) {
        seenStickerIdsRef.current.add(m.id);
      }
      return;
    }

    for (const m of stickerMsgs) {
      if (seenStickerIdsRef.current.has(m.id)) continue;
      seenStickerIdsRef.current.add(m.id);
      const url = m.stickerUrl!;
      const uid = m.senderId;
      const msgId = m.id;
      setActiveSeatStickers((prev) => ({
        ...prev,
        [uid]: { url, id: msgId },
      }));
      if (stickerTimersRef.current[uid]) {
        window.clearTimeout(stickerTimersRef.current[uid]);
      }
      stickerTimersRef.current[uid] = window.setTimeout(() => {
        setActiveSeatStickers((prev) =>
          prev[uid]?.id === msgId ? Object.fromEntries(Object.entries(prev).filter(([k]) => k !== uid)) : prev
        );
        delete stickerTimersRef.current[uid];
      }, 3000);
    }
  }, [messages, room.id]);

  // Display incoming targeted animated smileys on the recipient's avatar frame for 3.5 seconds
  useEffect(() => {
    const smileyMsgs = messages.filter((m) => Boolean(m.smileyId));
    if (!smileyInitDoneRef.current) {
      smileyInitDoneRef.current = true;
      for (const m of smileyMsgs) {
        seenSmileyIdsRef.current.add(m.id);
      }
      return;
    }

    for (const m of smileyMsgs) {
      if (seenSmileyIdsRef.current.has(m.id)) continue;
      seenSmileyIdsRef.current.add(m.id);
      const item = findAnimatedSmiley(m.smileyId);
      if (!item) continue;
      const targetUid = m.recipientId || m.senderId;
      const msgId = m.id;
      setActiveSeatSmileys((prev) => ({
        ...prev,
        [targetUid]: {
          id: msgId,
          emoji: item.emoji,
          animClass: item.animClass,
          glowHex: item.glowHex,
          label: item.label,
        },
      }));
      if (smileyTimersRef.current[targetUid]) {
        window.clearTimeout(smileyTimersRef.current[targetUid]);
      }
      smileyTimersRef.current[targetUid] = window.setTimeout(() => {
        setActiveSeatSmileys((prev) =>
          prev[targetUid]?.id === msgId
            ? Object.fromEntries(Object.entries(prev).filter(([k]) => k !== targetUid))
            : prev
        );
        delete smileyTimersRef.current[targetUid];
      }, 3500);
    }
  }, [messages, room.id]);

  useEffect(() => {
    return () => {
      if (entryTimerRef.current) {
        window.clearTimeout(entryTimerRef.current);
        entryTimerRef.current = null;
      }
      Object.values(stickerTimersRef.current).forEach((t) => window.clearTimeout(t));
      stickerTimersRef.current = {};
      Object.values(smileyTimersRef.current).forEach((t) => window.clearTimeout(t));
      smileyTimersRef.current = {};
      void musicStreamCbRef.current?.(null);
      for (const t of musicTracksRef.current) {
        URL.revokeObjectURL(t.url);
      }
      if (musicCtxRef.current) {
        void musicCtxRef.current.close().catch(() => {});
        musicCtxRef.current = null;
      }
    };
  }, []);

  const ensureMusicAudioGraph = () => {
    const audioEl = musicAudioRef.current;
    if (!audioEl) return null;
    if (!musicCtxRef.current) {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        const ctx = new AudioCtxCtor();
        const gain = ctx.createGain();
        gain.gain.value = musicVolume;
        const dest = ctx.createMediaStreamDestination();
        const src = ctx.createMediaElementSource(audioEl);
        src.connect(gain);
        gain.connect(ctx.destination);
        gain.connect(dest);
        musicCtxRef.current = ctx;
        musicGainRef.current = gain;
        musicDestRef.current = dest;
        musicSourceReadyRef.current = true;
      }
    }
    if (musicCtxRef.current && musicCtxRef.current.state === 'suspended') {
      void musicCtxRef.current.resume().catch(() => {});
    }
    return musicDestRef.current?.stream.getAudioTracks()[0] ?? null;
  };

  useEffect(() => {
    const effectiveVolume = giftPreferences.sfxMuted ? 0 : musicVolume;
    if (musicGainRef.current) {
      musicGainRef.current.gain.value = effectiveVolume;
    }
    if (musicAudioRef.current) {
      musicAudioRef.current.muted = giftPreferences.sfxMuted;
      musicAudioRef.current.volume = effectiveVolume;
    }
  }, [musicVolume, giftPreferences.sfxMuted]);

  // Automatically stop & unpublish music if speaker leaves the mic
  useEffect(() => {
    if (!mySeat && (musicPlaying || showMusicModal)) {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
      }
      setMusicPlaying(false);
      setShowMusicModal(false);
      void musicStreamCbRef.current?.(null);
    }
  }, [mySeat, musicPlaying, showMusicModal]);

  const handleMusicAddFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: RoomMusicTrack[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name)) {
        continue;
      }
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      added.push({
        id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        url: URL.createObjectURL(file),
        sizeBytes: file.size,
      });
    }
    if (added.length === 0) return;
    const shouldAutoPlay = musicIndex < 0;
    setMusicTracks((prev) => [...prev, ...added]);
    if (shouldAutoPlay) {
      setMusicIndex(0);
      void playMusicTrackObject(added[0]);
    }
  };

  const playMusicTrackObject = async (track: RoomMusicTrack) => {
    const audioEl = musicAudioRef.current;
    if (!audioEl) return;
    if (audioEl.src !== track.url) {
      audioEl.src = track.url;
      audioEl.currentTime = 0;
      setMusicTime(0);
    }
    const streamTrack = ensureMusicAudioGraph();
    try {
      await audioEl.play();
      setMusicPlaying(true);
      if (streamTrack && mySeat) {
        void musicStreamCbRef.current?.(streamTrack);
      }
    } catch {
      setMusicPlaying(false);
    }
  };

  const handleMusicPlayIndex = (idx: number) => {
    const track = musicTracks[idx];
    if (!track) return;
    if (idx === musicIndex && musicPlaying) {
      musicAudioRef.current?.pause();
      setMusicPlaying(false);
      void musicStreamCbRef.current?.(null);
      return;
    }
    setMusicIndex(idx);
    void playMusicTrackObject(track);
  };

  const handleMusicTogglePlayPause = () => {
    if (musicTracks.length === 0) return;
    if (musicPlaying) {
      musicAudioRef.current?.pause();
      setMusicPlaying(false);
      void musicStreamCbRef.current?.(null);
      return;
    }
    const targetIdx = musicIndex >= 0 && musicIndex < musicTracks.length ? musicIndex : 0;
    setMusicIndex(targetIdx);
    void playMusicTrackObject(musicTracks[targetIdx]);
  };

  const handleMusicStop = () => {
    const audioEl = musicAudioRef.current;
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    setMusicTime(0);
    setMusicPlaying(false);
    void musicStreamCbRef.current?.(null);
  };

  const handleMusicPrev = () => {
    if (musicTracks.length === 0) return;
    const nextIdx = musicIndex <= 0 ? musicTracks.length - 1 : musicIndex - 1;
    setMusicIndex(nextIdx);
    void playMusicTrackObject(musicTracks[nextIdx]);
  };

  const handleMusicNext = () => {
    if (musicTracks.length === 0) return;
    const nextIdx = (musicIndex + 1) % musicTracks.length;
    setMusicIndex(nextIdx);
    void playMusicTrackObject(musicTracks[nextIdx]);
  };

  const handleMusicSeek = (timeSec: number) => {
    if (musicAudioRef.current) {
      musicAudioRef.current.currentTime = timeSec;
      setMusicTime(timeSec);
    }
  };

  const handleMusicRemoveTrack = (id: string) => {
    setMusicTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx < 0) return prev;
      URL.revokeObjectURL(prev[idx].url);
      const next = prev.filter((t) => t.id !== id);
      if (idx === musicIndex) {
        handleMusicStop();
        setMusicIndex(next.length > 0 ? Math.min(idx, next.length - 1) : -1);
      } else if (idx < musicIndex) {
        setMusicIndex((m) => Math.max(0, m - 1));
      }
      return next;
    });
  };

  const handleMusicClearAll = () => {
    handleMusicStop();
    for (const t of musicTracks) {
      URL.revokeObjectURL(t.url);
    }
    setMusicTracks([]);
    setMusicIndex(-1);
  };

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, room.id]);

  const levelProgress = calculateRoomLevelFromXp(room.roomXp ?? 0);
  const micAccessMode = room.micAccessMode ?? 'open';
  const maxListenersAllowed = room.maxListeners ?? levelProgress.maxListenersAllowed;

  useEffect(() => {
    setEditTitle(room.title);
    setEditCategory(room.category);
    setEditDescription(room.description);
    setEditPrivacy(room.privacy ?? 'public');
    setEditLanguage(room.language ?? 'ar');
    setEditMaxSeats(room.maxSeats);
    setEditMicLayout(room.micLayout ?? 'default');
    setEditMicAccessMode(room.micAccessMode ?? 'open');
    setEditCoverImage(room.coverImage || '');
    setAnnouncementDraft(room.announcement || '');
  }, [room]);

  useEffect(() => {
    const defaultCoOwner = MOD_PERMISSION_LABELS.map((p) => p.id);
    const defaultMod: ModeratorPermission[] = [
      'mute_speakers',
      'kick_users',
      'lock_seats',
      'manage_mic_requests',
      'manage_messages',
    ];
    setRankPermsDraft(
      selectedRankForPerms === 'co_owner'
        ? room.rolePermissions?.co_owner ?? defaultCoOwner
        : room.rolePermissions?.moderator ?? defaultMod
    );
    setRankPermsMsg('');
  }, [selectedRankForPerms, room.rolePermissions]);

  const handleStartReply = (msg: RoomMessage) => {
    setReplyingTo(msg);
    window.requestAnimationFrame(() => {
      chatInputRef.current?.focus();
    });
  };

  const handleMentionUser = (displayName: string) => {
    const cleanName = displayName.trim();
    if (!cleanName) return;
    const token = `@${cleanName}`;
    setChatText((prev) => {
      if (!prev.trim()) return `${token} `;
      const sep = /\s$/.test(prev) ? '' : ' ';
      return `${prev}${sep}${token} `;
    });
    window.requestAnimationFrame(() => {
      const input = chatInputRef.current;
      if (input) {
        input.focus();
        const len = input.value.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          // Ignore selection errors on unsupported inputs
        }
      }
    });
  };

  const openUserQuickMenu = (target: RoomUserQuickAction) => {
    if (!target.uid) return;
    setSelectedUserCard(target);
  };

  const mentionCandidates = (() => {
    const byUid = new Map<
      string,
      { uid: string; displayName: string; avatarUrl: string; avatarFrame?: string; isPrimaryOwner?: boolean; source: 'room' | 'friend' }
    >();
    for (const member of roomMembersList) {
      if (!member.uid || member.uid === currentUser.uid || !member.displayName.trim()) continue;
      byUid.set(member.uid, {
        uid: member.uid,
        displayName: member.displayName.trim(),
        avatarUrl: member.avatarUrl,
        avatarFrame: member.avatarFrame,
        isPrimaryOwner: member.isPrimaryOwner,
        source: 'room',
      });
    }
    for (const f of friends) {
      if (!f.uid || f.uid === currentUser.uid || !f.displayName.trim()) continue;
      if (byUid.has(f.uid)) continue;
      byUid.set(f.uid, {
        uid: f.uid,
        displayName: f.displayName.trim(),
        avatarUrl: f.avatarUrl,
        avatarFrame: f.equippedAvatarFrame,
        isPrimaryOwner: f.isPrimaryOwner,
        source: 'friend',
      });
    }
    const q = mentionQuery.trim().toLowerCase();
    const list = Array.from(byUid.values());
    if (!q) return list.slice(0, 12);
    return list.filter((item) => item.displayName.toLowerCase().includes(q)).slice(0, 12);
  })();

  const handleInsertMentionCandidate = (displayName: string) => {
    const cleanName = displayName.trim();
    if (!cleanName) return;
    setChatText((prev) => {
      const updated = prev.replace(/(?:^|\s)@([^\s@]*)$/, (match) => {
        const leadingSpace = match.startsWith(' ') || match.startsWith('\t') ? match[0] : '';
        return `${leadingSpace}@${cleanName} `;
      });
      if (updated !== prev) return updated;
      if (!prev.trim()) return `@${cleanName} `;
      const sep = /\s$/.test(prev) ? '' : ' ';
      return `${prev}${sep}@${cleanName} `;
    });
    setShowMentionPicker(false);
    setMentionQuery('');
    window.requestAnimationFrame(() => {
      const input = chatInputRef.current;
      if (input) {
        input.focus();
        const len = input.value.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          // Ignore selection errors on unsupported inputs
        }
      }
    });
  };

  const handleChatTextChange = (nextValue: string) => {
    setChatText(nextValue);
    const match = nextValue.match(/(?:^|\s)@([^\s@]*)$/);
    if (match) {
      setMentionQuery(match[1] ?? '');
      setShowMentionPicker(true);
    } else if (showMentionPicker && !nextValue.includes('@')) {
      setShowMentionPicker(false);
      setMentionQuery('');
    }
  };

  const topSupporters = (() => {
    const totals = new Map<
      string,
      { uid: string; name: string; avatar: string; avatarFrame?: string; isPrimaryOwner?: boolean; coins: number }
    >();
    for (const msg of messages) {
      if (msg.type !== 'gift') continue;
      const giftInfo = resolveGiftChatMessageDisplay(msg, room, giftCatalog);
      const amount = giftInfo.coins > 0 ? giftInfo.coins : 0;
      if (amount <= 0) continue;
      const existing = totals.get(msg.senderId);
      if (existing) {
        existing.coins += amount;
        if (!existing.avatar && giftInfo.senderAvatar) existing.avatar = giftInfo.senderAvatar;
      } else {
        totals.set(msg.senderId, {
          uid: msg.senderId,
          name: giftInfo.senderName,
          avatar: giftInfo.senderAvatar || '',
          avatarFrame:
            msg.senderId === currentUser.uid
              ? currentUser.equippedAvatarFrame || giftInfo.senderAvatarFrame
              : giftInfo.senderAvatarFrame,
          isPrimaryOwner: giftInfo.senderIsPrimaryOwner,
          coins: amount,
        });
      }
    }
    return Array.from(totals.values())
      .sort((a, b) => b.coins - a.coins)
      .slice(0, 10);
  })();

  const renderChatTextWithMentions = (text: string) => {
    if (!text.includes('@')) return text;
    const knownNames = Array.from(
      new Set(
        [
          currentUser.displayName,
          room.hostName,
          ...room.seats.filter((s) => s.occupiedByUid).map((s) => s.displayName),
          ...(room.members ?? []).map((m) => m.displayName),
          ...friends.map((f) => f.displayName),
        ]
          .map((n) => (n || '').trim())
          .filter(Boolean)
      )
    ).sort((a, b) => b.length - a.length);

    const escapeReg = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameGroup = knownNames.map(escapeReg).join('|');
    const pattern = nameGroup
      ? new RegExp(`(@(?:${nameGroup})|@[^\\s@]+)`, 'g')
      : /(@[^\s@]+)/g;

    const parts = text.split(pattern);
    const myMention = `@${currentUser.displayName.trim()}`;

    return parts.map((part, idx) => {
      if (!part.startsWith('@')) return part;
      const isMe = myMention.length > 1 && part === myMention;
      return (
        <span
          key={idx}
          dir="auto"
          className={`inline-block rounded-md px-1 font-extrabold ${
            isMe
              ? 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-300/45'
              : 'bg-amber-300/12 text-[#fde68a]'
          }`}
        >
          {part}
        </span>
      );
    });
  };

  const handleScrollToMessage = (messageId: string) => {
    const target = chatScrollRef.current?.querySelector(`[data-message-id="${messageId}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleChatImageSelected = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setChatMediaError('يُسمح بصور PNG أو JPG أو WebP أو GIF فقط.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setChatMediaError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    setChatMediaError('');
    setUploadingChatImage(true);
    try {
      const res = await uploadUserImageApi(currentUser.uid, file, 'chat');
      setPendingChatImage({ url: res.url, name: file.name || 'صورة' });
      window.requestAnimationFrame(() => {
        chatInputRef.current?.focus();
      });
    } catch (err) {
      setChatMediaError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setUploadingChatImage(false);
    }
  };

  const handleRoomCoverSelected = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setSettingsError('يُسمح بصور PNG أو JPG أو WebP أو GIF فقط.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSettingsError('حجم صورة الغرفة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    setSettingsError('');
    setUploadingRoomCover(true);
    try {
      const [res, bytes] = await Promise.all([
        uploadUserImageApi(currentUser.uid, file, 'room'),
        file.arrayBuffer(),
      ]);
      await saveMediaBlobBackup(res.url, file.type, bytes);
      setEditCoverImage(res.url);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'تعذر رفع صورة الغرفة.');
    } finally {
      setUploadingRoomCover(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed && !pendingChatImage) return;
    onSendMessage(
      trimmed || 'صورة',
      replyingTo ? buildReplyTarget(replyingTo) : undefined,
      pendingChatImage?.url
    );
    setChatText('');
    setPendingChatImage(null);
    setChatMediaError('');
    setReplyingTo(null);
    setShowEmojiPicker(false);
    setShowMentionPicker(false);
    setMentionQuery('');
  };

  const triggerReaction = (emoji: string) => {
    const id = `react_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const offsetPx = Math.round((Math.random() - 0.5) * 110);
    setFloatingReactions((prev) => [...prev.slice(-10), { id, emoji, offsetPx }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, 2200);
  };

  const displayAndPlaySoundEvent = (ev: SoundboardPlayEvent) => {
    if (!SHOW_ROOM_SOUNDBOARD) return;
    roomSoundboardEngine.play(ev.soundId, {
      muted: giftPreferences.sfxMuted,
      audioUrl: ev.audioUrl,
    });
    setPlayingSoundId(ev.soundId);
    setActiveSoundBanner(ev);
    if (soundPadTimerRef.current) window.clearTimeout(soundPadTimerRef.current);
    soundPadTimerRef.current = window.setTimeout(() => setPlayingSoundId(null), 1800);
    if (soundBannerTimerRef.current) window.clearTimeout(soundBannerTimerRef.current);
    soundBannerTimerRef.current = window.setTimeout(() => setActiveSoundBanner(null), 2600);
    if (ev.category === 'applause') {
      triggerReaction('👏');
    } else if (ev.category === 'welcome') {
      triggerReaction('✨');
    } else if (ev.emoji) {
      triggerReaction(ev.emoji);
    }
  };

  useEffect(() => {
    if (!SHOW_ROOM_SOUNDBOARD) return;
    if (!latestSoundboardEvent) return;
    if (seenSoundPlayIdsRef.current.has(latestSoundboardEvent.playId)) return;
    seenSoundPlayIdsRef.current.add(latestSoundboardEvent.playId);
    if (seenSoundPlayIdsRef.current.size > 120) {
      const oldest = seenSoundPlayIdsRef.current.values().next().value;
      if (oldest) seenSoundPlayIdsRef.current.delete(oldest);
    }
    displayAndPlaySoundEvent(latestSoundboardEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestSoundboardEvent]);

  useEffect(() => {
    return () => {
      if (soundBannerTimerRef.current) window.clearTimeout(soundBannerTimerRef.current);
      if (soundPadTimerRef.current) window.clearTimeout(soundPadTimerRef.current);
    };
  }, []);

  const handleTriggerSoundboard = (item: {
    soundId: string;
    label: string;
    emoji: string;
    category: SoundboardCategory;
    audioUrl?: string;
  }) => {
    const playId = `sbp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    seenSoundPlayIdsRef.current.add(playId);
    displayAndPlaySoundEvent({
      playId,
      roomId: room.id,
      soundId: item.soundId,
      label: item.label,
      emoji: item.emoji,
      category: item.category,
      senderUid: currentUser.uid,
      senderName: currentUser.displayName,
      senderAvatar: currentUser.avatarUrl,
      audioUrl: item.audioUrl,
      createdAt: Date.now(),
    });
    onPlaySoundboard?.({
      playId,
      soundId: item.soundId,
      label: item.label,
      emoji: item.emoji,
      category: item.category,
      audioUrl: item.audioUrl,
    });
  };

  const hasFriendshipWith = (uid: string) =>
    friendships.some(
      (f) => f.status !== 'declined' && f.participants.includes(currentUser.uid) && f.participants.includes(uid)
    );

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    const res = await onUpdateRoomSettings({
      title: editTitle,
      category: editCategory,
      description: editDescription,
      privacy: editPrivacy,
      password: editPassword || undefined,
      language: editLanguage,
      maxSeats: editMaxSeats,
      micLayout: editMicLayout,
      micAccessMode: editMicAccessMode,
      coverImage: editCoverImage,
    });
    if (!res.ok) {
      setSettingsError(res.error || 'تعذر حفظ التعديلات.');
      return;
    }
    setShowSettingsModal(false);
  };

  const compactSeats = room.maxSeats > 8;
  const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const safeCustomCover = sanitizeDisplayMediaUrl(room.coverImage);
  // Room cover photo is strictly for the room identity thumbnail/cards (never overrides the room stage wallpaper!)
  const roomCoverUrl = safeCustomCover || activeTheme.imageUrl;
  const stageBackdropUrl = activeTheme.imageUrl;
  // Keep unused props acknowledged cleanly while voice-connection pill is hidden
  void AUDIO_STATUS_BADGES;
  void LiveEqBars;
  void audioStatus;
  void audioChannelJoined;
  void connectedAudioPeersCount;
  void onToggleAudioChannel;
  void WifiOff;

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-[#060410]"
      data-testid="voice-room-stage"
    >
      {/* Unified Seamless Room Background across header, mics, announcement, and chat */}
      {activeTheme.isAnimated && activeTheme.animatedVariant ? (
        <AnimatedRoomBackground variant={activeTheme.animatedVariant} />
      ) : stageBackdropUrl ? (
        <img
          src={stageBackdropUrl}
          alt=""
          data-testid="room-stage-backdrop-img"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: activeTheme.gradientCss,
          opacity: activeTheme.isAnimated || stageBackdropUrl ? 0.3 : 1,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,5,18,0.44)_0%,rgba(8,5,18,0.34)_38%,rgba(6,4,16,0.52)_72%,rgba(5,3,13,0.74)_100%)]"
      />

      {/* Floating Reactions Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-28 z-20 flex justify-center overflow-visible"
      >
        {floatingReactions.map((r) => (
          <span
            key={r.id}
            style={{ marginRight: `${r.offsetPx}px` }}
            className="animate-float-reaction absolute text-2xl select-none drop-shadow-lg"
          >
            {r.emoji}
          </span>
        ))}
      </div>

      {/* Global Royal Gift Announcement Marquee (visible across all rooms) */}
      {royalGiftBanner && (
        <button
          type="button"
          data-testid="global-royal-gift-banner"
          onClick={() => onClickRoyalGiftBanner?.(royalGiftBanner)}
          className="royal-gift-marquee-wrap relative z-[55] flex h-9 w-full shrink-0 items-center overflow-hidden border-b border-amber-300/60 bg-gradient-to-l from-[#3c125e]/95 via-[#7c2d12]/95 to-[#3c125e]/95 px-2 text-right shadow-[0_6px_18px_rgba(0,0,0,0.55)] backdrop-blur-md transition-opacity hover:opacity-95 active:opacity-90"
        >
          <span className="pointer-events-none z-10 ml-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-200/70 bg-amber-400/25 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.65)]">
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="royal-gift-marquee-track gap-2 whitespace-nowrap text-[11px] font-black text-amber-50">
              {royalGiftBanner.giftImageUrl && (
                <img
                  src={royalGiftBanner.giftImageUrl}
                  alt=""
                  className="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-amber-300/70"
                />
              )}
              <span className="text-amber-300">{royalGiftBanner.senderName}</span>
              <span className="text-amber-50/90">أرسل هدية ملكية</span>
              <span className="rounded-full bg-amber-400/25 px-1.5 py-0.5 text-[10px] text-amber-200">
                {royalGiftBanner.giftName}
                {royalGiftBanner.quantity > 1 ? ` ×${royalGiftBanner.quantity}` : ''}
              </span>
              <span className="text-amber-50/90">إلى</span>
              <span className="text-rose-200">{royalGiftBanner.recipientName}</span>
              <span className="text-purple-200/90">
                في غرفة «{royalGiftBanner.roomTitle}» — اضغط للانضمام
              </span>
            </div>
          </div>
        </button>
      )}

      {/* Fixed Top Room Header (single clean row: Room Image + Name + Level, Invite, Settings, Report, Leave) */}
      <header className="relative z-[40] shrink-0 bg-gradient-to-b from-[#0b0419]/62 via-[#0b0419]/28 to-transparent px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={onBackToLobby}
              aria-label="العودة إلى قائمة الغرف مع استمرار الاستماع"
              className="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-amber-100/90 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setShowRoomInfoModal(true)}
              data-testid="room-header-info-btn"
              aria-label={`معلومات غرفة ${room.title}`}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl py-0.5 pl-1 text-right transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-[#e5ba56]/65 bg-[#1b0b38] shadow-[0_0_12px_rgba(235,186,78,0.28)]">
                {roomCoverUrl ? (
                  <img
                    src={roomCoverUrl}
                    alt={room.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center"
                    style={{ background: activeTheme.gradientCss }}
                  >
                    <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <div className="room-title-marquee-wrap min-w-0 max-w-[130px] overflow-hidden sm:max-w-[190px]">
                    <h1 className="sr-only">{room.title}</h1>
                    <div
                      aria-hidden="true"
                      className="room-title-marquee-track font-display text-[13px] font-extrabold leading-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
                    >
                      <span className="whitespace-nowrap pl-6">{room.title}</span>
                      <span className="whitespace-nowrap pl-6">{room.title}</span>
                    </div>
                  </div>
                  {room.isLiveBroadcast && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-400/75 bg-rose-500/20 px-1.5 py-[2px] text-[9px] font-bold leading-none text-rose-100">
                      <Radio className="h-2.5 w-2.5 text-rose-300" aria-hidden="true" />
                      مباشر
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold">
                  <span className="inline-flex items-center gap-0.5 font-mono-num text-[#fde68a]">
                    <Sparkles className="h-2.5 w-2.5 text-[#f4d16c]" aria-hidden="true" />
                    Lv.{levelProgress.level}
                  </span>
                </div>
              </div>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMembersTab('members');
                setShowMembersModal(true);
              }}
              aria-label={`الأعضاء المتواجدون (${roomMembersList.length})`}
              title="الأعضاء المتواجدون"
              data-testid="room-header-members-btn"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-[#1c0f33]/85 px-2.5 text-[11px] font-bold text-slate-100 backdrop-blur-md transition-colors hover:border-[#e5ba56]/60 hover:bg-[#2a154b]"
            >
              <Users className="h-3.5 w-3.5 text-[#f4d16c]" aria-hidden="true" />
              <span className="font-mono-num">{roomMembersList.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              aria-label="دعوة صديق"
              title="دعوة صديق"
              data-testid="room-header-invite-btn"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-[#1c0f33]/80 text-[#f4d16c] backdrop-blur-md transition-colors hover:border-[#e5ba56]/55 hover:bg-[#2a154b]"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {canEditRoom && (
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                aria-label="إعدادات الغرفة"
                title="إعدادات الغرفة"
                data-testid="room-settings-btn"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-[#1c0f33]/80 text-slate-200 backdrop-blur-md transition-colors hover:border-[#e5ba56]/55 hover:bg-[#2a154b]"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setReportModal({
                  targetType: 'room',
                  targetId: room.id,
                  targetLabel: room.title,
                })
              }
              aria-label="الإبلاغ عن الغرفة"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-[#1c0f33]/80 text-slate-200/85 backdrop-blur-md transition-colors hover:border-white/25 hover:bg-[#2a154b]"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              data-testid="leave-room-btn"
              className="inline-flex h-8 items-center whitespace-nowrap rounded-full border border-[#b983f5]/45 bg-gradient-to-b from-[#602ba3]/92 to-[#3b186b]/95 px-3 text-[11px] font-bold text-white shadow-[0_2px_12px_rgba(88,28,135,0.45)] backdrop-blur-md transition-all hover:brightness-110"
            >
              مغادرة
            </button>
          </div>
        </div>
      </header>

      {/* Shared room body: seamless transparent mic stage stacked cleanly above scrollable chat */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Transparent Mic Pedestals Stage floating seamlessly over the unified room background */}
        <section
          aria-label="منصة المتحدثين"
          data-testid="isolated-mics-stage"
          className="relative z-[20] shrink-0 border-b border-[#e5ba56]/18 bg-transparent px-3 pt-1.5 pb-2"
        >
          {(() => {
            const renderSeatTile = (seat: RoomSeat) => {
              const isOccupied = Boolean(seat.occupiedByUid);
              const isMine = seat.occupiedByUid === currentUser.uid;
              const speakingActive = isMine
                ? !seat.isMuted && isMicSpeaking
                : Boolean(seat.isSpeaking && !seat.isMuted);
              const seatFrameId = isMine
                ? resolveEffectiveAvatarFrame(currentUser) || seat.avatarFrame
                : resolveEffectiveAvatarFrame(seat);
              const isTempFrame = Boolean(
                (isMine ? currentUser.tempAvatarFrameExpiresAt : seat.tempAvatarFrameExpiresAt) &&
                  (isMine ? currentUser.tempAvatarFrameExpiresAt! : seat.tempAvatarFrameExpiresAt!) >
                    Date.now()
              );

              if (isOccupied) {
                return (
                  <div
                    key={seat.seatIndex}
                    data-testid={`mic-seat-${seat.seatIndex}`}
                    className="flex flex-col items-center bg-transparent text-center"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSpeaker(seat)}
                      aria-label={`خيارات المتحدث ${seat.displayName}`}
                      className="pointer-events-auto group relative flex flex-col items-center rounded-full focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <div
                        data-throw-target-uid={seat.occupiedByUid}
                        className={`relative flex ${compactSeats ? 'h-[46px] w-[46px]' : 'h-[52px] w-[52px]'} aspect-square items-center justify-center rounded-full ${
                          speakingActive
                            ? 'shadow-[0_0_22px_rgba(245,196,76,0.52)]'
                            : 'shadow-[0_0_16px_rgba(229,186,86,0.24)]'
                        }`}
                      >
                        {!seatFrameId && (
                          <MicSeatFiligreeFrame active={speakingActive || Boolean(seat.isPrimaryOwner)} />
                        )}
                        <div
                          className={`relative h-full w-full rounded-full ${
                            seatFrameId ? '' : 'overflow-hidden ring-1 ring-[#e5ba56]/60'
                          }`}
                        >
                          <Avatar
                            src={seat.avatarUrl}
                            name={seat.displayName}
                            size={compactSeats ? 'sm' : 'md'}
                            isSpeaking={speakingActive}
                            isPrimaryOwner={Boolean(seat.isPrimaryOwner)}
                            showOwnerBadge={false}
                            avatarFrameId={seatFrameId}
                            fill
                          />
                        </div>

                        {activeSeatStickers[seat.occupiedByUid!] && (
                          <img
                            key={activeSeatStickers[seat.occupiedByUid!].id}
                            src={activeSeatStickers[seat.occupiedByUid!].url}
                            alt="ملصق"
                            data-testid={`seat-sticker-overlay-${seat.seatIndex}`}
                            decoding="async"
                            className="anim-seat-sticker pointer-events-none absolute left-1/2 top-1/2 z-30 h-[126%] w-[126%] max-w-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                          />
                        )}
                        <PinnedThrowBadge
                          pinned={pinnedThrowsByUid[seat.occupiedByUid!] ?? null}
                          size={compactSeats ? 'xs' : 'sm'}
                          className="-left-2.5 top-1/2 -translate-y-1/2"
                        />

                        {activeSeatSmileys[seat.occupiedByUid!] && (() => {
                          const sInfo = activeSeatSmileys[seat.occupiedByUid!];
                          return (
                            <div
                              key={sInfo.id}
                              data-testid={`seat-smiley-overlay-${seat.seatIndex}`}
                              style={{
                                boxShadow: `0 0 22px ${sInfo.glowHex}, inset 0 0 12px ${sInfo.glowHex}88`,
                                borderColor: sInfo.glowHex,
                              }}
                              className="anim-seat-smiley-wrap pointer-events-none absolute left-1/2 top-1/2 z-[32] flex h-[112%] w-[112%] items-center justify-center rounded-full border-2 bg-[#0d051f]/45 backdrop-blur-[1px]"
                            >
                              <span
                                className={`${sInfo.animClass} select-none leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)] ${
                                  compactSeats ? 'text-[30px]' : 'text-[38px]'
                                }`}
                              >
                                {sInfo.emoji}
                              </span>
                            </div>
                          );
                        })()}

                        {(() => {
                          const seatMemberRole =
                            savedMembersByUid.get(seat.occupiedByUid)?.role ?? seat.roomRole;
                          if (seat.isPrimaryOwner) {
                            return (
                              <span
                                title="المالك الرئيسي للمنصة"
                                className="absolute -top-2 right-0 z-10 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#090514] shadow-[0_0_8px_rgba(245,158,11,0.75)]"
                              >
                                <OwnerCrestSvg className="h-4 w-4" />
                              </span>
                            );
                          }
                          if (seat.isHost) {
                            return (
                              <span
                                title="مدير الروم"
                                className="absolute -top-1.5 right-0 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[#07090F]/90 text-amber-400 shadow"
                              >
                                <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                              </span>
                            );
                          }
                          if (seatMemberRole === 'co_owner') {
                            return (
                              <span
                                title="نائب مدير"
                                className="absolute -top-1.5 right-0 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-fuchsia-300/60 bg-fuchsia-950/95 text-fuchsia-300 shadow"
                              >
                                <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                              </span>
                            );
                          }
                          if (seat.isModerator || seatMemberRole === 'moderator') {
                            return (
                              <span
                                title="مشرف"
                                className="absolute -top-1.5 right-0 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-violet-950/95 text-violet-300 shadow"
                              >
                                <Shield className="h-2.5 w-2.5" aria-hidden="true" />
                              </span>
                            );
                          }
                          if (seatMemberRole === 'vip_member') {
                            return (
                              <span
                                title="عضو مميز"
                                className="absolute -top-1.5 right-0 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-cyan-300/60 bg-cyan-950/95 text-cyan-300 shadow"
                              >
                                <Star className="h-2.5 w-2.5 fill-cyan-300/70" aria-hidden="true" />
                              </span>
                            );
                          }
                          return null;
                        })()}

                        {seat.audioStatus === 'connected' && (
                          <span
                            title="متصل بالصوت"
                            className="absolute top-0 left-0 z-10 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#070512]"
                          />
                        )}
                        {isTempFrame && (
                          <span
                            title="إطار هدية مؤقت (3 دقائق)"
                            className="absolute -bottom-1 left-1/2 z-20 -translate-x-1/2 rounded-full border border-amber-300/60 bg-[#140a2a]/95 px-1 text-[7.5px] font-black leading-tight text-amber-300 shadow"
                          >
                            3د
                          </span>
                        )}

                        <span
                          className={`absolute bottom-0 left-0 z-10 flex h-4 w-4 items-center justify-center rounded-full shadow ${
                            seat.isMuted
                              ? 'bg-rose-950/90 text-rose-300'
                              : 'bg-emerald-950/90 text-emerald-300'
                          }`}
                        >
                          {seat.isMuted ? (
                            <MicOff className="h-2.5 w-2.5" aria-hidden="true" />
                          ) : (
                            <Mic className="h-2.5 w-2.5" aria-hidden="true" />
                          )}
                        </span>
                      </div>

                      <span className="mt-2 flex max-w-[78px] items-center justify-center gap-0.5 text-[10.5px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                        <UserVerifyBadge badgeId={seat.verifyBadge} size="xs" />
                        <span className="truncate">{seat.displayName}</span>
                      </span>
                      {(() => {
                        const role =
                          savedMembersByUid.get(seat.occupiedByUid)?.role ?? seat.roomRole;
                        const label = seat.isPrimaryOwner
                          ? 'المالك العام'
                          : seat.isHost
                            ? 'مدير الروم'
                            : role === 'co_owner'
                              ? 'نائب مدير'
                              : role === 'moderator' || seat.isModerator
                                ? 'مشرف'
                                : role === 'vip_member'
                                  ? 'عضو مميز'
                                  : isMine
                                    ? 'أنت'
                                    : '';
                        if (!label) return null;
                        return (
                          <span
                            className={`text-[9.5px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                              seat.isPrimaryOwner
                                ? 'font-extrabold text-amber-200'
                                : 'text-amber-200/90'
                            }`}
                          >
                            {label}
                          </span>
                        );
                      })()}
                    </button>
                  </div>
                );
              }

              const needsRequest =
                !canManageRequests && (seat.isLocked || micAccessMode === 'request_only');
              return (
                <div
                  key={seat.seatIndex}
                  data-testid={`mic-seat-${seat.seatIndex}`}
                  className="relative flex flex-col items-center justify-start bg-transparent text-center"
                >
                  <button
                    type="button"
                    disabled={needsRequest && hasPendingMicRequest}
                    onClick={() => {
                      if (canLockSeats) {
                        setSelectedEmptySeat(seat);
                        return;
                      }
                      if (needsRequest) {
                        if (!hasPendingMicRequest) {
                          void onRequestMic();
                        }
                        return;
                      }
                      onClaimSeat(seat.seatIndex);
                    }}
                    aria-label={
                      needsRequest
                        ? hasPendingMicRequest
                          ? `بانتظار موافقة طلب المايك`
                          : `طلب المايك للمقعد ${seat.seatIndex + 1}`
                        : seat.isLocked
                          ? `المقعد ${seat.seatIndex + 1} مقفل`
                          : `الجلوس في المقعد ${seat.seatIndex + 1}`
                    }
                    className={`pointer-events-auto group flex flex-col items-center rounded-full pt-0.5 transition-transform ${
                      needsRequest && hasPendingMicRequest
                        ? 'cursor-default opacity-80'
                        : 'hover:scale-[1.04]'
                    }`}
                  >
                    <span
                      className={`relative flex ${compactSeats ? 'h-[44px] w-[44px]' : 'h-[50px] w-[50px]'} items-center justify-center rounded-full transition-shadow ${
                        seat.isLocked
                          ? needsRequest && hasPendingMicRequest
                            ? 'border border-amber-400/55 bg-[radial-gradient(circle_at_50%_35%,#352042_0%,#190b28_78%)] shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                            : 'border border-slate-400/35 bg-[radial-gradient(circle_at_50%_35%,#221636_0%,#140b24_78%)] group-hover:border-amber-300/50'
                          : 'border border-[#e5ba56]/65 bg-[radial-gradient(circle_at_50%_32%,#3b1f54_0%,#1e0d35_68%,#130724_100%)] shadow-[0_0_18px_rgba(235,186,78,0.24),inset_0_1px_1px_rgba(255,235,175,0.22)] group-hover:shadow-[0_0_24px_rgba(244,209,108,0.42),inset_0_1px_1px_rgba(255,240,190,0.34)]'
                      }`}
                    >
                      <MicSeatFiligreeFrame locked={seat.isLocked} />
                      {seat.isLocked ? (
                        <Lock
                          className={`h-4 w-4 ${
                            needsRequest && hasPendingMicRequest
                              ? 'text-amber-300'
                              : 'text-slate-300 group-hover:text-amber-200'
                          }`}
                          aria-hidden="true"
                        />
                      ) : (
                        <Mic className="h-4.5 w-4.5 text-[#f4d16c] drop-shadow-[0_0_6px_rgba(244,209,108,0.4)] transition-transform group-hover:scale-105 group-hover:text-[#fde68a]" aria-hidden="true" />
                      )}
                    </span>
                    <span className="mt-2 text-[10px] font-semibold text-slate-100/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                      {seat.isLocked
                        ? needsRequest && hasPendingMicRequest
                          ? 'تم الطلب'
                          : 'مقفل'
                        : needsRequest && hasPendingMicRequest
                          ? 'تم الطلب'
                          : `مقعد ${seat.seatIndex + 1}`}
                    </span>
                  </button>
                </div>
              );
            };

            if (room.seats.length === 0) {
              return (
                <div
                  data-testid="room-mics-locked-banner"
                  className="mx-auto flex max-w-[360px] flex-col items-center gap-1.5 rounded-2xl border border-amber-300/30 bg-[#1a0b33]/75 px-4 py-3 text-center backdrop-blur-sm"
                >
                  <div className="flex items-center gap-1.5 text-amber-200">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span className="text-xs font-black">
                      المايكات تفتح عند مستوى الغرفة {MIN_LEVEL_FOR_MICS}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-purple-200/85">
                    المستوى الحالي <strong className="font-mono-num text-amber-200">{levelProgress.level}</strong> — تبدأ بـ 4 مايكات وتصل إلى 12 مايك
                  </p>
                </div>
              );
            }

            const activePkEvent =
              activeEvent && activeEvent.type === 'pk' && activeEvent.status === 'playing'
                ? activeEvent
                : null;

            if (activePkEvent) {
              const compA = activePkEvent.competitorA;
              const compB = activePkEvent.competitorB;
              const otherSeats = room.seats.filter(
                (s) =>
                  !s.occupiedByUid ||
                  (s.occupiedByUid !== compA.uid && s.occupiedByUid !== compB.uid)
              );
              return (
                <div className="space-y-2.5" data-testid="room-mics-pk-layout">
                  <div className="mx-auto flex max-w-[320px] items-center justify-between gap-2 rounded-2xl border border-amber-300/30 bg-[#170930]/65 px-3 py-2">
                    {[compA, compB].map((comp, idx) => (
                      <div key={comp.uid} className="contents">
                        <button
                          type="button"
                          onClick={() => onOpenGiftDrawer(comp.uid)}
                          className="flex flex-1 flex-col items-center gap-1 text-center"
                        >
                          <div
                            data-throw-target-uid={comp.uid}
                            className={`relative flex h-[54px] w-[54px] items-center justify-center rounded-full ring-2 ${
                              idx === 0 ? 'ring-amber-300/85 shadow-[0_0_16px_rgba(251,191,36,0.45)]' : 'ring-rose-400/85 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                            }`}
                          >
                            <Avatar
                              src={comp.avatarUrl}
                              name={comp.displayName}
                              size="md"
                              avatarFrameId={comp.avatarFrame}
                              fill
                            />
                            <PinnedThrowBadge
                              pinned={pinnedThrowsByUid[comp.uid] ?? null}
                              size="sm"
                              className="-left-2.5 top-1/2 -translate-y-1/2"
                            />
                          </div>
                          <span className="max-w-[84px] truncate text-[10.5px] font-black text-white">
                            {comp.displayName}
                          </span>
                          <span className="font-mono-num text-[10px] font-extrabold text-amber-200">
                            {comp.score.toLocaleString('en-US')}
                          </span>
                        </button>
                        {idx === 0 && (
                          <div className="flex shrink-0 flex-col items-center gap-0.5 px-1">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-200/70 bg-gradient-to-b from-rose-500 to-amber-600 text-[11px] font-black text-white shadow-[0_0_16px_rgba(244,63,94,0.55)]">
                              VS
                            </span>
                            <span className="text-[9px] font-bold text-amber-200/90">تحدي</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="w-full space-y-2 max-h-[160px] overflow-y-auto pt-0.5 pr-0.5">
                    {(() => {
                      const total = otherSeats.length;
                      if (total === 0) return null;
                      const rowCount = total <= 4 ? 1 : total <= 8 ? 2 : Math.ceil(total / 4);
                      const base = Math.floor(total / rowCount);
                      const extra = total % rowCount;
                      const rows: RoomSeat[][] = [];
                      let cursor = 0;
                      for (let r = 0; r < rowCount; r += 1) {
                        const count = base + (r < extra ? 1 : 0);
                        rows.push(otherSeats.slice(cursor, cursor + count));
                        cursor += count;
                      }
                      const colsClass = (n: number) =>
                        n <= 1
                          ? 'grid-cols-1'
                          : n === 2
                            ? 'grid-cols-2'
                            : n === 3
                              ? 'grid-cols-3'
                              : n === 4
                                ? 'grid-cols-4'
                                : 'grid-cols-5';
                      return rows.map((row, rowIdx) => (
                        <div
                          key={`pk-other-row-${rowIdx}`}
                          className={`grid w-full items-start gap-x-2 ${colsClass(row.length)}`}
                        >
                          {row.map(renderSeatTile)}
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              );
            }

            if (room.micLayout === 'two_top_eight_bottom' && room.seats.length > 2) {
              const topSeats = room.seats.slice(0, 2);
              const bottomSeats = room.seats.slice(2);
              const totalBottom = bottomSeats.length;
              const rowCount =
                totalBottom <= 3 ? 1 : totalBottom <= 8 ? 2 : Math.ceil(totalBottom / 4);
              const basePerRow = Math.floor(totalBottom / rowCount);
              const extraSeats = totalBottom % rowCount;
              const bottomRows: RoomSeat[][] = [];
              let cursor = 0;
              for (let r = 0; r < rowCount; r += 1) {
                const count = basePerRow + (r < extraSeats ? 1 : 0);
                bottomRows.push(bottomSeats.slice(cursor, cursor + count));
                cursor += count;
              }
              const colsClass = (n: number) =>
                n <= 1
                  ? 'grid-cols-1'
                  : n === 2
                    ? 'grid-cols-2'
                    : n === 3
                      ? 'grid-cols-3'
                      : n === 4
                        ? 'grid-cols-4'
                        : 'grid-cols-5';
              return (
                <div className="w-full space-y-2" data-testid="room-mics-two-top-layout">
                  <div className="mx-auto flex w-fit items-start justify-center gap-6 pt-0.5">
                    {topSeats.map((seat) => (
                      <div key={seat.seatIndex} className="min-w-[78px]">
                        {renderSeatTile(seat)}
                      </div>
                    ))}
                  </div>
                  <div
                    className={`w-full space-y-2 ${
                      compactSeats ? 'max-h-[164px] overflow-y-auto pr-0.5' : ''
                    }`}
                  >
                    {bottomRows.map((row, rowIdx) => (
                      <div
                        key={`bottom-row-${rowIdx}`}
                        data-testid={`room-mics-bottom-row-${rowIdx}`}
                        className={`grid w-full items-start gap-x-2 ${colsClass(row.length)}`}
                      >
                        {row.map(renderSeatTile)}
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            // Default & grid_4: distribute evenly across full width so no large gap remains on either side
            const allCount = room.seats.length;
            const defaultRowCount =
              allCount <= 4 ? 1 : allCount <= 8 ? 2 : Math.ceil(allCount / 4);
            const defaultBase = Math.floor(allCount / defaultRowCount);
            const defaultExtra = allCount % defaultRowCount;
            const defaultRows: RoomSeat[][] = [];
            let defaultCursor = 0;
            for (let r = 0; r < defaultRowCount; r += 1) {
              const count = defaultBase + (r < defaultExtra ? 1 : 0);
              defaultRows.push(room.seats.slice(defaultCursor, defaultCursor + count));
              defaultCursor += count;
            }
            const defaultColsClass = (n: number) =>
              n <= 1
                ? 'grid-cols-1'
                : n === 2
                  ? 'grid-cols-2'
                  : n === 3
                    ? 'grid-cols-3'
                    : n === 4
                      ? 'grid-cols-4'
                      : 'grid-cols-5';
            return (
              <div
                className={`w-full space-y-2 pt-0.5 ${
                  compactSeats ? 'max-h-[208px] overflow-y-auto pr-0.5' : ''
                }`}
              >
                {defaultRows.map((row, rowIdx) => (
                  <div
                    key={`default-row-${rowIdx}`}
                    className={`grid w-full items-start gap-x-2 ${defaultColsClass(row.length)}`}
                  >
                    {row.map(renderSeatTile)}
                  </div>
                ))}
              </div>
            );
          })()}
        </section>

        {/* Pinned Room Announcement Banner (translucent strip blending with room wallpaper) */}
        {(room.announcement || canEditRoom) && !isGiftShowcaseActive && (
          <div className="relative z-[20] shrink-0 border-b border-[#e5ba56]/18 bg-[#0e0622]/38 px-3 py-1.5 backdrop-blur-sm">
            {showAnnouncementEdit ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={announcementDraft}
                  onChange={(e) => setAnnouncementDraft(e.target.value)}
                  maxLength={200}
                  placeholder="اكتب إعلان الغرفة المثبت..."
                  className="min-h-[32px] flex-1 rounded-lg border border-amber-300/30 bg-[#0A0817] px-2.5 text-[11px] text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateRoomSettings({ announcement: announcementDraft });
                    setShowAnnouncementEdit(false);
                  }}
                  className="luxe-gold-btn min-h-[32px] rounded-lg px-2.5 text-[10px] font-bold"
                >
                  حفظ
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnnouncementEdit(false)}
                  className="min-h-[32px] rounded-lg bg-white/10 px-2 text-[10px] text-slate-200"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-[11.5px] font-medium text-amber-50/95">
                  <Pin className="h-3.5 w-3.5 shrink-0 text-[#f4d16c]" aria-hidden="true" />
                  <p className="truncate">{room.announcement || 'لا يوجد إعلان مثبت حالياً.'}</p>
                </div>
                {canEditRoom && (
                  <button
                    type="button"
                    onClick={() => setShowAnnouncementEdit(true)}
                    className="shrink-0 rounded-full border border-[#b983f5]/45 bg-gradient-to-b from-[#6932b5] to-[#471d84] px-3 py-1 text-[10.5px] font-bold text-white shadow-[0_2px_10px_rgba(88,28,135,0.4)] transition-all hover:brightness-110"
                  >
                    تعديل
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Live In-Room Game Showcase Card (watch or skip directly inside the room interface) */}
        <AnimatePresence initial={false}>
          {activeGame &&
            activeGame.status !== 'finished' &&
            !isGiftShowcaseActive &&
            !isActiveGameDismissed && (() => {
              const amInActiveGame = activeGame.players.some((p) => p.uid === currentUser.uid);
              const gameTitleMap: Record<RoomGameState['gameType'], string> = {
                domino: 'الدومينو 3D',
                snakes_ladders: 'الحية والدرج 3D',
                chess: 'الشطرنج 3D',
                uno: 'أونو 3D',
                tuk_tuk_shove: 'دفرة التكتك',
              };
              const turnPlayer = activeGame.players.find((p) => p.uid === activeGame.currentTurnUid);
              const maxSeats = activeGame.gameType === 'chess' ? 2 : (activeGame.maxPlayers ?? 4);
              return (
                <motion.div
                  key={`live-game-${activeGame.id}`}
                  data-testid="room-live-game-card"
                  initial={{ y: -10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -10, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-[19] shrink-0 border-b border-amber-300/35 bg-[linear-gradient(135deg,#25104b_0%,#180933_60%,#120628_100%)] px-3 py-2 shadow-[0_8px_20px_rgba(4,2,14,0.65)]"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative shrink-0">
                        <GameEmblemSvg
                          type={activeGame.gameType}
                          className="h-10 w-10 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#190935] bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-display text-xs font-black text-amber-100">
                            {gameTitleMap[activeGame.gameType]}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-200">
                            {activeGame.status === 'playing' ? 'مباشر الآن' : 'بانتظار لاعبين'}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center gap-2 text-[10px] text-purple-200/85">
                          <div className="flex -space-x-1.5 space-x-reverse">
                            {activeGame.players.slice(0, 4).map((p) => (
                              <span
                                key={p.uid}
                                className="inline-flex rounded-full ring-1 ring-amber-300/45"
                              >
                                <Avatar
                                  src={p.avatarUrl}
                                  name={p.displayName}
                                  size="xs"
                                  avatarFrameId={p.avatarFrame}
                                />
                              </span>
                            ))}
                          </div>
                          <span className="truncate font-semibold">
                            {activeGame.status === 'waiting'
                              ? `${activeGame.players.length}/${maxSeats} لاعبين`
                              : turnPlayer
                                ? `دور ${turnPlayer.displayName}`
                                : 'مباراة جارية'}
                          </span>
                          {activeGameSpectatorCount > 0 && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-sky-200">
                              <Eye className="h-3 w-3 text-sky-300" aria-hidden="true" />
                              <span className="font-mono-num">{activeGameSpectatorCount}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="room-live-game-watch-btn"
                        onClick={() => {
                          if (onWatchActiveGame) {
                            onWatchActiveGame();
                          } else {
                            onOpenGameModal();
                          }
                        }}
                        className="luxe-gold-btn inline-flex min-h-[32px] items-center gap-1 rounded-xl px-3 text-[11px] font-black shadow-[0_2px_10px_rgba(245,180,50,0.35)] transition-transform active:scale-95"
                      >
                        {amInActiveGame ? (
                          <>
                            <Play className="h-3 w-3" aria-hidden="true" />
                            <span>عودة للعب</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{activeGame.status === 'waiting' ? 'دخول / مشاهدة' : 'مشاهدة'}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="room-live-game-skip-btn"
                        aria-label="تخطي عرض المباراة"
                        onClick={() => onDismissActiveGame?.(activeGame.id)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 text-[10.5px] font-bold text-slate-200 transition-colors hover:bg-white/20 active:scale-95"
                      >
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>تخطي</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })()}
        </AnimatePresence>

        {/* Compact Ongoing Match Return Bar (shown after user skips the live game card) */}
        {activeGame &&
          activeGame.status !== 'finished' &&
          isActiveGameDismissed &&
          !isGiftShowcaseActive && (
            <div className="relative z-[18] flex shrink-0 items-center justify-between border-b border-sky-400/20 bg-[#14072b]/95 px-3 py-1">
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-sky-200/95">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
                <span>مباريات جارية داخل الغرفة</span>
              </span>
              <button
                type="button"
                data-testid="room-ongoing-matches-chip"
                onClick={onOpenGameModal}
                className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-sky-300/40 bg-sky-500/20 px-2.5 text-[10.5px] font-extrabold text-sky-100 transition-colors hover:bg-sky-500/35"
              >
                <Eye className="h-3 w-3 text-sky-300" aria-hidden="true" />
                <span>عودة للمشاهدة</span>
              </button>
            </div>
          )}

        {/* Live 2-Member Gift PK Battle Bar (always visible directly over seamless room stage during round) */}
        {activeEvent && activeEvent.type === 'pk' && !isGiftShowcaseActive && (
          <div className="relative z-[22] shrink-0 px-2.5 pt-2 pb-0.5">
            <RoyalPkBattleBar
              event={activeEvent}
              canManage={canManageRoomEvents}
              onGiftCompetitor={(uid) => onOpenGiftDrawer(uid)}
              onClear={onClearRoomEvent}
            />
          </div>
        )}

        {/* Live In-Room Event Banner (shown when a floating Roulette wheel or Mystery Boxes stage is minimized) */}
        {activeEvent &&
          activeEvent.type !== 'pk' &&
          !isGiftShowcaseActive &&
          onOpenEventModal &&
          hiddenEventId === activeEvent.id &&
          (() => {
            const isWheel = activeEvent.type === 'wheel';
            const isFreeWheel = isWheel && activeEvent.wheelMode === 'free_draw';
            const isDone = activeEvent.status === 'finished';
            const wheelAlive = isWheel
              ? activeEvent.participants.filter((p) => !p.eliminated).length
              : 0;
            const boxesRemaining = !isWheel
              ? activeEvent.totalBoxes - activeEvent.boxes.filter((b) => b.opened).length
              : 0;
            return (
              <button
                type="button"
                data-testid="room-live-event-banner"
                onClick={() => setHiddenEventId(null)}
                className="relative z-[18] flex w-full shrink-0 items-center justify-between gap-2 border-b border-fuchsia-400/30 bg-[linear-gradient(90deg,#2a0f4d_0%,#1c0a38_60%,#2a1040_100%)] px-3 py-1.5 text-right transition-all hover:brightness-110"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-fuchsia-500/25 text-amber-300">
                    <PartyPopper className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-black text-amber-100">
                      {isWheel
                        ? isFreeWheel
                          ? 'فعالية الروليت الحر (فرة واحدة)'
                          : 'فعالية روليت الإقصاء (4)'
                        : `صناديق الهدايا (${activeEvent.totalBoxes})`}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-fuchsia-200/90">
                      {isWheel
                        ? isDone
                          ? isFreeWheel
                            ? `الفائز: ${activeEvent.winnerName || 'لاعب'}`
                            : `الفائز: ${activeEvent.winnerName || 'لاعب'} · ${(activeEvent.winnerPrize ?? activeEvent.prizePool).toLocaleString()} ذهب`
                          : isFreeWheel
                            ? `${activeEvent.participants.length} مشاركين · اضغط لإظهار العجلة`
                            : activeEvent.status === 'waiting'
                              ? `${activeEvent.participants.length}/4 لاعبين · اشتراك ${activeEvent.amountPerUnit.toLocaleString()}`
                              : `جارية الآن · متبقي ${wheelAlive} لاعبين`
                        : isDone
                          ? `ظهرت هدية «${activeEvent.giftName}»!`
                          : `الهدية المخفية: ${activeEvent.giftName} · متبقي ${boxesRemaining} صندوقاً`}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-amber-300/50 bg-amber-400/20 px-2.5 py-0.5 text-[10.5px] font-black text-amber-100">
                  {isWheel && activeEvent.status === 'waiting' ? 'انضمام' : 'إظهار'}
                </span>
              </button>
            );
          })()}

        {/* Only Scrollable Region: blends seamlessly with the exact same unified room background */}
        <section
          aria-label="المحادثة وسجل الهدايا المباشر"
          className={`relative flex min-h-0 flex-1 flex-col overflow-hidden bg-transparent ${
            isGiftShowcaseActive ? 'z-[42] pointer-events-none' : 'z-10'
          }`}
        >
        {/* Floating Royal Event Stage (Roulette Wheel OR Mystery Gift Boxes) over chat feed */}
        <AnimatePresence>
          {activeEvent &&
            activeEvent.type !== 'pk' &&
            !isGiftShowcaseActive &&
            hiddenEventId !== activeEvent.id && (
              <div
                data-testid={
                  activeEvent.type === 'wheel'
                    ? 'room-floating-roulette-layer'
                    : 'room-floating-boxes-layer'
                }
                className="pointer-events-none absolute inset-0 z-[26] flex items-center justify-center overflow-y-auto pl-11 pr-2 py-1"
              >
                {activeEvent.type === 'wheel' ? (
                  <RoyalRouletteStage
                    event={activeEvent}
                    currentUserUid={currentUser.uid}
                    canManage={canManageRoomEvents}
                    variant="overlay"
                    onJoin={onJoinWheelEvent}
                    onSpin={onSpinWheelEvent}
                    onClear={onClearRoomEvent}
                    onHide={() => setHiddenEventId(activeEvent.id)}
                  />
                ) : (
                  <RoyalBoxesStage
                    event={activeEvent}
                    currentUserUid={currentUser.uid}
                    canManage={canManageRoomEvents}
                    roomAudience={(() => {
                      const map = new Map<string, { uid: string; displayName: string; avatarUrl: string; avatarFrame?: string }>();
                      for (const s of room.seats) {
                        if (s.occupiedByUid) {
                          map.set(s.occupiedByUid, {
                            uid: s.occupiedByUid,
                            displayName: s.displayName || 'متحدث',
                            avatarUrl: s.avatarUrl || '',
                            avatarFrame: s.avatarFrame,
                          });
                        }
                      }
                      for (const m of room.listeners ?? []) {
                        if (!map.has(m.uid)) {
                          map.set(m.uid, {
                            uid: m.uid,
                            displayName: m.displayName,
                            avatarUrl: m.avatarUrl,
                            avatarFrame: m.equippedAvatarFrame,
                          });
                        }
                      }
                      return Array.from(map.values());
                    })()}
                    variant="overlay"
                    onOpenBox={onOpenMysteryBox}
                    onAwardGift={onAwardMysteryBoxGift}
                    onClear={onClearRoomEvent}
                    onHide={() => setHiddenEventId(activeEvent.id)}
                  />
                )}
              </div>
            )}
        </AnimatePresence>

        {/* Floating VIP-Tiered Room Entry Banner (flush to left edge, slides out progressively) */}
        <AnimatePresence mode="wait">
          {activeEntryBanner && !isGiftShowcaseActive && (() => {
            const customEntry = activeEntryBanner.entryBannerId
              ? findCosmeticItem(activeEntryBanner.entryBannerId)
              : undefined;
            const entryTopClass = 'top-2';
            if (customEntry && customEntry.category === 'entry_banner') {
              return (
                <motion.div
                  key={activeEntryBanner.id}
                  data-testid="room-entry-banner"
                  data-entry-cosmetic={customEntry.id}
                  initial={{ x: '-100%', opacity: 0.92 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: '-100%', opacity: 0.9 }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className={`pointer-events-none absolute left-2 ${entryTopClass} z-30 w-[min(78vw,278px)]`}
                >
                  <CustomEntryBanner
                    entryStyle={customEntry.entryStyle}
                    displayName={activeEntryBanner.senderName}
                    avatarUrl={activeEntryBanner.senderAvatar}
                    level={activeEntryBanner.level}
                  />
                </motion.div>
              );
            }
            const entryTier = resolveVipEntryBannerTier(
              activeEntryBanner.vipTier,
              activeEntryBanner.isPrimaryOwner
            );
            if (entryTier) {
              return (
                <motion.div
                  key={activeEntryBanner.id}
                  data-testid="room-entry-banner"
                  data-vip-tier={entryTier}
                  initial={{ x: '-100%', opacity: 0.92 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: '-100%', opacity: 0.9 }}
                  transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                  className={`pointer-events-none absolute left-1.5 ${entryTopClass} z-30 w-[min(74vw,258px)]`}
                >
                  <VipEntryBanner
                    tier={entryTier}
                    displayName={activeEntryBanner.senderName}
                    avatarUrl={activeEntryBanner.senderAvatar}
                    level={activeEntryBanner.level}
                    compact
                  />
                </motion.div>
              );
            }
            return (
              <motion.div
                key={activeEntryBanner.id}
                data-testid="room-entry-banner"
                data-vip-tier="none"
                dir="ltr"
                initial={{ x: '-100%', opacity: 0.92 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '-100%', opacity: 0.9 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className={`pointer-events-none absolute left-0 ${entryTopClass} z-30 flex h-[36px] max-w-[78vw] items-center gap-2 rounded-l-none rounded-r-full border border-l-0 border-white/18 bg-[#22143f]/90 py-1 pl-2.5 pr-1.5 shadow-[0_4px_14px_rgba(0,0,0,0.4)] backdrop-blur-md`}
              >
                <span className="font-mono-num inline-flex shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 px-1.5 py-[2px] text-[9.5px] font-bold leading-none text-slate-200 tabular-nums">
                  Lv.{activeEntryBanner.level}
                </span>
                <span
                  dir="rtl"
                  className="min-w-0 max-w-[155px] truncate whitespace-nowrap text-[11px] font-bold leading-none text-slate-100"
                >
                  {activeEntryBanner.senderName} انضم إلى الغرفة
                </span>
                <div className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full border border-white/25 bg-slate-700">
                  {sanitizeDisplayMediaUrl(activeEntryBanner.senderAvatar) ? (
                    <img
                      src={sanitizeDisplayMediaUrl(activeEntryBanner.senderAvatar)!}
                      alt={activeEntryBanner.senderName}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] font-extrabold text-white">
                      {(activeEntryBanner.senderName || 'ع').trim().charAt(0)}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })()}
        </AnimatePresence>

        {/* Direct Floating Mic Request Alert Card for Host / Moderator / Admin */}
        <AnimatePresence>
          {canManageRequests && pendingRequests.length > 0 && !isGiftShowcaseActive && (
            <motion.div
              key="direct-mic-request-card"
              data-testid="direct-mic-requests-card"
              initial={{ y: -12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -12, opacity: 0 }}
              className={`absolute inset-x-3 z-30 space-y-1.5 rounded-2xl border border-[#e5ba56]/55 bg-[#1b0c34]/95 p-2 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md ${
                activeEntryBanner ? 'top-[64px]' : 'top-2'
              }`}
            >
              {pendingRequests.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-2 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar
                      src={req.avatarUrl}
                      name={req.displayName}
                      size="xs"
                      avatarFrameId={
                        req.uid === currentUser.uid
                          ? currentUser.equippedAvatarFrame
                          : room.members?.find((m) => m.uid === req.uid)?.avatarFrame
                      }
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-amber-100">
                        {req.displayName}
                      </p>
                      <p className="text-[9.5px] text-purple-200/80">
                        يطلب الصعود للمايك
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void onDecideMicRequest(req.id, 'accepted')}
                      data-testid={`accept-mic-req-${req.id}`}
                      aria-label={`قبول طلب ${req.displayName}`}
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 text-[10.5px] font-bold text-emerald-100 transition-colors hover:bg-emerald-500/35"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      قبول
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDecideMicRequest(req.id, 'rejected')}
                      data-testid={`reject-mic-req-${req.id}`}
                      aria-label={`رفض طلب ${req.displayName}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/15 text-rose-200 transition-colors hover:bg-rose-500/30"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
              {pendingRequests.length > 3 && (
                <button
                  type="button"
                  onClick={() => {
                    setMembersTab('requests');
                    setShowMembersModal(true);
                  }}
                  className="w-full rounded-lg py-1 text-center text-[10px] font-bold text-amber-300 hover:bg-white/5"
                >
                  عرض جميع الطلبات ({pendingRequests.length})
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Vertical Left-Side Quick Action Column (Mic Mute, Audio SFX Mute, Games, Gift) */}
        <div
          aria-label="إجراءات الغرفة السريعة"
          className="pointer-events-auto absolute bottom-2.5 left-2.5 z-[43] flex flex-col items-center gap-2"
        >
          {mySeat && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={mySeat.isMuted ? 'فتح المايك' : 'كتم المايك'}
              title={mySeat.isMuted ? 'فتح المايك' : 'كتم المايك'}
              className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-95 ${
                mySeat.isMuted
                  ? 'border-rose-400/60 bg-rose-950/90 text-rose-200 hover:bg-rose-900'
                  : 'border-emerald-400/55 bg-emerald-950/90 text-emerald-200 hover:bg-emerald-900'
              }`}
            >
              {mySeat.isMuted ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleGiftSfx}
            data-testid="toggle-gift-sfx-btn"
            aria-label={giftPreferences.sfxMuted ? 'تفعيل صوت الاستماع' : 'كتم صوت الاستماع'}
            title={giftPreferences.sfxMuted ? 'تفعيل صوت الاستماع والهدايا' : 'كتم صوت الاستماع والهدايا'}
            className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-95 ${
              giftPreferences.sfxMuted
                ? 'border-rose-400/55 bg-rose-950/90 text-rose-300 hover:bg-rose-900'
                : 'border-[#e5ba56]/45 bg-[#1d0e37]/92 text-[#f4d16c] hover:border-[#f4d16c]/75 hover:bg-[#2a154d]'
            }`}
          >
            {giftPreferences.sfxMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#f4d16c]" aria-hidden="true" />
            )}
          </button>

          {SHOW_ROOM_SOUNDBOARD && (
            <button
              type="button"
              onClick={() => setShowSoundboardModal(true)}
              data-testid="open-room-soundboard-btn"
              aria-label="لوحة المؤثرات الصوتية"
              title="مؤثرات صوتية"
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-95 ${
                activeSoundBanner
                  ? 'border-amber-300/90 bg-gradient-to-b from-[#d97706] to-[#6b21a8] text-amber-50 shadow-[0_0_16px_rgba(245,196,81,0.6)]'
                  : 'border-[#e5ba56]/45 bg-[#20103d]/92 text-amber-200 hover:border-amber-300/75 hover:bg-[#2f1759]'
              }`}
            >
              <AudioLines
                className={`h-4 w-4 ${activeSoundBanner ? 'animate-pulse text-amber-100' : 'text-[#f4d16c]'}`}
                aria-hidden="true"
              />
              {activeSoundBanner && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-amber-300" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenGameModal}
            data-testid="open-room-games-btn"
            aria-label={activeGame && activeGame.status !== 'finished' ? 'لعبة جارية' : 'الألعاب'}
            title={activeGame && activeGame.status !== 'finished' ? 'لعبة جارية' : 'الألعاب'}
            className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-95 ${
              activeGame && activeGame.status !== 'finished'
                ? 'border-[#c084fc]/80 bg-gradient-to-b from-[#7e3af2] to-[#581c87] text-white shadow-[0_0_16px_rgba(139,92,246,0.55)]'
                : 'border-[#9b6ef3]/55 bg-[#241143]/92 text-violet-100 hover:border-[#c084fc]/75 hover:bg-[#31185b]'
            }`}
          >
            <Gamepad2 className="h-4.5 w-4.5 text-[#e9d5ff]" aria-hidden="true" />
            {activeGame && activeGame.status !== 'finished' && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#1a0b30] bg-emerald-400" />
            )}
          </button>

          {onOpenEventModal && (
            <button
              type="button"
              onClick={() => {
                if (activeEvent && hiddenEventId === activeEvent.id) {
                  setHiddenEventId(null);
                  return;
                }
                onOpenEventModal();
              }}
              data-testid="open-room-event-btn"
              aria-label={activeEvent && activeEvent.status !== 'finished' ? 'فعالية جارية' : 'فعاليات الغرفة'}
              title={activeEvent && activeEvent.status !== 'finished' ? 'فعالية جارية' : 'الفعاليات'}
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-95 ${
                activeEvent && activeEvent.status !== 'finished'
                  ? 'border-fuchsia-300/80 bg-gradient-to-b from-[#c026d3] to-[#6b21a8] text-white shadow-[0_0_16px_rgba(217,70,239,0.55)]'
                  : 'border-fuchsia-400/45 bg-[#241143]/92 text-fuchsia-200 hover:border-fuchsia-300/75 hover:bg-[#31185b]'
              }`}
            >
              <PartyPopper className="h-4 w-4 text-amber-200" aria-hidden="true" />
              {activeEvent && activeEvent.status !== 'finished' && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 animate-pulse rounded-full border border-[#1a0b30] bg-amber-300" />
              )}
            </button>
          )}

          {mySeat && (
            <button
              type="button"
              onClick={() => setShowMusicModal(true)}
              data-testid="open-room-music-btn"
              aria-label="تشغيل أغاني في الغرفة"
              title="تشغيل أغاني"
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all active:scale-95 ${
                musicPlaying
                  ? 'border-amber-300/85 bg-gradient-to-b from-[#d97706] to-[#7c2d12] text-amber-50 shadow-[0_0_16px_rgba(245,158,11,0.55)]'
                  : 'border-[#e5ba56]/45 bg-[#20103d]/92 text-amber-200 hover:border-amber-300/75 hover:bg-[#2f1759]'
              }`}
            >
              <Music2
                className={`h-4 w-4 ${musicPlaying ? 'animate-pulse text-amber-100' : 'text-[#f4d16c]'}`}
                aria-hidden="true"
              />
              {musicPlaying && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-emerald-400" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenGiftDrawer(room.hostId)}
            data-testid="open-gift-drawer-btn"
            aria-label="إرسال هدية"
            title="هدية"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#fff2b8]/90 bg-[linear-gradient(180deg,#fce694_0%,#e4ab38_60%,#bd8017_100%)] text-[#211303] shadow-[0_0_22px_rgba(245,180,50,0.55),0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.75)] transition-all hover:brightness-105 active:scale-95"
          >
            <Gift className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
          </button>
        </div>

        <div
          ref={chatScrollRef}
          data-testid="room-chat-feed"
          aria-hidden={isGiftShowcaseActive}
          className={`relative z-[1] flex-1 min-h-0 space-y-2 overflow-y-auto pl-16 pr-3 pt-2 pb-2 [mask-image:linear-gradient(to_bottom,transparent_0%,black_4%,black_100%)] transition-opacity duration-200 ${
            isGiftShowcaseActive ? 'pointer-events-none select-none opacity-0' : 'opacity-100'
          }`}
        >
          {messages.map((msg) => {
            if (msg.type === 'join' || msg.type === 'leave') {
              return null;
            }
            if (msg.type === 'system' || msg.type === 'announcement') {
              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border px-3 py-1.5 text-[11px] leading-relaxed backdrop-blur-[3px] ${
                    msg.type === 'announcement'
                      ? 'border-amber-400/35 bg-amber-500/15 text-amber-100'
                      : 'border-white/[0.06] bg-[#161230]/70 text-slate-300/90'
                  }`}
                >
                  {msg.text}
                </div>
              );
            }
            if (msg.isDeleted) {
              return (
                <div
                  key={msg.id}
                  data-message-id={msg.id}
                  data-testid={`room-chat-msg-deleted-${msg.id}`}
                  className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#140e28]/60 px-3 py-1.5 text-[11px] italic text-slate-400/90 backdrop-blur-[3px]"
                >
                  <Trash2 className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                  <span>{msg.senderName ? `${msg.senderName}: ` : ''}تم مسح الرسالة</span>
                </div>
              );
            }
            if (msg.type === 'gift') {
              const giftInfo = resolveGiftChatMessageDisplay(msg, room, giftCatalog);
              const isPhoenixOrPremium =
                giftInfo.coins >= 500 ||
                /نيزك|عنقاء|phoenix/i.test(giftInfo.giftName);
              return (
                <div
                  key={msg.id}
                  data-message-id={msg.id}
                  data-testid={`room-chat-gift-${msg.id}`}
                  className={`relative overflow-hidden rounded-2xl border px-3.5 py-2.5 backdrop-blur-[6px] ${
                    isPhoenixOrPremium
                      ? 'border-[#f0c75e]/85 bg-[linear-gradient(270deg,rgba(66,22,108,0.96)_0%,rgba(38,11,72,0.97)_52%,rgba(28,8,56,0.98)_100%)] shadow-[0_0_24px_rgba(235,186,78,0.28),0_6px_18px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,238,180,0.32)]'
                      : 'border-[#e5ba56]/65 bg-[linear-gradient(270deg,rgba(56,20,96,0.92)_0%,rgba(32,11,64,0.95)_55%,rgba(24,8,48,0.96)_100%)] shadow-[0_0_18px_rgba(229,186,86,0.18),0_4px_14px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,235,175,0.22)]'
                  }`}
                >
                  {/* Delicate corner filigree accents */}
                  <GiftCardFiligreeCorner className="top-1 right-1 rotate-90" />
                  <GiftCardFiligreeCorner className="top-1 left-1" />
                  <GiftCardFiligreeCorner className="bottom-1 right-1 rotate-180" />
                  <GiftCardFiligreeCorner className="bottom-1 left-1 -rotate-90" />

                  <div className="relative z-[1] flex items-center justify-between gap-1.5 sm:gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                      {/* Sender Avatar & Name (RTL right start) */}
                      <button
                        type="button"
                        data-testid={`gift-msg-sender-${msg.id}`}
                        onClick={() =>
                          openUserQuickMenu({
                            uid: msg.senderId,
                            displayName: giftInfo.senderName,
                            avatarUrl: giftInfo.senderAvatar,
                            avatarFrame:
                              msg.senderId === currentUser.uid
                                ? currentUser.equippedAvatarFrame || giftInfo.senderAvatarFrame
                                : giftInfo.senderAvatarFrame,
                            isPrimaryOwner: giftInfo.senderIsPrimaryOwner,
                            replyMessage: msg,
                          })
                        }
                        className="flex min-w-0 shrink-0 items-center gap-1 rounded-full pr-0.5 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-amber-400"
                      >
                        <div className="inline-flex aspect-square shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#fde68a_0%,#d49a2a_100%)] p-[1.5px] shadow-[0_0_8px_rgba(245,196,76,0.35)]">
                          <Avatar
                            src={giftInfo.senderAvatar}
                            name={giftInfo.senderName}
                            size="xs"
                            isPrimaryOwner={giftInfo.senderIsPrimaryOwner}
                            avatarFrameId={
                              msg.senderId === currentUser.uid
                                ? currentUser.equippedAvatarFrame || giftInfo.senderAvatarFrame
                                : giftInfo.senderAvatarFrame
                            }
                          />
                        </div>
                        <span className="max-w-[58px] truncate text-[11.5px] font-extrabold text-[#f9d778] drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] sm:max-w-[76px] sm:text-[12px]">
                          {giftInfo.senderName}
                        </span>
                        {giftInfo.senderIsPrimaryOwner ? (
                          <OwnerEmblem variant="icon" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#e5ba56]/45 bg-[#2a1348]/90 text-[#f4d16c]"
                          >
                            <Shield className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </button>

                      {/* Framed Sent Gift Artwork */}
                      <div
                        data-testid={`gift-msg-item-${msg.id}`}
                        className={`flex shrink-0 items-center gap-1 overflow-hidden rounded-xl border border-[#f2d06b]/70 bg-[#140729]/90 shadow-[0_0_16px_rgba(245,158,11,0.34)] ${
                          giftInfo.giftImageUrl ? (giftInfo.quantity > 1 ? 'pe-1.5' : 'p-0') : 'px-1.5 py-0.5'
                        }`}
                      >
                        <GiftSvg
                          giftId={giftInfo.giftId}
                          imageUrl={giftInfo.giftImageUrl}
                          alt={giftInfo.giftName}
                          fillMode="cover"
                          className={giftInfo.giftImageUrl ? 'h-11 w-11 shrink-0 sm:h-12 sm:w-12' : 'h-8 w-8 shrink-0'}
                        />
                        {giftInfo.quantity > 1 && (
                          <span className="font-mono-num text-[10px] font-black text-amber-300">
                            ×{giftInfo.quantity}
                          </span>
                        )}
                      </div>

                      {/* Clear high-contrast RTL send arrow (Sender → Recipient pointing LEFT) */}
                      <ArrowLeft
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[#f7d87c] drop-shadow-[0_0_6px_rgba(245,196,76,0.6)] sm:h-4 sm:w-4"
                      />

                      {/* Recipient Avatar & Name (RTL left end) */}
                      <button
                        type="button"
                        data-testid={`gift-msg-recipient-${msg.id}`}
                        onClick={() =>
                          msg.recipientId &&
                          openUserQuickMenu({
                            uid: msg.recipientId,
                            displayName: giftInfo.recipientName,
                            avatarUrl: giftInfo.recipientAvatar,
                            avatarFrame:
                              msg.recipientId === currentUser.uid
                                ? currentUser.equippedAvatarFrame || giftInfo.recipientAvatarFrame
                                : giftInfo.recipientAvatarFrame,
                            isPrimaryOwner: giftInfo.recipientIsPrimaryOwner,
                            replyMessage: msg,
                          })
                        }
                        className="flex min-w-0 items-center gap-1 rounded-full hover:opacity-90 focus-visible:outline-2 focus-visible:outline-amber-400"
                      >
                        <div className="inline-flex aspect-square shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#fde68a_0%,#c7952c_100%)] p-[1.5px] shadow-[0_0_8px_rgba(245,196,76,0.28)]">
                          <Avatar
                            src={giftInfo.recipientAvatar}
                            name={giftInfo.recipientName}
                            size="xs"
                            isPrimaryOwner={giftInfo.recipientIsPrimaryOwner}
                            avatarFrameId={
                              msg.recipientId === currentUser.uid
                                ? currentUser.equippedAvatarFrame || giftInfo.recipientAvatarFrame
                                : giftInfo.recipientAvatarFrame
                            }
                          />
                        </div>
                        <span className="max-w-[66px] truncate text-[11.5px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] sm:max-w-[82px] sm:text-[12px]">
                          {giftInfo.recipientName}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStartReply(msg)}
                      data-testid={`reply-msg-${msg.id}`}
                      aria-label={`الرد على هدية ${giftInfo.senderName}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-amber-100/80 transition-colors hover:bg-white/10 hover:text-[#fde68a]"
                    >
                      <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="relative z-[1] mt-1.5 flex items-center gap-1.5 pr-1 text-[11px]">
                    <span className="truncate font-bold text-[#fde68a] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                      {giftInfo.giftName}
                    </span>
                    {giftInfo.coins > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[#f2d06b]/70">·</span>
                        <span className="font-mono-num font-bold text-white">
                          {giftInfo.coins.toLocaleString('en-US')}{' '}
                          <span className="font-sans font-semibold text-amber-100/95">ذهب</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            }
            const canDelete = msg.senderId === currentUser.uid || canManageMessages;
            const safeMsgImageUrl = sanitizeDisplayMediaUrl(msg.imageUrl);
            const hasSticker = Boolean(msg.stickerUrl);
            const showMsgCaption =
              Boolean(msg.text) &&
              (!safeMsgImageUrl || msg.text.trim() !== 'صورة') &&
              (!hasSticker || msg.text.trim() !== 'ملصق');
            const chatFrameStyle = getChatFrameStyle(msg.senderChatFrame);
            const isOwnerMsg =
              Boolean(msg.isPrimaryOwner) || msg.senderId === room.hostId;
            const stickerOnly =
              hasSticker && !showMsgCaption && !safeMsgImageUrl && !msg.replyTo;
            return (
              <div
                key={msg.id}
                data-message-id={msg.id}
                data-testid={`room-chat-msg-${msg.id}`}
                className="group flex items-start gap-2.5"
              >
                {/* Right-side circular avatar with thin gold ring & owner crown bottom-left */}
                <button
                  type="button"
                  onClick={() =>
                    openUserQuickMenu({
                      uid: msg.senderId,
                      displayName: msg.senderName,
                      avatarUrl: msg.senderAvatar,
                      avatarFrame:
                        msg.senderId === currentUser.uid
                          ? currentUser.equippedAvatarFrame || msg.senderAvatarFrame
                          : msg.senderAvatarFrame,
                      isPrimaryOwner: Boolean(msg.isPrimaryOwner),
                      verifyBadge: msg.senderVerifyBadge,
                      replyMessage: msg,
                    })
                  }
                  aria-label={`خيارات ${msg.senderName}`}
                  className="relative mt-0.5 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <div className="inline-flex aspect-square items-center justify-center rounded-full bg-[linear-gradient(135deg,#f8df94_0%,#b88a32_55%,#edd07a_100%)] p-[1.5px] shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
                    <Avatar
                      src={msg.senderAvatar}
                      name={msg.senderName}
                      size="sm"
                      isPrimaryOwner={false}
                      showOwnerBadge={false}
                      avatarFrameId={
                        msg.senderId === currentUser.uid
                          ? currentUser.equippedAvatarFrame || msg.senderAvatarFrame
                          : msg.senderAvatarFrame
                      }
                    />
                  </div>
                  {isOwnerMsg && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-1 -left-1 z-10 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#1a0a32]/90 shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
                    >
                      <Crown className="h-3.5 w-3.5 fill-[#f3cb64] text-[#fce395]" />
                    </span>
                  )}
                </button>

                {/* Name outside above bubble + sleek dark-plum gold-bordered bubble */}
                <div className="flex min-w-0 flex-1 flex-col items-start">
                  <div className="mb-1 flex w-full items-center justify-between gap-2 px-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        openUserQuickMenu({
                          uid: msg.senderId,
                          displayName: msg.senderName,
                          avatarUrl: msg.senderAvatar,
                          avatarFrame:
                            msg.senderId === currentUser.uid
                              ? currentUser.equippedAvatarFrame || msg.senderAvatarFrame
                              : msg.senderAvatarFrame,
                          isPrimaryOwner: Boolean(msg.isPrimaryOwner),
                          verifyBadge: msg.senderVerifyBadge,
                          replyMessage: msg,
                        })
                      }
                      className="flex min-w-0 items-center gap-1 text-right hover:opacity-90"
                    >
                      {msg.isPrimaryOwner && <OwnerEmblem variant="icon" />}
                      <UserVerifyBadge badgeId={msg.senderVerifyBadge} size="xs" />
                      <span className="truncate text-[12.5px] font-bold text-[#e8d5a8] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                        {msg.senderName}
                        {isOwnerMsg && (
                          <span className="mr-1 font-extrabold text-[#f5d57a]">(المالك)</span>
                        )}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleStartReply(msg)}
                        data-testid={`reply-msg-${msg.id}`}
                        aria-label={`الرد على ${msg.senderName}`}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/25 text-amber-100/85 hover:bg-black/45 hover:text-amber-200 transition-colors"
                      >
                        <Reply className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                      {msg.senderId !== currentUser.uid && (
                        <button
                          type="button"
                          onClick={() =>
                            setReportModal({
                              targetType: safeMsgImageUrl ? 'room_image' : 'message',
                              targetId: msg.id,
                              targetUid: msg.senderId,
                              targetName: msg.senderName,
                              targetLabel: safeMsgImageUrl
                                ? `صورة من ${msg.senderName} في الغرفة`
                                : `${msg.senderName}: ${msg.text.slice(0, 40)}`,
                              evidence: {
                                reportedText: msg.text,
                                mediaUrl: safeMsgImageUrl || undefined,
                                mediaKind: safeMsgImageUrl ? 'image' : undefined,
                                roomTitle: room.title,
                              },
                            })
                          }
                          aria-label="إبلاغ عن رسالة"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/25 text-slate-200/80 hover:bg-black/45 hover:text-amber-300"
                        >
                          <Flag className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id)}
                          aria-label="حذف الرسالة"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/25 text-slate-200/80 hover:bg-black/45 hover:text-rose-400"
                        >
                          <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    style={stickerOnly ? undefined : chatFrameStyle}
                    className={
                      stickerOnly
                        ? 'max-w-[92%]'
                        : `max-w-[95%] rounded-2xl border px-3.5 py-2 shadow-[0_2px_10px_rgba(0,0,0,0.28)] backdrop-blur-[4px] ${
                            isOwnerMsg
                              ? 'border-[#e0b85c]/75 bg-[#2f1d45]/90'
                              : 'border-[#c8a355]/55 bg-[#2b1b41]/88'
                          }`
                    }
                  >
                    {msg.replyTo && (
                      <button
                        type="button"
                        onClick={() => handleScrollToMessage(msg.replyTo!.messageId)}
                        data-testid={`msg-reply-quote-${msg.id}`}
                        className="mb-1.5 flex w-full flex-col items-start rounded-xl border border-amber-300/20 bg-white/[0.05] px-2.5 py-1 text-right hover:bg-white/[0.09] transition-colors"
                      >
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200/90">
                          <Reply className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          <span>{msg.replyTo.senderName}</span>
                        </span>
                        <span className="mt-0.5 w-full truncate text-[10.5px] text-slate-200/90">
                          {msg.replyTo.text}
                        </span>
                      </button>
                    )}
                    {safeMsgImageUrl && (
                      <button
                        type="button"
                        data-testid={`chat-msg-image-btn-${msg.id}`}
                        onClick={() => setLightboxImageUrl(safeMsgImageUrl)}
                        aria-label={`عرض الصورة المرسلة من ${msg.senderName} بالحجم الكامل`}
                        className={`block overflow-hidden rounded-xl border border-amber-300/25 bg-[#0E0A1C] transition-transform hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          showMsgCaption || hasSticker ? 'mb-1.5' : ''
                        }`}
                      >
                        <img
                          src={safeMsgImageUrl}
                          alt={showMsgCaption ? msg.text : `صورة من ${msg.senderName}`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="max-h-48 w-full max-w-[230px] object-cover"
                        />
                      </button>
                    )}
                    {hasSticker && msg.stickerUrl && (
                      <img
                        src={msg.stickerUrl}
                        alt={`ملصق من ${msg.senderName}`}
                        loading="lazy"
                        decoding="async"
                        className={`h-24 w-24 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)] ${
                          showMsgCaption ? 'mb-1' : ''
                        }`}
                      />
                    )}
                    {showMsgCaption && (
                      <p className="text-[13px] font-medium text-[#f8f5f0] break-words leading-relaxed">
                        {renderChatTextWithMentions(msg.text)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {isGiftShowcaseActive && latestMessage && (
          <div
            data-testid="gift-active-last-message"
            className="pointer-events-auto absolute left-16 right-3 bottom-2 z-20"
          >
            {latestMessage.type === 'system' ||
            latestMessage.type === 'join' ||
            latestMessage.type === 'leave' ||
            latestMessage.type === 'announcement' ? (
              <div
                className={`rounded-2xl border px-3 py-2 text-[11px] font-medium leading-snug backdrop-blur-md shadow-lg ${
                  latestMessage.type === 'announcement'
                    ? 'border-amber-400/40 bg-[#181230]/86 text-amber-100'
                    : 'border-white/12 bg-[#0D0A1D]/84 text-slate-100'
                }`}
              >
                <p className="line-clamp-1">{latestMessage.text}</p>
              </div>
            ) : latestMessage.type === 'gift' ? (
              (() => {
                const giftInfo = resolveGiftChatMessageDisplay(latestMessage, room, giftCatalog);
                return (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#e8bf5a]/70 bg-[linear-gradient(270deg,rgba(58,20,98,0.92)_0%,rgba(28,10,56,0.95)_100%)] px-3 py-1.5 shadow-[0_0_20px_rgba(235,186,78,0.22)] backdrop-blur-md">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <Avatar
                        src={giftInfo.senderAvatar}
                        name={giftInfo.senderName}
                        size="xs"
                        isPrimaryOwner={giftInfo.senderIsPrimaryOwner}
                        avatarFrameId={
                          latestMessage.senderId === currentUser.uid
                            ? currentUser.equippedAvatarFrame || giftInfo.senderAvatarFrame
                            : giftInfo.senderAvatarFrame
                        }
                      />
                      <span className="max-w-[74px] truncate text-[11px] font-extrabold text-[#f9d778]">
                        {giftInfo.senderName}
                      </span>
                      <div
                        className={`flex shrink-0 items-center gap-1 overflow-hidden rounded-lg border border-[#f2d06b]/60 bg-[#1B1435]/90 ${
                          giftInfo.giftImageUrl ? (giftInfo.quantity > 1 ? 'pe-1.5' : 'p-0') : 'px-1 py-0.5'
                        }`}
                      >
                        <GiftSvg
                          giftId={giftInfo.giftId}
                          imageUrl={giftInfo.giftImageUrl}
                          alt={giftInfo.giftName}
                          fillMode="cover"
                          className={giftInfo.giftImageUrl ? 'h-9 w-9 shrink-0' : 'h-7 w-7 shrink-0'}
                        />
                        {giftInfo.quantity > 1 && (
                          <span className="font-mono-num text-[10px] font-black text-amber-300">
                            ×{giftInfo.quantity}
                          </span>
                        )}
                      </div>
                      <ArrowLeft
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[#f7d87c]"
                      />
                      <span className="max-w-[74px] truncate text-[11px] font-bold text-white">
                        {giftInfo.recipientName}
                      </span>
                      <span className="hidden truncate text-[10px] font-semibold text-amber-100/90 sm:inline">
                        ({giftInfo.giftName})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartReply(latestMessage)}
                      data-testid="gift-last-msg-reply-btn"
                      aria-label={`الرد على هدية ${giftInfo.senderName}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-amber-100/80 transition-colors hover:bg-white/10 hover:text-amber-300"
                    >
                      <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })()
            ) : (() => {
              const safeLatestImg = sanitizeDisplayMediaUrl(latestMessage.imageUrl);
              return (
                <div
                  className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-1.5 backdrop-blur-md shadow-lg ${
                    latestMessage.isPrimaryOwner
                      ? 'border-amber-400/45 bg-[#1B1336]/92'
                      : 'border-white/15 bg-[#0D0A1D]/92'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Avatar
                      src={latestMessage.senderAvatar}
                      name={latestMessage.senderName}
                      size="xs"
                      isPrimaryOwner={Boolean(latestMessage.isPrimaryOwner)}
                      avatarFrameId={
                        latestMessage.senderId === currentUser.uid
                          ? currentUser.equippedAvatarFrame || latestMessage.senderAvatarFrame
                          : latestMessage.senderAvatarFrame
                      }
                    />
                    {safeLatestImg && (
                      <button
                        type="button"
                        onClick={() => setLightboxImageUrl(safeLatestImg)}
                        aria-label="معاينة الصورة"
                        className="shrink-0 overflow-hidden rounded-lg border border-amber-300/35"
                      >
                        <img
                          src={safeLatestImg}
                          alt="صورة"
                          className="h-8 w-8 object-cover"
                        />
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        {latestMessage.isPrimaryOwner && <OwnerEmblem variant="icon" />}
                        <UserVerifyBadge badgeId={latestMessage.senderVerifyBadge} size="xs" />
                        <span className="truncate text-[11px] font-bold text-amber-300">
                          {latestMessage.senderName}
                        </span>
                      </div>
                      <p className="truncate text-[11.5px] font-medium text-white">
                        {latestMessage.stickerUrl
                          ? 'أرسل ملصقاً'
                          : safeLatestImg && latestMessage.text === 'صورة'
                            ? '📷 أرسل صورة'
                            : latestMessage.text}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartReply(latestMessage)}
                    data-testid="gift-last-msg-reply-btn"
                    aria-label={`الرد على ${latestMessage.senderName}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-amber-300 transition-colors"
                  >
                    <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })()}
          </div>
        )}
      </section>
      </div>

      {/* Fixed Bottom Chat Typing Bar Only */}
      <footer
        data-testid="room-fixed-bottom-bar"
        className="relative z-[42] shrink-0 space-y-1.5 border-t border-[#e5ba56]/18 bg-[linear-gradient(180deg,rgba(20,9,38,0.56)_0%,rgba(10,4,22,0.80)_100%)] px-3 pt-2 pb-2.5 backdrop-blur-md"
      >
        {/* Emoji, Reaction & Owned Sticker Tray */}
        {showEmojiPicker && (
          <div className="space-y-2 rounded-2xl border border-amber-200/20 bg-[#1a0a36] p-2.5 shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
              <div className="flex items-center gap-1 rounded-xl bg-black/25 p-0.5">
                <button
                  type="button"
                  onClick={() => setPickerTab('emoji')}
                  className={`rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                    pickerTab === 'emoji'
                      ? 'bg-amber-400/25 text-amber-200'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  إيموجي
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('smileys')}
                  data-testid="picker-tab-smileys"
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition-colors ${
                    pickerTab === 'smileys'
                      ? 'bg-amber-400/25 text-amber-200'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  سمايلات ✨
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('stickers')}
                  data-testid="picker-tab-stickers"
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition-colors ${
                    pickerTab === 'stickers'
                      ? 'bg-amber-400/25 text-amber-200'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  ملصقات ({BUILT_IN_ANIMATED_STICKERS.length + ownedStickerPacks.reduce((s, p) => s + (p.stickers?.length ?? 0), 0)})
                </button>
              </div>
              <div className="flex items-center gap-1">
                {QUICK_REACTIONS.slice(0, 4).map((item) => (
                  <button
                    key={item.emoji}
                    type="button"
                    onClick={() => triggerReaction(item.emoji)}
                    aria-label={item.label}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-xs transition-transform hover:bg-white/15 active:scale-90"
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </div>

            {pickerTab === 'emoji' ? (
              <div className="flex flex-wrap items-center gap-1">
                {CHAT_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setChatText((t) => `${t}${em}`)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-base hover:bg-white/10"
                  >
                    {em}
                  </button>
                ))}
              </div>
            ) : pickerTab === 'smileys' ? (() => {
              const occupiedSeats = room.seats.filter((s) => Boolean(s.occupiedByUid));
              const resolvedTargetSeat =
                occupiedSeats.find((s) => s.occupiedByUid === smileyTargetUid) ??
                occupiedSeats[0] ??
                null;
              return (
                <div className="space-y-2" data-testid="animated-smileys-tray">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <span className="shrink-0 text-[10px] font-bold text-amber-200/90">
                      إلى:
                    </span>
                    {occupiedSeats.length === 0 ? (
                      <span className="text-[10px] text-purple-200/75">
                        لا يوجد شخص على المايك حالياً (سيظهر على صورتك)
                      </span>
                    ) : (
                      occupiedSeats.map((s) => {
                        const isSel = resolvedTargetSeat?.occupiedByUid === s.occupiedByUid;
                        return (
                          <button
                            key={s.occupiedByUid}
                            type="button"
                            onClick={() => setSmileyTargetUid(s.occupiedByUid!)}
                            className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                              isSel
                                ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                                : 'border-white/15 bg-white/[0.06] text-slate-300 hover:text-white'
                            }`}
                          >
                            <Avatar
                              src={s.avatarUrl}
                              name={s.displayName}
                              size="xs"
                              avatarFrameId={s.avatarFrame}
                            />
                            <span className="max-w-[70px] truncate">{s.displayName}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                  {onSendThrow && resolvedTargetSeat?.occupiedByUid && (
                    <ThrowableActionBar
                      title={`إرسال حركة (قلب / وردة / بيضة...) إلى ${resolvedTargetSeat.displayName}`}
                      compact
                      onSelectAction={(actionId) => {
                        onSendThrow({
                          actionId,
                          targetUid: resolvedTargetSeat.occupiedByUid!,
                          targetName: resolvedTargetSeat.displayName,
                        });
                        setShowEmojiPicker(false);
                      }}
                    />
                  )}
                  <div
                    className={
                      ANIMATED_SMILEYS_CATALOG.length <= 8
                        ? 'grid grid-cols-4 gap-1.5'
                        : 'grid grid-cols-6 gap-1.5'
                    }
                  >
                    {ANIMATED_SMILEYS_CATALOG.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`send-smiley-${item.id}`}
                        onClick={() => {
                          const targetUid = resolvedTargetSeat?.occupiedByUid ?? currentUser.uid;
                          const targetName = resolvedTargetSeat?.displayName ?? currentUser.displayName;
                          onSendMessage(
                            `${item.emoji} إلى ${targetName}`,
                            replyingTo ? buildReplyTarget(replyingTo) : undefined,
                            undefined,
                            undefined,
                            {
                              smileyId: item.id,
                              recipientId: targetUid,
                              recipientName: targetName,
                            }
                          );
                          setReplyingTo(null);
                          setShowEmojiPicker(false);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-white/10 bg-[#27104c]/75 py-1.5 transition-transform hover:border-amber-300/60 active:scale-95"
                      >
                        <span className={`text-xl leading-none ${item.animClass}`}>
                          {item.emoji}
                        </span>
                        <span className="max-w-full truncate px-0.5 text-[8.5px] font-bold text-purple-100/90">
                          {item.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })() : (
              <div className="max-h-56 space-y-2.5 overflow-y-auto pr-0.5" data-testid="room-stickers-drawer">
                <div>
                  <p className="mb-1 flex items-center justify-between text-[10.5px] font-bold text-amber-200">
                    <span>ملصقات متحركة (تظهر على صورتك 3 ثوانٍ)</span>
                    <span className="text-[9.5px] text-emerald-300">مجانية</span>
                  </p>
                  <div
                    className={
                      BUILT_IN_ANIMATED_STICKERS.length <= 8
                        ? 'grid grid-cols-4 gap-1.5'
                        : 'grid grid-cols-6 gap-1.5'
                    }
                  >
                    {BUILT_IN_ANIMATED_STICKERS.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        data-testid={`send-animated-sticker-${stk.id}`}
                        onClick={() => {
                          onSendMessage(
                            stk.label,
                            replyingTo ? buildReplyTarget(replyingTo) : undefined,
                            undefined,
                            stk.url
                          );
                          setReplyingTo(null);
                          setShowEmojiPicker(false);
                        }}
                        className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-300/20 bg-[#27104c]/80 p-1 transition-transform hover:scale-105 hover:border-amber-300/60 active:scale-95"
                      >
                        <img
                          src={stk.url}
                          alt={stk.label}
                          decoding="async"
                          className="h-9 w-9 object-contain"
                        />
                        <span className="max-w-full truncate text-[8.5px] font-bold text-purple-100/85">
                          {stk.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                {ownedStickerPacks.map((pack) => {
                  const packStickers = pack.stickers ?? [];
                  return (
                    <div key={pack.id}>
                      <p className="mb-1 text-[10.5px] font-bold text-amber-200">{pack.name}</p>
                      <div
                        className={
                          packStickers.length <= 8
                            ? 'grid grid-cols-4 gap-1.5'
                            : 'grid grid-cols-6 gap-1.5'
                        }
                      >
                        {packStickers.map((url) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => {
                              onSendMessage(
                                'ملصق',
                                replyingTo ? buildReplyTarget(replyingTo) : undefined,
                                undefined,
                                url
                              );
                              setReplyingTo(null);
                              setShowEmojiPicker(false);
                            }}
                            className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-[#27104c]/75 p-1 transition-transform hover:border-amber-300/50 active:scale-95"
                          >
                            <img
                              src={url}
                              alt={pack.name}
                              loading="lazy"
                              className="h-full w-full object-contain"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}


        {replyingTo && (
          <div
            data-testid="chat-reply-preview"
            className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/25 bg-[#161230]/95 px-3 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Reply className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <div className="min-w-0 text-[11px]">
                <p className="truncate font-bold text-amber-200">
                  الرد على {replyingTo.senderName}
                </p>
                <p className="truncate text-slate-300">
                  {buildReplyTarget(replyingTo).text}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              data-testid="cancel-reply-btn"
              aria-label="إلغاء الرد"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 hover:bg-white/15 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {pendingChatImage && (
          <div
            data-testid="pending-chat-image-preview"
            className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/30 bg-[#161230]/95 px-2.5 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <img
                src={sanitizeDisplayMediaUrl(pendingChatImage.url) || ''}
                alt="معاينة الصورة"
                className="h-9 w-9 shrink-0 rounded-lg border border-white/15 object-cover"
              />
              <div className="min-w-0 text-[11px]">
                <p className="font-bold text-amber-200">صورة جاهزة للإرسال</p>
                <p className="truncate text-slate-400">{pendingChatImage.name}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPendingChatImage(null)}
              data-testid="cancel-chat-image-btn"
              aria-label="إزالة الصورة"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 hover:bg-white/15 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {chatMediaError && (
          <p role="alert" className="px-2 text-[11px] text-rose-300">
            {chatMediaError}
          </p>
        )}

        {showMentionPicker && (
          <div
            data-testid="room-mention-picker"
            className="max-h-48 overflow-y-auto rounded-2xl border border-amber-300/30 bg-[#170930]/95 p-2 shadow-xl backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[10.5px] font-bold text-amber-200">
                اختر صديقاً أو عضواً لذكره
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowMentionPicker(false);
                  setMentionQuery('');
                }}
                aria-label="إغلاق قائمة الذكر"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
            {mentionCandidates.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-slate-400">
                لا توجد نتائج مطابقة للبحث
              </p>
            ) : (
              <div className="space-y-1">
                {mentionCandidates.map((candidate) => (
                  <button
                    key={candidate.uid}
                    type="button"
                    onClick={() => handleInsertMentionCandidate(candidate.displayName)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-white/10"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar
                        src={candidate.avatarUrl}
                        name={candidate.displayName}
                        size="xs"
                        isPrimaryOwner={candidate.isPrimaryOwner}
                        avatarFrameId={candidate.avatarFrame}
                      />
                      <span className="truncate text-xs font-bold text-white">
                        {candidate.displayName}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-amber-200/80">
                      {candidate.source === 'room' ? 'في الغرفة' : 'صديق'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5">
          <input
            ref={chatImageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            data-testid="room-chat-image-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleChatImageSelected(file);
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              setShowMentionPicker(false);
              setShowEmojiPicker((v) => !v);
            }}
            aria-label="إيموجي"
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-[#e5ba56]/30 bg-[#1f0f39]/90 text-[#f4d16c] transition-colors hover:border-[#f4d16c]/60 hover:bg-[#2b154e]"
          >
            <Smile className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="room-chat-image-btn"
            disabled={uploadingChatImage}
            onClick={() => chatImageInputRef.current?.click()}
            aria-label="إرسال صورة في الغرفة"
            title="إرفاق صورة"
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-[#e5ba56]/30 bg-[#1f0f39]/90 text-[#f4d16c] transition-colors hover:border-[#f4d16c]/60 hover:bg-[#2b154e] disabled:opacity-55"
          >
            {uploadingChatImage ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>

          <div className="relative flex min-w-0 flex-1 items-center">
            <label htmlFor="room-chat-input" className="sr-only">
              اكتب رسالة في الغرفة
            </label>
            <input
              ref={chatInputRef}
              id="room-chat-input"
              type="text"
              value={chatText}
              onChange={(e) => handleChatTextChange(e.target.value)}
              maxLength={400}
              placeholder={
                pendingChatImage
                  ? 'أضف تعليقاً على الصورة أو اضغط إرسال...'
                  : replyingTo
                    ? `اكتب ردك على ${replyingTo.senderName}...`
                    : 'اكتب تعليقاً في الغرفة...'
              }
              className="h-[44px] min-w-0 flex-1 rounded-full border border-white/14 bg-[#190d30]/92 pr-4 pl-10 text-[12.5px] text-white placeholder:text-slate-300/70 focus:border-[#e5ba56]/65 focus:outline-none"
            />
            <button
              type="button"
              data-testid="room-chat-mention-btn"
              onClick={() => {
                setShowEmojiPicker(false);
                setMentionQuery('');
                setShowMentionPicker((v) => !v);
              }}
              aria-label="ذكر صديق أو عضو"
              title="ذكر صديق"
              className={`absolute left-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                showMentionPicker
                  ? 'bg-amber-400/25 text-amber-200'
                  : 'text-amber-200/75 hover:bg-white/10 hover:text-amber-200'
              }`}
            >
              <AtSign className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="submit"
            aria-label="إرسال الرسالة"
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-[#fff2b8]/80 bg-[linear-gradient(180deg,#fce694_0%,#e4ab38_60%,#bd8017_100%)] text-[#211303] shadow-[0_0_18px_rgba(245,180,50,0.42),inset_0_1px_0_rgba(255,255,255,0.72)] transition-all hover:brightness-105 active:scale-95"
          >
            <Send className="h-4.5 w-4.5 stroke-[2.2]" aria-hidden="true" />
          </button>
        </form>
      </footer>

      {/* Compact Icon-Based Speaker Action Sheet */}
      {selectedSpeaker && (() => {
        const speakerRole =
          selectedSpeaker.occupiedByUid === room.hostId
            ? 'owner'
            : (savedMembersByUid.get(selectedSpeaker.occupiedByUid)?.role ??
              selectedSpeaker.roomRole ??
              (selectedSpeaker.isModerator ? 'moderator' : 'speaker'));
        const speakerRankMeta = getRoomRankMeta(speakerRole);
        const isSelfSpeaker = selectedSpeaker.occupiedByUid === currentUser.uid;
        const canPromoteThisSpeaker =
          canManageRanks &&
          !isSelfSpeaker &&
          !selectedSpeaker.isPrimaryOwner &&
          selectedSpeaker.occupiedByUid !== room.hostId &&
          (isHost || speakerRole !== 'co_owner');
        const assignableRoles = isHost
          ? ASSIGNABLE_ROOM_RANKS
          : (['moderator', 'vip_member', 'listener'] as const);
        const alreadyFriend = hasFriendshipWith(selectedSpeaker.occupiedByUid);
        const hasModActions =
          !isSelfSpeaker &&
          !selectedSpeaker.isPrimaryOwner &&
          (canMuteSpeakers ||
            ((canKick || canManageRequests) && !selectedSpeaker.isHost) ||
            (canLockSeats && !selectedSpeaker.isHost) ||
            (canBan && !selectedSpeaker.isHost));

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`ملف ${selectedSpeaker.displayName}`}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-2 backdrop-blur-[2px] sm:items-center sm:p-4"
            onClick={() => setSelectedSpeaker(null)}
          >
            <div
              className="w-full max-w-[360px] rounded-3xl border border-[#e5ba56]/45 bg-[linear-gradient(170deg,rgba(42,16,80,0.98)_0%,rgba(18,7,38,0.99)_100%)] p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Compact Horizontal Identity Row */}
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    src={selectedSpeaker.avatarUrl}
                    name={selectedSpeaker.displayName}
                    size="md"
                    isPrimaryOwner={Boolean(selectedSpeaker.isPrimaryOwner)}
                    avatarFrameId={
                      isSelfSpeaker
                        ? currentUser.equippedAvatarFrame || selectedSpeaker.avatarFrame
                        : selectedSpeaker.avatarFrame
                    }
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate font-display text-sm font-black text-white">
                        {selectedSpeaker.displayName}
                      </h3>
                      {selectedSpeaker.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-black ${speakerRankMeta.badgeClass}`}
                      >
                        {selectedSpeaker.isPrimaryOwner ? 'المالك العام' : speakerRankMeta.label}
                      </span>
                      <span className="text-[10px] font-semibold text-purple-200/70">
                        مايك #{selectedSpeaker.seatIndex + 1}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSpeaker(null)}
                  aria-label="إغلاق"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-slate-200 hover:bg-white/15"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Compact Icon Actions Grid */}
              <div className="mt-3">
                {isSelfSpeaker ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMute();
                        setSelectedSpeaker(null);
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-amber-300/30 bg-amber-500/12 py-2.5 text-amber-200 transition-transform active:scale-95"
                    >
                      {selectedSpeaker.isMuted ? (
                        <Mic className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <MicOff className="h-5 w-5" aria-hidden="true" />
                      )}
                      <span className="text-[11px] font-extrabold">
                        {selectedSpeaker.isMuted ? 'فتح المايك' : 'كتم المايك'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="step-down-mic-btn"
                      onClick={() => {
                        onVacateSeat();
                        setSelectedSpeaker(null);
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-rose-400/35 bg-rose-500/15 py-2.5 text-rose-200 transition-transform active:scale-95"
                    >
                      <UserMinus className="h-5 w-5" aria-hidden="true" />
                      <span className="text-[11px] font-extrabold">نزول</span>
                    </button>
                  </div>
                ) : (
                  <div
                    className={`grid gap-1.5 ${
                      !alreadyFriend && onVisitProfile ? 'grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const targetUid = selectedSpeaker.occupiedByUid;
                        setSelectedSpeaker(null);
                        onOpenGiftDrawer(targetUid);
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#fff0b8]/65 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] py-2.5 text-[#261102] shadow-md transition-transform active:scale-95"
                    >
                      <Gift className="h-4.5 w-4.5" aria-hidden="true" />
                      <span className="text-[10.5px] font-black">هدية</span>
                    </button>

                    <button
                      type="button"
                      data-testid="speaker-mention-btn"
                      onClick={() => {
                        const targetName = selectedSpeaker.displayName;
                        setSelectedSpeaker(null);
                        handleMentionUser(targetName);
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-fuchsia-300/35 bg-[#2a134e]/90 py-2.5 text-fuchsia-100 transition-transform active:scale-95"
                    >
                      <AtSign className="h-4.5 w-4.5 text-amber-300" aria-hidden="true" />
                      <span className="text-[10.5px] font-extrabold">ذكر</span>
                    </button>

                    {onVisitProfile && (
                      <button
                        type="button"
                        data-testid="speaker-visit-profile-btn"
                        onClick={() => {
                          const targetUid = selectedSpeaker.occupiedByUid;
                          setSelectedSpeaker(null);
                          onVisitProfile(targetUid);
                        }}
                        className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-white/15 bg-white/[0.07] py-2.5 text-white transition-transform active:scale-95"
                      >
                        <User className="h-4.5 w-4.5 text-amber-300" aria-hidden="true" />
                        <span className="text-[10.5px] font-extrabold">الملف</span>
                      </button>
                    )}

                    {!alreadyFriend && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendFriendRequest({
                            uid: selectedSpeaker.occupiedByUid,
                            displayName: selectedSpeaker.displayName,
                            handle: 'sawtna.member',
                            avatarUrl: selectedSpeaker.avatarUrl,
                            bio: '',
                            coins: 0,
                            totalGiftsSent: 0,
                            totalGiftsReceived: 0,
                            level: 5,
                          });
                          setSelectedSpeaker(null);
                        }}
                        className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-emerald-300/35 bg-emerald-500/15 py-2.5 text-emerald-200 transition-transform active:scale-95"
                      >
                        <UserPlus className="h-4.5 w-4.5" aria-hidden="true" />
                        <span className="text-[10.5px] font-extrabold">صداقة</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Throwable + Smiley Strip */}
              {selectedSpeaker.occupiedByUid && (
                <div className="mt-2.5 space-y-1.5">
                  {onSendThrow && (
                    <ThrowableActionBar
                      title="إرسال حركة سريعة"
                      compact
                      onSelectAction={(actionId) => {
                        onSendThrow({
                          actionId,
                          targetUid: selectedSpeaker.occupiedByUid!,
                          targetName: selectedSpeaker.displayName,
                        });
                        setSelectedSpeaker(null);
                      }}
                    />
                  )}
                  <div
                    className={`grid gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2 ${
                      ANIMATED_SMILEYS_CATALOG.length <= 8 ? 'grid-cols-4' : 'grid-cols-6'
                    }`}
                  >
                    {ANIMATED_SMILEYS_CATALOG.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`speaker-send-smiley-${item.id}`}
                        onClick={() => {
                          onSendMessage(
                            `${item.emoji} إلى ${selectedSpeaker.displayName}`,
                            undefined,
                            undefined,
                            undefined,
                            {
                              smileyId: item.id,
                              recipientId: selectedSpeaker.occupiedByUid!,
                              recipientName: selectedSpeaker.displayName,
                            }
                          );
                          setSelectedSpeaker(null);
                        }}
                        title={item.label}
                        className="flex h-9 w-full items-center justify-center rounded-lg border border-white/10 bg-[#27104c]/80 text-lg transition-transform hover:border-amber-300/60 active:scale-90"
                      >
                        <span className={item.animClass}>{item.emoji}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Rank Promotion Strip (for Owner / Co-Owner) */}
              {canPromoteThisSpeaker && (
                <div className="mt-2.5 rounded-2xl border border-amber-300/25 bg-[#120624]/80 p-2">
                  <p className="mb-1.5 text-[10px] font-bold text-amber-200/90">ترقية رتبة العضو</p>
                  <div
                    className={`grid gap-1 ${
                      assignableRoles.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    {assignableRoles.map((roleKey) => {
                      const meta = getRoomRankMeta(roleKey);
                      const isActiveRole =
                        speakerRole === roleKey ||
                        (roleKey === 'listener' && speakerRole === 'speaker');
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          onClick={() => {
                            void onModerateMember({
                              action: 'set_rank',
                              targetUid: selectedSpeaker.occupiedByUid,
                              role: roleKey,
                            });
                            setSelectedSpeaker(null);
                          }}
                          className={`min-h-[30px] rounded-xl border px-1 text-[10px] font-black transition-all active:scale-95 ${
                            isActiveRole
                              ? `${meta.badgeClass} ring-1 ring-amber-300/70`
                              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {meta.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact Moderation Icon Row */}
              {hasModActions && (
                <div className="mt-2.5 grid grid-cols-4 gap-1.5 border-t border-white/10 pt-2.5">
                  {canMuteSpeakers && (
                    <button
                      type="button"
                      onClick={() => {
                        onModMuteSpeaker(selectedSpeaker.occupiedByUid, !selectedSpeaker.isMuted);
                        setSelectedSpeaker(null);
                      }}
                      className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-300/25 bg-amber-500/10 py-1.5 text-amber-200 active:scale-95"
                    >
                      {selectedSpeaker.isMuted ? (
                        <Mic className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <MicOff className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span className="text-[9.5px] font-bold">
                        {selectedSpeaker.isMuted ? 'فك كتم' : 'كتم'}
                      </span>
                    </button>
                  )}

                  {(canKick || canManageRequests) && !selectedSpeaker.isHost && (
                    <button
                      type="button"
                      onClick={() => {
                        onDemoteSpeaker(selectedSpeaker.occupiedByUid);
                        setSelectedSpeaker(null);
                      }}
                      className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-white/15 bg-white/5 py-1.5 text-slate-200 active:scale-95"
                    >
                      <UserMinus className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <span className="text-[9.5px] font-bold">إنزال</span>
                    </button>
                  )}

                  {canLockSeats && !selectedSpeaker.isHost && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleSeatLock(selectedSpeaker.seatIndex);
                        setSelectedSpeaker(null);
                      }}
                      className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-400/25 bg-amber-500/10 py-1.5 text-amber-200 active:scale-95"
                    >
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span className="text-[9.5px] font-bold">قفل</span>
                    </button>
                  )}

                  {canBan && !selectedSpeaker.isHost && (
                    <button
                      type="button"
                      onClick={() => {
                        void onModerateMember({
                          action: 'ban',
                          targetUid: selectedSpeaker.occupiedByUid,
                          reason: 'حظر من الغرفة',
                        });
                        setSelectedSpeaker(null);
                      }}
                      className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-rose-500/35 bg-rose-500/15 py-1.5 text-rose-200 active:scale-95"
                    >
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      <span className="text-[9.5px] font-bold">حظر</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Members, Mic Requests & RBAC Management Modal */}
      {showMembersModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إدارة الأعضاء وطلبات المايك"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4"
          onClick={() => {
            setShowMembersModal(false);
            setEditingModMember(null);
          }}
        >
          <div
            className="studio-panel w-full max-w-[430px] rounded-t-3xl md:rounded-3xl p-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">الأعضاء والإدارة</h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  رتبتك: {getRoomRankMeta(myRole).label} ·{' '}
                  <span className="font-mono-num">{room.listenerCount}</span> متواجد
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMembersModal(false)}
                aria-label="إغلاق"
                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-white/10 bg-[#161230] text-slate-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className={`mt-3 grid gap-1.5 rounded-xl bg-[#110D22] p-1 ${isHost || currentUser.isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}>
              <button
                type="button"
                onClick={() => setMembersTab('members')}
                className={`min-h-[34px] rounded-lg text-[10.5px] font-bold ${
                  membersTab === 'members' ? 'luxe-violet-btn text-white' : 'text-slate-400'
                }`}
              >
                الأعضاء ({roomMembersList.length})
              </button>
              <button
                type="button"
                onClick={() => setMembersTab('requests')}
                className={`min-h-[34px] rounded-lg text-[10.5px] font-bold ${
                  membersTab === 'requests' ? 'luxe-violet-btn text-white' : 'text-slate-400'
                }`}
              >
                الطلبات ({pendingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setMembersTab('bans')}
                className={`min-h-[34px] rounded-lg text-[10.5px] font-bold ${
                  membersTab === 'bans' ? 'luxe-violet-btn text-white' : 'text-slate-400'
                }`}
              >
                الحظر ({(room.bans ?? []).length})
              </button>
              {(isHost || currentUser.isAdmin) && (
                <button
                  type="button"
                  onClick={() => setMembersTab('ranks')}
                  data-testid="room-rank-permissions-tab"
                  className={`min-h-[34px] rounded-lg text-[10.5px] font-bold ${
                    membersTab === 'ranks' ? 'luxe-violet-btn text-white' : 'text-amber-300/80'
                  }`}
                >
                  صلاحيات الرتب
                </button>
              )}
            </div>

            {editingModMember ? (
              <div className="mt-4 space-y-3 rounded-2xl border border-violet-400/30 bg-[#161230] p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-white">
                    إدارة رتبة: {editingModMember.displayName}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingModMember(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    رجوع
                  </button>
                </div>

                {/* Quick Rank Promotion Buttons */}
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-bold text-amber-200/90">اختر رتبة العضو</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(isHost
                      ? ASSIGNABLE_ROOM_RANKS
                      : (['moderator', 'vip_member', 'listener'] as const)
                    ).map((roleKey) => {
                      const meta = getRoomRankMeta(roleKey);
                      const isCurrent =
                        editingModMember.role === roleKey ||
                        (roleKey === 'listener' && editingModMember.role === 'speaker');
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          onClick={async () => {
                            await onModerateMember({
                              action: 'set_rank',
                              targetUid: editingModMember.uid,
                              role: roleKey,
                              permissions:
                                roleKey === 'moderator' ? selectedModPerms : undefined,
                            });
                            setEditingModMember(null);
                          }}
                          className={`rounded-xl border p-2 text-right transition-all active:scale-95 ${
                            isCurrent
                              ? `${meta.badgeClass} ring-1 ring-amber-300/70`
                              : 'border-white/10 bg-[#0D0A1B] text-slate-200 hover:border-amber-300/40'
                          }`}
                        >
                          <p className="text-xs font-black">{meta.label}</p>
                          <p className="mt-0.5 text-[9.5px] opacity-80">{meta.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                  <p className="text-[10.5px] font-bold text-violet-200">
                    صلاحيات مخصصة (عند تعيين مشرف)
                  </p>
                  {MOD_PERMISSION_LABELS.map((perm) => {
                    const checked = selectedModPerms.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex cursor-pointer items-center justify-between rounded-xl bg-[#0D0A1B] px-3 py-2 text-xs text-slate-200"
                      >
                        <span>{perm.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedModPerms((prev) =>
                              checked ? prev.filter((p) => p !== perm.id) : [...prev, perm.id]
                            )
                          }
                          className="accent-amber-400"
                        />
                      </label>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onModerateMember({
                        action: 'set_rank',
                        targetUid: editingModMember.uid,
                        role: 'moderator',
                        permissions: selectedModPerms,
                      });
                      setEditingModMember(null);
                    }}
                    className="luxe-gold-btn min-h-[38px] flex-1 rounded-xl text-xs font-extrabold"
                  >
                    حفظ كمشرف بالصلاحيات
                  </button>
                  {(editingModMember.role === 'moderator' ||
                    editingModMember.role === 'co_owner' ||
                    editingModMember.role === 'vip_member') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onModerateMember({
                          action: 'set_rank',
                          targetUid: editingModMember.uid,
                          role: 'listener',
                        });
                        setEditingModMember(null);
                      }}
                      className="min-h-[38px] rounded-xl bg-rose-500/20 px-3 text-xs font-bold text-rose-200"
                    >
                      تنزيل لعضو
                    </button>
                  )}
                </div>
              </div>
            ) : membersTab === 'members' ? (
              <div className="mt-3 space-y-2">
                {roomMembersList.map((member) => (
                  <div
                    key={member.uid}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#161230] px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowMembersModal(false);
                        openUserQuickMenu({
                          uid: member.uid,
                          displayName: member.displayName,
                          avatarUrl: member.avatarUrl,
                          avatarFrame:
                            member.uid === currentUser.uid
                              ? currentUser.equippedAvatarFrame || member.avatarFrame
                              : member.avatarFrame,
                          isPrimaryOwner: Boolean(member.isPrimaryOwner),
                          verifyBadge: member.verifyBadge,
                        });
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-right hover:opacity-90 rounded-xl focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <Avatar
                        src={member.avatarUrl}
                        name={member.displayName}
                        size="sm"
                        isPrimaryOwner={Boolean(member.isPrimaryOwner)}
                        avatarFrameId={
                          member.uid === currentUser.uid
                            ? currentUser.equippedAvatarFrame || member.avatarFrame
                            : member.avatarFrame
                        }
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{member.displayName}</span>
                          {member.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[9px] font-black ${
                              getRoomRankMeta(member.role).badgeClass
                            }`}
                          >
                            {getRoomRankMeta(member.role).label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          Lv.{member.level || 1}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowMembersModal(false);
                          openUserQuickMenu({
                            uid: member.uid,
                            displayName: member.displayName,
                            avatarUrl: member.avatarUrl,
                            avatarFrame:
                              member.uid === currentUser.uid
                                ? currentUser.equippedAvatarFrame || member.avatarFrame
                                : member.avatarFrame,
                            isPrimaryOwner: Boolean(member.isPrimaryOwner),
                            verifyBadge: member.verifyBadge,
                          });
                        }}
                        className="rounded-lg border border-amber-300/25 bg-amber-400/10 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-400/20"
                      >
                        خيارات
                      </button>
                      {canManageRanks &&
                        !member.isPrimaryOwner &&
                        member.uid !== room.hostId &&
                        member.uid !== currentUser.uid &&
                        (isHost || member.role !== 'co_owner') && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingModMember(member);
                            setSelectedModPerms(
                              member.permissions.length > 0
                                ? member.permissions
                                : ['mute_speakers', 'manage_mic_requests', 'manage_messages']
                            );
                          }}
                          className="rounded-lg border border-violet-300/35 bg-violet-500/20 px-2 py-1 text-[10px] font-bold text-violet-200 hover:bg-violet-500/35"
                        >
                          رتبة
                        </button>
                      )}
                      {canKick &&
                        !member.isPrimaryOwner &&
                        member.uid !== room.hostId &&
                        member.uid !== currentUser.uid && (
                        <button
                          type="button"
                          onClick={() => void onModerateMember({ action: 'kick', targetUid: member.uid })}
                          className="rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-200"
                        >
                          طرد
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : membersTab === 'requests' ? (
              <div className="mt-3 space-y-2">
                {pendingRequests.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    لا توجد طلبات صعود إلى المايك حالياً.
                  </p>
                ) : (
                  pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      data-testid={`mic-request-item-${req.uid}`}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/20 bg-[#161230] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={req.avatarUrl}
                          name={req.displayName}
                          size="sm"
                          avatarFrameId={
                            req.uid === currentUser.uid
                              ? currentUser.equippedAvatarFrame
                              : room.members?.find((m) => m.uid === req.uid)?.avatarFrame
                          }
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">{req.displayName}</p>
                          <p className="text-[10px] text-amber-300">المستوى {req.level}</p>
                        </div>
                      </div>
                      {canManageRequests && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`accept-mic-req-${req.uid}`}
                            onClick={() => void onDecideMicRequest(req.id, 'accepted')}
                            className="luxe-gold-btn min-h-[32px] rounded-lg px-2.5 text-[10px] font-extrabold"
                          >
                            قبول
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDecideMicRequest(req.id, 'rejected')}
                            className="min-h-[32px] rounded-lg bg-rose-500/20 px-2.5 text-[10px] font-bold text-rose-200"
                          >
                            رفض
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : membersTab === 'bans' ? (
              <div className="mt-3 space-y-2">
                {(room.bans ?? []).length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">لا يوجد أعضاء محظورون.</p>
                ) : (
                  (room.bans ?? []).map((ban) => (
                    <div
                      key={ban.uid}
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#161230] px-3 py-2.5"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">{ban.displayName}</p>
                        <p className="text-[10px] text-slate-400">{ban.reason}</p>
                      </div>
                      {canBan && (
                        <button
                          type="button"
                          onClick={() => void onModerateMember({ action: 'unban', targetUid: ban.uid })}
                          className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200"
                        >
                          فك الحظر
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : membersTab === 'ranks' ? (
              <div className="mt-3 space-y-3 rounded-2xl border border-amber-300/25 bg-[#161230] p-3.5" data-testid="room-rank-permissions-panel">
                <p className="text-[11px] leading-relaxed text-purple-200/85">
                  اضبط الصلاحيات الخاصة بكل رتبة داخل الغرفة. تُطبَّق مباشرةً على جميع الأعضاء الحاملين لهذه الرتبة.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRankForPerms('co_owner')}
                    className={`min-h-[38px] rounded-xl border text-xs font-black transition-colors ${
                      selectedRankForPerms === 'co_owner'
                        ? 'border-fuchsia-300/80 bg-fuchsia-500/25 text-fuchsia-100'
                        : 'border-white/10 bg-[#0D0A1B] text-slate-300'
                    }`}
                  >
                    نائب مدير
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRankForPerms('moderator')}
                    className={`min-h-[38px] rounded-xl border text-xs font-black transition-colors ${
                      selectedRankForPerms === 'moderator'
                        ? 'border-violet-300/80 bg-violet-500/25 text-violet-100'
                        : 'border-white/10 bg-[#0D0A1B] text-slate-300'
                    }`}
                  >
                    مشرف
                  </button>
                </div>
                <div className="space-y-1.5">
                  {MOD_PERMISSION_LABELS.map((perm) => {
                    const checked = rankPermsDraft.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-white/5 bg-[#0D0A1B] px-3 py-2.5 text-xs text-slate-100"
                      >
                        <span>{perm.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRankPermsDraft((prev) =>
                              checked ? prev.filter((p) => p !== perm.id) : [...prev, perm.id]
                            )
                          }
                          className="h-4 w-4 accent-amber-400"
                        />
                      </label>
                    );
                  })}
                </div>
                {rankPermsMsg && (
                  <p className="text-center text-[11px] font-bold text-emerald-300">{rankPermsMsg}</p>
                )}
                <button
                  type="button"
                  disabled={savingRankPerms}
                  onClick={async () => {
                    setSavingRankPerms(true);
                    setRankPermsMsg('');
                    try {
                      await updateRoomRolePermissionsApi(
                        currentUser.uid,
                        room.id,
                        selectedRankForPerms,
                        rankPermsDraft
                      );
                      setRankPermsMsg(
                        `تم حفظ صلاحيات رتبة ${selectedRankForPerms === 'co_owner' ? 'نائب مدير' : 'مشرف'} بنجاح.`
                      );
                    } catch (err) {
                      setRankPermsMsg(err instanceof Error ? err.message : 'تعذر حفظ الصلاحيات.');
                    } finally {
                      setSavingRankPerms(false);
                    }
                  }}
                  className="luxe-gold-btn min-h-[42px] w-full rounded-xl text-xs font-black disabled:opacity-50"
                >
                  {savingRankPerms ? 'جاري الحفظ...' : 'حفظ صلاحيات الرتبة'}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Room Settings & Ownership Transfer Modal */}
      {showSettingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إعدادات الغرفة"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            className="studio-panel w-full max-w-[430px] rounded-t-3xl md:rounded-3xl p-4 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-base font-bold text-white">إعدادات الغرفة</h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {(() => {
              const allJoinedMap = new Map<string, RoomMemberInfo & { isPresentNow: boolean }>();
              const presentUidSet = new Set(roomMembersList.map((m) => m.uid));
              for (const m of roomMembersList) {
                allJoinedMap.set(m.uid, { ...m, isPresentNow: true });
              }
              for (const saved of room.members ?? []) {
                if (!saved?.uid || allJoinedMap.has(saved.uid)) continue;
                allJoinedMap.set(saved.uid, {
                  ...saved,
                  role: saved.uid === room.hostId ? 'owner' : saved.role,
                  isPresentNow: presentUidSet.has(saved.uid),
                });
              }
              if (!allJoinedMap.has(room.hostId)) {
                allJoinedMap.set(room.hostId, {
                  uid: room.hostId,
                  displayName: room.hostName,
                  avatarUrl: room.hostAvatar,
                  level: 1,
                  role: 'owner',
                  permissions: [],
                  isMutedByMod: false,
                  isPrimaryOwner: hostIsPrimaryOwner,
                  audioStatus: 'disconnected',
                  joinedAt: room.createdAt,
                  isPresentNow: presentUidSet.has(room.hostId),
                });
              }
              const allJoinedMembers = Array.from(allJoinedMap.values()).sort((a, b) => {
                const orderDiff = getRoomRankMeta(a.role).order - getRoomRankMeta(b.role).order;
                if (orderDiff !== 0) return orderDiff;
                if (a.isPresentNow !== b.isPresentNow) return a.isPresentNow ? -1 : 1;
                return a.displayName.localeCompare(b.displayName, 'ar');
              });

              const countCoOwners = allJoinedMembers.filter((m) => m.role === 'co_owner').length;
              const countMods = allJoinedMembers.filter((m) => m.role === 'moderator').length;
              const countVip = allJoinedMembers.filter((m) => m.role === 'vip_member').length;

              return (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#110D22] p-1">
                    <button
                      type="button"
                      onClick={() => setSettingsTab('general')}
                      className={`min-h-[34px] rounded-lg text-xs font-extrabold transition-colors ${
                        settingsTab === 'general' ? 'luxe-violet-btn text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      إعدادات عامة
                    </button>
                    <button
                      type="button"
                      data-testid="settings-members-ranks-tab"
                      onClick={() => setSettingsTab('members')}
                      className={`min-h-[34px] rounded-lg text-xs font-extrabold transition-colors ${
                        settingsTab === 'members' ? 'luxe-gold-btn text-[#261102]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      الأعضاء والرتب ({allJoinedMembers.length})
                    </button>
                  </div>

                  {settingsTab === 'members' && (
                    <div className="mt-3 space-y-2.5" data-testid="settings-members-ranks-panel">
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        <div className="rounded-xl border border-fuchsia-300/25 bg-fuchsia-500/10 py-1.5">
                          <p className="font-mono-num text-sm font-black text-fuchsia-200">{countCoOwners}</p>
                          <p className="text-[10px] font-bold text-fuchsia-100/80">نائب مدير</p>
                        </div>
                        <div className="rounded-xl border border-violet-300/25 bg-violet-500/10 py-1.5">
                          <p className="font-mono-num text-sm font-black text-violet-200">{countMods}</p>
                          <p className="text-[10px] font-bold text-violet-100/80">مشرف</p>
                        </div>
                        <div className="rounded-xl border border-cyan-300/25 bg-cyan-500/10 py-1.5">
                          <p className="font-mono-num text-sm font-black text-cyan-200">{countVip}</p>
                          <p className="text-[10px] font-bold text-cyan-100/80">عضو مميز</p>
                        </div>
                      </div>

                      <div className="max-h-[55vh] space-y-2 overflow-y-auto pl-0.5">
                        {allJoinedMembers.map((member) => {
                          const meta = getRoomRankMeta(member.role);
                          const canEditThisMember =
                            canManageRanks &&
                            !member.isPrimaryOwner &&
                            member.uid !== room.hostId &&
                            member.uid !== currentUser.uid &&
                            (isHost || member.role !== 'co_owner');
                          const assignable = isHost
                            ? ASSIGNABLE_ROOM_RANKS
                            : (['moderator', 'vip_member', 'listener'] as const);
                          return (
                            <div
                              key={member.uid}
                              className="rounded-2xl border border-white/10 bg-[#140d28]/90 p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowSettingsModal(false);
                                    openUserQuickMenu({
                                      uid: member.uid,
                                      displayName: member.displayName,
                                      avatarUrl: member.avatarUrl,
                                      avatarFrame:
                                        member.uid === currentUser.uid
                                          ? currentUser.equippedAvatarFrame || member.avatarFrame
                                          : member.avatarFrame,
                                      isPrimaryOwner: Boolean(member.isPrimaryOwner),
                                      verifyBadge: member.verifyBadge,
                                    });
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
                                >
                                  <div className="relative shrink-0">
                                    <Avatar
                                      src={member.avatarUrl}
                                      name={member.displayName}
                                      size="sm"
                                      isPrimaryOwner={Boolean(member.isPrimaryOwner)}
                                      avatarFrameId={
                                        member.uid === currentUser.uid
                                          ? currentUser.equippedAvatarFrame || member.avatarFrame
                                          : member.avatarFrame
                                      }
                                    />
                                    {member.isPresentNow && (
                                      <span
                                        title="متواجد الآن"
                                        className="absolute bottom-0 left-0 h-2.5 w-2.5 rounded-full border border-[#140d28] bg-emerald-400"
                                      />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate text-xs font-extrabold text-white">
                                        {member.displayName}
                                      </span>
                                      {member.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                                    </div>
                                    <p className="mt-0.5 text-[10px] text-slate-400">
                                      {member.isPresentNow ? 'متواجد الآن' : 'منضم للغرفة'} · Lv.{member.level || 1}
                                    </p>
                                  </div>
                                </button>
                                <span
                                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-black ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                              </div>

                              {canEditThisMember && (
                                <div
                                  className={`mt-2 grid gap-1 border-t border-white/10 pt-2 ${
                                    assignable.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                                  }`}
                                >
                                  {assignable.map((roleKey) => {
                                    const rMeta = getRoomRankMeta(roleKey);
                                    const isActive =
                                      member.role === roleKey ||
                                      (roleKey === 'listener' && member.role === 'speaker');
                                    return (
                                      <button
                                        key={roleKey}
                                        type="button"
                                        onClick={() =>
                                          void onModerateMember({
                                            action: 'set_rank',
                                            targetUid: member.uid,
                                            role: roleKey,
                                          })
                                        }
                                        className={`min-h-[28px] rounded-xl border px-1 text-[10px] font-black transition-all active:scale-95 ${
                                          isActive
                                            ? `${rMeta.badgeClass} ring-1 ring-amber-300/65`
                                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                                        }`}
                                      >
                                        {rMeta.shortLabel}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            {settingsTab === 'general' && (
            <>
            <form onSubmit={handleSaveSettings} className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">اسم الغرفة</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0A0817] px-3 text-xs text-white"
                />
              </div>

              <div>
                <span className="mb-1 block text-xs text-slate-300">صورة الغرفة (تظهر بالبطاقة والخلفية)</span>
                <input
                  ref={roomCoverInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  data-testid="room-settings-cover-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleRoomCoverSelected(file);
                  }}
                  className="hidden"
                />
                <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#0A0817] p-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {sanitizeDisplayMediaUrl(editCoverImage) ? (
                      <img
                        src={sanitizeDisplayMediaUrl(editCoverImage) || ''}
                        alt="صورة الغرفة"
                        data-testid="room-settings-cover-preview"
                        className="h-12 w-16 shrink-0 rounded-xl object-cover border border-amber-300/25"
                      />
                    ) : (
                      <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#161230] text-slate-400">
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 text-[11px]">
                      <p className="truncate font-bold text-white">
                        {sanitizeDisplayMediaUrl(editCoverImage) ? 'صورة الغرفة الحالية' : 'خلفية الثيم الافتراضية'}
                      </p>
                      <p className="text-slate-400">PNG / JPG / WebP / GIF</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid="room-settings-cover-btn"
                      disabled={uploadingRoomCover}
                      onClick={() => roomCoverInputRef.current?.click()}
                      className="luxe-violet-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-[11px] font-bold text-white disabled:opacity-55"
                    >
                      {uploadingRoomCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{uploadingRoomCover ? 'جارٍ الرفع...' : 'تغيير الصورة'}</span>
                    </button>
                    {editCoverImage && (
                      <button
                        type="button"
                        data-testid="room-settings-clear-cover-btn"
                        onClick={() => setEditCoverImage('')}
                        aria-label="العودة لصورة الثيم الافتراضية"
                        className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <span className="mb-1 block text-xs text-slate-300">خلفية وثيم الغرفة</span>
                <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#0A0817] p-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-xl border border-amber-300/25 bg-[#161230]">
                      {activeTheme.isAnimated && activeTheme.animatedVariant ? (
                        <AnimatedRoomBackground variant={activeTheme.animatedVariant} compact />
                      ) : activeTheme.imageUrl ? (
                        <img
                          src={activeTheme.imageUrl}
                          alt={activeTheme.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full" style={{ background: activeTheme.gradientCss }} />
                      )}
                    </div>
                    <div className="min-w-0 text-[11px]">
                      <p className="truncate font-bold text-white">{activeTheme.name}</p>
                      <p className="text-slate-400">اختر من خلفياتك أو خلفيات الحيوانات الخيالية</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="room-settings-theme-btn"
                    onClick={() => {
                      setShowSettingsModal(false);
                      onOpenThemeModal();
                    }}
                    className="luxe-gold-btn inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-bold"
                  >
                    <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تغيير الخلفية</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">التصنيف</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as Exclude<RoomCategory, 'الكل'>)}
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0A0817] px-2 text-xs text-white"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">المقاعد (حسب مستوى الغرفة)</label>
                  <select
                    value={editMaxSeats}
                    onChange={(e) => setEditMaxSeats(Number(e.target.value))}
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0A0817] px-2 text-xs text-white"
                  >
                    {ROOM_SEAT_TIERS.map((tier) => {
                      const reqLevel = getMinimumLevelForSeats(tier);
                      const unlocked = levelProgress.level >= reqLevel || Boolean(currentUser.isAdmin);
                      return (
                        <option key={tier} value={tier} disabled={!unlocked}>
                          {tier === 0 ? 'مغلقة (حتى مستوى 10)' : `${tier} مايك`} {unlocked ? '(متاح)' : `(يتطلب مستوى ${reqLevel})`}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">تخطيط المايكات</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'default', label: 'الافتراضي' },
                      { id: 'two_top_eight_bottom', label: '٢ أعلى · الباقي موزّع أسفل' },
                      { id: 'grid_4', label: 'شبكة ٤×' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditMicLayout(opt.id)}
                      className={`min-h-[38px] rounded-xl border px-1.5 text-[10.5px] font-bold ${
                        editMicLayout === opt.id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[10px] text-purple-300/75">
                  يتحول التخطيط تلقائياً إلى وضع الجولات (٢ بالأعلى + علامة تحدي) عند بدء جولة بين عضوين.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">نظام استخدام المايكات</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMicAccessMode('open')}
                    className={`min-h-[38px] rounded-xl border px-2 text-xs font-bold ${
                      editMicAccessMode === 'open'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-[#0A0817] text-slate-400'
                    }`}
                  >
                    مفتوح لأي شخص
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditMicAccessMode('request_only')}
                    className={`min-h-[38px] rounded-xl border px-2 text-xs font-bold ${
                      editMicAccessMode === 'request_only'
                        ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                        : 'border-white/10 bg-[#0A0817] text-slate-400'
                    }`}
                  >
                    بموافقة الإدارة
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">الخصوصية</label>
                  <select
                    value={editPrivacy}
                    onChange={(e) => setEditPrivacy(e.target.value as RoomPrivacy)}
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0A0817] px-2 text-xs text-white"
                  >
                    <option value="public">عامة</option>
                    <option value="private">خاصة بكلمة مرور</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">اللغة</label>
                  <select
                    value={editLanguage}
                    onChange={(e) => setEditLanguage(e.target.value as RoomLanguage)}
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0A0817] px-2 text-xs text-white"
                  >
                    <option value="ar">العربية</option>
                    <option value="en">English</option>
                    <option value="mixed">متنوعة</option>
                  </select>
                </div>
              </div>

              {editPrivacy === 'private' && (
                <div>
                  <label className="mb-1 block text-xs text-slate-300">كلمة مرور جديدة (اختياري)</label>
                  <input
                    type="password"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="اتركه فارغاً للإبقاء على الحالي"
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0A0817] px-3 text-xs text-white"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-slate-300">الوصف</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0A0817] p-2.5 text-xs text-white"
                />
              </div>

              {settingsError && <p className="text-xs text-rose-300">{settingsError}</p>}

              <button type="submit" className="luxe-gold-btn min-h-[42px] w-full rounded-xl text-xs font-extrabold">
                حفظ التعديلات
              </button>
            </form>

            {isHost && (
              <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                <p className="text-xs font-bold text-slate-300">إدارة الملكية وإنهاء الغرفة</p>
                <div className="flex gap-2">
                  <select
                    value={transferUid}
                    onChange={(e) => setTransferUid(e.target.value)}
                    className="min-h-[38px] flex-1 rounded-xl border border-white/10 bg-[#0A0817] px-2 text-xs text-white"
                  >
                    <option value="">اختر عضواً لنقل الملكية...</option>
                    {roomMembersList
                      .filter((m) => m.uid !== room.hostId)
                      .map((m) => (
                        <option key={m.uid} value={m.uid}>{m.displayName}</option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!transferUid}
                    onClick={async () => {
                      if (!transferUid) return;
                      await onUpdateRoomSettings({ transferHostUid: transferUid });
                      setShowSettingsModal(false);
                    }}
                    className="luxe-violet-btn min-h-[38px] rounded-xl px-3 text-xs font-bold text-white disabled:opacity-45"
                  >
                    نقل الملكية
                  </button>
                </div>

                <div className={currentUser.isAdmin ? 'grid grid-cols-2 gap-2 pt-1' : 'pt-1'}>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateRoomSettings({ status: 'ended' });
                      setShowSettingsModal(false);
                      onLeaveRoom();
                    }}
                    className="min-h-[38px] w-full rounded-xl border border-amber-400/35 bg-amber-500/15 text-xs font-bold text-amber-200"
                  >
                    إغلاق الغرفة مؤقتاً
                  </button>
                  {currentUser.isAdmin && (
                    <button
                      type="button"
                      onClick={async () => {
                        setShowSettingsModal(false);
                        await onDeleteRoom();
                      }}
                      className="min-h-[38px] rounded-xl border border-rose-500/35 bg-rose-500/20 text-xs font-bold text-rose-200"
                    >
                      حذف الغرفة (إدارة)
                    </button>
                  )}
                </div>
              </div>
            )}
            </>
            )}
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setReportModal(null)}
        >
          <div
            className="studio-panel w-full max-w-[360px] rounded-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-sm font-bold text-white">تقديم بلاغ للإدارة</h3>
            <p className="mt-1 text-xs text-slate-400">{reportModal.targetLabel}</p>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="اذكر سبب البلاغ بوضوح..."
              className="mt-3 w-full rounded-xl border border-white/10 bg-[#0A0817] p-3 text-xs text-white"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (!reportReason.trim()) return;
                  await onSubmitReport({
                    ...reportModal,
                    roomId: room.id,
                    reason: reportReason.trim(),
                  });
                  setReportReason('');
                  setReportModal(null);
                }}
                className="luxe-gold-btn min-h-[38px] flex-1 rounded-xl text-xs font-extrabold"
              >
                إرسال البلاغ
              </button>
              <button
                type="button"
                onClick={() => setReportModal(null)}
                className="min-h-[38px] rounded-xl border border-white/10 px-4 text-xs text-slate-300"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Info Modal (Room Cover, Level, Members Count, Owner, Top Supporters) */}
      {showRoomInfoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`معلومات غرفة ${room.title}`}
          data-testid="room-info-modal"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/78 backdrop-blur-sm md:items-center md:p-4"
          onClick={() => setShowRoomInfoModal(false)}
        >
          <div
            className="studio-panel max-h-[86dvh] w-full max-w-[420px] overflow-y-auto rounded-t-3xl p-4 md:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-base font-bold text-white">معلومات الغرفة</h3>
              <button
                type="button"
                onClick={() => setShowRoomInfoModal(false)}
                aria-label="إغلاق معلومات الغرفة"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200 hover:bg-white/15"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Room Identity */}
            <div className="mt-3.5 flex items-center gap-3 rounded-2xl border border-amber-300/20 bg-[#120926] p-3">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#e5ba56]/60 bg-[#1b0b38]">
                {roomCoverUrl ? (
                  <img
                    src={roomCoverUrl}
                    alt={room.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center"
                    style={{ background: activeTheme.gradientCss }}
                  >
                    <Sparkles className="h-5 w-5 text-amber-300" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="truncate font-display text-sm font-extrabold text-white">
                  {room.title}
                </h4>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                  <span className="font-mono-num text-[#e6d5ff]">#{room.roomNumber ?? 10001}</span>
                  <span aria-hidden="true" className="text-amber-300/50">·</span>
                  <span className="font-semibold text-[#fde68a]">
                    <span className="font-mono-num">{room.giftCoinsTotal.toLocaleString('en-US')}</span> دعم
                  </span>
                </div>
                {room.description && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{room.description}</p>
                )}
              </div>
              {roomCoverUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setShowRoomInfoModal(false);
                    setReportModal({
                      targetType: 'room_cover',
                      targetId: room.id,
                      targetUid: room.hostId,
                      targetName: room.hostName,
                      targetLabel: `صورة غلاف غرفة "${room.title}"`,
                      evidence: {
                        mediaUrl: roomCoverUrl,
                        mediaKind: 'image',
                        roomCoverUrl,
                        roomTitle: room.title,
                      },
                    });
                  }}
                  title="الإبلاغ عن صورة الغلاف"
                  aria-label="الإبلاغ عن صورة غلاف الغرفة"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Level & Member Count */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowRoomInfoModal(false);
                  setShowLevelsModal(true);
                }}
                className="flex flex-col items-start rounded-2xl border border-[#e5ba56]/35 bg-[#1a1030] p-3 text-right transition-colors hover:border-[#f4d16c]"
              >
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#fde68a]">
                  <Sparkles className="h-3.5 w-3.5 text-[#f4d16c]" aria-hidden="true" />
                  مستوى الغرفة
                </span>
                <span className="mt-1 font-mono-num text-lg font-extrabold text-white">
                  Lv.{levelProgress.level}
                </span>
                <span className="mt-0.5 text-[10px] text-slate-400">عرض تفاصيل المستويات</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRoomInfoModal(false);
                  setMembersTab('members');
                  setShowMembersModal(true);
                }}
                className="flex flex-col items-start rounded-2xl border border-white/12 bg-[#1a1030] p-3 text-right transition-colors hover:border-violet-400/55"
              >
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-200">
                  <Users className="h-3.5 w-3.5 text-[#e5ba56]" aria-hidden="true" />
                  الأشخاص داخل الغرفة
                </span>
                <span className="mt-1 font-mono-num text-lg font-extrabold text-white">
                  {room.listenerCount}/{maxListenersAllowed}
                </span>
                <span className="mt-0.5 text-[10px] text-slate-400">عرض قائمة الأعضاء</span>
              </button>
            </div>

            {/* Room Owner */}
            <div className="mt-3 rounded-2xl border border-white/10 bg-[#120926] p-3">
              <p className="mb-2 text-[11px] font-bold text-amber-200">مالك الغرفة</p>
              <button
                type="button"
                onClick={() => {
                  setShowRoomInfoModal(false);
                  openUserQuickMenu({
                    uid: room.hostId,
                    displayName: room.hostName,
                    avatarUrl: room.hostAvatar,
                    avatarFrame:
                      room.hostId === currentUser.uid
                        ? currentUser.equippedAvatarFrame || room.hostAvatarFrame
                        : room.hostAvatarFrame,
                    isPrimaryOwner: hostIsPrimaryOwner,
                  });
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/[0.04] p-2 text-right transition-colors hover:bg-white/[0.08]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    src={room.hostAvatar}
                    name={room.hostName}
                    size="sm"
                    isPrimaryOwner={hostIsPrimaryOwner}
                    avatarFrameId={
                      room.hostId === currentUser.uid
                        ? currentUser.equippedAvatarFrame || room.hostAvatarFrame
                        : room.hostAvatarFrame
                    }
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">{room.hostName}</p>
                    <p className="text-[10px] text-amber-200/80">
                      {hostIsPrimaryOwner ? 'المالك الرئيسي' : 'صاحب الغرفة'}
                    </p>
                  </div>
                </div>
                <Crown className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              </button>
            </div>

            {/* Top Supporters */}
            <div className="mt-3 rounded-2xl border border-amber-300/20 bg-[#120926] p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
                  <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>أفضل الداعمين</span>
                </p>
                <span className="font-mono-num text-[10px] text-slate-400">
                  الإجمالي: {room.giftCoinsTotal.toLocaleString('en-US')}
                </span>
              </div>

              {topSupporters.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-slate-400">
                  لا توجد هدايا مسجلة في هذه الجلسة بعد.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {topSupporters.map((sup, idx) => (
                    <button
                      key={sup.uid}
                      type="button"
                      onClick={() => {
                        setShowRoomInfoModal(false);
                        openUserQuickMenu({
                          uid: sup.uid,
                          displayName: sup.name,
                          avatarUrl: sup.avatar,
                          avatarFrame: sup.avatarFrame,
                          isPrimaryOwner: sup.isPrimaryOwner,
                        });
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-right transition-colors hover:bg-white/[0.08]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-num text-[10px] font-black ${
                            idx === 0
                              ? 'bg-amber-400 text-[#1d1202]'
                              : idx === 1
                                ? 'bg-slate-300 text-[#111]'
                                : idx === 2
                                  ? 'bg-amber-700 text-amber-100'
                                  : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <Avatar
                          src={sup.avatar}
                          name={sup.name}
                          size="xs"
                          isPrimaryOwner={sup.isPrimaryOwner}
                          avatarFrameId={sup.avatarFrame}
                        />
                        <span className="truncate text-xs font-bold text-white">{sup.name}</span>
                      </div>
                      <span className="shrink-0 font-mono-num text-[11px] font-extrabold text-[#fde68a]">
                        {sup.coins.toLocaleString('en-US')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Invite Friend to Room Modal */}
      {showInviteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="دعوة صديق إلى الغرفة"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowInviteModal(false)}
        >
          <div
            className="studio-panel w-full max-w-[380px] rounded-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-bold text-white">دعوة صديق إلى الغرفة</h3>
            <p className="mt-1 text-xs text-slate-400">
              اختر صديقاً لإرسال دعوة انضمام مباشرة إلى {room.title}
            </p>

            <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
              {friends.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  أضف أصدقاء من قسم الأصدقاء لإرسال دعوات مباشرة.
                </p>
              ) : (
                friends.map((friend) => {
                  const sent = Boolean(invitedUids[friend.uid]);
                  return (
                    <div
                      key={friend.uid}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#161230] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={friend.avatarUrl}
                          name={friend.displayName}
                          size="sm"
                          isOnline={friend.isOnline}
                          avatarFrameId={friend.equippedAvatarFrame}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">{friend.displayName}</p>
                          <p className="truncate text-[11px] text-slate-400">@{friend.handle}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={sent}
                        onClick={() => {
                          onInviteFriend(friend);
                          setInvitedUids((prev) => ({ ...prev, [friend.uid]: true }));
                        }}
                        className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold ${
                          sent ? 'bg-emerald-500/15 text-emerald-300' : 'luxe-gold-btn'
                        }`}
                      >
                        {sent ? 'تمت الدعوة' : 'دعوة'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowInviteModal(false)}
              className="mt-4 min-h-[40px] w-full rounded-xl border border-amber-200/12 bg-[#161230] text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Single Empty Mic Action Modal (Lock/Unlock or Sit) */}
      {selectedEmptySeat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`إدارة المايك رقم ${selectedEmptySeat.seatIndex + 1}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedEmptySeat(null)}
        >
          <div
            className="studio-panel w-full max-w-[340px] rounded-3xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <h3 className="font-display text-sm font-bold text-white">
                إدارة المايك #{selectedEmptySeat.seatIndex + 1}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedEmptySeat(null)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-300"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              الحالة الحالية:{' '}
              <strong className={selectedEmptySeat.isLocked ? 'text-rose-300' : 'text-emerald-300'}>
                {selectedEmptySeat.isLocked ? 'مغلق (ممنوع الاستخدام)' : 'مفتوح ومتاح'}
              </strong>
            </p>

            <div className="space-y-2">
              {selectedEmptySeat.isLocked ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleSeatLock(selectedEmptySeat.seatIndex);
                      setSelectedEmptySeat(null);
                    }}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold"
                  >
                    <Unlock className="h-4 w-4" aria-hidden="true" />
                    <span>فتح المايك للجميع</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleSeatLock(selectedEmptySeat.seatIndex);
                      onClaimSeat(selectedEmptySeat.seatIndex);
                      setSelectedEmptySeat(null);
                    }}
                    className="luxe-violet-btn flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold text-white"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>فتح والجلوس على المايك</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClaimSeat(selectedEmptySeat.seatIndex);
                      setSelectedEmptySeat(null);
                    }}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>الجلوس في هذا المايك</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleSeatLock(selectedEmptySeat.seatIndex);
                      setSelectedEmptySeat(null);
                    }}
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 text-xs font-bold text-rose-200"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span>غلق المايك (منع الاستخدام)</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Room Mic Controls Modal (Open/Request mode + Lock/Unlock all mics) */}
      {showMicControlModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إدارة المايكات والصلاحيات"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4"
          onClick={() => setShowMicControlModal(false)}
        >
          <div
            data-testid="room-mic-controls-modal"
            className="studio-panel w-full max-w-[410px] rounded-t-3xl md:rounded-3xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">إدارة المايكات</h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  افتح المايكات ليستخدمها أي شخص أو أغلقها حسب الحاجة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMicControlModal(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-amber-200">وضع صعود المايك</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mic-mode-open-btn"
                  onClick={async () => {
                    await onUpdateRoomSettings({ micAccessMode: 'open' });
                  }}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold ${
                    micAccessMode === 'open'
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/10 bg-[#120D24] text-slate-300'
                  }`}
                >
                  مفتوح لأي شخص
                </button>
                <button
                  type="button"
                  data-testid="mic-mode-request-btn"
                  onClick={async () => {
                    await onUpdateRoomSettings({ micAccessMode: 'request_only' });
                  }}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold ${
                    micAccessMode === 'request_only'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-[#120D24] text-slate-300'
                  }`}
                >
                  بموافقة الإدارة فقط
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <p className="text-xs font-bold text-amber-200">التحكم الجماعي في المايكات</p>
              <button
                type="button"
                data-testid="lock-all-empty-mics-btn"
                onClick={() => {
                  onLockAllEmptySeats();
                  setShowMicControlModal(false);
                }}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>قفل جميع المايكات الفارغة</span>
              </button>
              <button
                type="button"
                data-testid="unlock-all-mics-btn"
                onClick={() => {
                  onUnlockAllSeats();
                  setShowMicControlModal(false);
                }}
                className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold"
              >
                <Unlock className="h-4 w-4" aria-hidden="true" />
                <span>فتح جميع المايكات للجميع</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 30-Level Room Progression Modal */}
      {showLevelsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="مستويات الغرفة حتى 30 مستوى"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm md:items-center md:p-4"
          onClick={() => setShowLevelsModal(false)}
        >
          <div
            data-testid="room-levels-modal"
            className="studio-panel w-full max-w-[430px] rounded-t-3xl md:rounded-3xl p-4 max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    مستويات الغرفة (1 - 30)
                  </h3>
                  <p className="text-[11px] text-amber-200/85">
                    {levelProgress.title} · مستوى {levelProgress.level}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLevelsModal(false)}
                aria-label="إغلاق"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Progress Card */}
            <div className="mt-3 shrink-0 rounded-2xl border border-amber-300/25 bg-[#150E2B] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">
                  الخبرة الحالية:{' '}
                  <span className="font-mono-num text-amber-300">
                    {levelProgress.xp.toLocaleString('en-US')} XP
                  </span>
                </span>
                <span className="font-mono-num text-[11px] text-violet-200">
                  {levelProgress.nextLevelXp !== null
                    ? `المستوى القادم: ${levelProgress.nextLevelXp.toLocaleString('en-US')} XP`
                    : 'الحد الأقصى 30!'}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-amber-300 via-amber-400 to-violet-500 transition-all"
                  style={{ width: `${levelProgress.progressPct}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-center text-[11px]">
                <div className="rounded-xl border border-white/10 bg-[#0B0818] py-2">
                  <p className="text-slate-400">المايكات المفتوحة</p>
                  <p className="font-mono-num font-extrabold text-amber-300 text-sm">
                    {levelProgress.maxSeatsAllowed} مايك
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B0818] py-2">
                  <p className="text-slate-400">سعة الحضور</p>
                  <p className="font-mono-num font-extrabold text-violet-200 text-sm">
                    {levelProgress.maxListenersAllowed.toLocaleString('en-US')} شخص
                  </p>
                </div>
              </div>
              <p className="text-[10px] leading-relaxed text-slate-300">
                تزداد خبرة الغرفة تلقائياً مع الهدايا (+قيمة الهدية XP)، الرسائل (+10 XP)، صعود المايك (+15 XP)، وإنهاء الألعاب (+120 XP).
              </p>
            </div>

            {/* Full 30-Level Roadmap */}
            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-0.5">
              {ROOM_LEVEL_DEFINITIONS.map((def) => {
                const isCurrent = def.level === levelProgress.level;
                const isUnlocked = def.level <= levelProgress.level;
                return (
                  <div
                    key={def.level}
                    data-testid={`room-level-row-${def.level}`}
                    className={`rounded-2xl border p-3 transition-colors ${
                      isCurrent
                        ? 'border-amber-400/70 bg-gradient-to-l from-amber-500/18 to-violet-500/15'
                        : isUnlocked
                          ? 'border-emerald-400/25 bg-[#120E24]'
                          : 'border-white/10 bg-[#0B0917]/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-7 min-w-[38px] items-center justify-center rounded-lg px-1.5 font-mono-num text-[11px] font-extrabold text-[#080612]"
                          style={{ backgroundColor: def.badgeColor }}
                        >
                          Lv.{def.level}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">{def.title}</p>
                          <p className="text-[10px] text-slate-300">{def.unlockSummary}</p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isCurrent
                            ? 'bg-amber-400 text-[#080612]'
                            : isUnlocked
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {isUnlocked ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                        <span>
                          {isCurrent
                            ? 'الحالي'
                            : isUnlocked
                              ? 'مفتوح'
                              : `${def.minXp.toLocaleString('en-US')} XP`}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Chat Image Lightbox */}
      {lightboxImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="عرض الصورة بالحجم الكامل"
          data-testid="chat-image-lightbox"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            data-testid="close-chat-image-lightbox"
            aria-label="إغلاق معاينة الصورة"
            className="absolute top-4 left-4 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/20 bg-black/70 text-white hover:bg-white/15"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="صورة مكبرة"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] max-w-full rounded-2xl border border-amber-300/25 object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Hidden HTML5 audio element routed through Web Audio API to Agora */}
      <audio
        ref={musicAudioRef}
        preload="metadata"
        onTimeUpdate={(e) => setMusicTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setMusicDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          if (musicRepeat && musicIndex >= 0 && musicTracks[musicIndex]) {
            const el = musicAudioRef.current;
            if (el) {
              el.currentTime = 0;
              void el.play().catch(() => {});
            }
          } else if (musicTracks.length > 1) {
            handleMusicNext();
          } else {
            handleMusicStop();
          }
        }}
        className="hidden"
      />

      {/* Compact Now-Playing Bar when a song is active and modal is closed */}
      {mySeat && musicIndex >= 0 && musicTracks[musicIndex] && !showMusicModal && (
        <div
          data-testid="room-music-mini-bar"
          dir="rtl"
          className="fixed bottom-[70px] right-3 z-[41] flex max-w-[230px] items-center gap-2 rounded-full border border-amber-300/45 bg-[#190a34]/95 py-1 pl-1.5 pr-2.5 shadow-[0_8px_20px_rgba(0,0,0,0.65)] backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setShowMusicModal(true)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-right"
          >
            <Music2
              className={`h-3.5 w-3.5 shrink-0 text-amber-300 ${musicPlaying ? 'animate-pulse' : ''}`}
              aria-hidden="true"
            />
            <span className="truncate text-[10.5px] font-bold text-amber-50">
              {musicTracks[musicIndex].name}
            </span>
          </button>
          <button
            type="button"
            onClick={handleMusicTogglePlayPause}
            aria-label={musicPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#1a0b02]"
          >
            {musicPlaying ? (
              <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={handleMusicStop}
            aria-label="إيقاف الأغنية"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-rose-500/30"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Device Song Picker & Room Music Player Modal */}
      <RoomMusicPlayerModal
        isOpen={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        tracks={musicTracks}
        currentIndex={musicIndex}
        isPlaying={musicPlaying}
        currentTime={musicTime}
        duration={musicDuration}
        volume={musicVolume}
        repeat={musicRepeat}
        audioChannelJoined={audioChannelJoined}
        onAddFiles={handleMusicAddFiles}
        onPlayIndex={handleMusicPlayIndex}
        onTogglePlayPause={handleMusicTogglePlayPause}
        onStop={handleMusicStop}
        onPrev={handleMusicPrev}
        onNext={handleMusicNext}
        onSeek={handleMusicSeek}
        onVolumeChange={setMusicVolume}
        onToggleRepeat={() => setMusicRepeat((v) => !v)}
        onRemoveTrack={handleMusicRemoveTrack}
        onClearAll={handleMusicClearAll}
      />
      {/* Live Soundboard Broadcast Banner */}
      {SHOW_ROOM_SOUNDBOARD && (
        <AnimatePresence>
          {activeSoundBanner && (
            <motion.div
              key={activeSoundBanner.playId}
              initial={{ opacity: 0, y: -12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.94 }}
              transition={{ duration: 0.22 }}
              dir="rtl"
              data-testid="room-soundboard-banner"
              className="pointer-events-none fixed top-[68px] left-1/2 z-[46] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-2xl border border-amber-300/55 bg-[linear-gradient(90deg,rgba(35,14,71,0.95)_0%,rgba(88,28,135,0.92)_100%)] px-3 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.65),0_0_20px_rgba(245,196,81,0.28)] backdrop-blur-md"
            >
              <span className="text-lg leading-none">{activeSoundBanner.emoji}</span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[11px] font-black text-amber-200">
                  {activeSoundBanner.label}
                </p>
                <p className="truncate text-[9.5px] font-semibold text-purple-100/85">
                  {activeSoundBanner.senderName}
                </p>
              </div>
              <span className="ml-0.5 inline-flex h-3.5 items-end gap-[2px]" aria-hidden="true">
                <span className="animate-eq-1 h-full w-[2.5px] rounded-full bg-amber-300" />
                <span className="animate-eq-2 h-2/3 w-[2.5px] rounded-full bg-amber-200" />
                <span className="animate-eq-3 h-full w-[2.5px] rounded-full bg-amber-300" />
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Interactive Room Soundboard Modal */}
      {SHOW_ROOM_SOUNDBOARD && (
        <RoomSoundboardModal
          isOpen={showSoundboardModal}
          onClose={() => setShowSoundboardModal(false)}
          customSounds={room.customSounds ?? []}
          canManageCustomSounds={canManageRoomEvents}
          sfxMuted={giftPreferences.sfxMuted}
          onToggleSfxMute={onToggleGiftSfx}
          playingSoundId={playingSoundId}
          onPlaySound={handleTriggerSoundboard}
          onUploadCustomSound={onUploadCustomSound}
          onDeleteCustomSound={onDeleteCustomSound}
        />
      )}
      {/* Compact Floating User Quick-Action Card (Gift / Reply / Mention / Visit Profile) */}
      <AnimatePresence>
        {selectedUserCard && (
          <motion.div
            key="room-user-quick-menu-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label={`خيارات ${selectedUserCard.displayName}`}
            data-testid="room-user-quick-menu"
            dir="rtl"
            className="fixed inset-0 z-[55] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
            onClick={() => setSelectedUserCard(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[290px] overflow-hidden rounded-3xl border border-[#e5ba56]/55 bg-[linear-gradient(165deg,rgba(45,18,86,0.97)_0%,rgba(20,8,40,0.98)_100%)] p-3.5 shadow-[0_18px_46px_rgba(0,0,0,0.78),0_0_24px_rgba(245,196,81,0.18)]"
            >
              {/* Compact Identity Header */}
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar
                    src={selectedUserCard.avatarUrl}
                    name={selectedUserCard.displayName}
                    size="md"
                    isPrimaryOwner={Boolean(selectedUserCard.isPrimaryOwner)}
                    avatarFrameId={selectedUserCard.avatarFrame}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      {selectedUserCard.isPrimaryOwner && <OwnerEmblem variant="icon" />}
                      <UserVerifyBadge badgeId={selectedUserCard.verifyBadge} size="xs" />
                      <p className="truncate text-sm font-black text-amber-100">
                        {selectedUserCard.displayName}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[10.5px] font-semibold text-purple-200/75">
                      {selectedUserCard.uid === currentUser.uid ? 'حسابك الشخصي' : 'اختر إجراءً سريعاً'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUserCard(null)}
                  aria-label="إغلاق القائمة"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-slate-200 transition-colors hover:bg-white/15"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Compact Icon Grid Quick Actions */}
              <div className="mt-3 space-y-2.5">
                {(() => {
                  const targetRole =
                    selectedUserCard.uid === room.hostId
                      ? 'owner'
                      : savedMembersByUid.get(selectedUserCard.uid)?.role ?? 'listener';
                  const isSelfQuick = selectedUserCard.uid === currentUser.uid;
                  const canPromoteQuick =
                    canManageRanks &&
                    !isSelfQuick &&
                    !selectedUserCard.isPrimaryOwner &&
                    selectedUserCard.uid !== room.hostId &&
                    (isHost || targetRole !== 'co_owner');
                  const quickRoles = isHost
                    ? ASSIGNABLE_ROOM_RANKS
                    : (['moderator', 'vip_member', 'listener'] as const);
                  return (
                    <>
                      <div className="grid grid-cols-4 gap-1.5">
                        {!isSelfQuick && (
                          <button
                            type="button"
                            data-testid="quick-menu-gift-btn"
                            onClick={() => {
                              const targetUid = selectedUserCard.uid;
                              setSelectedUserCard(null);
                              onOpenGiftDrawer(targetUid);
                            }}
                            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-[#fff0b8]/65 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] py-2 text-[#261102] shadow-md active:scale-95"
                          >
                            <Gift className="h-4 w-4" aria-hidden="true" />
                            <span className="text-[10px] font-black">هدية</span>
                          </button>
                        )}

                        {selectedUserCard.replyMessage && (
                          <button
                            type="button"
                            data-testid="quick-menu-reply-btn"
                            onClick={() => {
                              const targetMsg = selectedUserCard.replyMessage!;
                              setSelectedUserCard(null);
                              handleStartReply(targetMsg);
                            }}
                            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-amber-300/35 bg-[#2a134e]/90 py-2 text-amber-100 active:scale-95"
                          >
                            <Reply className="h-4 w-4 text-amber-300" aria-hidden="true" />
                            <span className="text-[10px] font-extrabold">رد</span>
                          </button>
                        )}

                        <button
                          type="button"
                          data-testid="quick-menu-mention-btn"
                          onClick={() => {
                            const targetName = selectedUserCard.displayName;
                            setSelectedUserCard(null);
                            handleMentionUser(targetName);
                          }}
                          className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-fuchsia-300/35 bg-[#261147]/90 py-2 text-fuchsia-100 active:scale-95"
                        >
                          <AtSign className="h-4 w-4 text-amber-300" aria-hidden="true" />
                          <span className="text-[10px] font-extrabold">ذكر</span>
                        </button>

                        {onVisitProfile && (
                          <button
                            type="button"
                            data-testid="quick-menu-visit-profile-btn"
                            onClick={() => {
                              const targetUid = selectedUserCard.uid;
                              setSelectedUserCard(null);
                              onVisitProfile(targetUid);
                            }}
                            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-white/15 bg-white/[0.06] py-2 text-white active:scale-95"
                          >
                            <User className="h-4 w-4 text-amber-300" aria-hidden="true" />
                            <span className="text-[10px] font-extrabold">الملف</span>
                          </button>
                        )}
                      </div>

                      {onSendThrow && !isSelfQuick && (
                        <ThrowableActionBar
                          title="إرسال حركة"
                          compact
                          onSelectAction={(actionId) => {
                            onSendThrow({
                              actionId,
                              targetUid: selectedUserCard.uid,
                              targetName: selectedUserCard.displayName,
                            });
                            setSelectedUserCard(null);
                          }}
                        />
                      )}

                      {canPromoteQuick && (
                        <div className="rounded-2xl border border-amber-300/25 bg-[#120624]/80 p-2">
                          <p className="mb-1.5 text-[10px] font-bold text-amber-200/90">
                            ترقية الرتبة
                          </p>
                          <div
                            className={`grid gap-1 ${
                              quickRoles.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                            }`}
                          >
                            {quickRoles.map((roleKey) => {
                              const meta = getRoomRankMeta(roleKey);
                              const active =
                                targetRole === roleKey ||
                                (roleKey === 'listener' && targetRole === 'speaker');
                              return (
                                <button
                                  key={roleKey}
                                  type="button"
                                  onClick={() => {
                                    void onModerateMember({
                                      action: 'set_rank',
                                      targetUid: selectedUserCard.uid,
                                      role: roleKey,
                                    });
                                    setSelectedUserCard(null);
                                  }}
                                  className={`min-h-[28px] rounded-xl border px-1 text-[10px] font-black active:scale-95 ${
                                    active
                                      ? `${meta.badgeClass} ring-1 ring-amber-300/70`
                                      : 'border-white/10 bg-white/[0.04] text-slate-300'
                                  }`}
                                >
                                  {meta.shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Real-time Throwable Action Flight & Impact Overlay */}
      <ThrowableStageOverlay
        latestEvent={latestThrowEvent}
        sfxMuted={giftPreferences.sfxMuted}
        seenIdsRef={seenThrowIdsRef}
        onImpactComplete={onThrowImpact}
      />
    </div>
  );
}
