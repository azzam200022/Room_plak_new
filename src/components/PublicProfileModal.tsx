import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Crown,
  Gift,
  Headphones,
  Loader2,
  MessageSquare,
  Radio,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  FriendshipRecord,
  PublicUserProfile,
  UserProfile,
  VoiceRoom,
} from '../types';
import { fetchPublicProfileApi } from '../services/apiClient';
import { Avatar } from './Avatar';
import { UserVerifyBadge } from './CosmeticVisuals';
import { GiftSvg } from './GiftArtwork';
import { OwnerEmblem } from './OwnerEmblem';

interface PublicProfileModalProps {
  viewer: UserProfile;
  targetUid: string | null;
  fallbackUser?: UserProfile;
  rooms: VoiceRoom[];
  friendships: FriendshipRecord[];
  activeRoomId?: string | null;
  onClose: () => void;
  onSendFriendRequest: (user: UserProfile) => void;
  onAcceptFriendRequest: (friendshipId: string) => void;
  onOpenChat: (friendUid: string) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenGiftDrawer: (recipientUid: string) => void;
}

function FiligreeCorner({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 42 42"
      aria-hidden="true"
      className={`pointer-events-none absolute h-7 w-7 text-[#e5ba56]/80 ${className}`}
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

const VIP_LABEL: Record<string, { label: string; tone: string }> = {
  royal: {
    label: 'VIP ملكي',
    tone: 'border-amber-300/60 bg-gradient-to-l from-amber-500/25 via-yellow-400/20 to-amber-600/25 text-amber-200',
  },
  gold: {
    label: 'VIP ذهبي',
    tone: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
  silver: {
    label: 'VIP فضي',
    tone: 'border-slate-300/40 bg-slate-400/15 text-slate-200',
  },
};

function buildFallbackPublicProfile(
  viewer: UserProfile,
  targetUid: string,
  fallbackUser: UserProfile | undefined,
  rooms: VoiceRoom[],
  friendships: FriendshipRecord[]
): PublicUserProfile | null {
  if (!fallbackUser) return null;
  const rel = friendships.find(
    (f) =>
      f.status !== 'declined' &&
      f.participants.includes(viewer.uid) &&
      f.participants.includes(targetUid)
  );
  let friendshipStatus: PublicUserProfile['friendshipStatus'] = 'none';
  if (viewer.uid === targetUid) friendshipStatus = 'self';
  else if (rel?.status === 'accepted') friendshipStatus = 'accepted';
  else if (rel?.status === 'pending') {
    friendshipStatus =
      rel.requesterId === viewer.uid ? 'pending_sent' : 'pending_received';
  }
  const owned = rooms.find((r) => r.hostId === targetUid);
  const currentRoom = fallbackUser.currentRoomId
    ? rooms.find((r) => r.id === fallbackUser.currentRoomId)
    : undefined;

  return {
    uid: fallbackUser.uid,
    userCode: fallbackUser.userCode,
    displayName: fallbackUser.displayName,
    handle: fallbackUser.handle,
    avatarUrl: fallbackUser.avatarUrl,
    bio: fallbackUser.bio || '',
    level: fallbackUser.level || 1,
    vipTier: fallbackUser.vipTier || 'none',
    isOnline: Boolean(fallbackUser.isOnline),
    isPrimaryOwner: Boolean(fallbackUser.isPrimaryOwner),
    equippedAvatarFrame: fallbackUser.equippedAvatarFrame,
    equippedVerifyBadge: fallbackUser.equippedVerifyBadge,
    equippedChatFrame: fallbackUser.equippedChatFrame,
    totalGiftsSent: fallbackUser.totalGiftsSent || 0,
    totalGiftsReceived: fallbackUser.totalGiftsReceived || 0,
    currentRoomId: currentRoom?.id,
    currentRoomTitle: currentRoom?.title,
    currentRoomIsPublic: currentRoom ? currentRoom.privacy !== 'private' : false,
    ownedRoom: owned
      ? {
          id: owned.id,
          roomNumber: owned.roomNumber,
          title: owned.title,
          listenerCount: owned.listenerCount,
          isLiveBroadcast: Boolean(owned.isLiveBroadcast),
          privacy: owned.privacy || 'public',
        }
      : null,
    recentGiftsReceived: [],
    friendshipStatus,
    friendshipId: rel?.id,
  };
}

export function PublicProfileModal({
  viewer,
  targetUid,
  fallbackUser,
  rooms,
  friendships,
  activeRoomId,
  onClose,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onOpenChat,
  onJoinRoom,
  onOpenGiftDrawer,
}: PublicProfileModalProps) {
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const fallbackProfile = useMemo(
    () =>
      targetUid
        ? buildFallbackPublicProfile(viewer, targetUid, fallbackUser, rooms, friendships)
        : null,
    [viewer, targetUid, fallbackUser, rooms, friendships]
  );

  useEffect(() => {
    if (!targetUid) {
      setProfile(null);
      setErrorMsg('');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setProfile(fallbackProfile);
    setErrorMsg('');
    setLoading(true);

    fetchPublicProfileApi(viewer.uid, targetUid)
      .then((res) => {
        if (!cancelled) {
          setProfile(res.profile);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (!fallbackProfile) {
            setErrorMsg(
              err instanceof Error ? err.message : 'تعذر تحميل الملف الشخصي.'
            );
          }
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [targetUid, viewer.uid, fallbackProfile]);

  // Keep friendship status synced immediately when viewer sends/accepts a request
  const liveFriendship = useMemo(() => {
    if (!targetUid) return null;
    if (targetUid === viewer.uid) return { status: 'self' as const, id: undefined };
    const rel = friendships.find(
      (f) =>
        f.status !== 'declined' &&
        f.participants.includes(viewer.uid) &&
        f.participants.includes(targetUid)
    );
    if (!rel) return { status: profile?.friendshipStatus ?? 'none', id: profile?.friendshipId };
    if (rel.status === 'accepted') return { status: 'accepted' as const, id: rel.id };
    return {
      status:
        rel.requesterId === viewer.uid
          ? ('pending_sent' as const)
          : ('pending_received' as const),
      id: rel.id,
    };
  }, [friendships, profile?.friendshipId, profile?.friendshipStatus, targetUid, viewer.uid]);

  if (!targetUid) return null;

  const shownProfile = profile ?? fallbackProfile;
  const effectiveStatus = liveFriendship?.status ?? shownProfile?.friendshipStatus ?? 'none';
  const effectiveFriendshipId = liveFriendship?.id ?? shownProfile?.friendshipId;
  const isSelf = viewer.uid === targetUid;
  const vipMeta =
    shownProfile?.vipTier && shownProfile.vipTier !== 'none'
      ? VIP_LABEL[shownProfile.vipTier]
      : null;

  const isInSameActiveRoom = Boolean(
    activeRoomId &&
      rooms.some(
        (r) =>
          r.id === activeRoomId &&
          (r.seats.some((s) => s.occupiedByUid === targetUid) ||
            r.listeners.some((l) => l.uid === targetUid))
      )
  );

  const canSendGift = !isSelf && isInSameActiveRoom;

  const handleAddFriend = () => {
    if (!shownProfile) return;
    onSendFriendRequest({
      uid: shownProfile.uid,
      displayName: shownProfile.displayName,
      handle: shownProfile.handle,
      avatarUrl: shownProfile.avatarUrl,
      bio: shownProfile.bio,
      coins: 0,
      totalGiftsSent: shownProfile.totalGiftsSent,
      totalGiftsReceived: shownProfile.totalGiftsReceived,
      level: shownProfile.level,
      vipTier: shownProfile.vipTier,
      isOnline: shownProfile.isOnline,
      isPrimaryOwner: shownProfile.isPrimaryOwner,
    });
  };

  const handleCopyUserCode = async () => {
    const code = shownProfile?.userCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Fallback copy via temporary input
      const input = document.createElement('input');
      input.value = code;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 2000);
      } finally {
        document.body.removeChild(input);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={shownProfile ? `الملف الشخصي لـ ${shownProfile.displayName}` : 'الملف الشخصي'}
      data-testid="public-profile-modal"
      className="fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col bg-[#160630] bg-[linear-gradient(180deg,#2d1157_0%,#190734_52%,#110424_100%)]"
    >
      {/* Full-Screen Sticky Header */}
      <header className="sticky top-0 z-20 flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-[#e5ba56]/30 bg-[#220b47]/95 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 backdrop-blur-md">
        <button
          type="button"
          onClick={onClose}
          aria-label="رجوع وإغلاق الملف الشخصي"
          data-testid="public-profile-back-btn"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/25 bg-[#130529]/80 text-amber-100 transition-colors hover:border-amber-300/55 hover:text-white"
        >
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <h2 className="truncate font-display text-sm font-extrabold text-amber-100">
            {shownProfile ? `ملف ${shownProfile.displayName}` : 'الملف الشخصي'}
          </h2>
        </div>

        <div className="h-10 w-10 shrink-0" aria-hidden="true" />
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-[460px]">

        {loading && !shownProfile ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin text-amber-300" aria-hidden="true" />
            <p className="text-xs">جاري تحميل بيانات العضو...</p>
          </div>
        ) : errorMsg && !shownProfile ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
            <p className="text-xs font-semibold text-rose-200">{errorMsg}</p>
          </div>
        ) : shownProfile ? (
          <div className="space-y-3.5">
            {/* Hero Identity Card with Filigree Corners */}
            <section className="royal-room-sheen relative overflow-hidden rounded-3xl border border-[#e5ba56]/65 bg-[linear-gradient(155deg,rgba(69,25,118,0.92)_0%,rgba(34,11,68,0.96)_60%,rgba(22,7,46,0.98)_100%)] p-4 shadow-[0_0_24px_-8px_rgba(245,196,81,0.34),inset_0_1px_0_rgba(255,236,179,0.28)]">
              <FiligreeCorner className="top-1 right-1 rotate-90" />
              <FiligreeCorner className="top-1 left-1" />
              <FiligreeCorner className="bottom-1 right-1 rotate-180" />
              <FiligreeCorner className="bottom-1 left-1 -rotate-90" />

              <div className="relative z-[1] flex items-center gap-3.5">
                <div className="relative shrink-0">
                  {shownProfile.isPrimaryOwner && (
                    <Crown
                      className="royal-crest-glow absolute -top-4 left-1/2 z-10 h-5 w-5 -translate-x-1/2 fill-amber-300 text-amber-200"
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={
                      shownProfile.equippedAvatarFrame
                        ? 'inline-flex aspect-square items-center justify-center'
                        : 'inline-flex aspect-square items-center justify-center rounded-full bg-[linear-gradient(135deg,#fde68a_0%,#c7952c_55%,#f6d26d_100%)] p-[2.5px] shadow-[0_0_20px_rgba(245,196,76,0.45)]'
                    }
                  >
                    <Avatar
                      src={shownProfile.avatarUrl}
                      name={shownProfile.displayName}
                      size="xl"
                      isOnline={shownProfile.isOnline}
                      isPrimaryOwner={Boolean(shownProfile.isPrimaryOwner)}
                      avatarFrameId={shownProfile.equippedAvatarFrame}
                    />
                  </div>
                </div>

                <div className="min-w-0 flex-1 text-right">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <UserVerifyBadge badgeId={shownProfile.equippedVerifyBadge} size="sm" />
                    <h3 className="truncate font-display text-base font-black text-amber-50">
                      {shownProfile.displayName}
                    </h3>
                    {shownProfile.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                    {vipMeta && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                          shownProfile.vipTier === 'royal' || shownProfile.vipTier === 'gold'
                            ? 'royal-badge-sheen royal-vip-pill'
                            : ''
                        } ${vipMeta.tone}`}
                      >
                        <Crown
                          className={`h-2.5 w-2.5 ${
                            shownProfile.vipTier === 'royal' || shownProfile.vipTier === 'gold'
                              ? 'royal-crest-glow'
                              : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>{vipMeta.label}</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-amber-200/80">
                    @{shownProfile.handle}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px]">
                    {shownProfile.userCode && (
                      <button
                        type="button"
                        data-testid="public-profile-copy-id-btn"
                        onClick={() => void handleCopyUserCode()}
                        aria-label={`نسخ المعرف ${shownProfile.userCode}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#e5ba56]/45 bg-[#120526]/85 px-2.5 py-0.5 font-mono-num font-bold text-[#fde68a] transition-colors hover:border-amber-300 hover:bg-amber-400/15"
                      >
                        <span dir="ltr">ID: {shownProfile.userCode}</span>
                        {copiedCode ? (
                          <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3 text-amber-300/85" aria-hidden="true" />
                        )}
                      </button>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                        shownProfile.isOnline
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          shownProfile.isOnline ? 'bg-emerald-400' : 'bg-slate-400'
                        }`}
                      />
                      <span>{shownProfile.isOnline ? 'متصل الآن' : 'غير متصل'}</span>
                    </span>
                    <span className="font-mono-num rounded-full border border-amber-300/35 bg-amber-400/12 px-2 py-0.5 font-bold text-amber-200">
                      Lv.{shownProfile.level}
                    </span>
                  </div>
                </div>
              </div>

              {shownProfile.bio && (
                <p className="relative z-[1] mt-3 rounded-xl border border-white/[0.08] bg-[#120526]/65 px-3 py-2 text-xs leading-relaxed text-slate-200">
                  {shownProfile.bio}
                </p>
              )}
            </section>

            {/* Public Stats (No Private Balance / PII) */}
            <section className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl border border-amber-300/20 bg-[#250e4c]/80 px-2.5 py-3 text-center">
                <p className="font-mono-num text-base font-black text-amber-200">
                  {shownProfile.level}
                </p>
                <p className="mt-0.5 text-[10.5px] font-medium text-slate-300">المستوى</p>
              </div>
              <div className="rounded-2xl border border-amber-300/20 bg-[#250e4c]/80 px-2.5 py-3 text-center">
                <p className="font-mono-num text-base font-black text-emerald-300">
                  {shownProfile.totalGiftsReceived.toLocaleString('en-US')}
                </p>
                <p className="mt-0.5 text-[10.5px] font-medium text-slate-300">هدايا مستلمة</p>
              </div>
              <div className="rounded-2xl border border-amber-300/20 bg-[#250e4c]/80 px-2.5 py-3 text-center">
                <p className="font-mono-num text-base font-black text-amber-300">
                  {shownProfile.totalGiftsSent.toLocaleString('en-US')}
                </p>
                <p className="mt-0.5 text-[10.5px] font-medium text-slate-300">هدايا مرسلة</p>
              </div>
            </section>

            {/* Social Action Buttons */}
            {!isSelf && (
              <section className="grid grid-cols-2 gap-2">
                {effectiveStatus === 'accepted' ? (
                  <button
                    type="button"
                    data-testid="public-profile-chat-btn"
                    onClick={() => {
                      onClose();
                      onOpenChat(shownProfile.uid);
                    }}
                    className="luxe-gold-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    <span>مراسلة</span>
                  </button>
                ) : effectiveStatus === 'pending_received' && effectiveFriendshipId ? (
                  <button
                    type="button"
                    data-testid="public-profile-accept-friend-btn"
                    onClick={() => onAcceptFriendRequest(effectiveFriendshipId)}
                    className="luxe-gold-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>قبول الصداقة</span>
                  </button>
                ) : effectiveStatus === 'pending_sent' ? (
                  <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-300/25 bg-white/[0.05] px-3 text-xs font-semibold text-amber-100/80">
                    <Clock className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>طلب معلق</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="public-profile-add-friend-btn"
                    onClick={handleAddFriend}
                    className="luxe-gold-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>إضافة صديق</span>
                  </button>
                )}

                {canSendGift ? (
                  <button
                    type="button"
                    data-testid="public-profile-send-gift-btn"
                    onClick={() => {
                      const uid = shownProfile.uid;
                      onClose();
                      onOpenGiftDrawer(uid);
                    }}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-500/18 px-3 text-xs font-extrabold text-amber-100 transition-colors hover:bg-amber-500/28"
                  >
                    <Gift className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>إرسال هدية</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChat(shownProfile.uid);
                    }}
                    disabled={effectiveStatus !== 'accepted'}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <MessageSquare className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>
                      {effectiveStatus === 'accepted' ? 'فتح الدردشة' : 'الدردشة للأصدقاء'}
                    </span>
                  </button>
                )}
              </section>
            )}

            {/* Current Active Public Room */}
            {shownProfile.currentRoomId &&
              shownProfile.currentRoomTitle &&
              shownProfile.currentRoomIsPublic && (
                <section className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-300">
                        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>متواجد حالياً في غرفة</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-bold text-white">
                        {shownProfile.currentRoomTitle}
                      </p>
                    </div>
                    {shownProfile.currentRoomId !== activeRoomId && (
                      <button
                        type="button"
                        onClick={() => {
                          const roomId = shownProfile.currentRoomId!;
                          onClose();
                          onJoinRoom(roomId);
                        }}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-emerald-300/45 bg-emerald-500/20 px-3 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/30"
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>انضمام</span>
                      </button>
                    )}
                  </div>
                </section>
              )}

            {/* Owned Permanent Room */}
            {shownProfile.ownedRoom && (
              <section className="rounded-2xl border border-amber-300/28 bg-[#240d49]/85 p-3">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] font-bold text-amber-300">
                        غرفة العضو الدائمة
                      </span>
                      {shownProfile.ownedRoom.isLiveBroadcast && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/45 bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-200">
                          مباشر
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-white">
                      {shownProfile.ownedRoom.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-[10.5px] text-slate-400">
                      {shownProfile.ownedRoom.roomNumber && (
                        <span className="font-mono-num">
                          #{shownProfile.ownedRoom.roomNumber}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        <span className="font-mono-num">
                          {shownProfile.ownedRoom.listenerCount}
                        </span>
                      </span>
                    </p>
                  </div>
                  {shownProfile.ownedRoom.id !== activeRoomId && (
                    <button
                      type="button"
                      onClick={() => {
                        const roomId = shownProfile.ownedRoom!.id;
                        onClose();
                        onJoinRoom(roomId);
                      }}
                      className="luxe-gold-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                    >
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>دخول الغرفة</span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Top Received Gifts Showcase */}
            <section className="rounded-2xl border border-amber-300/22 bg-[#210b44]/85 p-3">
              <div className="mb-2.5 flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-amber-100">
                  <Gift className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>الهدايا المستلمة ({shownProfile.recentGiftsReceived.length})</span>
                </h4>
                {loading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300/70" aria-hidden="true" />
                )}
              </div>
              {shownProfile.recentGiftsReceived.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-slate-400">
                  لا توجد هدايا مستلمة بعد.
                </p>
              ) : (
                <div className="grid max-h-[240px] grid-cols-4 gap-2 overflow-y-auto pr-0.5">
                  {shownProfile.recentGiftsReceived.map((g) => (
                    <div
                      key={g.giftId}
                      className="flex flex-col items-center rounded-xl border border-amber-300/20 bg-[#15062d]/85 px-1.5 py-2 text-center"
                    >
                      <GiftSvg
                        giftId={g.giftId}
                        imageUrl={g.imageUrl}
                        alt={g.giftName}
                        className="h-10 w-10"
                      />
                      <span className="mt-1 w-full truncate text-[10px] font-bold text-amber-100">
                        {g.giftName}
                      </span>
                      <span className="font-mono-num mt-0.5 text-[10.5px] font-black text-amber-300">
                        ×{g.count.toLocaleString('en-US')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : null}
        </div>
      </div>
    </div>
  );
}
