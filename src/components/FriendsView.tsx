import { useState, type FormEvent } from 'react';
import { Check, Headphones, MessageCircle, Search, Send, UserPlus, X } from 'lucide-react';
import type { DirectMessage, FriendshipRecord, UserProfile, VoiceRoom } from '../types';
import { Avatar } from './Avatar';
import { OwnerEmblem } from './OwnerEmblem';

interface FriendsViewProps {
  currentUser: UserProfile;
  communityUsers: UserProfile[];
  friendships: FriendshipRecord[];
  directMessages: DirectMessage[];
  rooms: VoiceRoom[];
  activeRoom: VoiceRoom | null;
  onAcceptRequest: (friendshipId: string) => void;
  onDeclineRequest: (friendshipId: string) => void;
  onSendFriendRequest: (user: UserProfile) => void;
  onSendDirectMessage: (friendUid: string, text: string, inviteRoom?: VoiceRoom | null) => void;
  onJoinRoom: (roomId: string) => void;
}

type FriendsSubTab = 'friends' | 'requests' | 'discover';

export function FriendsView({
  currentUser,
  communityUsers,
  friendships,
  directMessages,
  rooms,
  activeRoom,
  onAcceptRequest,
  onDeclineRequest,
  onSendFriendRequest,
  onSendDirectMessage,
  onJoinRoom,
}: FriendsViewProps) {
  const [subTab, setSubTab] = useState<FriendsSubTab>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFriendUid, setSelectedFriendUid] = useState<string | null>(null);
  const [dmText, setDmText] = useState('');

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

  const activeChatFriend =
    friendsList.find((f) => f.uid === selectedFriendUid) ?? friendsList[0] ?? null;

  const activeThreadMessages = activeChatFriend
    ? directMessages.filter(
        (m) =>
          (m.senderUid === currentUser.uid && m.friendUid === activeChatFriend.uid) ||
          (m.senderUid === activeChatFriend.uid && m.friendUid === currentUser.uid) ||
          (m.friendUid === activeChatFriend.uid && m.senderUid === activeChatFriend.uid)
      )
    : [];

  const discoverCandidates = communityUsers.filter((u) => {
    if (u.uid === currentUser.uid) return false;
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    return (
      u.displayName.toLowerCase().includes(query) ||
      u.handle.toLowerCase().includes(query) ||
      u.bio.toLowerCase().includes(query)
    );
  });

  const getRelationStatus = (uid: string): 'friend' | 'pending' | 'none' => {
    const rec = friendships.find(
      (f) => f.status !== 'declined' && f.participants.includes(currentUser.uid) && f.participants.includes(uid)
    );
    if (!rec) return 'none';
    if (rec.status === 'accepted') return 'friend';
    return 'pending';
  };

  const handleDmSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeChatFriend) return;
    const trimmed = dmText.trim();
    if (!trimmed) return;
    onSendDirectMessage(activeChatFriend.uid, trimmed);
    setDmText('');
  };

  return (
    <div className="space-y-4" data-testid="friends-view">
      {/* Compact Phone Header + Sub-tabs */}
      <section className="studio-panel rounded-3xl p-4">
        <h1 className="font-display text-lg font-extrabold text-white">الأصدقاء والدردشة الخاصة</h1>
        <p className="mt-0.5 text-[11px] text-slate-300">
          تواصل مع أصدقائك، اقبل الطلبات، وادعُهم للغرف الصوتية
        </p>

        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#0D0A1D] p-1">
          <button
            type="button"
            onClick={() => setSubTab('friends')}
            className={`min-h-[36px] rounded-xl text-[11px] font-bold transition-colors ${
              subTab === 'friends' ? 'luxe-gold-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            أصدقائي (<span className="font-mono-num">{friendsList.length}</span>)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`min-h-[36px] rounded-xl text-[11px] font-bold transition-colors ${
              subTab === 'requests' ? 'luxe-gold-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            الطلبات (<span className="font-mono-num">{incomingRequests.length}</span>)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('discover')}
            className={`min-h-[36px] rounded-xl text-[11px] font-bold transition-colors ${
              subTab === 'discover' ? 'luxe-gold-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            اكتشف
          </button>
        </div>
      </section>

      {subTab === 'friends' && (
        <div className="space-y-4">
          {friendsList.length === 0 ? (
            <div className="studio-panel rounded-3xl p-8 text-center">
              <p className="font-display text-sm font-bold text-white">قائمة أصدقائك فارغة حالياً</p>
              <p className="mt-1 text-xs text-slate-400">
                انتقل إلى «اكتشف» لإضافة أصدقاء جدد في صَوتنا.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('discover')}
                className="luxe-gold-btn mt-4 min-h-[40px] rounded-xl px-5 text-xs font-extrabold"
              >
                اكتشف الأعضاء
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {friendsList.map((friend) => {
                  const friendRoom = friend.currentRoomId
                    ? rooms.find((r) => r.id === friend.currentRoomId)
                    : null;
                  const isSelected = activeChatFriend?.uid === friend.uid;

                  return (
                    <div
                      key={friend.uid}
                      className={`studio-card flex items-center justify-between gap-2.5 rounded-2xl p-3 transition-colors ${
                        isSelected ? 'border-amber-400/60' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          src={friend.avatarUrl}
                          name={friend.displayName}
                          size="sm"
                          isOnline={friend.isOnline}
                          isPrimaryOwner={Boolean(friend.isPrimaryOwner)}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-xs font-bold text-white">{friend.displayName}</h3>
                            {friend.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                            <span className="font-mono-num text-[10px] text-amber-300">Lv.{friend.level}</span>
                          </div>
                          <p className="truncate text-[10px] text-slate-400 mt-0.5">
                            {friendRoom
                              ? `في غرفة: ${friendRoom.title}`
                              : friend.isOnline
                                ? 'متصل الآن'
                                : 'غير متصل'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {friendRoom && (
                          <button
                            type="button"
                            onClick={() => onJoinRoom(friendRoom.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-amber-500/15 border border-amber-400/35 px-2.5 text-[10px] font-bold text-amber-300"
                          >
                            <Headphones className="h-3 w-3" aria-hidden="true" />
                            <span>غرفة</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedFriendUid(friend.uid)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-white/10 bg-[#1A1538] px-2.5 text-[10px] font-bold text-slate-100"
                        >
                          <MessageCircle className="h-3 w-3 text-violet-300" aria-hidden="true" />
                          <span>مراسلة</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeChatFriend && (
                <aside className="studio-panel flex h-[320px] flex-col rounded-3xl overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar
                        src={activeChatFriend.avatarUrl}
                        name={activeChatFriend.displayName}
                        size="xs"
                        isOnline={activeChatFriend.isOnline}
                      />
                      <span className="truncate text-xs font-bold text-white">
                        {activeChatFriend.displayName}
                      </span>
                    </div>
                    {activeRoom && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendDirectMessage(
                            activeChatFriend.uid,
                            `أدعوك للانضمام معي إلى غرفة "${activeRoom.title}"`,
                            activeRoom
                          )
                        }
                        className="rounded-lg bg-amber-500/18 border border-amber-400/35 px-2.5 py-1 text-[10px] font-bold text-amber-200"
                      >
                        دعوة لغرفتك
                      </button>
                    )}
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                    {activeThreadMessages.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        ابدأ المحادثة الخاصة مع {activeChatFriend.displayName}
                      </p>
                    ) : (
                      activeThreadMessages.map((msg) => {
                        const isMe = msg.senderUid === currentUser.uid;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMe ? 'items-start' : 'items-end'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                                isMe
                                  ? 'luxe-gold-btn font-semibold'
                                  : 'bg-[#1A1538] text-slate-100 border border-white/10'
                              }`}
                            >
                              <p>{msg.text}</p>
                              {msg.inviteRoomId && msg.inviteRoomTitle && (
                                <button
                                  type="button"
                                  onClick={() => onJoinRoom(msg.inviteRoomId!)}
                                  className={`mt-1.5 flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                                    isMe
                                      ? 'bg-[#080614]/20 text-[#080614]'
                                      : 'bg-amber-400 text-[#080614]'
                                  }`}
                                >
                                  <Headphones className="h-3 w-3" aria-hidden="true" />
                                  <span>دخول: {msg.inviteRoomTitle}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleDmSubmit} className="border-t border-white/10 p-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={dmText}
                        onChange={(e) => setDmText(e.target.value)}
                        placeholder={`أرسل رسالة إلى ${activeChatFriend.displayName}...`}
                        className="min-h-[38px] flex-1 rounded-xl border border-white/10 bg-[#0A0817] px-3 text-xs text-white placeholder:text-slate-500"
                      />
                      <button
                        type="submit"
                        aria-label="إرسال رسالة مباشرة"
                        className="luxe-gold-btn inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                </aside>
              )}
            </>
          )}
        </div>
      )}

      {subTab === 'requests' && (
        <div className="space-y-4">
          <section className="studio-panel rounded-3xl p-4">
            <h2 className="font-display text-sm font-bold text-white mb-3">
              طلبات الصداقة الواردة ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <p className="py-4 text-xs text-slate-400">لا توجد طلبات صداقة واردة حالياً.</p>
            ) : (
              <div className="space-y-2.5">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#161230] p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={req.requesterAvatar} name={req.requesterName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{req.requesterName}</p>
                        <p className="text-[10px] text-slate-400">يرغب في إضافتك</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAcceptRequest(req.id)}
                        className="luxe-gold-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>قبول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeclineRequest(req.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-[11px] text-slate-300"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {outgoingRequests.length > 0 && (
            <section className="studio-panel rounded-3xl p-4">
              <h2 className="font-display text-sm font-bold text-white mb-3">
                طلبات مرسلة ({outgoingRequests.length})
              </h2>
              <div className="space-y-2">
                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between rounded-xl border border-white/5 bg-[#161230] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar src={req.recipientAvatar} name={req.recipientName} size="xs" />
                      <span className="text-xs font-medium text-white">{req.recipientName}</span>
                    </div>
                    <span className="text-[10px] text-slate-400">بانتظار القبول</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === 'discover' && (
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن أعضاء صَوتنا..."
              className="min-h-[42px] w-full rounded-2xl border border-white/10 bg-[#141028] pr-10 pl-4 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {discoverCandidates.map((person) => {
              const status = getRelationStatus(person.uid);
              return (
                <div
                  key={person.uid}
                  className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={person.avatarUrl}
                      name={person.displayName}
                      size="md"
                      isOnline={person.isOnline}
                      isPrimaryOwner={Boolean(person.isPrimaryOwner)}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-xs font-bold text-white">{person.displayName}</h3>
                        {person.isPrimaryOwner && <OwnerEmblem variant="mark" />}
                      </div>
                      <p className="text-[10px] text-amber-300">@{person.handle} · Lv.{person.level}</p>
                      <p className="mt-1 text-[11px] text-slate-300 truncate">{person.bio}</p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {status === 'friend' ? (
                      <span className="inline-flex min-h-[34px] items-center rounded-xl bg-emerald-500/15 px-3 text-[11px] font-bold text-emerald-300">
                        صديق
                      </span>
                    ) : status === 'pending' ? (
                      <span className="inline-flex min-h-[34px] items-center rounded-xl bg-white/5 px-3 text-[11px] text-slate-400">
                        معلق
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSendFriendRequest(person)}
                        className="luxe-gold-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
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
        </div>
      )}
    </div>
  );
}
