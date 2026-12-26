import { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  Clock,
  Eye,
  EyeOff,
  Gamepad2,
  Headphones,
  Loader2,
  MessageSquare,
  Radio,
  Search,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  DirectMessage,
  FriendshipRecord,
  RecentOpponent,
  RoomGameState,
  UserProfile,
  VoiceRoom,
} from '../types';
import { fetchBlockedUsersApi, searchUsersApi } from '../services/apiClient';
import { Avatar } from './Avatar';
import { UserVerifyBadge } from './CosmeticVisuals';
import { OwnerEmblem } from './OwnerEmblem';

interface FriendsViewProps {
  currentUser: UserProfile;
  communityUsers: UserProfile[];
  friendships: FriendshipRecord[];
  directMessages: DirectMessage[];
  rooms: VoiceRoom[];
  friendGames?: RoomGameState[];
  recentOpponents?: RecentOpponent[];
  onRefreshRecentOpponents?: () => void;
  onAcceptRequest: (friendshipId: string) => void;
  onDeclineRequest: (friendshipId: string) => void;
  onSendFriendRequest: (user: UserProfile) => void;
  onOpenFriendChat: (friendUid: string) => void;
  onJoinRoom: (roomId: string) => void;
  onSpectateGame?: (gameId: string) => void;
  onVisitProfile?: (uid: string) => void;
  onUpdateFriendPrivacy?: (patch: {
    allowFriendRoomFollow?: boolean;
    allowFriendGameSpectate?: boolean;
  }) => void;
  onBlockUser?: (targetUid: string, targetName?: string) => void;
  onUnblockUser?: (targetUid: string, targetName?: string) => void;
}

type FriendsSubTab = 'friends' | 'requests' | 'recent' | 'discover' | 'blocked';

const GAME_TYPE_LABEL: Record<string, string> = {
  uno: 'أونو',
  domino: 'دومينو',
  chess: 'شطرنج',
  snakes_ladders: 'السلم والثعبان',
};

function formatRelativePlayed(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'الآن';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `قبل ${mins} د`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `قبل ${hours} س`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `قبل ${days} يوم`;
  try {
    return new Intl.DateTimeFormat('ar-SA', { month: 'short', day: 'numeric' }).format(new Date(ts));
  } catch {
    return '';
  }
}

function formatShortTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function FriendsView({
  currentUser,
  communityUsers,
  friendships,
  directMessages,
  rooms,
  friendGames = [],
  recentOpponents = [],
  onRefreshRecentOpponents,
  onAcceptRequest,
  onDeclineRequest,
  onSendFriendRequest,
  onOpenFriendChat,
  onJoinRoom,
  onSpectateGame,
  onVisitProfile,
  onUpdateFriendPrivacy,
  onBlockUser,
  onUnblockUser,
}: FriendsViewProps) {
  const [subTab, setSubTab] = useState<FriendsSubTab>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<UserProfile[] | null>(null);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [blockConfirmTarget, setBlockConfirmTarget] = useState<{
    uid: string;
    displayName: string;
  } | null>(null);
  const [blockedUsersList, setBlockedUsersList] = useState<UserProfile[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(false);

  const normalizedSearch = searchQuery.trim().replace(/^#/, '');
  const blockedUidSet = new Set(currentUser.blockedUids ?? []);
  const allowRoomFollow = currentUser.allowFriendRoomFollow !== false;
  const allowGameSpectate = currentUser.allowFriendGameSpectate !== false;

  useEffect(() => {
    if (subTab !== 'blocked') return;
    let cancelled = false;
    setBlockedLoading(true);
    fetchBlockedUsersApi(currentUser.uid)
      .then((res) => {
        if (!cancelled) {
          setBlockedUsersList(res.users);
          setBlockedLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setBlockedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, currentUser.uid, currentUser.blockedUids?.length]);

  useEffect(() => {
    if (subTab !== 'discover' || !normalizedSearch) {
      setRemoteResults(null);
      setSearchingRemote(false);
      return;
    }
    let cancelled = false;
    setSearchingRemote(true);
    const timer = window.setTimeout(() => {
      searchUsersApi(currentUser.uid, normalizedSearch)
        .then((res) => {
          if (!cancelled) {
            setRemoteResults(res.users);
            setSearchingRemote(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setRemoteResults(null);
            setSearchingRemote(false);
          }
        });
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentUser.uid, normalizedSearch, subTab]);

  const acceptedFriendships = friendships.filter((f) => f.status === 'accepted');
  const incomingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === currentUser.uid
  );
  const outgoingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === currentUser.uid
  );

  const friendUids = new Set(
    acceptedFriendships.map((f) =>
      f.requesterId === currentUser.uid ? f.recipientId : f.requesterId
    )
  );

  const friendsList: UserProfile[] = Array.from(friendUids).map((uid) => {
    const matchedUser = communityUsers.find((u) => u.uid === uid);
    if (matchedUser) return matchedUser;
    const fr = acceptedFriendships.find((f) => f.participants.includes(uid));
    const fallbackName =
      fr?.requesterId === uid ? fr.requesterName : fr?.recipientName || 'صديق صَوتنا';
    return {
      uid,
      displayName: fallbackName,
      handle: 'sawtna.friend',
      avatarUrl: '',
      bio: 'صديق متصل على صَوتنا',
      coins: 0,
      totalGiftsSent: 0,
      totalGiftsReceived: 0,
      level: 5,
      isOnline: true,
    };
  });

  const getLastMessageWith = (friendUid: string): DirectMessage | null => {
    let latest: DirectMessage | null = null;
    for (const m of directMessages) {
      const belongsToThread =
        (m.senderUid === currentUser.uid && m.friendUid === friendUid) ||
        (m.senderUid === friendUid && m.friendUid === currentUser.uid) ||
        (m.friendUid === friendUid && m.senderUid === friendUid);
      if (belongsToThread && (!latest || m.createdAt >= latest.createdAt)) {
        latest = m;
      }
    }
    return latest;
  };

  const sortedFriends = [...friendsList].sort((a, b) => {
    const aLast = getLastMessageWith(a.uid)?.createdAt ?? 0;
    const bLast = getLastMessageWith(b.uid)?.createdAt ?? 0;
    if (aLast !== bLast) return bLast - aLast;
    if (Boolean(a.isOnline) !== Boolean(b.isOnline)) return a.isOnline ? -1 : 1;
    return a.displayName.localeCompare(b.displayName, 'ar');
  });

  const friendSearchLower = normalizedSearch.toLowerCase();
  const filteredFriends = sortedFriends.filter((f) => {
    if (!friendSearchLower || subTab !== 'friends') return true;
    return (
      f.displayName.toLowerCase().includes(friendSearchLower) ||
      f.handle.toLowerCase().includes(friendSearchLower) ||
      (f.userCode ? f.userCode.toLowerCase().includes(friendSearchLower) : false)
    );
  });

  const localDiscoverCandidates = communityUsers.filter((u) => {
    if (u.uid === currentUser.uid || blockedUidSet.has(u.uid)) return false;
    if (!friendSearchLower) return true;
    return (
      u.displayName.toLowerCase().includes(friendSearchLower) ||
      u.handle.toLowerCase().includes(friendSearchLower) ||
      u.bio.toLowerCase().includes(friendSearchLower) ||
      (u.userCode ? u.userCode.toLowerCase().includes(friendSearchLower) : false) ||
      u.uid.toLowerCase().includes(friendSearchLower)
    );
  });

  const discoverCandidates = (() => {
    if (!friendSearchLower || !remoteResults) return localDiscoverCandidates;
    const merged = new Map<string, UserProfile>();
    for (const u of [...remoteResults, ...localDiscoverCandidates]) {
      if (u.uid !== currentUser.uid && !blockedUidSet.has(u.uid)) merged.set(u.uid, u);
    }
    return Array.from(merged.values());
  })();

  const shownRecentOpponents = recentOpponents.slice(0, 25);

  const getRelationStatus = (uid: string): 'friend' | 'pending' | 'none' => {
    const rec = friendships.find(
      (f) =>
        f.status !== 'declined' &&
        f.participants.includes(currentUser.uid) &&
        f.participants.includes(uid)
    );
    if (!rec) return 'none';
    if (rec.status === 'accepted') return 'friend';
    return 'pending';
  };

  const onlineCount = friendsList.filter((f) => f.isOnline).length;

  return (
    <div className="space-y-4" data-testid="friends-view">
      {/* Calm, Dignified Header & Segmented Navigation */}
      <section className="studio-panel rounded-3xl p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-lg font-extrabold text-white">الأصدقاء</h1>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {friendsList.length} صديق · {onlineCount} متصل الآن
          </p>
        </div>

        <div className="mt-3.5 grid grid-cols-5 gap-1 rounded-2xl border border-amber-300/20 bg-[#1a0838]/90 p-1">
          <button
            type="button"
            data-testid="friends-tab-friends"
            onClick={() => setSubTab('friends')}
            className={`min-h-[36px] rounded-xl px-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'friends'
                ? 'bg-[#1C173B] text-amber-200 border border-amber-300/25 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            الأصدقاء ({friendsList.length})
          </button>
          <button
            type="button"
            data-testid="friends-tab-requests"
            onClick={() => setSubTab('requests')}
            className={`min-h-[36px] rounded-xl px-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'requests'
                ? 'bg-[#1C173B] text-amber-200 border border-amber-300/25 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            الطلبات ({incomingRequests.length})
          </button>
          <button
            type="button"
            data-testid="friends-tab-recent"
            onClick={() => {
              setSubTab('recent');
              onRefreshRecentOpponents?.();
            }}
            className={`min-h-[36px] rounded-xl px-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'recent'
                ? 'bg-[#1C173B] text-amber-200 border border-amber-300/25 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            مؤخراً ({shownRecentOpponents.length})
          </button>
          <button
            type="button"
            data-testid="friends-tab-discover"
            onClick={() => setSubTab('discover')}
            className={`min-h-[36px] rounded-xl px-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'discover'
                ? 'bg-[#1C173B] text-amber-200 border border-amber-300/25 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            اكتشف
          </button>
          <button
            type="button"
            data-testid="friends-tab-blocked"
            onClick={() => setSubTab('blocked')}
            className={`min-h-[36px] rounded-xl px-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'blocked'
                ? 'bg-[#1C173B] text-rose-200 border border-rose-400/35 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            المحظورون{blockedUidSet.size > 0 ? ` (${blockedUidSet.size})` : ''}
          </button>
        </div>

        {/* Friend tracking & spectating privacy switches */}
        {onUpdateFriendPrivacy && (
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={allowRoomFollow}
              data-testid="toggle-allow-room-follow"
              onClick={() =>
                onUpdateFriendPrivacy({ allowFriendRoomFollow: !allowRoomFollow })
              }
              className={`flex min-h-[36px] items-center justify-between gap-1.5 rounded-xl border px-2.5 text-[10.5px] font-bold transition-colors ${
                allowRoomFollow
                  ? 'border-amber-300/35 bg-amber-400/12 text-amber-100'
                  : 'border-rose-400/35 bg-rose-500/12 text-rose-200'
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <Radio className="h-3 w-3 shrink-0" />
                <span className="truncate">تتبع الغرفة</span>
              </span>
              <span className="shrink-0 text-[9.5px]">
                {allowRoomFollow ? 'مسموح' : 'مخفي'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={allowGameSpectate}
              data-testid="toggle-allow-game-spectate"
              onClick={() =>
                onUpdateFriendPrivacy({ allowFriendGameSpectate: !allowGameSpectate })
              }
              className={`flex min-h-[36px] items-center justify-between gap-1.5 rounded-xl border px-2.5 text-[10.5px] font-bold transition-colors ${
                allowGameSpectate
                  ? 'border-sky-300/35 bg-sky-500/12 text-sky-100'
                  : 'border-rose-400/35 bg-rose-500/12 text-rose-200'
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                {allowGameSpectate ? (
                  <Eye className="h-3 w-3 shrink-0" />
                ) : (
                  <EyeOff className="h-3 w-3 shrink-0" />
                )}
                <span className="truncate">مشاهدة اللعب</span>
              </span>
              <span className="shrink-0 text-[9.5px]">
                {allowGameSpectate ? 'مسموح' : 'مغلق'}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Search Bar (shared cleanly for Friends & Discover, supports userCode ID) */}
      {(subTab === 'friends' && friendsList.length > 0) || subTab === 'discover' ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            data-testid="friends-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subTab === 'friends'
                ? 'ابحث بالاسم أو رمز المعرّف (ID)...'
                : 'ابحث عن عضو برمز المعرّف (مثل 100001) أو الاسم...'
            }
            className="min-h-[44px] w-full rounded-2xl border border-white/[0.08] bg-[#100D22] pr-10 pl-10 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/45 focus:outline-none"
          />
          {subTab === 'discover' && searchingRemote && (
            <Loader2
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-amber-300"
              aria-hidden="true"
            />
          )}
        </div>
      ) : null}

      {/* 1. Friends List — Interactive Rows Opening Full Chat Page */}
      {subTab === 'friends' && (
        <div>
          {friendsList.length === 0 ? (
            <div className="studio-panel rounded-3xl px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/25 bg-[#290f54] text-amber-300">
                <MessageSquare className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3.5 font-display text-sm font-bold text-white">
                لا توجد محادثات بعد
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                أضف أصدقاء جدداً من تبويب «اكتشف» لبدء المحادثات الخاصة ومشاركة الصور.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('discover')}
                className="luxe-gold-btn mt-4 min-h-[42px] rounded-xl px-5 text-xs font-extrabold"
              >
                اكتشف الأعضاء
              </button>
            </div>
          ) : filteredFriends.length === 0 ? (
            <div className="studio-panel rounded-3xl p-6 text-center text-xs text-slate-400">
              لا توجد نتائج مطابقة للبحث.
            </div>
          ) : (
            <div className="studio-panel overflow-hidden rounded-3xl divide-y divide-white/[0.06]">
              {filteredFriends.map((friend) => {
                const canSeeFriendRoom =
                  friend.allowFriendRoomFollow !== false && !blockedUidSet.has(friend.uid);
                const friendRoom =
                  canSeeFriendRoom && friend.currentRoomId
                    ? rooms.find((r) => r.id === friend.currentRoomId) ?? null
                    : null;
                const friendRoomLabel =
                  canSeeFriendRoom && friend.currentRoomId
                    ? friendRoom?.title || friend.currentRoomTitle || 'غرفة صوتية'
                    : null;
                const friendMatch =
                  friend.allowFriendGameSpectate !== false && !blockedUidSet.has(friend.uid)
                    ? friendGames.find((g) => g.players.some((p) => p.uid === friend.uid))
                    : undefined;
                const lastMsg = getLastMessageWith(friend.uid);
                const previewText = lastMsg
                  ? lastMsg.imageUrl && lastMsg.text === 'صورة'
                    ? lastMsg.senderUid === currentUser.uid
                      ? 'أرسلت صورة'
                      : 'أرسل صورة'
                    : lastMsg.senderUid === currentUser.uid
                      ? `أنت: ${lastMsg.text}`
                      : lastMsg.text
                  : friend.bio || (friend.isOnline ? 'متصل الآن' : 'غير متصل');

                return (
                  <div
                    key={friend.uid}
                    role="button"
                    tabIndex={0}
                    data-testid={`friend-row-${friend.uid}`}
                    onClick={() => onOpenFriendChat(friend.uid)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenFriendChat(friend.uid);
                      }
                    }}
                    className="flex min-h-[76px] w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-3 text-right transition-colors hover:bg-white/[0.03] active:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          if (!onVisitProfile) return;
                          e.stopPropagation();
                          onVisitProfile(friend.uid);
                        }}
                        aria-label={`زيارة ملف ${friend.displayName}`}
                        className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-amber-400"
                      >
                        <Avatar
                          src={friend.avatarUrl}
                          name={friend.displayName}
                          size="md"
                          isOnline={friend.isOnline}
                          isPrimaryOwner={Boolean(friend.isPrimaryOwner)}
                          avatarFrameId={friend.equippedAvatarFrame}
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UserVerifyBadge badgeId={friend.equippedVerifyBadge} size="xs" />
                            <h3 className="truncate text-[13px] font-bold text-white">
                              {friend.displayName}
                            </h3>
                            {friend.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                            <span className="font-mono-num text-[10px] text-amber-300/80 shrink-0">
                              Lv.{friend.level}
                            </span>
                          </div>
                          {lastMsg && (
                            <span className="font-mono-num text-[10px] text-slate-500 shrink-0 tabular-nums">
                              {formatShortTime(lastMsg.createdAt)}
                            </span>
                          )}
                        </div>

                        {/* Live room name & match spectate chips shown directly on friend row */}
                        {(friendRoomLabel || friendMatch) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {friendRoomLabel && friend.currentRoomId && (
                              <button
                                type="button"
                                data-testid={`follow-friend-room-${friend.uid}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onJoinRoom(friend.currentRoomId!);
                                }}
                                aria-label={`الدخول إلى غرفة ${friendRoomLabel}`}
                                className="inline-flex max-w-[190px] items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-100 transition-colors hover:bg-amber-400/25"
                              >
                                <Headphones className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
                                <span className="truncate">{friendRoomLabel}</span>
                              </button>
                            )}
                            {friendMatch && onSpectateGame && (
                              <button
                                type="button"
                                data-testid={`spectate-friend-game-${friend.uid}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSpectateGame(friendMatch.id);
                                }}
                                aria-label={`مشاهدة مباراة ${friend.displayName}`}
                                className="inline-flex items-center gap-1 rounded-full border border-sky-400/45 bg-sky-500/20 px-2.5 py-0.5 text-[10.5px] font-extrabold text-sky-100 transition-colors hover:bg-sky-500/30"
                              >
                                <Eye className="h-3 w-3 shrink-0 text-sky-300" aria-hidden="true" />
                                <span>مشاهدة</span>
                              </button>
                            )}
                          </div>
                        )}

                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {previewText}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onBlockUser && (
                        <button
                          type="button"
                          data-testid={`block-friend-btn-${friend.uid}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setBlockConfirmTarget({
                              uid: friend.uid,
                              displayName: friend.displayName,
                            });
                          }}
                          aria-label={`حظر ${friend.displayName}`}
                          title="حظر الصديق"
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-rose-400/20 bg-rose-500/10 text-rose-300 transition-colors hover:border-rose-400/45 hover:bg-rose-500/20"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {onVisitProfile && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onVisitProfile(friend.uid);
                          }}
                          aria-label={`الملف الشخصي لـ ${friend.displayName}`}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-200 transition-colors hover:border-amber-300/35 hover:bg-amber-400/15"
                        >
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <ChevronLeft
                        className="h-4 w-4 text-slate-500"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. Friend Requests */}
      {subTab === 'requests' && (
        <div className="space-y-4">
          <section className="studio-panel overflow-hidden rounded-3xl">
            <div className="border-b border-white/[0.06] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-white">
                طلبات الصداقة الواردة · <span className="font-mono-num">{incomingRequests.length}</span>
              </h2>
            </div>

            {incomingRequests.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-400">
                لا توجد طلبات صداقة واردة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => onVisitProfile?.(req.requesterId)}
                      className="flex items-center gap-3 min-w-0 text-right hover:opacity-90 focus-visible:outline-2 focus-visible:outline-amber-400 rounded-xl"
                    >
                      <Avatar src={req.requesterAvatar} name={req.requesterName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{req.requesterName}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">يرغب في إضافتك كصديق</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAcceptRequest(req.id)}
                        className="luxe-gold-btn inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3.5 text-[11px] font-extrabold"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>قبول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeclineRequest(req.id)}
                        aria-label={`رفض طلب ${req.requesterName}`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {outgoingRequests.length > 0 && (
            <section className="studio-panel overflow-hidden rounded-3xl">
              <div className="border-b border-white/[0.06] px-4 py-3">
                <h2 className="font-display text-sm font-bold text-white">
                  طلبات مرسلة · <span className="font-mono-num">{outgoingRequests.length}</span>
                </h2>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between px-4 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => onVisitProfile?.(req.recipientId)}
                      className="flex items-center gap-2.5 text-right hover:opacity-90 focus-visible:outline-2 focus-visible:outline-amber-400 rounded-xl"
                    >
                      <Avatar src={req.recipientAvatar} name={req.recipientName} size="xs" />
                      <span className="text-xs font-medium text-white">{req.recipientName}</span>
                    </button>
                    <span className="text-[11px] text-slate-400">بانتظار القبول</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 3. Recent Opponents (Last 25 players played against) */}
      {subTab === 'recent' && (
        <div className="space-y-3" data-testid="friends-recent-panel">
          {shownRecentOpponents.length === 0 ? (
            <div className="studio-panel rounded-3xl px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/25 bg-[#290f54] text-amber-300">
                <Gamepad2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3.5 font-display text-sm font-bold text-white">
                لا يوجد لاعبون لعبت ضدهم مؤخراً
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                سيظهر هنا تلقائياً آخر 25 شخصاً لعبت ضدهم في الألعاب لسهولة زيارتهم أو إضافتهم.
              </p>
            </div>
          ) : (
            <div className="studio-panel overflow-hidden rounded-3xl divide-y divide-white/[0.06]">
              {shownRecentOpponents.map((op) => {
                const status = getRelationStatus(op.uid);
                const gameLabel = GAME_TYPE_LABEL[op.gameType] || op.gameType || 'لعبة';
                const resultMeta =
                  op.result === 'winner'
                    ? { text: 'فزت عليه', tone: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200' }
                    : op.result === 'loser'
                      ? { text: 'فاز عليك', tone: 'border-rose-400/35 bg-rose-500/15 text-rose-200' }
                      : op.result === 'draw'
                        ? { text: 'تعادل', tone: 'border-amber-300/35 bg-amber-400/15 text-amber-200' }
                        : null;
                return (
                  <div
                    key={op.uid}
                    data-testid={`recent-opponent-${op.uid}`}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => onVisitProfile?.(op.uid)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-right hover:opacity-90 focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <Avatar
                        src={op.avatarUrl}
                        name={op.displayName}
                        size="md"
                        isOnline={op.isOnline}
                        isPrimaryOwner={Boolean(op.isPrimaryOwner)}
                        avatarFrameId={op.equippedAvatarFrame}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <UserVerifyBadge badgeId={op.equippedVerifyBadge} size="xs" />
                          <h3 className="truncate text-xs font-bold text-white">{op.displayName}</h3>
                          {op.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-400">
                          {op.userCode && (
                            <span dir="ltr" className="font-mono-num text-amber-200/90">
                              ID: {op.userCode}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/25 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                            <Gamepad2 className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{gameLabel}</span>
                          </span>
                          {resultMeta && (
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${resultMeta.tone}`}
                            >
                              {resultMeta.text}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-500">
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{formatRelativePlayed(op.playedAt)}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {onVisitProfile && (
                        <button
                          type="button"
                          onClick={() => onVisitProfile(op.uid)}
                          aria-label={`الملف الشخصي لـ ${op.displayName}`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-200 hover:border-amber-300/35 hover:bg-amber-400/15"
                        >
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {status === 'friend' ? (
                        <button
                          type="button"
                          onClick={() => onOpenFriendChat(op.uid)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-2.5 text-[10.5px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>مراسلة</span>
                        </button>
                      ) : status === 'pending' ? (
                        <span className="inline-flex min-h-[36px] items-center px-2 text-[10.5px] text-slate-400">
                          معلق
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onSendFriendRequest({
                              uid: op.uid,
                              userCode: op.userCode,
                              displayName: op.displayName,
                              handle: op.handle,
                              avatarUrl: op.avatarUrl,
                              bio: '',
                              coins: 0,
                              totalGiftsSent: 0,
                              totalGiftsReceived: 0,
                              level: op.level ?? 1,
                              isOnline: op.isOnline,
                              isPrimaryOwner: op.isPrimaryOwner,
                            })
                          }
                          className="luxe-gold-btn inline-flex min-h-[36px] items-center gap-1 rounded-xl px-3 text-[10.5px] font-extrabold"
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>إضافة</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Discover Members */}
      {subTab === 'discover' && (
        <div className="studio-panel overflow-hidden rounded-3xl divide-y divide-white/[0.06]">
          {discoverCandidates.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-400">
              لم يتم العثور على أعضاء مطابقين للبحث.
            </p>
          ) : (
            discoverCandidates.map((person) => {
              const status = getRelationStatus(person.uid);
              return (
                <div
                  key={person.uid}
                  className="flex items-center justify-between gap-3 px-4 py-3.5"
                >
                  <button
                    type="button"
                    onClick={() => onVisitProfile?.(person.uid)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-right hover:opacity-90 focus-visible:outline-2 focus-visible:outline-amber-400 rounded-xl"
                  >
                    <Avatar
                      src={person.avatarUrl}
                      name={person.displayName}
                      size="md"
                      isOnline={person.isOnline}
                      isPrimaryOwner={Boolean(person.isPrimaryOwner)}
                      avatarFrameId={person.equippedAvatarFrame}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <UserVerifyBadge badgeId={person.equippedVerifyBadge} size="xs" />
                        <h3 className="truncate text-xs font-bold text-white">{person.displayName}</h3>
                        {person.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-400">
                        {person.userCode && (
                          <span dir="ltr" className="font-mono-num font-bold text-amber-200/90">
                            ID: {person.userCode}
                          </span>
                        )}
                        <span>@{person.handle}</span>
                        <span>· المستوى <span className="font-mono-num text-amber-300/90">{person.level}</span></span>
                      </p>
                      {person.bio && (
                        <p className="mt-1 truncate text-[11px] text-slate-300">{person.bio}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onVisitProfile && (
                      <button
                        type="button"
                        onClick={() => onVisitProfile(person.uid)}
                        aria-label={`الملف الشخصي لـ ${person.displayName}`}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-amber-200 hover:border-amber-300/35 hover:bg-amber-400/15"
                      >
                        الملف
                      </button>
                    )}
                    {status === 'friend' ? (
                      <button
                        type="button"
                        onClick={() => onOpenFriendChat(person.uid)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>مراسلة</span>
                      </button>
                    ) : status === 'pending' ? (
                      <span className="inline-flex min-h-[38px] items-center px-2 text-[11px] text-slate-400">
                        طلب معلق
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSendFriendRequest(person)}
                        className="luxe-gold-btn inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3.5 text-[11px] font-extrabold"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>إضافة</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
      {/* 5. Blocked Users Tab */}
      {subTab === 'blocked' && (
        <section
          data-testid="friends-blocked-panel"
          className="studio-panel overflow-hidden rounded-3xl"
        >
          <div className="border-b border-white/[0.06] px-4 py-3">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
              <Ban className="h-4 w-4 text-rose-300" aria-hidden="true" />
              <span>قائمة المحظورين ({blockedUsersList.length})</span>
            </h2>
          </div>

          {blockedLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
              <span>جاري التحميل...</span>
            </div>
          ) : blockedUsersList.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-slate-400">
              لا يوجد أعضاء محظورون حالياً.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {blockedUsersList.map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{u.displayName}</p>
                      <p className="text-[10.5px] text-slate-400">@{u.handle}</p>
                    </div>
                  </div>
                  {onUnblockUser && (
                    <button
                      type="button"
                      onClick={() => {
                        onUnblockUser(u.uid, u.displayName);
                        setBlockedUsersList((prev) => prev.filter((item) => item.uid !== u.uid));
                      }}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <span>إلغاء الحظر</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Block Confirmation Modal (In-App, NO window.confirm) */}
      {blockConfirmTarget && onBlockUser && (
        <div
          data-testid="block-confirm-modal"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[360px] rounded-3xl border border-rose-400/45 bg-gradient-to-b from-[#2b1156] to-[#14072b] p-5 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/20 text-rose-300">
              <Ban className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-black text-amber-100">
              حظر {blockConfirmTarget.displayName}؟
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-purple-100/85">
              عند الحظر ستُزال الصداقة بينكما ولن يتمكن من مراسلتك أو تتبع غرفتك أو مشاهدة مبارياتك، ويمكنك إلغاء الحظر لاحقاً من تبويب «المحظورون».
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onBlockUser(blockConfirmTarget.uid, blockConfirmTarget.displayName);
                  setBlockConfirmTarget(null);
                }}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-black text-white hover:bg-rose-500"
              >
                <Ban className="h-4 w-4" />
                <span>نعم، حظر</span>
              </button>
              <button
                type="button"
                onClick={() => setBlockConfirmTarget(null)}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-purple-100 hover:bg-white/15"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
