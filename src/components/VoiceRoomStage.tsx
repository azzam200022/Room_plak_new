import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Ban,
  Check,
  Crown,
  Flag,
  Gamepad2,
  Gift,
  Hand,
  Headphones,
  ImagePlus,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Palette,
  Pin,
  Radio,
  Reply,
  Send,
  Settings,
  Share2,
  Shield,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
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
  RoomGameState,
  RoomLanguage,
  RoomMemberInfo,
  RoomMessage,
  RoomMessageReply,
  RoomPrivacy,
  RoomSeat,
  UserProfile,
  VoiceRoom,
} from '../types';
import { resolveRoomTheme } from '../data/themesRegistry';
import { canPerformRoomAction, getMemberRoleInRoom } from '../utils/roomLogic';
import {
  ROOM_LEVEL_DEFINITIONS,
  ROOM_SEAT_TIERS,
  calculateRoomLevelFromXp,
  getMinimumLevelForSeats,
} from '../utils/roomLevels';
import { buildReplyTarget, resolveGiftChatMessageDisplay } from '../utils/chatMessageHelpers';
import { uploadUserImageApi } from '../services/apiClient';
import { saveMediaBlobBackup } from '../services/localPersistenceBackup';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';
import { Avatar } from './Avatar';
import { GiftSvg } from './GiftArtwork';
import { OwnerCrestSvg, OwnerEmblem } from './OwnerEmblem';
import { isUserPrimaryOwner } from '../utils/ownerPrivileges';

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
  giftCatalog?: GiftItem[];
  giftPreferences: GiftPreferences;
  isGiftShowcaseActive?: boolean;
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
    action: 'kick' | 'ban' | 'unban' | 'set_moderator' | 'revoke_moderator';
    targetUid: string;
    permissions?: ModeratorPermission[];
    reason?: string;
  }) => Promise<void>;
  onUpdateRoomSettings: (patch: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRoom: () => Promise<void>;
  onOpenThemeModal: () => void;
  onOpenGameModal: () => void;
  onSendMessage: (text: string, replyTo?: RoomMessageReply, imageUrl?: string) => void;
  onDeleteMessage: (msgId: string) => void;
  onSubmitReport: (payload: {
    targetType: 'user' | 'room' | 'message';
    targetId: string;
    targetLabel?: string;
    roomId?: string;
    reason: string;
  }) => Promise<void>;
  onOpenGiftDrawer: (recipientUid?: string) => void;
  onSendFriendRequest: (user: UserProfile) => void;
  onInviteFriend: (friend: UserProfile) => void;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  offsetPx: number;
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

const AUDIO_STATUS_BADGES: Record<AudioConnectionStatus, { label: string; tone: string }> = {
  disconnected: { label: 'تشغيل الصوت', tone: 'bg-white/[0.08] text-slate-200 border-white/15' },
  connecting: { label: 'جاري الاتصال...', tone: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  connected: { label: 'متصل صوتياً', tone: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' },
  reconnecting: { label: 'إعادة الاتصال...', tone: 'bg-amber-500/25 text-amber-100 border-amber-300/60' },
  denied: { label: 'استماع فقط', tone: 'bg-violet-500/20 text-violet-200 border-violet-400/35' },
};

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
  giftCatalog,
  giftPreferences,
  isGiftShowcaseActive = false,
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
}: VoiceRoomStageProps) {
  const [chatText, setChatText] = useState('');
  const [replyingTo, setReplyingTo] = useState<RoomMessage | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedSpeaker, setSelectedSpeaker] = useState<RoomSeat | null>(null);
  const [selectedEmptySeat, setSelectedEmptySeat] = useState<RoomSeat | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [membersTab, setMembersTab] = useState<'members' | 'requests' | 'bans'>('members');
  const [editingModMember, setEditingModMember] = useState<RoomMemberInfo | null>(null);
  const [selectedModPerms, setSelectedModPerms] = useState<ModeratorPermission[]>([]);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLevelsModal, setShowLevelsModal] = useState(false);
  const [showMicControlModal, setShowMicControlModal] = useState(false);
  const [showAnnouncementEdit, setShowAnnouncementEdit] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState(room.announcement || '');
  const [reportModal, setReportModal] = useState<{
    targetType: 'user' | 'room' | 'message';
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  // Settings form state
  const [editTitle, setEditTitle] = useState(room.title);
  const [editCategory, setEditCategory] = useState(room.category);
  const [editDescription, setEditDescription] = useState(room.description);
  const [editPrivacy, setEditPrivacy] = useState<RoomPrivacy>(room.privacy ?? 'public');
  const [editPassword, setEditPassword] = useState('');
  const [editLanguage, setEditLanguage] = useState<RoomLanguage>(room.language ?? 'ar');
  const [editMaxSeats, setEditMaxSeats] = useState<number>(room.maxSeats);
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

  const occupiedCount = room.seats.filter((s) => Boolean(s.occupiedByUid)).length;
  const pendingRequests = (room.micRequests ?? []).filter((r) => r.status === 'pending');
  const hasPendingMicRequest = pendingRequests.some((r) => r.uid === currentUser.uid);
  const activeTheme = resolveRoomTheme(room.backgroundId);
  const savedMembersByUid = new Map((room.members ?? []).map((m) => [m.uid, m]));
  const presentMembersMap = new Map<string, RoomMemberInfo>();
  for (const seat of room.seats) {
    if (!seat.occupiedByUid || presentMembersMap.has(seat.occupiedByUid)) continue;
    const saved = savedMembersByUid.get(seat.occupiedByUid);
    presentMembersMap.set(seat.occupiedByUid, {
      uid: seat.occupiedByUid,
      displayName: seat.displayName,
      avatarUrl: seat.avatarUrl,
      level: saved?.level ?? 1,
      role:
        seat.occupiedByUid === room.hostId
          ? 'owner'
          : saved?.role === 'moderator'
            ? 'moderator'
            : 'speaker',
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
  const roomMembersList: RoomMemberInfo[] = Array.from(presentMembersMap.values());
  const hostIsPrimaryOwner =
    (room.hostId === currentUser.uid && isUserPrimaryOwner(currentUser)) ||
    roomMembersList.some((m) => m.uid === room.hostId && Boolean(m.isPrimaryOwner)) ||
    room.seats.some((s) => s.occupiedByUid === room.hostId && Boolean(s.isPrimaryOwner));

  useEffect(() => {
    setReplyingTo(null);
    setPendingChatImage(null);
    setChatMediaError('');
    setLightboxImageUrl(null);
  }, [room.id]);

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
    setEditMicAccessMode(room.micAccessMode ?? 'open');
    setEditCoverImage(room.coverImage || '');
    setAnnouncementDraft(room.announcement || '');
  }, [room]);

  const handleStartReply = (msg: RoomMessage) => {
    setReplyingTo(msg);
    window.requestAnimationFrame(() => {
      chatInputRef.current?.focus();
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
  };

  const triggerReaction = (emoji: string) => {
    const id = `react_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const offsetPx = Math.round((Math.random() - 0.5) * 110);
    setFloatingReactions((prev) => [...prev.slice(-10), { id, emoji, offsetPx }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, 2200);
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
      micAccessMode: editMicAccessMode,
      coverImage: editCoverImage,
    });
    if (!res.ok) {
      setSettingsError(res.error || 'تعذر حفظ التعديلات.');
      return;
    }
    setShowSettingsModal(false);
  };

  const audioBadge = AUDIO_STATUS_BADGES[audioStatus] ?? AUDIO_STATUS_BADGES.disconnected;
  const compactSeats = room.maxSeats > 8;
  const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const safeCustomCover = sanitizeDisplayMediaUrl(room.coverImage);
  const stageBackdropUrl = safeCustomCover || activeTheme.imageUrl;
  const hasCustomStageCover = Boolean(safeCustomCover && safeCustomCover !== activeTheme.imageUrl);

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-[#060410]"
      data-testid="voice-room-stage"
    >
      {/* Dynamic Luxury Room Theme or Custom Cover Backdrop */}
      {stageBackdropUrl && (
        <img
          src={stageBackdropUrl}
          alt=""
          data-testid="room-stage-backdrop-img"
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
            hasCustomStageCover ? 'scale-[1.02] opacity-42 blur-[2px]' : 'scale-105 opacity-30 blur-xl'
          }`}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: activeTheme.gradientCss }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,6,18,0.52)_0%,rgba(7,5,16,0.8)_55%,rgba(5,3,13,0.97)_100%)]"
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

      {/* Fixed Top Room Header */}
      <header className="relative z-[40] shrink-0 px-3 pt-2.5 pb-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToLobby}
              aria-label="العودة إلى قائمة الغرف مع استمرار الاستماع"
              className="inline-flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-slate-100 backdrop-blur-md transition-colors hover:bg-white/15"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <Avatar
              src={room.hostAvatar}
              name={room.hostName}
              size="sm"
              isSpeaking
              isPrimaryOwner={hostIsPrimaryOwner}
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="truncate font-display text-xs font-extrabold text-white">
                  {room.title}
                </h1>
                {room.isLiveBroadcast && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-bold text-rose-200 shrink-0">
                    <Radio className="h-2.5 w-2.5" aria-hidden="true" />
                    مباشر
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-300">
                <span className="font-mono-num text-amber-300 shrink-0">#{room.roomNumber ?? 10001}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-amber-300 whitespace-nowrap shrink-0">
                  <span className="font-mono-num">{room.giftCoinsTotal.toLocaleString('en-US')}</span> دعم
                </span>
                <span aria-hidden="true" className="text-slate-500 hidden sm:inline">·</span>
                <span className="text-violet-200 truncate hidden sm:inline">{room.category}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canEditRoom && (
              <>
                <button
                  type="button"
                  onClick={onOpenThemeModal}
                  aria-label="تغيير ثيم الغرفة"
                  title="ثيم الغرفة"
                  className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-full bg-white/[0.08] text-amber-300 backdrop-blur-md hover:bg-white/15"
                >
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(true)}
                  aria-label="إعدادات الغرفة"
                  title="إعدادات الغرفة"
                  data-testid="room-settings-btn"
                  className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-full bg-white/[0.08] text-slate-200 backdrop-blur-md hover:bg-white/15"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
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
              className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-full bg-white/[0.08] text-slate-300 backdrop-blur-md hover:bg-white/15"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              data-testid="leave-room-btn"
              className="inline-flex min-h-[30px] items-center rounded-full bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200 backdrop-blur-md hover:bg-rose-500/30 whitespace-nowrap"
            >
              مغادرة
            </button>
          </div>
        </div>

        {/* Sub-bar: Independent Voice Audio Connection Status + Listeners + Share */}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleAudioChannel}
            data-testid="audio-channel-toggle-btn"
            className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md transition-colors ${audioBadge.tone}`}
          >
            {audioChannelJoined ? (
              <Wifi className="h-3 w-3" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{audioBadge.label}</span>
            {audioChannelJoined && connectedAudioPeersCount > 0 && (
              <span className="font-mono-num text-[9px] opacity-85">
                ({connectedAudioPeersCount})
              </span>
            )}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowLevelsModal(true)}
              data-testid="room-level-pill"
              aria-label={`مستوى الغرفة ${levelProgress.level}`}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-amber-300/35 bg-gradient-to-l from-amber-500/20 to-violet-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 backdrop-blur-md hover:border-amber-300"
            >
              <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span className="font-mono-num">Lv.{levelProgress.level}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMembersTab('members');
                setShowMembersModal(true);
              }}
              data-testid="room-members-btn"
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold text-slate-100 backdrop-blur-md hover:bg-white/15"
            >
              <Users className="h-3 w-3 text-amber-400" aria-hidden="true" />
              <span className="font-mono-num">
                {room.listenerCount}/{maxListenersAllowed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              aria-label="دعوة صديق"
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold text-amber-200 backdrop-blur-md hover:bg-white/15"
            >
              <Share2 className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span>دعوة</span>
            </button>
          </div>
        </div>
      </header>

      {/* Isolated Transparent Mic Pedestals (supports 8 up to 24 seats unlocked via room levels) */}
      <section
        aria-label="منصة المتحدثين"
        data-testid="isolated-mics-stage"
        className="relative z-[40] shrink-0 px-3 pt-1 pb-2"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2 px-1 text-[10px] text-slate-300/85">
          <div className="flex items-center gap-1.5 min-w-0">
            {hostIsPrimaryOwner ? (
              <OwnerEmblem variant="icon" />
            ) : (
              <Crown className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
            )}
            <span className="truncate">المالك: {room.hostName}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                micAccessMode === 'open'
                  ? 'bg-emerald-500/15 text-emerald-200'
                  : 'bg-amber-500/15 text-amber-200'
              }`}
            >
              {micAccessMode === 'open' ? 'مفتوح للجميع' : 'بموافقة'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canLockSeats && (
              <button
                type="button"
                onClick={() => setShowMicControlModal(true)}
                data-testid="room-mic-controls-btn"
                className="inline-flex items-center gap-1 rounded-full border border-violet-300/30 bg-[#1A1335]/85 px-2 py-0.5 text-[9px] font-bold text-amber-200 hover:border-amber-300"
              >
                <SlidersHorizontal className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                <span>إدارة المايكات</span>
              </button>
            )}
            <span>
              <span className="font-mono-num">{occupiedCount}/{room.maxSeats}</span> على المايك
            </span>
          </div>
        </div>

        <div
          className={`grid grid-cols-4 gap-x-2 ${
            compactSeats ? 'gap-y-2 max-h-[214px] overflow-y-auto pr-0.5' : 'gap-y-2.5'
          }`}
        >
          {room.seats.map((seat) => {
            const isOccupied = Boolean(seat.occupiedByUid);
            const isMine = seat.occupiedByUid === currentUser.uid;
            const speakingActive = isMine
              ? !seat.isMuted && isMicSpeaking
              : Boolean(seat.isSpeaking && !seat.isMuted);

            if (isOccupied) {
              return (
                <div
                  key={seat.seatIndex}
                  data-testid={`mic-seat-${seat.seatIndex}`}
                  className="flex flex-col items-center text-center bg-transparent"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSpeaker(seat)}
                    aria-label={`خيارات المتحدث ${seat.displayName}`}
                    className="group relative flex flex-col items-center rounded-full focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="relative flex items-center justify-center">
                      {speakingActive && (
                        <span
                          aria-hidden="true"
                          className="absolute -inset-1.5 rounded-full border border-amber-300/70 shadow-[0_0_16px_rgba(251,191,36,0.42)]"
                        />
                      )}
                      <Avatar
                        src={seat.avatarUrl}
                        name={seat.displayName}
                        size={compactSeats ? 'sm' : 'md'}
                        isSpeaking={speakingActive}
                        isPrimaryOwner={Boolean(seat.isPrimaryOwner)}
                        showOwnerBadge={false}
                      />

                      {seat.isPrimaryOwner ? (
                        <span
                          title="المالك الرئيسي للمنصة"
                          className="absolute -top-1.5 right-0 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#090514] shadow-[0_0_8px_rgba(245,158,11,0.75)]"
                        >
                          <OwnerCrestSvg className="h-4 w-4" />
                        </span>
                      ) : seat.isHost ? (
                        <span
                          title="مالك الغرفة"
                          className="absolute -top-1 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-[#07090F]/90 text-amber-400 shadow"
                        >
                          <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      ) : seat.isModerator ? (
                        <span
                          title="مشرف الغرفة"
                          className="absolute -top-1 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-violet-950/95 text-violet-300 shadow"
                        >
                          <Shield className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      ) : null}

                      {seat.audioStatus === 'connected' && (
                        <span
                          title="متصل بالصوت"
                          className="absolute top-0 left-0 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#070512]"
                        />
                      )}

                      <span
                        className={`absolute bottom-0 left-0 flex h-4 w-4 items-center justify-center rounded-full shadow ${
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

                    <span className="mt-1 max-w-[72px] truncate text-[10px] font-bold text-white drop-shadow">
                      {seat.displayName}
                    </span>
                    <span
                      className={`font-mono-num text-[9px] ${
                        seat.isPrimaryOwner
                          ? 'font-extrabold text-amber-200'
                          : 'text-amber-300/90'
                      }`}
                    >
                      {(seat.charmCoins ?? 0) > 0
                        ? `♦ ${(seat.charmCoins ?? 0).toLocaleString('en-US')}`
                        : seat.isPrimaryOwner
                          ? 'المالك العام'
                          : seat.isHost
                            ? 'المالك'
                            : isMine
                              ? 'أنت'
                              : seat.isModerator
                                ? 'مشرف'
                                : `رقم ${seat.seatIndex + 1}`}
                    </span>
                  </button>
                </div>
              );
            }

            return (
              <div
                key={seat.seatIndex}
                data-testid={`mic-seat-${seat.seatIndex}`}
                className="relative flex flex-col items-center justify-start text-center bg-transparent"
              >
                <button
                  type="button"
                  disabled={seat.isLocked && !canLockSeats}
                  onClick={() => {
                    if (canLockSeats) {
                      setSelectedEmptySeat(seat);
                      return;
                    }
                    if (micAccessMode === 'request_only' && !canManageRequests) {
                      void onRequestMic();
                      return;
                    }
                    onClaimSeat(seat.seatIndex);
                  }}
                  aria-label={
                    seat.isLocked
                      ? `المقعد ${seat.seatIndex + 1} مقفل`
                      : `الجلوس في المقعد ${seat.seatIndex + 1}`
                  }
                  className={`group flex flex-col items-center rounded-full transition-transform ${
                    seat.isLocked && !canLockSeats ? 'cursor-not-allowed opacity-55' : 'hover:scale-[1.04]'
                  }`}
                >
                  <span
                    className={`flex ${compactSeats ? 'h-10 w-10' : 'h-11 w-11'} items-center justify-center rounded-full backdrop-blur-[3px] transition-colors ${
                      seat.isLocked
                        ? 'border border-white/15 bg-white/[0.04]'
                        : 'border border-dashed border-amber-200/35 bg-amber-300/[0.05] group-hover:border-amber-300 group-hover:bg-amber-500/18'
                    }`}
                  >
                    {seat.isLocked ? (
                      <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-amber-300/85 group-hover:text-amber-300" aria-hidden="true" />
                    )}
                  </span>
                  <span className="mt-1 text-[9px] font-medium text-slate-300/85">
                    {seat.isLocked ? 'مقفل' : `مقعد ${seat.seatIndex + 1}`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pinned Room Announcement Banner */}
      {(room.announcement || canEditRoom) && !isGiftShowcaseActive && (
        <div className="relative z-10 mx-3 mb-1.5 rounded-2xl border border-amber-300/20 bg-[#15102C]/80 px-3 py-2 backdrop-blur-md">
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
              <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-amber-100/90">
                <Pin className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <p className="truncate">{room.announcement || 'لا يوجد إعلان مثبت حالياً.'}</p>
              </div>
              {canEditRoom && (
                <button
                  type="button"
                  onClick={() => setShowAnnouncementEdit(true)}
                  className="luxe-violet-btn shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold text-white"
                >
                  تعديل
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Only Scrollable Region: Live Chat & Event Stream (older messages hidden during gift showcase; latest message stays visible) */}
      <section
        aria-label="المحادثة وسجل الهدايا المباشر"
        className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${
          isGiftShowcaseActive ? 'z-[42] pointer-events-none' : 'z-10'
        }`}
      >
        <div
          ref={chatScrollRef}
          data-testid="room-chat-feed"
          aria-hidden={isGiftShowcaseActive}
          className={`flex-1 min-h-0 space-y-2 overflow-y-auto px-3 py-1.5 [mask-image:linear-gradient(to_bottom,transparent_0%,black_6%,black_100%)] transition-opacity duration-200 ${
            isGiftShowcaseActive ? 'pointer-events-none select-none opacity-0' : 'opacity-100'
          }`}
        >
          {messages.map((msg) => {
            if (msg.type === 'system' || msg.type === 'join' || msg.type === 'leave' || msg.type === 'announcement') {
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
            if (msg.type === 'gift') {
              const giftInfo = resolveGiftChatMessageDisplay(msg, room, giftCatalog);
              return (
                <div
                  key={msg.id}
                  data-message-id={msg.id}
                  data-testid={`room-chat-gift-${msg.id}`}
                  className="rounded-2xl border border-amber-300/30 bg-gradient-to-l from-amber-500/14 via-[#1C1438]/90 to-violet-500/12 px-3 py-2 backdrop-blur-[4px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {/* Sender Avatar & Name */}
                      <div
                        data-testid={`gift-msg-sender-${msg.id}`}
                        className="flex min-w-0 items-center gap-1.5"
                      >
                        <Avatar
                          src={giftInfo.senderAvatar}
                          name={giftInfo.senderName}
                          size="xs"
                          isPrimaryOwner={giftInfo.senderIsPrimaryOwner}
                        />
                        <span className="truncate max-w-[78px] text-[11px] font-bold text-amber-200">
                          {giftInfo.senderName}
                        </span>
                        {giftInfo.senderIsPrimaryOwner && <OwnerEmblem variant="icon" />}
                      </div>

                      {/* Sent Gift Visual */}
                      <div
                        data-testid={`gift-msg-item-${msg.id}`}
                        className={`flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/30 bg-[#120D24]/85 overflow-hidden ${
                          giftInfo.giftImageUrl ? (giftInfo.quantity > 1 ? 'pe-1.5' : 'p-0') : 'px-1.5 py-0.5'
                        }`}
                      >
                        <GiftSvg
                          giftId={giftInfo.giftId}
                          imageUrl={giftInfo.giftImageUrl}
                          alt={giftInfo.giftName}
                          fillMode="cover"
                          className={giftInfo.giftImageUrl ? 'h-12 w-12 shrink-0' : 'h-8 w-8 shrink-0'}
                        />
                        {giftInfo.quantity > 1 && (
                          <span className="font-mono-num text-[10px] font-black text-amber-300">
                            ×{giftInfo.quantity}
                          </span>
                        )}
                      </div>

                      <span aria-hidden="true" className="shrink-0 text-[11px] text-amber-300/75">
                        ←
                      </span>

                      {/* Recipient Avatar & Name */}
                      <div
                        data-testid={`gift-msg-recipient-${msg.id}`}
                        className="flex min-w-0 items-center gap-1.5"
                      >
                        <Avatar
                          src={giftInfo.recipientAvatar}
                          name={giftInfo.recipientName}
                          size="xs"
                          isPrimaryOwner={giftInfo.recipientIsPrimaryOwner}
                        />
                        <span className="truncate max-w-[78px] text-[11px] font-semibold text-white">
                          {giftInfo.recipientName}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStartReply(msg)}
                      data-testid={`reply-msg-${msg.id}`}
                      aria-label={`الرد على هدية ${giftInfo.senderName}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-amber-300 transition-colors"
                    >
                      <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-slate-300">
                    <span className="truncate font-medium text-amber-100">{giftInfo.giftName}</span>
                    {giftInfo.coins > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono-num text-amber-300">
                          {giftInfo.coins.toLocaleString('en-US')} عملة
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            }
            const canDelete = msg.senderId === currentUser.uid || canManageMessages;
            const safeMsgImageUrl = sanitizeDisplayMediaUrl(msg.imageUrl);
            const showMsgCaption =
              Boolean(msg.text) && (!safeMsgImageUrl || msg.text.trim() !== 'صورة');
            return (
              <div
                key={msg.id}
                data-message-id={msg.id}
                data-testid={`room-chat-msg-${msg.id}`}
                className="group flex items-start gap-2"
              >
                <Avatar
                  src={msg.senderAvatar}
                  name={msg.senderName}
                  size="xs"
                  isPrimaryOwner={Boolean(msg.isPrimaryOwner)}
                />
                <div
                  className={`min-w-0 max-w-[85%] rounded-2xl border px-3 py-1.5 backdrop-blur-[4px] ${
                    msg.isPrimaryOwner
                      ? 'border-amber-400/35 bg-[#20163E]/85'
                      : 'border-white/[0.07] bg-[#1B1738]/78'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      {msg.isPrimaryOwner && <OwnerEmblem variant="icon" />}
                      <p className="truncate text-[11px] font-semibold text-amber-300">
                        {msg.senderName}
                      </p>
                      {msg.isPrimaryOwner && (
                        <span className="shrink-0 text-[9.5px] font-extrabold text-amber-200">
                          · المالك الرئيسي
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartReply(msg)}
                        data-testid={`reply-msg-${msg.id}`}
                        aria-label={`الرد على ${msg.senderName}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-amber-300 transition-colors"
                      >
                        <Reply className="h-3 w-3" aria-hidden="true" />
                      </button>
                      {msg.senderId !== currentUser.uid && (
                        <button
                          type="button"
                          onClick={() =>
                            setReportModal({
                              targetType: 'message',
                              targetId: msg.id,
                              targetLabel: `${msg.senderName}: ${msg.text.slice(0, 40)}`,
                            })
                          }
                          aria-label="إبلاغ عن رسالة"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:bg-white/10 hover:text-amber-300"
                        >
                          <Flag className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(msg.id)}
                          aria-label="حذف الرسالة"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:bg-white/10 hover:text-rose-400"
                        >
                          <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  {msg.replyTo && (
                    <button
                      type="button"
                      onClick={() => handleScrollToMessage(msg.replyTo!.messageId)}
                      data-testid={`msg-reply-quote-${msg.id}`}
                      className="mt-1 flex w-full flex-col items-start rounded-xl border border-amber-300/20 bg-white/[0.04] px-2.5 py-1 text-right hover:bg-white/[0.07] transition-colors"
                    >
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200/90">
                        <Reply className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <span>{msg.replyTo.senderName}</span>
                      </span>
                      <span className="mt-0.5 w-full truncate text-[10.5px] text-slate-300/90">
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
                      className="mt-1.5 block overflow-hidden rounded-xl border border-amber-300/25 bg-[#0E0A1C] transition-transform hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-amber-400"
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
                  {showMsgCaption && (
                    <p className="mt-1 text-xs text-slate-100 break-words leading-relaxed">{msg.text}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {isGiftShowcaseActive && latestMessage && (
          <div
            data-testid="gift-active-last-message"
            className="pointer-events-auto absolute inset-x-3 bottom-2 z-20"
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
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/35 bg-[#120D24]/86 px-3 py-1.5 backdrop-blur-md shadow-lg">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <Avatar
                        src={giftInfo.senderAvatar}
                        name={giftInfo.senderName}
                        size="xs"
                        isPrimaryOwner={giftInfo.senderIsPrimaryOwner}
                      />
                      <span className="truncate max-w-[74px] text-[11px] font-bold text-amber-200">
                        {giftInfo.senderName}
                      </span>
                      <div
                        className={`flex shrink-0 items-center gap-1 rounded-lg border border-amber-300/30 bg-[#1B1435]/90 overflow-hidden ${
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
                      <span aria-hidden="true" className="shrink-0 text-[10px] text-amber-300/80">
                        ←
                      </span>
                      <span className="truncate max-w-[74px] text-[11px] font-semibold text-white">
                        {giftInfo.recipientName}
                      </span>
                      <span className="truncate text-[10px] text-amber-100/85 hidden sm:inline">
                        ({giftInfo.giftName})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartReply(latestMessage)}
                      data-testid="gift-last-msg-reply-btn"
                      aria-label={`الرد على هدية ${giftInfo.senderName}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-amber-300 transition-colors"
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
                        <span className="truncate text-[11px] font-bold text-amber-300">
                          {latestMessage.senderName}
                        </span>
                      </div>
                      <p className="truncate text-[11.5px] font-medium text-white">
                        {safeLatestImg && latestMessage.text === 'صورة' ? '📷 أرسل صورة' : latestMessage.text}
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

      {/* Fixed Bottom Controls + Pinned Chat Typing Bar */}
      <footer
        data-testid="room-fixed-bottom-bar"
        className="relative z-[42] shrink-0 border-t border-amber-200/14 bg-[#0B0918]/94 px-3 pt-2 pb-2.5 backdrop-blur-md space-y-2"
      >
        {/* Emoji & Reaction Quick Tray */}
        {showEmojiPicker && (
          <div className="space-y-1.5 rounded-2xl border border-amber-200/15 bg-[#161230] p-2">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <span className="text-[10px] font-semibold text-amber-200/80">تفاعل عائم سريع:</span>
              <div className="flex items-center gap-1">
                {QUICK_REACTIONS.map((item) => (
                  <button
                    key={item.emoji}
                    type="button"
                    onClick={() => triggerReaction(item.emoji)}
                    aria-label={item.label}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.07] text-xs hover:bg-white/15 transition-transform active:scale-90"
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </div>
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
          </div>
        )}

        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 shrink-0">
            {mySeat ? (
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={mySeat.isMuted ? 'فتح المايك' : 'كتم المايك'}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  mySeat.isMuted
                    ? 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                }`}
              >
                {mySeat.isMuted ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>فتح</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>كتم</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={hasPendingMicRequest}
                onClick={async () => {
                  const res = await onRequestMic();
                  if (!res.ok) {
                    const firstOpen = room.seats.find((s) => !s.occupiedByUid && !s.isLocked);
                    if (firstOpen && canManageRequests) onClaimSeat(firstOpen.seatIndex);
                  }
                }}
                data-testid="request-mic-btn"
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  hasPendingMicRequest
                    ? 'bg-amber-500/20 text-amber-200 cursor-default'
                    : 'bg-white/[0.09] text-white hover:bg-white/15'
                }`}
              >
                <Hand className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>{hasPendingMicRequest ? 'بانتظار الموافقة' : 'طلب المايك'}</span>
              </button>
            )}

            {canManageRequests && (
              <button
                type="button"
                onClick={() => {
                  setMembersTab('requests');
                  setShowMembersModal(true);
                }}
                data-testid="open-mic-requests-btn"
                className="relative inline-flex min-h-[34px] items-center gap-1 rounded-full border border-amber-300/25 bg-[#1B1638] px-2 py-1 text-[10px] font-bold text-amber-200 whitespace-nowrap"
              >
                <Users className="h-3 w-3" aria-hidden="true" />
                <span>الطلبات</span>
                {pendingRequests.length > 0 && (
                  <span className="font-mono-num inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-[#080612]">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenGameModal}
              data-testid="open-room-games-btn"
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                activeGame && activeGame.status !== 'finished'
                  ? 'luxe-violet-btn text-white shadow-[0_0_16px_rgba(139,92,246,0.45)]'
                  : 'border border-violet-400/35 bg-violet-500/18 text-violet-100 hover:bg-violet-500/30'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeGame && activeGame.status !== 'finished' ? 'لعبة جارية' : 'الألعاب'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleGiftSfx}
              data-testid="toggle-gift-sfx-btn"
              aria-label={giftPreferences.sfxMuted ? 'تفعيل صوت الهدايا' : 'كتم صوت الهدايا'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                giftPreferences.sfxMuted
                  ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                  : 'bg-white/[0.08] text-slate-200 hover:bg-white/15'
              }`}
            >
              {giftPreferences.sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenGiftDrawer(room.hostId)}
              data-testid="open-gift-drawer-btn"
              className="luxe-gold-btn inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap"
            >
              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
              <span>هدية</span>
            </button>
          </div>
        </div>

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
            onClick={() => setShowEmojiPicker((v) => !v)}
            aria-label="إيموجي"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full border border-amber-200/14 bg-[#161230]/85 text-amber-300 hover:bg-white/10"
          >
            <Smile className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="room-chat-image-btn"
            disabled={uploadingChatImage}
            onClick={() => chatImageInputRef.current?.click()}
            aria-label="إرسال صورة في الغرفة"
            title="إرفاق صورة"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full border border-amber-200/14 bg-[#161230]/85 text-amber-300 hover:bg-white/10 disabled:opacity-55"
          >
            {uploadingChatImage ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <label htmlFor="room-chat-input" className="sr-only">
            اكتب رسالة في الغرفة
          </label>
          <input
            ref={chatInputRef}
            id="room-chat-input"
            type="text"
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            maxLength={400}
            placeholder={
              pendingChatImage
                ? 'أضف تعليقاً على الصورة أو اضغط إرسال...'
                : replyingTo
                  ? `اكتب ردك على ${replyingTo.senderName}...`
                  : 'اكتب تعليقاً في الغرفة...'
            }
            className="min-h-[40px] min-w-0 flex-1 rounded-full border border-amber-200/14 bg-[#161230]/85 px-3.5 text-xs text-white placeholder:text-slate-400 focus:border-amber-400/60 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="إرسال الرسالة"
            className="luxe-gold-btn inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </footer>

      {/* Speaker Action Sheet Modal */}
      {selectedSpeaker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`ملف ${selectedSpeaker.displayName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedSpeaker(null)}
        >
          <div
            className="studio-panel w-full max-w-[360px] rounded-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center text-center">
              <Avatar
                src={selectedSpeaker.avatarUrl}
                name={selectedSpeaker.displayName}
                size="xl"
                isPrimaryOwner={Boolean(selectedSpeaker.isPrimaryOwner)}
              />
              <h3 className="mt-3 font-display text-base font-bold text-white">
                {selectedSpeaker.displayName}
              </h3>
              {selectedSpeaker.isPrimaryOwner && (
                <OwnerEmblem variant="mark" className="mt-1.5" />
              )}
              <p className="mt-1 text-xs text-slate-400">
                {selectedSpeaker.isPrimaryOwner
                  ? 'المالك الرئيسي للمنصة · صلاحيات كاملة'
                  : selectedSpeaker.isHost
                    ? 'مالك الغرفة'
                    : selectedSpeaker.isModerator
                      ? 'مشرف الغرفة'
                      : `المقعد رقم ${selectedSpeaker.seatIndex + 1}`}
              </p>
            </div>

            <div className="mt-4 space-y-2">
              {selectedSpeaker.occupiedByUid === currentUser.uid ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMute();
                      setSelectedSpeaker(null);
                    }}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300/25 bg-amber-500/12 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
                  >
                    {selectedSpeaker.isMuted ? (
                      <>
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        <span>فتح المايك</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="h-4 w-4" aria-hidden="true" />
                        <span>كتم المايك</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="step-down-mic-btn"
                    onClick={() => {
                      onVacateSeat();
                      setSelectedSpeaker(null);
                    }}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    <UserMinus className="h-4 w-4" aria-hidden="true" />
                    <span>نزول من المايك</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const targetUid = selectedSpeaker.occupiedByUid;
                      setSelectedSpeaker(null);
                      onOpenGiftDrawer(targetUid);
                    }}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    <Gift className="h-4 w-4" aria-hidden="true" />
                    <span>إرسال هدية إلى {selectedSpeaker.displayName}</span>
                  </button>

                  {!hasFriendshipWith(selectedSpeaker.occupiedByUid) && (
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
                      className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-amber-200/12 bg-[#161230] px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
                    >
                      <UserPlus className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      <span>إرسال طلب صداقة</span>
                    </button>
                  )}

                  {canMuteSpeakers && !selectedSpeaker.isPrimaryOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        onModMuteSpeaker(selectedSpeaker.occupiedByUid, !selectedSpeaker.isMuted);
                        setSelectedSpeaker(null);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300/20 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200"
                    >
                      {selectedSpeaker.isMuted ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                      <span>{selectedSpeaker.isMuted ? 'فك كتم المتحدث' : 'كتم المتحدث إدارياً'}</span>
                    </button>
                  )}

                  {(canKick || canManageRequests) && !selectedSpeaker.isHost && !selectedSpeaker.isPrimaryOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        onDemoteSpeaker(selectedSpeaker.occupiedByUid);
                        setSelectedSpeaker(null);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200"
                    >
                      <UserMinus className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <span>إنزال من المايك</span>
                    </button>
                  )}

                  {canLockSeats && !selectedSpeaker.isHost && !selectedSpeaker.isPrimaryOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleSeatLock(selectedSpeaker.seatIndex);
                        setSelectedSpeaker(null);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-200"
                    >
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>إنزال وقفل هذا المايك</span>
                    </button>
                  )}

                  {canBan && !selectedSpeaker.isHost && !selectedSpeaker.isPrimaryOwner && (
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
                      className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200"
                    >
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      <span>حظر من الغرفة</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => setSelectedSpeaker(null)}
                className="flex min-h-[40px] w-full items-center justify-center rounded-xl border border-white/10 bg-transparent px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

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
                  دورك الحالي: {myRole === 'owner' ? 'مالك' : myRole === 'moderator' ? 'مشرف' : myRole === 'speaker' ? 'متحدث' : 'مستمع'} ·{' '}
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

            <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#110D22] p-1">
              <button
                type="button"
                onClick={() => setMembersTab('members')}
                className={`min-h-[34px] rounded-lg text-[11px] font-bold ${
                  membersTab === 'members' ? 'luxe-violet-btn text-white' : 'text-slate-400'
                }`}
              >
                الأعضاء ({roomMembersList.length})
              </button>
              <button
                type="button"
                onClick={() => setMembersTab('requests')}
                className={`min-h-[34px] rounded-lg text-[11px] font-bold ${
                  membersTab === 'requests' ? 'luxe-violet-btn text-white' : 'text-slate-400'
                }`}
              >
                الطلبات ({pendingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setMembersTab('bans')}
                className={`min-h-[34px] rounded-lg text-[11px] font-bold ${
                  membersTab === 'bans' ? 'luxe-violet-btn text-white' : 'text-slate-400'
                }`}
              >
                المحظورون ({(room.bans ?? []).length})
              </button>
            </div>

            {editingModMember ? (
              <div className="mt-4 space-y-3 rounded-2xl border border-violet-400/30 bg-[#161230] p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-white">صلاحيات المشرف: {editingModMember.displayName}</p>
                  <button
                    type="button"
                    onClick={() => setEditingModMember(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    رجوع
                  </button>
                </div>
                <div className="space-y-1.5">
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
                        action: 'set_moderator',
                        targetUid: editingModMember.uid,
                        permissions: selectedModPerms,
                      });
                      setEditingModMember(null);
                    }}
                    className="luxe-gold-btn min-h-[38px] flex-1 rounded-xl text-xs font-extrabold"
                  >
                    حفظ الصلاحيات
                  </button>
                  {editingModMember.role === 'moderator' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onModerateMember({
                          action: 'revoke_moderator',
                          targetUid: editingModMember.uid,
                        });
                        setEditingModMember(null);
                      }}
                      className="min-h-[38px] rounded-xl bg-rose-500/20 px-3 text-xs font-bold text-rose-200"
                    >
                      سحب الإشراف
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
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={member.avatarUrl}
                        name={member.displayName}
                        size="sm"
                        isPrimaryOwner={Boolean(member.isPrimaryOwner)}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{member.displayName}</span>
                          {member.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                            {member.role === 'owner'
                              ? 'مالك'
                              : member.role === 'moderator'
                                ? 'مشرف'
                                : member.role === 'speaker'
                                  ? 'متحدث'
                                  : 'مستمع'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          <Headphones className="inline h-2.5 w-2.5 ml-1 text-emerald-300" />
                          {member.audioStatus === 'connected' ? 'متصل صوتياً' : 'استماع نصي'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isHost &&
                        !member.isPrimaryOwner &&
                        member.uid !== room.hostId &&
                        member.uid !== currentUser.uid && (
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
                          className="rounded-lg bg-violet-500/20 px-2 py-1 text-[10px] font-bold text-violet-200 hover:bg-violet-500/35"
                        >
                          إشراف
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
                        <Avatar src={req.avatarUrl} name={req.displayName} size="sm" />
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
            ) : (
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
            )}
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
              <h3 className="font-display text-base font-bold text-white">إعدادات الغرفة المتقدمة</h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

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
                          {tier} مايك {unlocked ? '(متاح)' : `(يتطلب مستوى ${reqLevel})`}
                        </option>
                      );
                    })}
                  </select>
                </div>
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
                        <Avatar src={friend.avatarUrl} name={friend.displayName} size="sm" isOnline={friend.isOnline} />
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
    </div>
  );
}
