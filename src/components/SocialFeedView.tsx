import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Coins,
  Film,
  Gift,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FeedMediaKind, FeedPost, FeedStory, GiftItem, UserProfile } from '../types';
import {
  addFeedCommentApi,
  createFeedPostApi,
  createFeedStoryApi,
  deleteFeedCommentApi,
  deleteFeedPostApi,
  deleteFeedStoryApi,
  sendFeedGiftApi,
  toggleFeedLikeApi,
  uploadFeedMediaApi,
} from '../services/apiClient';
import { OwnerEmblem } from './OwnerEmblem';
import { UserVerifyBadge } from './CosmeticVisuals';
import { formatUserCoins, hasUserUnlimitedCoins } from '../utils/ownerPrivileges';

interface SocialFeedViewProps {
  currentUser: UserProfile;
  posts: FeedPost[];
  stories: FeedStory[];
  loading: boolean;
  giftCatalog: GiftItem[];
  onPostsChange: (updater: (prev: FeedPost[]) => FeedPost[]) => void;
  onStoriesChange: (updater: (prev: FeedStory[]) => FeedStory[]) => void;
  onUserUpdated: (user: UserProfile) => void;
  onVisitProfile: (uid: string) => void;
  onShowToast: (message: string) => void;
  onRefresh: () => void;
}

type FeedFilter = 'all' | 'image' | 'reel' | 'video';
type ComposerTarget = 'image' | 'reel' | 'video' | 'story';

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `قبل ${diffMin} د`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `قبل ${diffHours} س`;
  const diffDays = Math.floor(diffHours / 24);
  return `قبل ${diffDays} ي`;
}

function ReelSlide({
  post,
  isActive,
  muted,
  currentUser,
  onToggleMute,
  onToggleLike,
  onOpenComments,
  onOpenGift,
  onDeletePost,
  onVisitProfile,
}: {
  post: FeedPost;
  isActive: boolean;
  muted: boolean;
  currentUser: UserProfile;
  onToggleMute: () => void;
  onToggleLike: (post: FeedPost) => void;
  onOpenComments: (postId: string) => void;
  onOpenGift: (post: FeedPost) => void;
  onDeletePost: (post: FeedPost) => void;
  onVisitProfile: (uid: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [pausedByTap, setPausedByTap] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isActive && !pausedByTap) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isActive, pausedByTap]);

  useEffect(() => {
    if (!isActive) setPausedByTap(false);
  }, [isActive]);

  const isMine = post.authorUid === currentUser.uid;
  const canDelete = isMine || Boolean(currentUser.isAdmin);
  const liked = Boolean(post.likedByMe ?? post.likeUids?.includes(currentUser.uid));
  const likesCount = post.likesCount ?? post.likeUids?.length ?? 0;
  const commentsCount = post.comments?.length ?? 0;

  return (
    <div
      data-reel-post-id={post.id}
      className="relative flex h-[100dvh] w-full shrink-0 snap-start snap-always items-center justify-center overflow-hidden bg-black"
    >
      <video
        ref={videoRef}
        src={post.mediaUrl}
        loop
        playsInline
        muted={muted}
        preload="metadata"
        onClick={() => setPausedByTap((p) => !p)}
        className="h-full w-full cursor-pointer object-cover"
      />

      {pausedByTap && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <Play className="h-8 w-8 fill-white pl-1" />
          </span>
        </div>
      )}

      {/* Left vertical action rail (RTL friendly side) */}
      <div className="absolute bottom-24 left-3 z-20 flex flex-col items-center gap-3.5">
        <button
          type="button"
          onClick={() => onToggleLike(post)}
          className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
          aria-label="إعجاب"
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md ${
              liked
                ? 'border-rose-400/70 bg-rose-500/35 text-rose-200'
                : 'border-white/25 bg-black/45 text-white'
            }`}
          >
            <Heart className={`h-5 w-5 ${liked ? 'fill-rose-400 text-rose-400' : ''}`} />
          </span>
          <span className="font-mono-num text-[11px] font-black text-white drop-shadow">
            {likesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(post.id)}
          className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
          aria-label="التعليقات"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur-md">
            <MessageCircle className="h-5 w-5" />
          </span>
          <span className="font-mono-num text-[11px] font-black text-white drop-shadow">
            {commentsCount}
          </span>
        </button>

        {!isMine && (
          <button
            type="button"
            onClick={() => onOpenGift(post)}
            className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
            aria-label="إرسال هدية"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/70 bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-[#2c1302] shadow-lg">
              <Gift className="h-5 w-5" />
            </span>
            <span className="font-mono-num text-[10.5px] font-black text-amber-200 drop-shadow">
              {post.giftsTotal > 0 ? post.giftsTotal.toLocaleString('en-US') : 'هدية'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md"
          aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        {canDelete && (
          <button
            type="button"
            onClick={() => onDeletePost(post)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-400/40 bg-black/45 text-rose-300 backdrop-blur-md"
            aria-label="حذف"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Bottom author info & caption */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-6 pt-16 pl-20">
        <button
          type="button"
          onClick={() => onVisitProfile(post.authorUid)}
          className="pointer-events-auto flex items-center gap-2.5 text-right"
        >
          <img
            src={post.authorAvatar}
            alt={post.authorName}
            className="h-10 w-10 shrink-0 rounded-full border-2 border-amber-300/80 object-cover shadow"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="truncate text-sm font-black text-white drop-shadow">
                {post.authorName}
              </span>
              {post.authorIsPrimaryOwner && <OwnerEmblem variant="icon" />}
              {post.authorVerifyBadge && (
                <UserVerifyBadge badgeId={post.authorVerifyBadge} size="sm" />
              )}
            </div>
            <p className="text-[11px] font-semibold text-white/80 drop-shadow">
              {formatRelativeTime(post.createdAt)} •{' '}
              {post.mediaKind === 'reel' ? 'ريلز' : 'فيديو'}
            </p>
          </div>
        </button>
        {post.caption && (
          <p className="mt-2 line-clamp-3 text-xs font-medium leading-relaxed text-white/95 drop-shadow">
            {post.caption}
          </p>
        )}
      </div>
    </div>
  );
}

export function SocialFeedView({
  currentUser,
  posts,
  stories,
  loading,
  giftCatalog,
  onPostsChange,
  onStoriesChange,
  onUserUpdated,
  onVisitProfile,
  onShowToast,
  onRefresh,
}: SocialFeedViewProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [showComposer, setShowComposer] = useState(false);
  const [composerTarget, setComposerTarget] = useState<ComposerTarget>('image');
  // Staged file from studio: user must explicitly tap "نعم، إضافة" before it is confirmed
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string>('');
  const [mediaConfirmed, setMediaConfirmed] = useState(false);
  const [composerCaption, setComposerCaption] = useState('');
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerError, setComposerError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const [giftTarget, setGiftTarget] = useState<{
    recipientUid: string;
    recipientName: string;
    postId?: string;
    storyId?: string;
  } | null>(null);
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [selectedQty, setSelectedQty] = useState<number>(1);
  const [giftBusy, setGiftBusy] = useState(false);

  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [storyProgress, setStoryProgress] = useState(0);

  // Full-screen swipeable reels/videos viewer
  const [reelsViewerOpen, setReelsViewerOpen] = useState(false);
  const [activeReelId, setActiveReelId] = useState<string | null>(null);
  const [reelsMuted, setReelsMuted] = useState(false);
  const reelsScrollRef = useRef<HTMLDivElement | null>(null);

  const availableGifts = useMemo(
    () => giftCatalog.filter((g) => g.enabled !== false).sort((a, b) => a.price - b.price),
    [giftCatalog]
  );

  const reelAndVideoPosts = useMemo(
    () => posts.filter((p) => p.mediaKind === 'reel' || p.mediaKind === 'video'),
    [posts]
  );

  useEffect(() => {
    if (giftTarget && !selectedGiftId && availableGifts.length > 0) {
      setSelectedGiftId(availableGifts[0].id);
    }
  }, [giftTarget, selectedGiftId, availableGifts]);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) {
        URL.revokeObjectURL(stagedPreviewUrl);
      }
    };
  }, [stagedPreviewUrl]);

  // Track visible reel slide via IntersectionObserver for seamless swipe auto-play
  useEffect(() => {
    if (!reelsViewerOpen) return;
    const container = reelsScrollRef.current;
    if (!container) return;

    if (activeReelId) {
      const target = container.querySelector<HTMLElement>(`[data-reel-post-id="${activeReelId}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'auto' });
      }
    } else if (reelAndVideoPosts[0]) {
      setActiveReelId(reelAndVideoPosts[0].id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = (entry.target as HTMLElement).dataset.reelPostId;
            if (id) setActiveReelId(id);
          }
        }
      },
      { root: container, threshold: [0.6] }
    );

    const slides = container.querySelectorAll('[data-reel-post-id]');
    slides.forEach((s) => observer.observe(s));

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelsViewerOpen, reelAndVideoPosts.length]);

  const activeStory =
    activeStoryIndex !== null && activeStoryIndex >= 0 && activeStoryIndex < stories.length
      ? stories[activeStoryIndex]
      : null;

  useEffect(() => {
    if (!activeStory || giftTarget) return;
    setStoryProgress(0);
    const durationMs = activeStory.mediaKind === 'video' ? 12000 : 6000;
    const stepMs = 100;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - startedAt) / durationMs) * 100);
      setStoryProgress(pct);
      if (pct >= 100) {
        window.clearInterval(timer);
        setActiveStoryIndex((prev) => {
          if (prev === null) return null;
          return prev + 1 < stories.length ? prev + 1 : null;
        });
      }
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [activeStory, stories.length, giftTarget]);

  const filteredPosts = useMemo(() => {
    if (filter === 'all') return posts;
    return posts.filter((p) => p.mediaKind === filter);
  }, [posts, filter]);

  const activeCommentPost = useMemo(
    () => (commentPostId ? posts.find((p) => p.id === commentPostId) ?? null : null),
    [commentPostId, posts]
  );

  const clearStagedMedia = useCallback(() => {
    setStagedFile(null);
    setMediaConfirmed(false);
    setStagedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const openComposer = useCallback(
    (target: ComposerTarget) => {
      setComposerTarget(target);
      setComposerError('');
      setComposerCaption('');
      clearStagedMedia();
      setShowComposer(true);
    },
    [clearStagedMedia]
  );

  const closeComposer = useCallback(() => {
    if (composerBusy) return;
    setShowComposer(false);
    setComposerCaption('');
    setComposerError('');
    clearStagedMedia();
  }, [composerBusy, clearStagedMedia]);

  const handleFileChange = (file: File | null) => {
    setComposerError('');
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setComposerError('يرجى اختيار صورة (PNG/JPG/WebP/GIF) أو فيديو (MP4/WebM/MOV).');
      return;
    }
    if (composerTarget === 'image' && !isImage) {
      setComposerError('يرجى اختيار صورة لهذا النوع من المنشورات.');
      return;
    }
    if ((composerTarget === 'video' || composerTarget === 'reel') && !isVideo) {
      setComposerError('يرجى اختيار ملف فيديو لهذا النوع من المنشورات.');
      return;
    }
    const maxBytes = isImage ? 6 * 1024 * 1024 : 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      setComposerError(
        isImage ? 'حجم الصورة يتجاوز الحد المسموح (6MB).' : 'حجم الفيديو يتجاوز الحد المسموح (25MB).'
      );
      return;
    }
    // Stage the file for explicit user confirmation ("نعم، إضافة")
    setMediaConfirmed(false);
    setStagedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setStagedFile(file);
  };

  const handlePublish = async () => {
    if (!stagedFile || !mediaConfirmed || composerBusy) {
      setComposerError('يرجى اختيار الملف وتأكيد إضافته أولاً.');
      return;
    }
    setComposerBusy(true);
    setComposerError('');
    try {
      const uploaded = await uploadFeedMediaApi(currentUser.uid, stagedFile);
      if (composerTarget === 'story') {
        const created = await createFeedStoryApi(currentUser.uid, {
          mediaKind: uploaded.kind,
          mediaUrl: uploaded.url,
          caption: composerCaption.trim(),
        });
        onStoriesChange((prev) =>
          prev.some((s) => s.id === created.story.id) ? prev : [created.story, ...prev]
        );
        onShowToast('تم نشر الستوري بنجاح (يبقى 24 ساعة)');
      } else {
        const mediaKind: FeedMediaKind =
          composerTarget === 'reel'
            ? 'reel'
            : uploaded.kind === 'video'
              ? 'video'
              : 'image';
        const created = await createFeedPostApi(currentUser.uid, {
          mediaKind,
          mediaUrl: uploaded.url,
          caption: composerCaption.trim(),
        });
        onPostsChange((prev) =>
          prev.some((p) => p.id === created.post.id) ? prev : [created.post, ...prev]
        );
        onShowToast(
          mediaKind === 'reel'
            ? 'تم نشر الريلز بنجاح'
            : mediaKind === 'video'
              ? 'تم نشر الفيديو بنجاح'
              : 'تم نشر الصورة بنجاح'
        );
      }
      setShowComposer(false);
      setComposerCaption('');
      clearStagedMedia();
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'تعذر النشر، حاول مرة أخرى.');
    } finally {
      setComposerBusy(false);
    }
  };

  const handleToggleLike = async (post: FeedPost) => {
    try {
      const res = await toggleFeedLikeApi(currentUser.uid, post.id);
      onPostsChange((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر تحديث الإعجاب');
    }
  };

  const handleDeletePost = async (post: FeedPost) => {
    try {
      await deleteFeedPostApi(currentUser.uid, post.id);
      onPostsChange((prev) => prev.filter((p) => p.id !== post.id));
      if (activeReelId === post.id) {
        setActiveReelId(null);
      }
      onShowToast('تم حذف المنشور');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر حذف المنشور');
    }
  };

  const handleDeleteStory = async (story: FeedStory) => {
    try {
      await deleteFeedStoryApi(currentUser.uid, story.id);
      onStoriesChange((prev) => prev.filter((s) => s.id !== story.id));
      setActiveStoryIndex(null);
      onShowToast('تم حذف الستوري');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر حذف الستوري');
    }
  };

  const handleSendComment = async () => {
    if (!activeCommentPost || !commentDraft.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      const res = await addFeedCommentApi(currentUser.uid, activeCommentPost.id, commentDraft.trim());
      onPostsChange((prev) => prev.map((p) => (p.id === activeCommentPost.id ? res.post : p)));
      setCommentDraft('');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر إرسال التعليق');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    try {
      const res = await deleteFeedCommentApi(currentUser.uid, postId, commentId);
      onPostsChange((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر حذف التعليق');
    }
  };

  const handleSendGift = async () => {
    if (!giftTarget || !selectedGiftId || giftBusy) return;
    setGiftBusy(true);
    try {
      const res = await sendFeedGiftApi(currentUser.uid, {
        recipientUid: giftTarget.recipientUid,
        giftId: selectedGiftId,
        quantity: selectedQty,
        postId: giftTarget.postId,
        storyId: giftTarget.storyId,
      });
      onUserUpdated(res.sender);
      if (res.post) {
        onPostsChange((prev) => prev.map((p) => (p.id === res.post!.id ? res.post! : p)));
      }
      onShowToast(
        `أرسلت هدية ${res.gift?.name ?? ''} ×${selectedQty} إلى ${giftTarget.recipientName}`
      );
      setGiftTarget(null);
      setSelectedQty(1);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر إرسال الهدية');
    } finally {
      setGiftBusy(false);
    }
  };

  const openReelsViewer = (startPostId?: string) => {
    if (reelAndVideoPosts.length === 0) {
      onShowToast('لا توجد ريلز أو فيديوهات بعد. انشر أول فيديو الآن!');
      return;
    }
    setActiveReelId(startPostId ?? reelAndVideoPosts[0].id);
    setReelsViewerOpen(true);
  };

  const selectedGift = availableGifts.find((g) => g.id === selectedGiftId) ?? availableGifts[0];
  const selectedTotalCost = selectedGift ? selectedGift.price * selectedQty : 0;
  const canAffordSelected =
    hasUserUnlimitedCoins(currentUser) || (Number(currentUser.coins) || 0) >= selectedTotalCost;

  const filterTabs: { id: FeedFilter; label: string; icon: typeof Sparkles }[] = [
    { id: 'all', label: 'الكل', icon: Sparkles },
    { id: 'image', label: 'صور', icon: ImageIcon },
    { id: 'reel', label: 'ريلز', icon: Clapperboard },
    { id: 'video', label: 'فيديوهات', icon: Film },
  ];

  return (
    <div className="space-y-4 pb-6" dir="rtl">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-lg font-black text-amber-100">اللحظات والريلز</h1>
          <p className="text-[11px] font-semibold text-purple-200/75">
            شارك صورك وفيديوهاتك وستورياتك وادعم المبدعين بالهدايا
          </p>
        </div>
        <button
          type="button"
          data-testid="feed-create-btn"
          onClick={() => openComposer('image')}
          className="luxe-gold-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-black whitespace-nowrap"
        >
          <Plus className="h-4 w-4 stroke-[2.8]" />
          <span>نشر</span>
        </button>
      </div>

      {/* Stories Strip */}
      <section className="studio-panel rounded-2xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-extrabold text-amber-200">الستوريات (24 ساعة)</span>
          <span className="text-[11px] font-semibold text-purple-200/70">
            {stories.length > 0 ? `${stories.length} نشطة` : 'لا توجد ستوريات بعد'}
          </span>
        </div>
        <div className="flex items-start gap-3 overflow-x-auto pb-1">
          <button
            type="button"
            data-testid="feed-add-story-btn"
            onClick={() => openComposer('story')}
            className="flex w-[64px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
          >
            <span className="relative flex h-[58px] w-[58px] items-center justify-center rounded-full border-2 border-dashed border-amber-300/65 bg-purple-950/75 p-0.5">
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                className="h-full w-full rounded-full object-cover opacity-85"
              />
              <span className="absolute -bottom-0.5 -left-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#1b0a38] bg-gradient-to-br from-amber-200 to-amber-500 text-[#2e1402] shadow">
                <Plus className="h-3 w-3 stroke-[3]" />
              </span>
            </span>
            <span className="w-full truncate text-[10.5px] font-bold text-amber-100">ستوريتك</span>
          </button>

          {stories.map((story, idx) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveStoryIndex(idx)}
              className="flex w-[64px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
            >
              <span className="relative flex h-[58px] w-[58px] items-center justify-center rounded-full bg-gradient-to-tr from-amber-400 via-rose-400 to-violet-500 p-[2.5px] shadow-[0_0_12px_rgba(251,191,36,0.3)]">
                <span className="flex h-full w-full overflow-hidden rounded-full border-2 border-[#1b0a38] bg-[#14072b]">
                  <img
                    src={story.authorAvatar}
                    alt={story.authorName}
                    className="h-full w-full object-cover"
                  />
                </span>
                {story.mediaKind === 'video' && (
                  <span className="absolute -bottom-0.5 -left-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-white shadow">
                    <Play className="h-2.5 w-2.5 fill-white" />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-[10.5px] font-bold text-purple-100">
                {story.authorName}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-amber-300/20 bg-[#180734]/80 p-1">
        {filterTabs.map(({ id, label, icon: Icon }) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`feed-filter-${id}`}
              onClick={() => {
                setFilter(id);
                if (id === 'reel' && reelAndVideoPosts.length > 0) {
                  openReelsViewer(
                    reelAndVideoPosts.find((p) => p.mediaKind === 'reel')?.id ??
                      reelAndVideoPosts[0].id
                  );
                }
              }}
              className={`flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold transition-all ${
                active
                  ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-500 text-[#2e1302] shadow'
                  : 'text-purple-100/80 hover:bg-white/5 hover:text-amber-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Quick launch swipeable Reels button when videos exist */}
      {reelAndVideoPosts.length > 0 && (
        <button
          type="button"
          onClick={() => openReelsViewer()}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-300/40 bg-gradient-to-r from-violet-900/80 via-purple-800/80 to-fuchsia-900/80 px-4 text-xs font-black text-amber-100 shadow transition-transform active:scale-[0.98]"
        >
          <Clapperboard className="h-4 w-4 text-amber-300" />
          <span>مشاهدة الريلز والفيديوهات بالسحب العمودي ({reelAndVideoPosts.length})</span>
        </button>
      )}

      {/* Posts List */}
      {loading && posts.length === 0 ? (
        <div className="studio-panel flex flex-col items-center justify-center gap-3 rounded-2xl py-14 text-purple-100/80">
          <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
          <p className="text-xs font-bold">جاري تحميل المنشورات...</p>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="studio-panel flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 text-amber-300">
            <Camera className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-black text-amber-100">
              {filter === 'all' ? 'لا توجد منشورات حتى الآن' : 'لا يوجد محتوى في هذا القسم بعد'}
            </h2>
            <p className="text-xs text-purple-200/75">
              كن أول من يشارك صورة أو ريلز أو فيديو مع مجتمع صوتنا.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => openComposer('image')}
              className="luxe-gold-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-black"
            >
              <ImageIcon className="h-4 w-4" />
              <span>نشر صورة</span>
            </button>
            <button
              type="button"
              onClick={() => openComposer('reel')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300/40 bg-purple-900/60 px-4 text-xs font-bold text-amber-100 transition-colors hover:bg-purple-800/70"
            >
              <Clapperboard className="h-4 w-4" />
              <span>نشر ريلز</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const isMine = post.authorUid === currentUser.uid;
            const canDelete = isMine || Boolean(currentUser.isAdmin);
            const liked = Boolean(post.likedByMe ?? post.likeUids?.includes(currentUser.uid));
            const likesCount = post.likesCount ?? post.likeUids?.length ?? 0;
            const commentsCount = post.comments?.length ?? 0;
            const isVideo = post.mediaKind === 'reel' || post.mediaKind === 'video';

            return (
              <article
                key={post.id}
                className="studio-panel overflow-hidden rounded-2xl border border-amber-300/20"
              >
                {/* Author Header */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onVisitProfile(post.authorUid)}
                    className="flex min-w-0 items-center gap-2.5 text-right"
                  >
                    <img
                      src={post.authorAvatar}
                      alt={post.authorName}
                      className="h-10 w-10 shrink-0 rounded-full border border-amber-300/45 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-black text-amber-100">
                          {post.authorName}
                        </span>
                        {post.authorIsPrimaryOwner && <OwnerEmblem variant="icon" />}
                        {post.authorVerifyBadge && (
                          <UserVerifyBadge badgeId={post.authorVerifyBadge} size="sm" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-purple-200/70">
                        <span>{formatRelativeTime(post.createdAt)}</span>
                        <span>•</span>
                        <span>
                          {post.mediaKind === 'reel'
                            ? 'ريلز'
                            : post.mediaKind === 'video'
                              ? 'فيديو'
                              : 'صورة'}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {post.giftsTotal > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-200">
                        <Gift className="h-3 w-3" />
                        {post.giftsTotal.toLocaleString('en-US')}
                      </span>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post)}
                        aria-label="حذف المنشور"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-purple-200/70 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Media */}
                <div
                  className={`relative w-full overflow-hidden bg-[#100422] ${
                    post.mediaKind === 'reel' ? 'aspect-[9/13] max-h-[500px]' : 'max-h-[420px]'
                  }`}
                >
                  {!isVideo ? (
                    <img
                      src={post.mediaUrl}
                      alt={post.caption || 'منشور'}
                      loading="lazy"
                      className="h-full max-h-[420px] w-full object-cover"
                    />
                  ) : (
                    <>
                      <video
                        src={post.mediaUrl}
                        controls
                        playsInline
                        loop
                        preload="metadata"
                        className={`h-full w-full ${
                          post.mediaKind === 'reel' ? 'object-cover' : 'max-h-[420px] object-contain'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => openReelsViewer(post.id)}
                        className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-amber-300/45 bg-black/65 px-2.5 py-1 text-[10px] font-extrabold text-amber-200 backdrop-blur-sm transition-transform active:scale-95"
                      >
                        <Clapperboard className="h-3 w-3" />
                        <span>وضع الريلز</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Caption */}
                {post.caption && (
                  <p className="px-3.5 pt-2.5 text-xs leading-relaxed text-purple-50 whitespace-pre-line">
                    {post.caption}
                  </p>
                )}

                {/* Actions Row */}
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all active:scale-95 ${
                        liked
                          ? 'border border-rose-400/40 bg-rose-500/20 text-rose-300'
                          : 'border border-white/10 bg-white/5 text-purple-100 hover:bg-white/10'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${liked ? 'fill-rose-400 text-rose-400' : ''}`} />
                      <span className="font-mono-num">{likesCount}</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`open-comments-${post.id}`}
                      onClick={() => {
                        setCommentPostId(post.id);
                        setCommentDraft('');
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-extrabold text-purple-100 transition-colors hover:bg-white/10 active:scale-95"
                    >
                      <MessageCircle className="h-4 w-4 text-amber-200" />
                      <span className="font-mono-num">{commentsCount}</span>
                    </button>
                  </div>

                  {!isMine && (
                    <button
                      type="button"
                      onClick={() =>
                        setGiftTarget({
                          recipientUid: post.authorUid,
                          recipientName: post.authorName,
                          postId: post.id,
                        })
                      }
                      className="luxe-gold-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-black active:scale-95"
                    >
                      <Gift className="h-4 w-4" />
                      <span>هدية</span>
                    </button>
                  )}
                </div>

                {/* Preview latest comment */}
                {commentsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCommentPostId(post.id)}
                    className="block w-full border-t border-white/5 bg-black/15 px-3.5 py-2 text-right text-[11px] text-purple-200/85 hover:bg-black/25"
                  >
                    <span className="font-black text-amber-200">
                      {post.comments[commentsCount - 1].authorName}:{' '}
                    </span>
                    <span>{post.comments[commentsCount - 1].text}</span>
                    {commentsCount > 1 && (
                      <span className="mr-1.5 text-purple-300/70">
                        (عرض كل التعليقات {commentsCount})
                      </span>
                    )}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {posts.length > 0 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={onRefresh}
            className="text-[11px] font-bold text-amber-200/80 underline-offset-4 hover:text-amber-200 hover:underline"
          >
            تحديث المنشورات
          </button>
        </div>
      )}

      {/* ==================== FULL-SCREEN SWIPEABLE REELS VIEWER ==================== */}
      {reelsViewerOpen && reelAndVideoPosts.length > 0 && (
        <div
          data-testid="reels-swipe-viewer"
          className="fixed inset-0 z-[65] flex justify-center bg-black"
        >
          <div className="relative h-[100dvh] w-full max-w-[430px] overflow-hidden bg-black">
            {/* Top floating bar */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-3 pb-6 pt-3">
              <button
                type="button"
                onClick={() => setReelsViewerOpen(false)}
                aria-label="رجوع"
                className="pointer-events-auto inline-flex h-10 items-center gap-1 rounded-full border border-white/25 bg-black/50 px-3 text-xs font-black text-white backdrop-blur-md"
              >
                <ArrowRight className="h-4 w-4" />
                <span>رجوع</span>
              </button>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-black/45 px-3 py-1 text-xs font-black text-amber-200 backdrop-blur-md">
                <Clapperboard className="h-3.5 w-3.5" />
                <span>ريلز</span>
              </span>
            </div>

            {/* Vertical snap scroll container — swipe up/down for next/previous */}
            <div
              ref={reelsScrollRef}
              className="h-[100dvh] w-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain scrollbar-none"
            >
              {reelAndVideoPosts.map((post) => (
                <ReelSlide
                  key={post.id}
                  post={post}
                  isActive={activeReelId === post.id && !commentPostId && !giftTarget}
                  muted={reelsMuted}
                  currentUser={currentUser}
                  onToggleMute={() => setReelsMuted((m) => !m)}
                  onToggleLike={(p) => void handleToggleLike(p)}
                  onOpenComments={(pid) => {
                    setCommentPostId(pid);
                    setCommentDraft('');
                  }}
                  onOpenGift={(p) =>
                    setGiftTarget({
                      recipientUid: p.authorUid,
                      recipientName: p.authorName,
                      postId: p.id,
                    })
                  }
                  onDeletePost={(p) => void handleDeletePost(p)}
                  onVisitProfile={(uid) => {
                    setReelsViewerOpen(false);
                    onVisitProfile(uid);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== CREATE POST / STORY MODAL (WITH CONFIRMATION STEP) ==================== */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border border-amber-300/35 bg-gradient-to-b from-[#2b1156] to-[#14072b] shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="font-display text-base font-black text-amber-100">نشر محتوى جديد</h2>
              <button
                type="button"
                onClick={closeComposer}
                aria-label="إغلاق"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-amber-100 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-4">
              {/* Type selector */}
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'image', label: 'صورة', icon: ImageIcon },
                    { id: 'reel', label: 'ريلز', icon: Clapperboard },
                    { id: 'video', label: 'فيديو', icon: Film },
                    { id: 'story', label: 'ستوري', icon: Sparkles },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = composerTarget === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setComposerTarget(id);
                        setComposerError('');
                      }}
                      className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-extrabold transition-all ${
                        active
                          ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                          : 'border-white/10 bg-white/5 text-purple-100/80'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept={
                  composerTarget === 'image'
                    ? 'image/*'
                    : composerTarget === 'video' || composerTarget === 'reel'
                      ? 'video/*'
                      : 'image/*,video/*'
                }
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />

              {stagedPreviewUrl && stagedFile ? (
                <div className="space-y-3">
                  <div className="relative overflow-hidden rounded-2xl border border-amber-300/40 bg-black/45">
                    {stagedFile.type.startsWith('video/') ? (
                      <video
                        src={stagedPreviewUrl}
                        controls
                        playsInline
                        className="max-h-[260px] w-full object-contain"
                      />
                    ) : (
                      <img
                        src={stagedPreviewUrl}
                        alt="معاينة الملف المختار"
                        className="max-h-[260px] w-full object-contain"
                      />
                    )}
                    {mediaConfirmed && (
                      <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10.5px] font-black text-white shadow">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                        <span>تم التأكيد</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={clearStagedMedia}
                      aria-label="إزالة الملف"
                      className="absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {!mediaConfirmed && (
                    <div
                      data-testid="media-confirm-box"
                      className="rounded-2xl border border-amber-300/45 bg-amber-500/12 p-3 text-center"
                    >
                      <p className="text-xs font-black text-amber-100">
                        هل تريد إضافة هذا الملف إلى{' '}
                        {composerTarget === 'story'
                          ? 'الستوري'
                          : composerTarget === 'reel'
                            ? 'الريلز'
                            : composerTarget === 'video'
                              ? 'الفيديو'
                              : 'المنشور'}
                        ؟
                      </p>
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="confirm-add-media-yes"
                          onClick={() => setMediaConfirmed(true)}
                          className="luxe-gold-btn inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-black"
                        >
                          <Check className="h-4 w-4 stroke-[2.8]" />
                          <span>نعم، إضافة</span>
                        </button>
                        <button
                          type="button"
                          data-testid="confirm-add-media-no"
                          onClick={clearStagedMedia}
                          className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/20 bg-white/10 text-xs font-extrabold text-purple-100 hover:bg-white/15"
                        >
                          تغيير / إلغاء
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[150px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-300/45 bg-purple-950/45 p-5 text-center transition-colors hover:border-amber-300/75"
                >
                  <Upload className="h-7 w-7 text-amber-300" />
                  <span className="text-xs font-extrabold text-amber-100">
                    {composerTarget === 'image'
                      ? 'تحديد صورة من الاستوديو'
                      : composerTarget === 'reel'
                        ? 'تحديد فيديو ريلز من الاستوديو'
                        : composerTarget === 'video'
                          ? 'تحديد فيديو من الاستوديو'
                          : 'تحديد صورة أو فيديو للستوري'}
                  </span>
                  <span className="text-[11px] text-purple-200/70">
                    سيُطلب منك تأكيد «نعم» قبل الإضافة
                  </span>
                </button>
              )}

              {/* Caption & Publish shown after confirmation */}
              {mediaConfirmed && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-amber-200">
                      {composerTarget === 'story' ? 'تعليق قصير (اختياري)' : 'وصف المنشور (اختياري)'}
                    </label>
                    <textarea
                      value={composerCaption}
                      onChange={(e) => setComposerCaption(e.target.value)}
                      maxLength={composerTarget === 'story' ? 180 : 600}
                      rows={3}
                      placeholder="اكتب وصفاً أو خاطرة..."
                      className="w-full resize-none rounded-xl border border-amber-300/25 bg-[#120528] p-3 text-xs text-amber-50 placeholder:text-purple-200/45 focus:border-amber-300 focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="feed-publish-btn"
                    disabled={composerBusy}
                    onClick={() => void handlePublish()}
                    className="luxe-gold-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-black disabled:opacity-50"
                  >
                    {composerBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>جاري الرفع والنشر...</span>
                      </>
                    ) : (
                      <span>{composerTarget === 'story' ? 'نشر الستوري' : 'نشر الآن'}</span>
                    )}
                  </button>
                </>
              )}

              {composerError && (
                <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200">
                  {composerError}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== FULL-SCREEN COMMENTS VIEW ==================== */}
      {activeCommentPost && (
        <div
          data-testid="fullscreen-comments-modal"
          className="fixed inset-0 z-[75] flex justify-center bg-[#0d0420]"
        >
          <div className="flex h-[100dvh] w-full max-w-[430px] flex-col bg-gradient-to-b from-[#2b1156] via-[#1b0a38] to-[#120528]">
            <div className="flex shrink-0 items-center justify-between border-b border-amber-300/25 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCommentPostId(null)}
                  aria-label="رجوع"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-amber-100 hover:bg-white/20"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
                <h2 className="font-display text-base font-black text-amber-100">
                  التعليقات ({activeCommentPost.comments.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCommentPostId(null)}
                aria-label="إغلاق التعليقات"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Post summary header */}
            <div className="flex shrink-0 items-center gap-2.5 border-b border-white/10 bg-black/20 px-4 py-2.5">
              <img
                src={activeCommentPost.authorAvatar}
                alt={activeCommentPost.authorName}
                className="h-8 w-8 rounded-full border border-amber-300/40 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-black text-amber-200">
                  {activeCommentPost.authorName}
                </p>
                {activeCommentPost.caption && (
                  <p className="truncate text-[11px] text-purple-100/80">
                    {activeCommentPost.caption}
                  </p>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {activeCommentPost.comments.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center">
                  <MessageCircle className="h-10 w-10 text-amber-300/40" />
                  <p className="text-xs font-semibold text-purple-200/75">
                    لا توجد تعليقات بعد. كن أول من يعلق!
                  </p>
                </div>
              ) : (
                activeCommentPost.comments.map((cmt) => {
                  const canDel =
                    cmt.authorUid === currentUser.uid ||
                    activeCommentPost.authorUid === currentUser.uid ||
                    Boolean(currentUser.isAdmin);
                  return (
                    <div
                      key={cmt.id}
                      className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCommentPostId(null);
                          setReelsViewerOpen(false);
                          onVisitProfile(cmt.authorUid);
                        }}
                        className="shrink-0"
                      >
                        <img
                          src={cmt.authorAvatar}
                          alt={cmt.authorName}
                          className="h-9 w-9 rounded-full border border-amber-300/35 object-cover"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1">
                            <span className="truncate text-xs font-black text-amber-200">
                              {cmt.authorName}
                            </span>
                            {cmt.authorIsPrimaryOwner && <OwnerEmblem variant="icon" />}
                            <span className="text-[10px] text-purple-300/65">
                              {formatRelativeTime(cmt.createdAt)}
                            </span>
                          </div>
                          {canDel && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteComment(activeCommentPost.id, cmt.id)}
                              className="text-purple-300/60 hover:text-rose-300"
                              aria-label="حذف التعليق"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-purple-50 break-words">
                          {cmt.text}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2 border-t border-amber-300/20 bg-[#120528] p-3 pb-4">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSendComment();
                  }
                }}
                maxLength={320}
                placeholder="اكتب تعليقك..."
                className="min-h-[44px] flex-1 rounded-xl border border-amber-300/30 bg-[#1b0938] px-3.5 text-xs text-amber-50 placeholder:text-purple-200/45 focus:border-amber-300 focus:outline-none"
              />
              <button
                type="button"
                disabled={!commentDraft.trim() || commentBusy}
                onClick={() => void handleSendComment()}
                className="luxe-gold-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl disabled:opacity-50"
                aria-label="إرسال التعليق"
              >
                {commentBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GIFT PICKER MODAL ==================== */}
      {giftTarget && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[82dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border border-amber-300/40 bg-gradient-to-b from-[#2b1156] to-[#14072b] shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-black text-amber-100">
                  إرسال هدية إلى {giftTarget.recipientName}
                </h2>
                <p className="flex items-center gap-1 text-[11px] text-amber-200/80">
                  <Coins className="h-3 w-3" />
                  <span>رصيدك: {formatUserCoins(currentUser, { withLabel: true })}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGiftTarget(null)}
                aria-label="إغلاق الهدايا"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid max-h-[300px] grid-cols-3 gap-2 overflow-y-auto p-3.5">
              {availableGifts.map((gift) => {
                const selected = gift.id === (selectedGift?.id ?? '');
                return (
                  <button
                    key={gift.id}
                    type="button"
                    onClick={() => setSelectedGiftId(gift.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-center transition-all ${
                      selected
                        ? 'border-amber-300 bg-amber-400/20 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                        : 'border-white/10 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-black/25">
                      {gift.imageUrl ? (
                        <img
                          src={gift.imageUrl}
                          alt={gift.name}
                          className="h-11 w-11 object-contain"
                        />
                      ) : (
                        <Gift className="h-6 w-6 text-amber-300" />
                      )}
                    </div>
                    <span className="w-full truncate text-[11px] font-black text-amber-50">
                      {gift.name}
                    </span>
                    <span className="font-mono-num inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300">
                      <Coins className="h-2.5 w-2.5" />
                      {gift.price.toLocaleString('en-US')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 border-t border-white/10 bg-[#120528] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-purple-100">العدد:</span>
                <div className="flex items-center gap-1.5">
                  {[1, 5, 10].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setSelectedQty(q)}
                      className={`min-h-[34px] min-w-[44px] rounded-xl border text-xs font-black ${
                        selectedQty === q
                          ? 'border-amber-300 bg-amber-400/25 text-amber-200'
                          : 'border-white/10 bg-white/5 text-purple-100'
                      }`}
                    >
                      ×{q}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!selectedGift || !canAffordSelected || giftBusy}
                onClick={() => void handleSendGift()}
                className="luxe-gold-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-black disabled:opacity-50"
              >
                {giftBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Gift className="h-4 w-4" />
                    <span>
                      إرسال ({selectedTotalCost.toLocaleString('en-US')} عملة)
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== FULL-SCREEN STORY VIEWER ==================== */}
      {activeStory && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/95">
          <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden bg-[#0c031b]">
            <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-2.5 pt-2.5">
              {stories.map((s, idx) => (
                <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full bg-amber-300 transition-[width] duration-100"
                    style={{
                      width:
                        idx < (activeStoryIndex ?? 0)
                          ? '100%'
                          : idx === activeStoryIndex
                            ? `${storyProgress}%`
                            : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="absolute inset-x-0 top-5 z-20 flex items-center justify-between gap-2 px-3">
              <button
                type="button"
                onClick={() => {
                  setActiveStoryIndex(null);
                  onVisitProfile(activeStory.authorUid);
                }}
                className="flex min-w-0 items-center gap-2 text-right"
              >
                <img
                  src={activeStory.authorAvatar}
                  alt={activeStory.authorName}
                  className="h-9 w-9 shrink-0 rounded-full border border-amber-300 object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-white drop-shadow">
                    {activeStory.authorName}
                  </p>
                  <p className="text-[10px] font-semibold text-white/80 drop-shadow">
                    {formatRelativeTime(activeStory.createdAt)}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1.5">
                {(activeStory.authorUid === currentUser.uid || currentUser.isAdmin) && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteStory(activeStory)}
                    aria-label="حذف الستوري"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-rose-300 backdrop-blur-sm"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveStoryIndex(null)}
                  aria-label="إغلاق الستوري"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="relative flex flex-1 items-center justify-center">
              {activeStory.mediaKind === 'video' ? (
                <video
                  src={activeStory.mediaUrl}
                  autoPlay
                  playsInline
                  controls
                  className="max-h-full w-full object-contain"
                />
              ) : (
                <img
                  src={activeStory.mediaUrl}
                  alt={activeStory.caption || 'ستوري'}
                  className="max-h-full w-full object-contain"
                />
              )}

              {(activeStoryIndex ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveStoryIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev))
                  }
                  aria-label="الستوري السابق"
                  className="absolute right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
              {(activeStoryIndex ?? 0) + 1 < stories.length && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveStoryIndex((prev) =>
                      prev !== null && prev + 1 < stories.length ? prev + 1 : null
                    )
                  }
                  aria-label="الستوري التالي"
                  className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="relative z-20 flex items-end justify-between gap-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4">
              <p className="flex-1 text-xs font-semibold leading-relaxed text-white drop-shadow">
                {activeStory.caption}
              </p>
              {activeStory.authorUid !== currentUser.uid && (
                <button
                  type="button"
                  onClick={() =>
                    setGiftTarget({
                      recipientUid: activeStory.authorUid,
                      recipientName: activeStory.authorName,
                      storyId: activeStory.id,
                    })
                  }
                  className="luxe-gold-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-black"
                >
                  <Gift className="h-4 w-4" />
                  <span>هدية</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
