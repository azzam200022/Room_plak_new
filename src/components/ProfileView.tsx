import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  Clapperboard,
  Copy,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Gem,
  Gift,
  Headphones,
  Heart,
  History,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  Radio,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppNotification,
  CosmeticItem,
  FeedPost,
  GiftItem,
  GiftPreferences,
  ProgressionSnapshot,
  UserActivityCategory,
  UserActivityEntry,
  UserProfile,
  VoiceRoom,
  WalletTransaction,
} from '../types';
import {
  deleteFeedPostApi,
  fetchFeedApi,
  fetchPublicProfileApi,
  uploadUserImageApi,
} from '../services/apiClient';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { AnimatedAvatarFrameOverlay, UserVerifyBadge } from './CosmeticVisuals';
import { GiftSvg } from './GiftArtwork';
import { QuestsAchievementsView } from './QuestsAchievementsView';
import { calculateUserLevelFromXp, getXpForUserLevel } from '../utils/userLevels';
import {
  hasUserUnlimitedCoins,
  isUserPrimaryOwner,
} from '../utils/ownerPrivileges';
import {
  formatRelativeArabicTime,
  mergeUserActivityTimeline,
} from '../utils/userActivityLog';

interface ProfileViewProps {
  currentUser: UserProfile;
  ownedRooms: VoiceRoom[];
  giftCatalog?: GiftItem[];
  isFirebaseSignedIn: boolean;
  authError: string;
  transactions: WalletTransaction[];
  activityLog?: UserActivityEntry[];
  notifications?: AppNotification[];
  onClearActivityLog?: () => void;
  dailyClaimed: boolean;
  giftPreferences: GiftPreferences;
  onUpdateGiftPreferences: (next: GiftPreferences) => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailLogin?: (email: string, password: string) => Promise<void>;
  onEmailRegister?: (displayName: string, email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchAccount?: (uid: string) => void;
  onSwitchEmail?: (payload: { newEmail: string; currentPassword?: string }) => Promise<void>;
  onChangePassword?: (payload: { currentPassword?: string; newPassword: string }) => Promise<void>;
  onSwitchGoogleAccount?: () => Promise<void>;
  onOpenAdminDashboard?: () => void;
  onOpenGemsHub?: () => void;
  onOpenAgentPortal?: () => void;
  onUpdateProfile: (displayName: string, bio: string, avatarUrl?: string) => void;
  onClaimDailyReward: () => void;
  onPreviewGift: (gift: GiftItem) => void;
  onEnterRoom: (roomId: string) => void;
  onReopenRoom: (roomId: string) => Promise<void>;
  onOpenCreateRoom: () => void;
  progressionSnapshot?: ProgressionSnapshot | null;
  onProgressionUpdated?: (snapshot: ProgressionSnapshot) => void;
  onUserUpdated?: (user: UserProfile) => void;
  storeCosmetics?: CosmeticItem[];
  onEquipCosmetic?: (
    category: 'avatar_frame' | 'verify_badge' | 'chat_frame' | 'chat_wallpaper' | 'entry_banner' | 'domino_board' | 'domino_back' | 'uno_board',
    itemId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateFriendPrivacy?: (patch: {
    allowFriendRoomFollow?: boolean;
    allowFriendGameSpectate?: boolean;
  }) => void;
  feedPosts?: FeedPost[];
  onFeedPostsChange?: (updater: (prev: FeedPost[]) => FeedPost[]) => void;
  onOpenFeed?: () => void;
  onNotify?: (text: string) => void;
}

type ProfileTab = 'overview' | 'posts' | 'quests' | 'history' | 'settings';

const DEMO_ACCOUNTS = [
  { uid: 'guest_samar_user', label: 'خالد العتيبي (VIP)' },
  { uid: 'host_tariq', label: 'طارق المنصور (مضيف)' },
  { uid: 'host_noura', label: 'نورة القحطاني (مضيفة)' },
];


const HISTORY_FILTERS: Array<{ id: UserActivityCategory; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'wallet', label: 'المالية والهدايا' },
  { id: 'games', label: 'الألعاب' },
  { id: 'rooms', label: 'الغرف' },
  { id: 'social', label: 'اجتماعي' },
  { id: 'account', label: 'الحساب' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
  return (name.trim().slice(0, 2) || 'س').toUpperCase();
}

function FiligreeCorner({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 42 42"
      aria-hidden="true"
      className={`pointer-events-none absolute h-8 w-8 text-[#e5ba56]/85 ${className}`}
      fill="none"
    >
      <path
        d="M2 38V14C2 7.37258 7.37258 2 14 2H38"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M7 22C7 13.7 13.7 7 22 7M12 12C15 12 15 15 12 15C9 15 9 12 12 12Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ActivityIcon({ item }: { item: UserActivityEntry }) {
  if (typeof item.amount === 'number' && item.amount !== 0) {
    const isPositive = item.amount > 0;
    return (
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
          isPositive
            ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
            : 'border-rose-400/35 bg-rose-500/15 text-rose-300'
        }`}
      >
        {isPositive ? (
          <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        )}
      </span>
    );
  }

  switch (item.category) {
    case 'games':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-400/15 text-amber-200">
          <Gamepad2 className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'rooms':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-300/35 bg-violet-500/20 text-violet-200">
          <Radio className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'social':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-300/35 bg-sky-500/15 text-sky-200">
          <Users className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    case 'account':
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/30 bg-white/10 text-amber-100">
          <History className="h-4 w-4" aria-hidden="true" />
        </span>
      );
    default:
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-500/15 text-amber-300">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
      );
  }
}

export function ProfileView({
  currentUser,
  ownedRooms,
  giftCatalog: _giftCatalog,
  onPreviewGift: _onPreviewGift,
  isFirebaseSignedIn,
  authError,
  transactions,
  activityLog = [],
  notifications = [],
  onClearActivityLog,
  dailyClaimed,
  giftPreferences,
  onUpdateGiftPreferences,
  onGoogleSignIn,
  onEmailLogin,
  onEmailRegister,
  onSignOut,
  onSwitchAccount,
  onSwitchEmail,
  onChangePassword,
  onSwitchGoogleAccount,
  onOpenAdminDashboard,
  onOpenGemsHub,
  onOpenAgentPortal,
  onUpdateProfile,
  onClaimDailyReward,
  onEnterRoom,
  onReopenRoom,
  onOpenCreateRoom,
  progressionSnapshot = null,
  onProgressionUpdated,
  onUserUpdated,
  storeCosmetics = [],
  onEquipCosmetic,
  onUpdateFriendPrivacy,
  feedPosts,
  onFeedPostsChange,
  onOpenFeed,
  onNotify,
}: ProfileViewProps) {
  const [profileTab, setProfileTab] = useState<ProfileTab>('overview');
  const [isEditing, setIsEditing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [showFramePicker, setShowFramePicker] = useState(false);
  const [equippingFrameId, setEquippingFrameId] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedMyPosts, setLoadedMyPosts] = useState<FeedPost[] | null>(null);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [receivedGifts, setReceivedGifts] = useState<
    Array<{ giftId: string; giftName: string; imageUrl?: string; count: number }>
  >([]);
  const [receivedGiftsLoading, setReceivedGiftsLoading] = useState(false);
  const [previewMyPost, setPreviewMyPost] = useState<FeedPost | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(currentUser.displayName);
  const [bioInput, setBioInput] = useState(currentUser.bio);
  const [validationError, setValidationError] = useState('');
  const [historyFilter, setHistoryFilter] = useState<UserActivityCategory>('all');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [showDemoSwitcher, setShowDemoSwitcher] = useState(false);
  const [emailAuthMode, setEmailAuthMode] = useState<'login' | 'register'>('login');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [emailAuthError, setEmailAuthError] = useState('');
  const [emailAuthSubmitting, setEmailAuthSubmitting] = useState(false);
  const [copiedUserCode, setCopiedUserCode] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [emailSwitchMsg, setEmailSwitchMsg] = useState('');
  const [emailSwitchErr, setEmailSwitchErr] = useState('');
  const [emailSwitchBusy, setEmailSwitchBusy] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [showSecurityForms, setShowSecurityForms] = useState(false);

  const loadMyPosts = useCallback(async () => {
    setMyPostsLoading(true);
    try {
      const res = await fetchFeedApi(currentUser.uid);
      if (onFeedPostsChange) {
        onFeedPostsChange(() => res.posts);
      }
      setLoadedMyPosts(res.posts.filter((p) => p.authorUid === currentUser.uid));
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر تحميل منشوراتك');
    } finally {
      setMyPostsLoading(false);
    }
  }, [currentUser.uid, onFeedPostsChange, onNotify]);

  useEffect(() => {
    if (profileTab === 'posts') {
      void loadMyPosts();
    }
  }, [profileTab, loadMyPosts]);

  useEffect(() => {
    let active = true;
    setReceivedGiftsLoading(true);
    fetchPublicProfileApi(currentUser.uid, currentUser.uid)
      .then((res) => {
        if (active && res.profile?.recentGiftsReceived) {
          setReceivedGifts(res.profile.recentGiftsReceived);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReceivedGiftsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.uid, currentUser.totalGiftsReceived]);

  const myPosts = useMemo(() => {
    const source = feedPosts && feedPosts.length > 0 ? feedPosts : loadedMyPosts ?? [];
    return source.filter((p) => p.authorUid === currentUser.uid);
  }, [feedPosts, loadedMyPosts, currentUser.uid]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [currentUser.avatarUrl]);

  const handleAvatarFileSelected = async (file: File | null) => {
    if (!file || avatarUploading) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('يرجى اختيار ملف صورة صالح.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify?.('حجم الصورة يتجاوز الحد المسموح (5MB).');
      return;
    }
    setAvatarUploading(true);
    try {
      const uploaded = await uploadUserImageApi(currentUser.uid, file, 'room');
      onUpdateProfile(currentUser.displayName, currentUser.bio, uploaded.url);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر رفع الصورة الشخصية');
    } finally {
      setAvatarUploading(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    }
  };

  const ownedAvatarFrames = useMemo(() => {
    const allFrames = storeCosmetics.filter((c) => c.category === 'avatar_frame');
    if (isUserPrimaryOwner(currentUser) || hasUserUnlimitedCoins(currentUser)) {
      return allFrames;
    }
    const ownedSet = new Set(currentUser.ownedCosmetics ?? []);
    return allFrames.filter(
      (f) => ownedSet.has(f.id) || f.id === currentUser.equippedAvatarFrame
    );
  }, [storeCosmetics, currentUser]);

  const handlePickFrame = async (frameId: string) => {
    if (!onEquipCosmetic || equippingFrameId !== null) return;
    setEquippingFrameId(frameId);
    try {
      const res = await onEquipCosmetic('avatar_frame', frameId);
      if (!res.ok) {
        onNotify?.(res.error || 'تعذر تغيير الإطار');
      }
    } finally {
      setEquippingFrameId(null);
    }
  };

  const handleDeleteMyPost = async (postId: string) => {
    if (deletingPostId) return;
    setDeletingPostId(postId);
    try {
      await deleteFeedPostApi(currentUser.uid, postId);
      setLoadedMyPosts((prev) => (prev ? prev.filter((p) => p.id !== postId) : prev));
      onFeedPostsChange?.((prev) => prev.filter((p) => p.id !== postId));
      if (previewMyPost?.id === postId) setPreviewMyPost(null);
      setConfirmDeletePostId(null);
      onNotify?.('تم حذف المنشور');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'تعذر حذف المنشور');
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleCopyMyCode = async () => {
    const code = currentUser.userCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedUserCode(true);
      window.setTimeout(() => setCopiedUserCode(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = code;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
        setCopiedUserCode(true);
        window.setTimeout(() => setCopiedUserCode(false), 2000);
      } finally {
        document.body.removeChild(input);
      }
    }
  };

  const isOwner = isUserPrimaryOwner(currentUser);
  const primaryRoom = ownedRooms[0];
  const equippedFrame = findCosmeticItem(currentUser.equippedAvatarFrame);

  const vipBadgeLabel =
    currentUser.vipTier === 'royal'
      ? 'VIP'
      : currentUser.vipTier === 'gold'
        ? 'VIP'
        : currentUser.vipTier === 'silver'
          ? 'VIP'
          : isOwner
            ? 'VIP'
            : null;

  const fullTimeline = useMemo(
    () =>
      mergeUserActivityTimeline({
        uid: currentUser.uid,
        localEntries: activityLog,
        transactions,
        notifications,
      }),
    [currentUser.uid, activityLog, transactions, notifications]
  );

  const filteredTimeline = useMemo(
    () =>
      historyFilter === 'all'
        ? fullTimeline
        : fullTimeline.filter((item) => item.category === historyFilter),
    [fullTimeline, historyFilter]
  );

  const visibleHistory = showAllHistory ? filteredTimeline : filteredTimeline.slice(0, 10);

  const handleOpenEdit = () => {
    setNameInput(currentUser.displayName);
    setBioInput(currentUser.bio);
    setValidationError('');
    setIsEditing(true);
  };

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setValidationError('الاسم المعروض مطلوب.');
      return;
    }
    onUpdateProfile(trimmedName.slice(0, 50), bioInput.trim().slice(0, 180));
    setValidationError('');
    setIsEditing(false);
  };

  return (
    <div className="space-y-3.5 pb-4" data-testid="profile-view">
      {/* 1. Royal Purple & Gold Identity Card (single clean border, no nested square) */}
      <section className="royal-room-sheen relative overflow-hidden rounded-[26px] border border-[#e3b857]/75 bg-[linear-gradient(155deg,#351464_0%,#210a44_55%,#14062b_100%)] p-4 shadow-[0_18px_40px_-14px_rgba(4,1,12,0.92),0_0_24px_-8px_rgba(245,196,81,0.35),inset_0_1px_0_rgba(255,235,175,0.28)]">
        <FiligreeCorner className="top-1.5 right-1.5 scale-x-[-1]" />
        <FiligreeCorner className="top-1.5 left-1.5" />
        <FiligreeCorner className="bottom-1.5 right-1.5 scale-[-1]" />
        <FiligreeCorner className="bottom-1.5 left-1.5 scale-y-[-1]" />

        {/* Subtle royal top-left edit button */}
        <button
          type="button"
          onClick={() => (isEditing ? setIsEditing(false) : handleOpenEdit())}
          aria-label={isEditing ? 'إلغاء تعديل الملف' : 'تعديل الملف الشخصي'}
          className="absolute top-3.5 left-3.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/35 bg-[#1a0836]/80 text-amber-200 transition-colors hover:border-amber-300/75 hover:bg-[#2a0e54]"
        >
          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="relative z-10 flex items-center gap-3.5 pl-8">
          {/* Right: Crowned Royal Gold Avatar Frame */}
          <div className="relative flex shrink-0 flex-col items-center">
            <div className="relative flex h-[94px] w-[86px] items-center justify-center">
              {/* Breathing radial golden / cosmetic-accent aura */}
              <span
                aria-hidden="true"
                style={{
                  background: `radial-gradient(circle, ${
                    equippedFrame?.category === 'avatar_frame' && equippedFrame.accentHex
                      ? `${equippedFrame.accentHex}66`
                      : 'rgba(245,196,81,0.45)'
                  } 0%, transparent 72%)`,
                }}
                className="royal-halo-pulse pointer-events-none absolute -inset-2 z-0 rounded-full blur-[10px]"
              />
              {/* Rotating conic metallic shimmer ring */}
              <span
                aria-hidden="true"
                style={{
                  background: `conic-gradient(from 0deg, transparent 0deg, ${
                    equippedFrame?.category === 'avatar_frame' && equippedFrame.accentHex
                      ? equippedFrame.accentHex
                      : '#F5C451'
                  } 46deg, #fff8d6 64deg, transparent 102deg, transparent 180deg, ${
                    equippedFrame?.category === 'avatar_frame' && equippedFrame.accentHex
                      ? equippedFrame.accentHex
                      : '#eab308'
                  } 226deg, #fff8d6 244deg, transparent 284deg)`,
                  WebkitMask:
                    'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 1.5px))',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 1.5px))',
                }}
                className="royal-aura-ring pointer-events-none absolute left-1/2 top-1/2 z-[6] h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-90"
              />
              <div
                className={`relative z-[1] aspect-square h-[62px] w-[62px] overflow-hidden rounded-full bg-[#1a0a38] ${
                  equippedFrame?.category === 'avatar_frame' && equippedFrame.ringCss
                    ? 'p-[2.5px]'
                    : 'ring-2 ring-[#f3cb6c]/80 shadow-[0_0_16px_rgba(245,196,81,0.42)]'
                }`}
                style={
                  equippedFrame?.category === 'avatar_frame' && equippedFrame.ringCss
                    ? {
                        background: equippedFrame.ringCss,
                        boxShadow: equippedFrame.glowCss,
                      }
                    : undefined
                }
              >
                <div className="h-full w-full overflow-hidden rounded-full bg-[#1a0a38]">
                  {currentUser.avatarUrl && !avatarFailed ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="block h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#4d2490] to-[#1d0a3c] text-lg font-black text-amber-200">
                      {getInitials(currentUser.displayName)}
                    </div>
                  )}
                </div>
              </div>
              {equippedFrame?.category === 'avatar_frame' &&
              (equippedFrame.frameImageUrl ||
                equippedFrame.frameVideoUrl ||
                equippedFrame.frameAnimation) ? (
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-[62px] w-[62px] -translate-x-1/2 -translate-y-1/2">
                  <AnimatedAvatarFrameOverlay
                    frameItem={equippedFrame}
                    sizePercent={132}
                    centerClass="left-1/2 top-1/2"
                    zIndexClass="z-10"
                  />
                </div>
              ) : equippedFrame?.category === 'avatar_frame' && equippedFrame.ringCss ? null : (
                <img
                  src="/assets/uno/ui_v3/frame_crown_v3.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="pointer-events-none absolute left-1/2 top-[43%] z-10 h-[94px] w-[86px] max-w-none -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_6px_16px_rgba(245,196,81,0.38)]"
                />
              )}

              <input
                ref={avatarFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleAvatarFileSelected(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                disabled={avatarUploading}
                onClick={() => avatarFileInputRef.current?.click()}
                aria-label="تغيير صورة الملف الشخصي"
                title="تغيير الصورة"
                data-testid="profile-change-avatar-btn"
                className="absolute bottom-2 left-1 z-30 flex h-7 w-7 items-center justify-center rounded-full border border-amber-200/80 bg-[#230c47] text-amber-200 shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
              >
                {avatarUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {isOwner ? (
              <span className="royal-badge-sheen -mt-2.5 z-20 rounded-full border border-[#fff2bf] bg-gradient-to-b from-[#ffe58f] via-[#e9b644] to-[#bd8116] px-3.5 py-0.5 text-[10.5px] font-black text-[#261102] shadow-[0_0_14px_rgba(245,196,81,0.55),0_4px_10px_rgba(0,0,0,0.45)] whitespace-nowrap">
                مالك
              </span>
            ) : currentUser.isAdmin ? (
              <span className="royal-badge-sheen -mt-2.5 z-20 rounded-full border border-emerald-200/80 bg-gradient-to-b from-emerald-400 to-emerald-700 px-3 py-0.5 text-[10px] font-black text-white shadow-md whitespace-nowrap">
                مشرف
              </span>
            ) : null}
          </div>

          {/* Left of Avatar: Name, VIP Pill, Level/Room Metadata */}
          <div className="min-w-0 flex-1 space-y-1.5 text-right">
            <div className="flex flex-wrap items-center gap-2">
              <UserVerifyBadge badgeId={currentUser.equippedVerifyBadge} size="sm" />
              <h1 className="truncate font-display text-xl font-black text-[#ffe49a] drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
                {currentUser.displayName}
              </h1>
              {vipBadgeLabel && (
                <span className="royal-badge-sheen royal-vip-pill inline-flex shrink-0 items-center gap-1 rounded-full border bg-[#2d124e]/95 px-2.5 py-0.5 text-[11px] font-black tracking-wide text-[#ffe082]">
                  <Crown className="royal-crest-glow h-3 w-3 text-[#ffd65c]" aria-hidden="true" />
                  <span>{vipBadgeLabel}</span>
                </span>
              )}
            </div>

            <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-purple-100/90">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                المستوى <span className="font-mono-num text-amber-200">{currentUser.level}</span>
              </span>
              {primaryRoom ? (
                <>
                  <span className="text-amber-300/60" aria-hidden="true">•</span>
                  <span className="whitespace-nowrap">{primaryRoom.maxSeats} مايك</span>
                  <span className="text-amber-300/60" aria-hidden="true">•</span>
                  <span className="font-mono-num text-amber-200">
                    #{primaryRoom.roomNumber ?? 10001}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-amber-300/60" aria-hidden="true">•</span>
                  <span className="truncate text-purple-200/80">@{currentUser.handle}</span>
                </>
              )}
            </p>

            {currentUser.userCode && (
              <div className="pt-0.5">
                <button
                  type="button"
                  data-testid="profile-copy-user-code-btn"
                  onClick={() => void handleCopyMyCode()}
                  aria-label={`نسخ المعرف ${currentUser.userCode}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#f0c762]/55 bg-[#16062e]/85 px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-[#ffe596] transition-colors hover:border-amber-200 hover:bg-amber-400/15"
                >
                  <span dir="ltr">ID: {currentUser.userCode}</span>
                  {copiedUserCode ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                      <span className="font-sans text-[10px] font-semibold text-emerald-200">
                        تم النسخ
                      </span>
                    </>
                  ) : (
                    <Copy className="h-3 w-3 text-amber-300/90" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}

            {/* Quick Quiet Bio */}
            {currentUser.bio && (
              <p className="line-clamp-1 text-[11px] text-purple-200/75">{currentUser.bio}</p>
            )}
          </div>
        </div>

        {/* Inline Edit Profile Form */}
        {isEditing && (
          <form
            onSubmit={handleSaveProfile}
            className="relative z-10 mt-3.5 space-y-2.5 border-t border-amber-300/20 pt-3.5"
          >
            <div>
              <label htmlFor="profile-page-name" className="mb-1 block text-xs font-semibold text-amber-100">
                الاسم المعروض
              </label>
              <input
                id="profile-page-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={50}
                className="min-h-[42px] w-full rounded-xl border border-amber-300/35 bg-[#120624]/90 px-3.5 text-sm text-white focus:border-amber-300 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-page-bio" className="mb-1 block text-xs font-semibold text-amber-100">
                النبذة التعريفية
              </label>
              <input
                id="profile-page-bio"
                type="text"
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                maxLength={180}
                className="min-h-[42px] w-full rounded-xl border border-amber-300/35 bg-[#120624]/90 px-3.5 text-sm text-white focus:border-amber-300 focus:outline-none"
              />
            </div>
            {validationError && <p className="text-xs text-rose-300">{validationError}</p>}

            {/* Quick avatar & frame controls inside edit mode */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                disabled={avatarUploading}
                onClick={() => avatarFileInputRef.current?.click()}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-white/5 px-2.5 text-[11px] font-bold text-amber-100 hover:bg-white/10"
              >
                <Camera className="h-3.5 w-3.5 text-amber-300" />
                <span>{avatarUploading ? 'جاري الرفع...' : 'تغيير الصورة'}</span>
              </button>
              {onEquipCosmetic && (
                <button
                  type="button"
                  onClick={() => setShowFramePicker((v) => !v)}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-white/5 px-2.5 text-[11px] font-bold text-amber-100 hover:bg-white/10"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>{showFramePicker ? 'إخفاء الإطارات' : 'تغيير الإطار'}</span>
                </button>
              )}
            </div>

            {showFramePicker && onEquipCosmetic && (
              <div
                data-testid="profile-frame-picker"
                className="space-y-2 rounded-2xl border border-amber-300/25 bg-[#120624]/90 p-2.5"
              >
                <p className="text-[11px] font-black text-amber-200">اختر إطار الصورة الشخصية</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={equippingFrameId !== null}
                    onClick={() => void handlePickFrame('')}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-bold transition-colors ${
                      !currentUser.equippedAvatarFrame
                        ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                        : 'border-white/10 bg-white/5 text-purple-200/80'
                    }`}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-white/30 text-[10px]">
                      بدون
                    </span>
                    <span>بدون إطار</span>
                  </button>
                  {ownedAvatarFrames.map((frame) => {
                    const active = currentUser.equippedAvatarFrame === frame.id;
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        disabled={equippingFrameId !== null}
                        onClick={() => void handlePickFrame(frame.id)}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-bold transition-colors ${
                          active
                            ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                            : 'border-white/10 bg-white/5 text-purple-100/85'
                        }`}
                      >
                        <div className="relative flex h-10 w-10 items-center justify-center">
                          <div
                            className="h-8 w-8 rounded-full bg-purple-900 p-[2px]"
                            style={frame.ringCss ? { background: frame.ringCss } : undefined}
                          >
                            <div className="h-full w-full rounded-full bg-[#1a0a38]" />
                          </div>
                          {(frame.frameImageUrl || frame.frameVideoUrl || frame.frameAnimation) && (
                            <AnimatedAvatarFrameOverlay
                              frameItem={frame}
                              sizePercent={128}
                              centerClass="left-1/2 top-1/2"
                              zIndexClass="z-10"
                            />
                          )}
                        </div>
                        <span className="w-full truncate text-center">{frame.name}</span>
                      </button>
                    );
                  })}
                </div>
                {ownedAvatarFrames.length === 0 && (
                  <p className="text-center text-[10.5px] text-purple-200/70">
                    لا تمتلك إطارات إضافية بعد — يمكنك الحصول عليها من المتجر.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[#fff0b8]/70 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] px-4 text-xs font-black text-[#261102] shadow-lg"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>حفظ التعديلات</span>
            </button>
          </form>
        )}

        {/* Gems Wallet & Agent Portal Shortcuts */}
        {(onOpenGemsHub || (currentUser.isAgent && onOpenAgentPortal)) && (
          <div className="relative z-10 mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {onOpenGemsHub && (
              <button
                type="button"
                onClick={onOpenGemsHub}
                data-testid="profile-open-gems-hub-btn"
                className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-full border border-teal-400/40 bg-[#122633]/80 px-4 text-xs font-extrabold text-teal-100 transition-colors hover:border-teal-300/70"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Gem className="h-4 w-4 text-teal-300" aria-hidden="true" />
                  <span className="font-mono-num tabular-nums">
                    {Math.max(0, Math.floor(Number(currentUser.gems) || 0)).toLocaleString('en-US')} جوهرة
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-teal-300">
                  شحن
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            )}
            {currentUser.isAgent && onOpenAgentPortal && (
              <button
                type="button"
                onClick={onOpenAgentPortal}
                data-testid="profile-open-agent-portal-btn"
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-4 text-xs font-extrabold text-emerald-200 transition-colors hover:bg-emerald-500/25"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <span>بوابة الوكيل المعتمد</span>
              </button>
            )}
          </div>
        )}

        {/* Full-Width Warm Gold/Bronze Admin Dashboard Button */}
        {currentUser.isAdmin && onOpenAdminDashboard && (
          <button
            type="button"
            onClick={onOpenAdminDashboard}
            data-testid="open-admin-dashboard-btn"
            className="royal-badge-sheen relative z-10 mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[#f2ca68]/85 bg-[linear-gradient(180deg,rgba(120,86,44,0.64)_0%,rgba(68,42,36,0.78)_100%)] px-4 text-[13px] font-extrabold text-[#ffe9a8] shadow-[inset_0_1px_0_rgba(255,235,175,0.34),0_8px_20px_rgba(0,0,0,0.45),0_0_14px_rgba(245,196,81,0.22)] transition-all hover:brightness-110 active:scale-[0.99]"
          >
            <Shield className="royal-crest-glow h-4 w-4 text-[#f5cb62]" aria-hidden="true" />
            <span>الإشراف والتحكم</span>
          </button>
        )}
      </section>

      {/* 2. Luxury 5-Tab Segmented Pill Bar (عام · منشوراتي · المهام · السجل · الإعدادات) */}
      <div
        role="tablist"
        aria-label="أقسام الملف الشخصي"
        className="grid grid-cols-5 gap-1 rounded-full border border-amber-300/20 bg-[#170930]/95 p-1 shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]"
      >
        {[
          { id: 'overview', label: 'عام' },
          { id: 'posts', label: 'منشوراتي' },
          { id: 'quests', label: 'المهام', badge: progressionSnapshot?.unclaimedTotalCount ?? 0 },
          { id: 'history', label: 'السجل' },
          { id: 'settings', label: 'الإعدادات' },
        ].map((t) => {
          const active = profileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`profile-tab-${t.id}`}
              onClick={() => setProfileTab(t.id as ProfileTab)}
              className={`relative flex min-h-[38px] items-center justify-center gap-0.5 rounded-full px-1 text-[10.5px] font-black transition-all whitespace-nowrap ${
                active
                  ? 'border border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe899] via-[#e8b443] to-[#c18418] text-[#281202] shadow-[0_6px_16px_rgba(234,179,62,0.42),inset_0_1px_0_rgba(255,255,255,0.55)]'
                  : 'text-purple-100/80 hover:text-amber-200'
              }`}
            >
              <span>{t.label}</span>
              {Boolean(t.badge && t.badge > 0) && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Tab Panels */}
      {profileTab === 'posts' ? (
        <section
          data-testid="profile-posts-panel"
          className="rounded-[24px] border border-[#d6a94f]/40 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82)]"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-amber-300/15 pb-2.5">
            <h2 className="flex items-center gap-1.5 font-display text-base font-black text-white">
              <ImageIcon className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>منشوراتي ({myPosts.length})</span>
            </h2>
            <div className="flex items-center gap-2">
              {onOpenFeed && (
                <button
                  type="button"
                  onClick={onOpenFeed}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-100 hover:bg-amber-400/25"
                >
                  <Plus className="h-3 w-3" />
                  <span>نشر</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadMyPosts()}
                className="text-[11px] font-bold text-amber-200 hover:underline"
              >
                تحديث
              </button>
            </div>
          </div>

          {myPostsLoading && myPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-purple-200/80">
              <Loader2 className="h-6 w-6 animate-spin text-amber-300" />
              <p className="text-xs font-bold">جاري تحميل منشوراتك...</p>
            </div>
          ) : myPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-center">
              <ImageIcon className="h-9 w-9 text-amber-300/40" />
              <p className="text-xs font-bold text-amber-100">لم تنشر أي محتوى بعد</p>
              <p className="text-[11px] text-purple-200/75">
                شارك صورك والريلز والفيديوهات من قسم اللحظات لتظهر هنا في ملفك الشخصي.
              </p>
              {onOpenFeed && (
                <button
                  type="button"
                  onClick={onOpenFeed}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-amber-200/70 bg-gradient-to-b from-[#ffe58f] to-[#d99d2b] px-4 py-1.5 text-xs font-black text-[#261102]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>الذهاب إلى اللحظات</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {myPosts.map((post) => {
                const isVideo = post.mediaKind === 'video' || post.mediaKind === 'reel';
                const likesCount = post.likesCount ?? post.likeUids?.length ?? 0;
                return (
                  <div
                    key={post.id}
                    className="group relative aspect-[4/5] overflow-hidden rounded-xl border border-amber-300/25 bg-[#120528]"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewMyPost(post)}
                      className="block h-full w-full"
                    >
                      {isVideo ? (
                        <video
                          src={post.mediaUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={post.mediaUrl}
                          alt={post.caption || 'منشور'}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      )}
                      {isVideo && (
                        <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-amber-200">
                          {post.mediaKind === 'reel' ? (
                            <Clapperboard className="h-3 w-3" />
                          ) : (
                            <Film className="h-3 w-3" />
                          )}
                        </span>
                      )}
                      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/80 to-transparent px-1 pb-1.5 pt-4 text-[10px] font-black text-white">
                        <Heart className="h-2.5 w-2.5 fill-rose-400 text-rose-400" />
                        <span className="font-mono-num">{likesCount}</span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {previewMyPost && (
            <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm">
              <div className="relative flex max-h-[90dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-3xl border border-amber-300/40 bg-[#14072b]">
                <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <img
                      src={previewMyPost.authorAvatar}
                      alt={previewMyPost.authorName}
                      className="h-7 w-7 rounded-full object-cover"
                    />
                    <span className="truncate text-xs font-black text-amber-100">
                      {previewMyPost.authorName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingPostId === previewMyPost.id}
                      onClick={() => setConfirmDeletePostId(previewMyPost.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 text-[10.5px] font-bold text-rose-200 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>حذف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeletePostId(null);
                        setPreviewMyPost(null);
                      }}
                      aria-label="إغلاق المعاينة"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {confirmDeletePostId === previewMyPost.id && (
                  <div className="flex items-center justify-between gap-2 border-b border-rose-400/30 bg-rose-950/75 px-3.5 py-2 text-[11px]">
                    <span className="font-bold text-rose-100">
                      هل أنت متأكد من حذف هذا {previewMyPost.mediaKind === 'reel' ? 'الريلز' : previewMyPost.mediaKind === 'video' ? 'الفيديو' : 'المنشور'}؟
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingPostId === previewMyPost.id}
                        onClick={() => void handleDeleteMyPost(previewMyPost.id)}
                        className="rounded-full bg-rose-500 px-2.5 py-1 text-[10px] font-black text-white disabled:opacity-50"
                      >
                        {deletingPostId === previewMyPost.id ? '...' : 'نعم، حذف'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePostId(null)}
                        className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-purple-100"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}
                <div className="flex max-h-[60dvh] items-center justify-center bg-black">
                  {previewMyPost.mediaKind === 'video' ||
                  previewMyPost.mediaKind === 'reel' ? (
                    <video
                      src={previewMyPost.mediaUrl}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-[60dvh] w-full object-contain"
                    />
                  ) : (
                    <img
                      src={previewMyPost.mediaUrl}
                      alt={previewMyPost.caption || 'منشور'}
                      className="max-h-[60dvh] w-full object-contain"
                    />
                  )}
                </div>
                <div className="space-y-1.5 p-3">
                  <div className="flex items-center gap-3 text-[11px] font-bold text-purple-200">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5 text-rose-400" />
                      {previewMyPost.likesCount ?? previewMyPost.likeUids?.length ?? 0}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="h-3.5 w-3.5 text-amber-200" />
                      {previewMyPost.comments?.length ?? 0}
                    </span>
                    {previewMyPost.giftsTotal > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Gift className="h-3.5 w-3.5" />
                        {previewMyPost.giftsTotal.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  {previewMyPost.caption && (
                    <p className="text-xs leading-relaxed text-purple-100">
                      {previewMyPost.caption}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : profileTab === 'quests' ? (
        <QuestsAchievementsView
          currentUser={currentUser}
          initialSnapshot={progressionSnapshot}
          onUserUpdated={onUserUpdated}
          onSnapshotUpdated={onProgressionUpdated}
          onNotify={onNotify}
        />
      ) : profileTab === 'overview' ? (
        <div className="space-y-3">
          {/* Card: تقدم المستوى الشخصي */}
          {(() => {
            const rawXp =
              typeof currentUser.userXp === 'number' && Number.isFinite(currentUser.userXp)
                ? currentUser.userXp
                : getXpForUserLevel(Math.max(1, currentUser.level || 1));
            const lvl = calculateUserLevelFromXp(rawXp);
            const effXp = lvl.xp;
            const displayLvl = Math.max(currentUser.level || 1, lvl.level);
            return (
              <section className="rounded-[24px] border border-[#f2ca68]/35 bg-[linear-gradient(155deg,rgba(64,22,108,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-500/20 text-amber-200">
                      <Trophy className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-sm font-black text-white">
                        المستوى الشخصي {displayLvl}
                      </h2>
                      <p className="text-[10px] font-bold" style={{ color: lvl.badgeColor }}>
                        {lvl.title}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileTab('quests')}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-amber-300/50 bg-amber-500/15 px-3 text-[11px] font-black text-amber-200 hover:bg-amber-500/25"
                  >
                    <span>المهام والإنجازات</span>
                    {(progressionSnapshot?.unclaimedTotalCount ?? 0) > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                        {progressionSnapshot?.unclaimedTotalCount}
                      </span>
                    )}
                  </button>
                </div>
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-extrabold">
                    <span className="font-mono-num text-amber-200">
                      {effXp.toLocaleString('en-US')} XP
                    </span>
                    <span className="text-purple-200/80">
                      {lvl.nextLevelXp !== null
                        ? `التالي: ${lvl.nextLevelXp.toLocaleString('en-US')} XP`
                        : 'أعلى مستوى'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full border border-amber-300/25 bg-[#120624]/90">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-[#ffe58f] via-[#f0b43b] to-[#c962e3] transition-all duration-500"
                      style={{ width: `${Math.max(2, lvl.progressPct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-purple-300/80">
                    <span>{lvl.progressPct}% مكتمل</span>
                    {lvl.nextLevelXp !== null && (
                      <span>متبقٍ {lvl.xpToNextLevel.toLocaleString('en-US')} XP للارتقاء</span>
                    )}
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Card: غرفتي الدائمة */}
          <section
            data-testid="profile-my-rooms"
            className="rounded-[24px] border border-[#d6a94f]/40 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,235,175,0.12)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-black text-white">غرفتي الدائمة</h2>
              {primaryRoom?.status === 'live' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/75 bg-rose-600/25 px-3 py-0.5 text-[11px] font-extrabold text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.3)]">
                  <span>مباشر</span>
                  <Radio className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                </span>
              ) : (
                <Radio className="h-4 w-4 text-amber-300/80" aria-hidden="true" />
              )}
            </div>

            {ownedRooms.length === 0 ? (
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                <p className="text-xs text-purple-200/80">لم تقم بإنشاء غرفتك الخاصة بعد</p>
                <button
                  type="button"
                  onClick={onOpenCreateRoom}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-[#fff0b8]/75 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] px-4 text-xs font-black text-[#281202] shadow-md"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إنشاء غرفتي</span>
                </button>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-white/[0.08]">
                {ownedRooms.map((room) => (
                  <div key={room.id} className="flex items-center justify-between gap-3 pt-1">
                    <div className="min-w-0">
                      <div className="room-title-marquee-wrap max-w-[175px] overflow-hidden sm:max-w-[230px]">
                        <p className="sr-only">{room.title}</p>
                        <div
                          aria-hidden="true"
                          className="room-title-marquee-track text-sm font-black text-white"
                        >
                          <span className="whitespace-nowrap pl-6">{room.title}</span>
                          <span className="whitespace-nowrap pl-6">{room.title}</span>
                        </div>
                      </div>
                      <p className="mt-0.5 text-[11.5px] font-medium text-purple-200/80">
                        المستوى {room.roomLevel ?? 1} • {room.maxSeats} مايك •{' '}
                        <span className="font-mono-num text-amber-200">
                          #{room.roomNumber ?? 10001}
                        </span>
                      </p>
                    </div>
                    {room.status === 'live' ? (
                      <button
                        type="button"
                        onClick={() => onEnterRoom(room.id)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe797] via-[#e8b443] to-[#be8116] px-5 text-xs font-black text-[#281202] shadow-[0_6px_16px_rgba(234,179,62,0.38)] transition-transform active:scale-95"
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>دخول</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onReopenRoom(room.id)}
                        className="luxe-violet-btn inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-white"
                      >
                        <span>إعادة فتح</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Card: المكافأة اليومية */}
          <section className="rounded-[24px] border border-[#d6a94f]/40 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,235,175,0.12)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-1.5 font-display text-base font-black text-white">
                  <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>المكافأة اليومية</span>
                </h2>
                <p className="mt-1 text-xs text-purple-200/80">
                  {dailyClaimed
                    ? 'تمت إضافة 300 ذهب إلى رصيدك اليوم'
                    : 'احصل على 300 ذهب مجانية'}
                </p>
              </div>
              <button
                type="button"
                disabled={dailyClaimed}
                onClick={onClaimDailyReward}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-5 text-xs font-black transition-transform active:scale-95 ${
                  dailyClaimed
                    ? 'cursor-default border border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
                    : 'border border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe797] via-[#e8b443] to-[#be8116] text-[#281202] shadow-[0_6px_16px_rgba(234,179,62,0.38)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{dailyClaimed ? 'تم الاستلام' : 'استلام'}</span>
              </button>
            </div>
          </section>

          {/* Card: الهدايا التي استلمتها */}
          <section
            data-testid="profile-received-gifts"
            className="rounded-[24px] border border-[#d6a94f]/40 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,235,175,0.12)]"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 font-display text-base font-black text-white">
                <Gift className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>الهدايا المستلمة</span>
              </h2>
              <span className="font-mono-num text-[11px] font-bold text-amber-200/85">
                {receivedGiftsLoading ? '...' : `${receivedGifts.length} نوع`}
              </span>
            </div>
            {receivedGifts.length === 0 ? (
              <p className="mt-3 py-4 text-center text-xs text-purple-200/70">
                {receivedGiftsLoading ? 'جاري تحميل الهدايا...' : 'لم تستلم هدايا بعد.'}
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {receivedGifts.map((g) => (
                  <div
                    key={g.giftId}
                    className="flex flex-col items-center rounded-2xl border border-[#d8ab52]/30 bg-[linear-gradient(180deg,rgba(65,30,115,0.65)_0%,rgba(30,12,60,0.88)_100%)] px-1.5 py-2.5 text-center"
                  >
                    <div className="flex h-11 w-full items-center justify-center overflow-hidden">
                      <GiftSvg
                        giftId={g.giftId}
                        imageUrl={g.imageUrl}
                        alt={g.giftName}
                        fillMode={g.imageUrl ? 'cover' : 'contain'}
                        className={g.imageUrl ? 'h-11 w-11 rounded-xl' : 'h-10 w-10'}
                      />
                    </div>
                    <span className="mt-1 w-full truncate text-[10px] font-bold text-white">
                      {g.giftName}
                    </span>
                    <span className="font-mono-num mt-0.5 text-[11px] font-black text-amber-300">
                      ×{g.count.toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : profileTab === 'history' ? (
        /* ══ Tab 2: السجل الشامل لكل نشاطات المستخدم ══ */
        <section
          data-testid="profile-history-panel"
          className="rounded-[24px] border border-[#d6a94f]/40 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82)]"
        >
          <div className="flex items-start justify-between gap-2 border-b border-amber-300/15 pb-3">
            <div>
              <h2 className="flex items-center gap-1.5 font-display text-base font-black text-white">
                <History className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>سجل النشاط الكامل</span>
              </h2>
              <p className="mt-0.5 text-[11px] text-purple-200/80">
                الرصيد الحالي:{' '}
                <strong className="font-mono-num text-amber-200" data-testid="profile-coins-balance">
                  {hasUserUnlimitedCoins(currentUser)
                    ? '∞ بلا حدود'
                    : `${currentUser.coins.toLocaleString('en-US')} ذهب`}
                </strong>{' '}
                · <span className="font-mono-num">{fullTimeline.length}</span> حدث
              </p>
            </div>
            {onClearActivityLog && activityLog.length > 0 && (
              <button
                type="button"
                onClick={onClearActivityLog}
                aria-label="مسح السجل المحلي"
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/12 px-2.5 text-[10.5px] font-bold text-rose-200 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>مسح</span>
              </button>
            )}
          </div>

          {/* Filter Chips */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {HISTORY_FILTERS.map((f) => {
              const active = historyFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'border-amber-200/80 bg-amber-400/25 text-amber-100'
                      : 'border-white/10 bg-white/[0.04] text-purple-200/80 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {visibleHistory.length === 0 ? (
            <p className="py-8 text-center text-xs text-purple-200/70">
              لا توجد أنشطة مسجلة ضمن هذا التصنيف بعد.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-white/[0.08]">
              {visibleHistory.map((item) => {
                const hasAmount = typeof item.amount === 'number' && item.amount !== 0;
                const isPositive = (item.amount ?? 0) > 0;
                return (
                  <div key={item.id} className="flex items-center justify-between gap-2.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ActivityIcon item={item} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{item.title}</p>
                        <p className="truncate text-[10.5px] text-purple-200/75">
                          {item.detail ? `${item.detail} · ` : ''}
                          {formatRelativeArabicTime(item.createdAt)}
                        </p>
                      </div>
                    </div>

                    {hasAmount && (
                      <span
                        className={`font-mono-num shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${
                          isPositive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {isPositive
                          ? `+${item.amount!.toLocaleString('en-US')}`
                          : item.amount!.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {filteredTimeline.length > 10 && (
            <button
              type="button"
              onClick={() => setShowAllHistory((v) => !v)}
              className="mt-3 w-full rounded-full border border-amber-300/30 bg-white/[0.05] py-2 text-xs font-bold text-amber-200 hover:bg-white/[0.09]"
            >
              {showAllHistory
                ? 'عرض أقل'
                : `عرض كل الأنشطة (${filteredTimeline.length})`}
            </button>
          )}
        </section>
      ) : (
        /* ══ Tab 3: الإعدادات والحساب ══ */
        <section className="space-y-3 rounded-[24px] border border-[#d6a94f]/40 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.82)]">
          <div className="divide-y divide-white/[0.08]">
            <button
              type="button"
              role="switch"
              aria-checked={giftPreferences.sfxMuted}
              data-testid="pref-toggle-sfx-mute"
              onClick={() =>
                onUpdateGiftPreferences({
                  ...giftPreferences,
                  sfxMuted: !giftPreferences.sfxMuted,
                })
              }
              className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-right"
            >
              <div className="flex items-center gap-2.5">
                {giftPreferences.sfxMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p className="text-xs font-semibold text-white">صوت المؤثرات والهدايا</p>
                  <p className="text-[11px] text-purple-200/75">تشغيل أو كتم مؤثرات الهدايا</p>
                </div>
              </div>
              <span
                className={`text-xs font-bold ${
                  giftPreferences.sfxMuted ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                {giftPreferences.sfxMuted ? 'مكتوم' : 'مفعّل'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={giftPreferences.reducedEffects}
              data-testid="pref-toggle-reduced-effects"
              onClick={() =>
                onUpdateGiftPreferences({
                  ...giftPreferences,
                  reducedEffects: !giftPreferences.reducedEffects,
                })
              }
              className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-right"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-violet-300 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-white">تقليل المؤثرات البصرية</p>
                  <p className="text-[11px] text-purple-200/75">أداء أخف وتوفير البطارية</p>
                </div>
              </div>
              <span
                className={`text-xs font-bold ${
                  giftPreferences.reducedEffects ? 'text-amber-300' : 'text-purple-100/80'
                }`}
              >
                {giftPreferences.reducedEffects ? 'مفعّل' : 'كامل'}
              </span>
            </button>

            {onUpdateFriendPrivacy && (
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={currentUser.allowFriendRoomFollow !== false}
                  data-testid="toggle-allow-room-follow"
                  onClick={() =>
                    onUpdateFriendPrivacy({
                      allowFriendRoomFollow: currentUser.allowFriendRoomFollow === false,
                    })
                  }
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-right"
                >
                  <div className="flex items-center gap-2.5">
                    <Radio
                      className={`h-4 w-4 shrink-0 ${
                        currentUser.allowFriendRoomFollow !== false
                          ? 'text-amber-300'
                          : 'text-rose-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-white">تتبع الغرفة للأصدقاء</p>
                      <p className="text-[11px] text-purple-200/75">
                        السماح لأصدقائك برؤية اسم الغرفة التي تتواجد بها
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-bold ${
                      currentUser.allowFriendRoomFollow !== false
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {currentUser.allowFriendRoomFollow !== false ? 'مسموح' : 'مخفي'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={currentUser.allowFriendGameSpectate !== false}
                  data-testid="toggle-allow-game-spectate"
                  onClick={() =>
                    onUpdateFriendPrivacy({
                      allowFriendGameSpectate: currentUser.allowFriendGameSpectate === false,
                    })
                  }
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-right"
                >
                  <div className="flex items-center gap-2.5">
                    {currentUser.allowFriendGameSpectate !== false ? (
                      <Eye className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-white">مشاهدة المباريات للأصدقاء</p>
                      <p className="text-[11px] text-purple-200/75">
                        السماح أو منع المشاهدين من متابعة مبارياتك المباشرة
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-bold ${
                      currentUser.allowFriendGameSpectate !== false
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {currentUser.allowFriendGameSpectate !== false ? 'مسموح' : 'مغلق'}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Account Security: Switch Gmail / Email & Change Password */}
          {(onSwitchEmail || onChangePassword || onSwitchGoogleAccount) && (
            <div className="space-y-3 border-t border-white/10 pt-3">
              <p className="text-xs font-black text-amber-200">الأمان وتبديل البريد وكلمة المرور</p>

              {currentUser.email && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-[#120724] px-3 py-2 text-[11px]">
                  <span className="text-purple-200/80">البريد الحالي:</span>
                  <span dir="ltr" className="truncate font-bold text-amber-100">
                    {currentUser.email}
                  </span>
                </div>
              )}

              {(onSwitchEmail || onChangePassword) && (
                <button
                  type="button"
                  data-testid="toggle-security-forms-btn"
                  aria-expanded={showSecurityForms}
                  onClick={() => setShowSecurityForms((prev) => !prev)}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-[#120724] px-3.5 text-xs font-extrabold text-amber-200 transition-colors hover:bg-amber-400/15"
                >
                  <span className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>تغيير كلمة السر</span>
                  </span>
                  <span className="text-[11px] font-bold text-purple-200/80">
                    {showSecurityForms ? 'إخفاء' : 'تعديل'}
                  </span>
                </button>
              )}

              {showSecurityForms && onSwitchEmail && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setEmailSwitchErr('');
                    setEmailSwitchMsg('');
                    setEmailSwitchBusy(true);
                    try {
                      await onSwitchEmail({
                        newEmail: newEmailInput.trim(),
                        currentPassword: emailCurrentPassword || undefined,
                      });
                      setEmailSwitchMsg('تم تحديث البريد الإلكتروني بنجاح.');
                      setNewEmailInput('');
                      setEmailCurrentPassword('');
                    } catch (err) {
                      setEmailSwitchErr(
                        err instanceof Error ? err.message : 'تعذر تبديل البريد الإلكتروني.'
                      );
                    } finally {
                      setEmailSwitchBusy(false);
                    }
                  }}
                  className="space-y-2 rounded-2xl border border-amber-300/20 bg-[#120724] p-3"
                >
                  <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Mail className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>تبديل البريد الإلكتروني (Gmail)</span>
                  </p>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={newEmailInput}
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder="example@gmail.com"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                  <input
                    type="password"
                    dir="ltr"
                    value={emailCurrentPassword}
                    onChange={(e) => setEmailCurrentPassword(e.target.value)}
                    placeholder="كلمة المرور الحالية (إن وجدت)"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                  {emailSwitchErr && <p className="text-[11px] text-rose-300">{emailSwitchErr}</p>}
                  {emailSwitchMsg && <p className="text-[11px] text-emerald-300">{emailSwitchMsg}</p>}
                  <button
                    type="submit"
                    disabled={emailSwitchBusy || !newEmailInput.trim()}
                    className="min-h-[38px] w-full rounded-xl border border-amber-300/40 bg-amber-400/15 text-xs font-extrabold text-amber-200 hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    {emailSwitchBusy ? 'جاري التحديث...' : 'حفظ البريد الجديد'}
                  </button>
                </form>
              )}

              {showSecurityForms && onChangePassword && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPwErr('');
                    setPwMsg('');
                    if (pwNext.length < 6) {
                      setPwErr('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.');
                      return;
                    }
                    if (pwNext !== pwConfirm) {
                      setPwErr('تأكيد كلمة المرور غير مطابق.');
                      return;
                    }
                    setPwBusy(true);
                    try {
                      await onChangePassword({
                        currentPassword: pwCurrent || undefined,
                        newPassword: pwNext,
                      });
                      setPwMsg('تم حفظ كلمة المرور الجديدة بنجاح.');
                      setPwCurrent('');
                      setPwNext('');
                      setPwConfirm('');
                    } catch (err) {
                      setPwErr(
                        err instanceof Error ? err.message : 'تعذر تغيير كلمة المرور.'
                      );
                    } finally {
                      setPwBusy(false);
                    }
                  }}
                  className="space-y-2 rounded-2xl border border-amber-300/20 bg-[#120724] p-3"
                >
                  <p className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <KeyRound className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>تغيير / تعيين كلمة المرور</span>
                  </p>
                  <input
                    type="password"
                    dir="ltr"
                    value={pwCurrent}
                    onChange={(e) => setPwCurrent(e.target.value)}
                    placeholder="كلمة المرور الحالية (إن وجدت)"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={pwNext}
                    onChange={(e) => setPwNext(e.target.value)}
                    placeholder="كلمة المرور الجديدة (6 أحرف فأكثر)"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={pwConfirm}
                    onChange={(e) => setPwConfirm(e.target.value)}
                    placeholder="تأكيد كلمة المرور الجديدة"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                  {pwErr && <p className="text-[11px] text-rose-300">{pwErr}</p>}
                  {pwMsg && <p className="text-[11px] text-emerald-300">{pwMsg}</p>}
                  <button
                    type="submit"
                    disabled={pwBusy || !pwNext || !pwConfirm}
                    className="min-h-[38px] w-full rounded-xl border border-amber-300/40 bg-amber-400/15 text-xs font-extrabold text-amber-200 hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    {pwBusy ? 'جاري الحفظ...' : 'تحديث كلمة المرور'}
                  </button>
                </form>
              )}

              {onSwitchGoogleAccount && isFirebaseSignedIn && (
                <button
                  type="button"
                  onClick={() => void onSwitchGoogleAccount()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 text-xs font-bold text-white hover:bg-white/15"
                >
                  <LogIn className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>تبديل حساب Google (اختيار Gmail آخر)</span>
                </button>
              )}
            </div>
          )}

          <div className="space-y-3 border-t border-white/10 pt-3">
            {isFirebaseSignedIn ? (
              <button
                type="button"
                data-testid="profile-signout-btn"
                onClick={() => void onSignOut()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/15 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-l from-amber-100 via-white to-amber-50 text-xs font-bold text-[#090712] hover:brightness-95"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>تسجيل الدخول والمزامنة عبر Google</span>
                </button>
                {authError && (
                  <p className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 text-[11px] leading-relaxed text-rose-200">
                    {authError}
                  </p>
                )}

                {(onEmailLogin || onEmailRegister) && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setEmailAuthError('');
                      setEmailAuthSubmitting(true);
                      try {
                        if (emailAuthMode === 'register' && onEmailRegister) {
                          await onEmailRegister(authDisplayName, authEmail, authPassword);
                        } else if (onEmailLogin) {
                          await onEmailLogin(authEmail, authPassword);
                        }
                        setAuthPassword('');
                      } catch (err) {
                        setEmailAuthError(
                          err instanceof Error ? err.message : 'تعذر إتمام العملية.'
                        );
                      } finally {
                        setEmailAuthSubmitting(false);
                      }
                    }}
                    className="space-y-2.5 rounded-2xl border border-amber-300/20 bg-[#120724] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white">
                        {emailAuthMode === 'login'
                          ? 'الدخول بالبريد الإلكتروني'
                          : 'إنشاء حساب جديد'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                          setEmailAuthError('');
                        }}
                        className="text-[11px] font-semibold text-amber-300 hover:text-amber-200"
                      >
                        {emailAuthMode === 'login' ? 'إنشاء حساب جديد' : 'لديك حساب؟ دخول'}
                      </button>
                    </div>

                    {emailAuthMode === 'register' && (
                      <input
                        type="text"
                        value={authDisplayName}
                        onChange={(e) => setAuthDisplayName(e.target.value)}
                        placeholder="الاسم المعروض"
                        required
                        minLength={2}
                        maxLength={50}
                        className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                      />
                    )}
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="البريد الإلكتروني"
                      required
                      dir="ltr"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                    />
                    <input
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="كلمة المرور (6 أحرف فأكثر)"
                      required
                      minLength={6}
                      dir="ltr"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                    />
                    {emailAuthError && (
                      <p className="text-[11px] text-rose-300">{emailAuthError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={emailAuthSubmitting}
                      className="min-h-[40px] w-full rounded-full border border-[#fff0b8]/70 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] text-xs font-black text-[#261102] disabled:opacity-60"
                    >
                      {emailAuthSubmitting
                        ? 'جاري التنفيذ...'
                        : emailAuthMode === 'login'
                          ? 'تسجيل الدخول بالبريد'
                          : 'إنشاء الحساب والدخول'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {onSwitchAccount && (
            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setShowDemoSwitcher((v) => !v)}
                className="flex w-full items-center justify-between py-1 text-xs font-semibold text-purple-100 hover:text-white"
              >
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>تبديل الحساب التجريبي</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showDemoSwitcher ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showDemoSwitcher && (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const isSelected = currentUser.uid === acc.uid;
                    return (
                      <button
                        key={acc.uid}
                        type="button"
                        data-testid={`switch-account-${acc.uid}`}
                        onClick={() => onSwitchAccount(acc.uid)}
                        className={`flex min-h-[36px] items-center justify-between rounded-xl border px-2.5 py-1 text-right text-[10.5px] font-semibold transition-colors ${
                          isSelected
                            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                            : 'border-amber-300/20 bg-[#250d4d] text-purple-100 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{acc.label}</span>
                        {isSelected && <Check className="h-3 w-3 text-amber-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
