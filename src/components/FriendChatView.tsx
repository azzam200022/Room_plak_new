import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Crown,
  Flag,
  Headphones,
  ImageOff,
  ImagePlus,
  Loader2,
  Palette,
  Send,
  Sticker,
  UserPlus,
  X,
} from 'lucide-react';
import type { DirectMessage, RoomThemeItem, UserProfile, VoiceRoom } from '../types';
import { uploadUserImageApi } from '../services/apiClient';
import {
  getLiveCosmeticsCatalog,
  getUserOwnedStickerPacks,
} from '../data/cosmeticsRegistry';
import { getLiveRoomThemesCatalog } from '../data/themesRegistry';
import { isUserPrimaryOwner } from '../utils/ownerPrivileges';
import { AnimatedRoomBackground } from './AnimatedRoomBackground';
import { Avatar } from './Avatar';
import {
  UserVerifyBadge,
  getChatFrameStyle,
  getChatWallpaperStyle,
} from './CosmeticVisuals';
import { OwnerEmblem } from './OwnerEmblem';
import { ReportContentModal, type ReportTargetRequest } from './ReportContentModal';

interface FriendChatViewProps {
  currentUser: UserProfile;
  friend: UserProfile;
  messages: DirectMessage[];
  friendRoom: VoiceRoom | null;
  activeRoom: VoiceRoom | null;
  onBack: () => void;
  onSendMessage: (
    friendUid: string,
    text: string,
    inviteRoom?: VoiceRoom | null,
    imageUrl?: string,
    stickerUrl?: string
  ) => Promise<void> | void;
  onJoinRoom: (roomId: string) => void;
  onVisitProfile?: (uid: string) => void;
  onEquipWallpaper?: (wallpaperId: string) => Promise<{ ok: boolean; error?: string }>;
}

function formatMessageTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function FriendChatView({
  currentUser,
  friend,
  messages,
  friendRoom,
  activeRoom,
  onBack,
  onSendMessage,
  onJoinRoom,
  onVisitProfile,
  onEquipWallpaper,
}: FriendChatViewProps) {
  const [text, setText] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [showWallpaperPicker, setShowWallpaperPicker] = useState(false);
  const [busyWallpaperId, setBusyWallpaperId] = useState<string | null>(null);
  const [wallpaperError, setWallpaperError] = useState('');
  const [reportTarget, setReportTarget] = useState<ReportTargetRequest | null>(null);
  const [reportToast, setReportToast] = useState('');

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isOwnerOrRoyal = isUserPrimaryOwner(currentUser) || currentUser.vipTier === 'royal';
  const ownedStickerPacks = getUserOwnedStickerPacks(
    currentUser.ownedCosmetics,
    isUserPrimaryOwner(currentUser)
  );
  const chatWallpaper = getChatWallpaperStyle(currentUser.equippedChatWallpaper);

  const ownedWallpaperOptions: Array<{
    id: string;
    name: string;
    imageUrl?: string;
    gradientCss?: string;
    isAnimated?: boolean;
    animatedVariant?: RoomThemeItem['animatedVariant'];
  }> = (() => {
    const ownedThemeSet = new Set(currentUser.ownedThemes ?? []);
    const ownedCosmeticSet = new Set(currentUser.ownedCosmetics ?? []);
    const options: Array<{
      id: string;
      name: string;
      imageUrl?: string;
      gradientCss?: string;
      isAnimated?: boolean;
      animatedVariant?: RoomThemeItem['animatedVariant'];
    }> = [];

    for (const theme of getLiveRoomThemesCatalog()) {
      const canUse =
        theme.price === 0 || isOwnerOrRoyal || ownedThemeSet.has(theme.id);
      if (!canUse) continue;
      options.push({
        id: theme.id,
        name: theme.name,
        imageUrl: theme.imageUrl,
        gradientCss: theme.gradientCss,
        isAnimated: theme.isAnimated,
        animatedVariant: theme.animatedVariant,
      });
    }

    for (const wp of getLiveCosmeticsCatalog()) {
      if (wp.category !== 'chat_wallpaper') continue;
      const canUse =
        wp.price === 0 || isUserPrimaryOwner(currentUser) || ownedCosmeticSet.has(wp.id);
      if (!canUse) continue;
      options.push({
        id: wp.id,
        name: wp.name,
        imageUrl: wp.imageUrl,
        gradientCss: wp.wallpaperCss,
      });
    }

    return options;
  })();

  const handleSelectWallpaper = async (wallpaperId: string) => {
    if (!onEquipWallpaper || busyWallpaperId !== null) return;
    setWallpaperError('');
    setBusyWallpaperId(wallpaperId || '__clear__');
    try {
      const res = await onEquipWallpaper(wallpaperId);
      if (!res.ok) {
        setWallpaperError(res.error || 'تعذر تغيير خلفية الدردشة.');
      } else {
        setShowWallpaperPicker(false);
      }
    } finally {
      setBusyWallpaperId(null);
    }
  };

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, friend.uid]);

  const handleSelectImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError('');
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setUploadError('يُسمح بصور PNG أو JPG أو WebP أو GIF فقط.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }

    setUploadingImage(true);
    try {
      const res = await uploadUserImageApi(currentUser.uid, file, 'chat');
      setPendingImageUrl(res.url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (uploadingImage || sending) return;
    const cleanText = text.trim();
    if (!cleanText && !pendingImageUrl) return;

    setSending(true);
    setUploadError('');
    try {
      await onSendMessage(friend.uid, cleanText, null, pendingImageUrl || undefined);
      setText('');
      setPendingImageUrl(null);
    } finally {
      setSending(false);
    }
  };

  const canSend = Boolean((text.trim() || pendingImageUrl) && !uploadingImage && !sending);

  const hasCustomWallpaper = Boolean(
    chatWallpaper.imageUrl || chatWallpaper.style || chatWallpaper.animatedVariant
  );

  return (
    <div
      className={`flex h-full flex-col ${
        hasCustomWallpaper
          ? 'bg-[#09090d]'
          : 'bg-[#190836] bg-[linear-gradient(180deg,#250d4d_0%,#170733_52%,#110528_100%)]'
      }`}
      data-testid="friend-chat-page"
    >
      {/* Top Chat Navigation Header */}
      <header className="sticky top-0 z-30 flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-amber-300/25 bg-[#220b47]/95 px-2.5 py-2 backdrop-blur-md">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="العودة إلى قائمة الأصدقاء"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onVisitProfile?.(friend.uid)}
            aria-label={`زيارة الملف الشخصي لـ ${friend.displayName}`}
            className="flex min-w-0 items-center gap-2 rounded-xl px-1 py-0.5 text-right transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Avatar
              src={friend.avatarUrl}
              name={friend.displayName}
              size="sm"
              isOnline={friend.isOnline}
              isPrimaryOwner={Boolean(friend.isPrimaryOwner)}
              avatarFrameId={friend.equippedAvatarFrame}
            />

            <div className="min-w-0 pr-0.5">
              <div className="flex items-center gap-1.5">
                <UserVerifyBadge badgeId={friend.equippedVerifyBadge} size="xs" />
                <h1 className="truncate font-display text-sm font-bold text-white">
                  {friend.displayName}
                </h1>
                {friend.isPrimaryOwner && <OwnerEmblem variant="mark" />}
              </div>
              <p className="truncate text-[11px] text-slate-400">
                {friendRoom
                  ? `في غرفة: ${friendRoom.title}`
                  : friend.isOnline
                    ? 'متصل الآن'
                    : 'غير متصل'}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onEquipWallpaper && (
            <button
              type="button"
              onClick={() => {
                setWallpaperError('');
                setShowWallpaperPicker(true);
              }}
              aria-label="تغيير خلفية الدردشة"
              title="خلفياتي"
              data-testid="chat-wallpaper-picker-btn"
              className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-[#1b0b38]/80 text-[#f4d16c] transition-colors hover:border-amber-300/55 hover:bg-amber-400/15"
            >
              <Palette className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {activeRoom ? (
            <button
              type="button"
              onClick={() =>
                void onSendMessage(
                  friend.uid,
                  `أدعوك للانضمام معي إلى غرفة "${activeRoom.title}"`,
                  activeRoom
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-400/20 whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>دعوة للغرفة</span>
            </button>
          ) : friendRoom ? (
            <button
              type="button"
              onClick={() => onJoinRoom(friendRoom.id)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-400/20 whitespace-nowrap shrink-0"
            >
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              <span>انضمام للغرفة</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Scrollable Conversation Body */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-transparent">
        {chatWallpaper.animatedVariant ? (
          <AnimatedRoomBackground variant={chatWallpaper.animatedVariant} />
        ) : chatWallpaper.imageUrl ? (
          <img
            src={chatWallpaper.imageUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover opacity-100"
          />
        ) : chatWallpaper.style ? (
          <div
            aria-hidden="true"
            style={chatWallpaper.style}
            className="pointer-events-none absolute inset-0 z-0 opacity-100"
          />
        ) : null}
        {hasCustomWallpaper && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(180deg,rgba(8,4,18,0.38)_0%,rgba(8,4,18,0.52)_60%,rgba(8,4,18,0.72)_100%)]"
          />
        )}

        <div className="relative z-[1] h-full overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 ? (
          <div className="mx-auto mt-10 max-w-xs rounded-2xl border border-white/[0.07] bg-[#100D22]/80 px-5 py-6 text-center">
            <div className="mx-auto flex justify-center">
              <Avatar
                src={friend.avatarUrl}
                name={friend.displayName}
                size="lg"
                isOnline={friend.isOnline}
                isPrimaryOwner={Boolean(friend.isPrimaryOwner)}
                avatarFrameId={friend.equippedAvatarFrame}
              />
            </div>
            <div className="mt-3 flex items-center justify-center gap-1.5">
              <UserVerifyBadge badgeId={friend.equippedVerifyBadge} size="xs" />
              <h2 className="font-display text-sm font-bold text-white">
                {friend.displayName}
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              @{friend.handle} · المستوى <span className="font-mono-num">{friend.level}</span>
            </p>
            {friend.bio && (
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{friend.bio}</p>
            )}
            <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] text-slate-400">
              ابدأ محادثة خاصة برسالة نصية أو صورة أو ملصق.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderUid === currentUser.uid;
            const senderProfile = isMe ? currentUser : friend;
            const senderIsOwner = Boolean(senderProfile.isPrimaryOwner);
            const hasImage = Boolean(msg.imageUrl);
            const hasSticker = Boolean(msg.stickerUrl);
            const showCaption = Boolean(
              msg.text &&
                (!hasImage || msg.text !== 'صورة') &&
                (!hasSticker || msg.text !== 'ملصق')
            );
            const imageBroken = Boolean(failedImages[msg.id]);
            const frameStyle = getChatFrameStyle(msg.senderChatFrame);
            const stickerOnly =
              hasSticker && Boolean(msg.stickerUrl) && !showCaption && !hasImage && !msg.inviteRoomId;

            return (
              <div
                key={msg.id}
                data-testid={`dm-msg-${msg.id}`}
                className="flex items-start gap-2.5"
              >
                {/* Right-side circular avatar with thin gold ring & crown for owner */}
                <button
                  type="button"
                  onClick={() => onVisitProfile?.(senderProfile.uid)}
                  aria-label={`زيارة ملف ${senderProfile.displayName}`}
                  className="relative mt-0.5 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <div className="rounded-full bg-[linear-gradient(135deg,#f8df94_0%,#b88a32_55%,#edd07a_100%)] p-[1.5px] shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
                    <Avatar
                      src={senderProfile.avatarUrl}
                      name={senderProfile.displayName}
                      size="sm"
                      isPrimaryOwner={false}
                      showOwnerBadge={false}
                      avatarFrameId={senderProfile.equippedAvatarFrame}
                    />
                  </div>
                  {senderIsOwner && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-1 -left-1 z-10 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#1a0a32]/90 shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
                    >
                      <Crown className="h-3.5 w-3.5 fill-[#f3cb64] text-[#fce395]" />
                    </span>
                  )}
                </button>

                {/* Sender name outside above the rounded-2xl dark-plum gold-bordered bubble */}
                <div className="flex min-w-0 flex-1 flex-col items-start">
                  <div className="mb-1 flex w-full items-center justify-between gap-2 px-0.5">
                    <button
                      type="button"
                      onClick={() => onVisitProfile?.(senderProfile.uid)}
                      className="flex min-w-0 items-center gap-1 text-right hover:opacity-90"
                    >
                      {senderIsOwner && <OwnerEmblem variant="icon" />}
                      <UserVerifyBadge badgeId={senderProfile.equippedVerifyBadge} size="xs" />
                      <span className="truncate text-[12.5px] font-bold text-[#e8d5a8] drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                        {senderProfile.displayName}
                        {senderIsOwner && (
                          <span className="mr-1 font-extrabold text-[#f5d57a]">(المالك)</span>
                        )}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isMe && (
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              targetType: 'dm_message',
                              targetId: msg.id,
                              targetUid: msg.senderUid,
                              targetName: friend.displayName,
                              targetLabel: `رسالة خاصة من ${friend.displayName}`,
                              evidence: {
                                reportedText: msg.text,
                                mediaUrl: msg.imageUrl,
                                mediaKind: msg.imageUrl ? 'image' : undefined,
                              },
                            })
                          }
                          aria-label="الإبلاغ عن هذه الرسالة"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/30 text-slate-300/75 hover:bg-rose-500/20 hover:text-rose-200"
                        >
                          <Flag className="h-2.5 w-2.5" />
                        </button>
                      )}
                      <span className="text-[10px] tabular-nums text-[#e8d5a8]/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                    </div>
                  </div>

                  {stickerOnly ? (
                    <img
                      src={msg.stickerUrl}
                      alt="ملصق"
                      loading="lazy"
                      decoding="async"
                      className="h-24 w-24 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)]"
                    />
                  ) : (
                    <div
                      style={frameStyle}
                      className={`max-w-[95%] rounded-2xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#f8f5f0] shadow-[0_2px_10px_rgba(0,0,0,0.28)] backdrop-blur-[4px] ${
                        isMe
                          ? 'border-[#e0b85c]/75 bg-[#311f4a]/90'
                          : 'border-[#c8a355]/55 bg-[#2b1b41]/88'
                      }`}
                    >
                      {hasSticker && msg.stickerUrl && (
                        <img
                          src={msg.stickerUrl}
                          alt="ملصق"
                          loading="lazy"
                          decoding="async"
                          className="mb-1.5 h-24 w-24 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)]"
                        />
                      )}

                      {hasImage && msg.imageUrl && (
                        <div className={showCaption || msg.inviteRoomId ? 'mb-2' : ''}>
                          {imageBroken ? (
                            <div className="flex h-36 w-52 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0A0817] text-slate-400">
                              <ImageOff className="h-5 w-5" aria-hidden="true" />
                              <span className="text-[11px]">تعذر عرض الصورة</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(msg.imageUrl!)}
                              aria-label="عرض الصورة بالحجم الكامل"
                              className="block overflow-hidden rounded-xl border border-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
                            >
                              <img
                                src={msg.imageUrl}
                                alt="صورة مرسلة في المحادثة"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [msg.id]: true }))
                                }
                                className="max-h-64 w-auto max-w-full object-cover transition-transform duration-150 hover:scale-[1.02]"
                              />
                            </button>
                          )}
                        </div>
                      )}

                      {showCaption && (
                        <p className="whitespace-pre-wrap break-words font-medium">{msg.text}</p>
                      )}

                      {msg.inviteRoomId && msg.inviteRoomTitle && (
                        <button
                          type="button"
                          onClick={() => onJoinRoom(msg.inviteRoomId!)}
                          className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300/25 bg-amber-400/12 px-3 py-2 text-right text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{msg.inviteRoomTitle}</span>
                          </span>
                          <span className="shrink-0 text-[11px] font-bold text-amber-300">دخول</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={threadEndRef} />
        </div>
      </div>

      {/* Bottom Sticky Composer */}
      <footer className="shrink-0 border-t border-amber-300/25 bg-[#1b083b]/95 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        {uploadError && (
          <p className="mb-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
            {uploadError}
          </p>
        )}

        {pendingImageUrl && (
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-[#270f50] p-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={pendingImageUrl}
                alt="معاينة الصورة المرفقة"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover border border-white/10 shrink-0"
              />
              <span className="truncate text-xs text-slate-300">صورة جاهزة للإرسال</span>
            </div>
            <button
              type="button"
              onClick={() => setPendingImageUrl(null)}
              aria-label="إزالة الصورة المرفقة"
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {showStickerPicker && (
          <div className="mb-2.5 max-h-48 overflow-y-auto rounded-2xl border border-amber-300/25 bg-[#1a0a36] p-2.5 space-y-2.5">
            {ownedStickerPacks.length === 0 ? (
              <p className="py-4 text-center text-[11.5px] text-purple-200/85">
                لا تملك حزم ملصقات بعد. اشترِ حزمة من قسم «الملصقات» في المتجر لإرسالها هنا.
              </p>
            ) : (
              ownedStickerPacks.map((pack) => (
                <div key={pack.id}>
                  <p className="mb-1.5 text-[10.5px] font-bold text-amber-200">{pack.name}</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(pack.stickers ?? []).map((url) => (
                      <button
                        key={url}
                        type="button"
                        disabled={sending}
                        onClick={async () => {
                          setShowStickerPicker(false);
                          setSending(true);
                          try {
                            await onSendMessage(friend.uid, 'ملصق', null, undefined, url);
                          } finally {
                            setSending(false);
                          }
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
              ))
            )}
          </div>
        )}

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex w-full max-w-full items-center gap-1.5 sm:gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => void handleSelectImage(e)}
            className="hidden"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={() => setShowStickerPicker((v) => !v)}
            disabled={sending}
            aria-label="إرسال ملصق"
            className={`inline-flex h-[44px] w-[40px] sm:w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
              showStickerPicker
                ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                : 'border-white/10 bg-[#141028] text-slate-300 hover:border-amber-300/35 hover:text-amber-200'
            }`}
          >
            <Sticker className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingImage || sending}
            aria-label="إرفاق صورة"
            className="inline-flex h-[44px] w-[40px] sm:w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#141028] text-slate-300 transition-colors hover:border-amber-300/35 hover:text-amber-200 disabled:opacity-50"
          >
            {uploadingImage ? (
              <Loader2 className="h-4 w-4 animate-spin text-amber-300" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`رسالة إلى ${friend.displayName}...`}
            maxLength={400}
            data-testid="dm-message-input"
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-[#120F24] px-3 text-xs text-white placeholder:text-slate-400 focus:border-amber-400/60 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!canSend}
            aria-label="إرسال رسالة"
            data-testid="dm-send-btn"
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl px-3 text-[11px] font-extrabold transition-all ${
              canSend
                ? 'luxe-gold-btn shadow-[0_0_16px_rgba(245,196,76,0.35)]'
                : 'border border-amber-300/35 bg-amber-400/15 text-amber-200/80'
            }`}
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <>
                <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>إرسال</span>
              </>
            )}
          </button>
        </form>
      </footer>

      {/* Image Preview Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="عرض الصورة"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="إغلاق معاينة الصورة"
            className="absolute top-4 left-4 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-black/60 text-white hover:bg-white/15"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={lightboxUrl}
            alt="صورة بالحجم الكامل"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Owned Wallpapers Picker Bottom Sheet */}
      {showWallpaperPicker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اختيار خلفية الدردشة"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm md:items-center md:p-4"
          onClick={() => setShowWallpaperPicker(false)}
        >
          <div
            className="studio-panel max-h-[84dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl md:rounded-3xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-white">خلفياتي للدردشة</h2>
                <p className="text-[11px] text-slate-400">
                  استخدم أي خلفية تملكها من الغرف أو المتجر
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWallpaperPicker(false)}
                aria-label="إغلاق قائمة الخلفيات"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#170E2E] text-slate-200 hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {wallpaperError && (
              <p className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {wallpaperError}
              </p>
            )}

            <div className="mt-3.5 grid grid-cols-3 gap-2.5">
              {/* Clear / Default Wallpaper */}
              <button
                type="button"
                disabled={busyWallpaperId !== null}
                onClick={() => void handleSelectWallpaper('')}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-[#120A26] text-center transition-all ${
                  !currentUser.equippedChatWallpaper
                    ? 'border-amber-400 ring-2 ring-amber-400/35'
                    : 'border-violet-300/15 hover:border-violet-400/50'
                }`}
              >
                <div className="relative flex h-24 w-full items-center justify-center bg-[linear-gradient(180deg,#250d4d_0%,#110528_100%)]">
                  <span className="text-[11px] font-bold text-purple-200">افتراضية</span>
                  {!currentUser.equippedChatWallpaper && (
                    <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[#090612]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <span className="truncate px-1.5 py-2 text-[10px] font-bold text-slate-200">
                  بدون خلفية
                </span>
              </button>

              {ownedWallpaperOptions.map((wp) => {
                const isSelected = currentUser.equippedChatWallpaper === wp.id;
                const isBusy = busyWallpaperId === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    disabled={busyWallpaperId !== null}
                    onClick={() => void handleSelectWallpaper(wp.id)}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-[#120A26] text-center transition-all ${
                      isSelected
                        ? 'border-amber-400 ring-2 ring-amber-400/35'
                        : 'border-violet-300/15 hover:border-violet-400/50'
                    }`}
                  >
                    <div className="relative h-24 w-full overflow-hidden bg-[#0b0419]">
                      {wp.isAnimated && wp.animatedVariant ? (
                        <AnimatedRoomBackground variant={wp.animatedVariant} compact />
                      ) : wp.imageUrl ? (
                        <img
                          src={wp.imageUrl}
                          alt={wp.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full" style={{ background: wp.gradientCss }} />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0D071D]/85 via-transparent to-transparent" />
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[#090612] shadow">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <span className="truncate px-1.5 py-2 text-[10px] font-bold text-white">
                      {isBusy ? '...' : wp.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {reportToast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-[120] -translate-x-1/2 rounded-xl border border-amber-300/35 bg-[#240d49]/95 px-4 py-2 text-xs font-bold text-amber-100 shadow-2xl">
          {reportToast}
        </div>
      )}

      <ReportContentModal
        reporterUid={currentUser.uid}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(msg) => {
          setReportToast(msg);
          window.setTimeout(() => setReportToast(''), 3000);
        }}
      />
    </div>
  );
}
