import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Coins,
  Film,
  Flag,
  Gem,
  Gift,
  Globe,
  Heart,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageCircle,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  FeedMediaKind,
  FeedPost,
  FeedPostVisibility,
  FeedStory,
  GiftItem,
  UserProfile,
} from '../types';
import {
  addFeedCommentApi,
  createFeedPostApi,
  createFeedStoryApi,
  deleteFeedCommentApi,
  deleteFeedPostApi,
  deleteFeedStoryApi,
  fetchSavedFeedPostsApi,
  replyFeedStoryApi,
  sendFeedGiftApi,
  syncFeedNewsApi,
  toggleFeedLikeApi,
  toggleFeedStoryLikeApi,
  toggleSaveFeedPostApi,
  updateFeedPostPrivacyApi,
  uploadFeedMediaApi,
} from '../services/apiClient';
import { OwnerEmblem } from './OwnerEmblem';
import { UserVerifyBadge } from './CosmeticVisuals';
import { ReportContentModal, type ReportTargetRequest } from './ReportContentModal';
import { formatUserCoins, hasUserUnlimitedCoins } from '../utils/ownerPrivileges';
import {
  LONG_VIDEO_INSPECT_MAX_BYTES,
  LONG_VIDEO_MAX_SECONDS,
  buildDefaultVideoSummaryCaption,
  formatVideoDuration,
  generateVideoSummaryCard,
  probeVideoDuration,
} from '../utils/videoSummary';

interface FeedFriendOption {
  uid: string;
  displayName: string;
  avatarUrl?: string;
}

interface SocialFeedViewProps {
  currentUser: UserProfile;
  posts: FeedPost[];
  stories: FeedStory[];
  loading: boolean;
  giftCatalog: GiftItem[];
  friends?: FeedFriendOption[];
  onPostsChange: (updater: (prev: FeedPost[]) => FeedPost[]) => void;
  onStoriesChange: (updater: (prev: FeedStory[]) => FeedStory[]) => void;
  onUserUpdated: (user: UserProfile) => void;
  onVisitProfile: (uid: string) => void;
  onShowToast: (message: string) => void;
  onRefresh: () => void;
  deepLinkPostId?: string | null;
  deepLinkCommentId?: string | null;
  deepLinkOpenComments?: boolean;
  deepLinkStoryId?: string | null;
  onDeepLinkConsumed?: () => void;
}

function getVisibilityMeta(vis?: FeedPostVisibility): {
  label: string;
  Icon: typeof Globe;
} {
  if (vis === 'friends') return { label: 'الأصدقاء', Icon: Users };
  if (vis === 'selected_friends') return { label: 'أشخاص محددون', Icon: Lock };
  return { label: 'عام', Icon: Globe };
}

type FeedFilter = 'all' | 'news' | 'image' | 'reel' | 'video' | 'saved';
type NewsScopeFilter = 'all' | 'iraq' | 'sports' | 'world';
type ComposerTarget = 'image' | 'reel' | 'video' | 'story';

function NewsMediaCard({ post }: { post: FeedPost }) {
  const [imgFailed, setImgFailed] = useState(false);
  const scope = post.newsScope;
  const isIraq = scope === 'iraq';
  const isSports = scope === 'sports';
  const showImage = Boolean(post.mediaUrl && !imgFailed);

  if (!showImage) {
    return (
      <div
        className={`relative flex h-[78px] w-[96px] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-amber-300/20 text-center sm:h-[86px] sm:w-[112px] ${
          isIraq
            ? 'bg-[radial-gradient(ellipse_90%_90%_at_50%_30%,#14532d_0%,#171033_70%,#0d051f_100%)]'
            : isSports
              ? 'bg-[radial-gradient(ellipse_90%_90%_at_50%_30%,#92400e_0%,#1c1033_70%,#0d051f_100%)]'
              : 'bg-[radial-gradient(ellipse_90%_90%_at_50%_30%,#1e3a8a_0%,#190f38_70%,#0d051f_100%)]'
        }`}
      >
        {isIraq ? (
          <Newspaper className="h-5 w-5 text-emerald-300" />
        ) : isSports ? (
          <Trophy className="h-5 w-5 text-amber-300" />
        ) : (
          <Globe className="h-5 w-5 text-sky-300" />
        )}
        <span className="text-[9.5px] font-extrabold text-amber-100/90">
          {isIraq ? 'العراق' : isSports ? 'رياضة' : 'عالمي'}
        </span>
      </div>
    );
  }

  return (
    <div className="relative h-[78px] w-[96px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#100422] sm:h-[86px] sm:w-[112px]">
      <img
        src={post.mediaUrl}
        alt={post.newsTitle || post.caption || 'صورة الخبر'}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    </div>
  );
}

function FeedVideoPlayer({
  post,
  isActive,
  muted,
  soundBlocked,
  onSoundBlocked,
  onToggleMute,
  onUnlockAudio,
  onOpenReels,
}: {
  post: FeedPost;
  isActive: boolean;
  muted: boolean;
  soundBlocked: boolean;
  onSoundBlocked: () => void;
  onToggleMute: () => void;
  onUnlockAudio: () => void;
  onOpenReels: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mutedRef = useRef(muted);
  const soundBlockedRef = useRef(soundBlocked);
  const isActiveRef = useRef(isActive);
  const pausedByTapRef = useRef(false);
  const playAttemptRef = useRef(0);

  const [pausedByTap, setPausedByTap] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [loadError, setLoadError] = useState(false);

  mutedRef.current = muted;
  soundBlockedRef.current = soundBlocked;
  isActiveRef.current = isActive;
  pausedByTapRef.current = pausedByTap;

  // Ensure older iOS/Android WebViews keep playback inline
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.setAttribute('webkit-playsinline', 'true');
    vid.setAttribute('playsinline', 'true');
  }, []);

  // Keep muted property synchronized without restarting playback
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = muted || soundBlocked;
  }, [muted, soundBlocked]);

  const attemptPlay = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || !isActiveRef.current || pausedByTapRef.current) return;

    const attemptId = ++playAttemptRef.current;
    const wantMuted = mutedRef.current || soundBlockedRef.current;
    vid.muted = wantMuted;

    try {
      await vid.play();
      if (playAttemptRef.current === attemptId) {
        setAutoplayBlocked(false);
        setLoadError(false);
      }
    } catch (err) {
      if (playAttemptRef.current !== attemptId || !isActiveRef.current || pausedByTapRef.current) {
        return;
      }
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'AbortError') return;

      // Browser blocked unmuted autoplay before gesture: immediately fall back to muted play
      if (!vid.muted && (name === 'NotAllowedError' || name === 'SecurityError')) {
        vid.muted = true;
        onSoundBlocked();
        try {
          await vid.play();
          if (playAttemptRef.current === attemptId) {
            setAutoplayBlocked(false);
          }
          return;
        } catch {
          // Even muted autoplay was blocked (strict WebView / power saver mode)
        }
      }

      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setAutoplayBlocked(true);
      }
    }
  }, [onSoundBlocked]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    if (!isActive || pausedByTap) {
      playAttemptRef.current += 1;
      vid.pause();
      if (!isActive) {
        setAutoplayBlocked(false);
      }
      return;
    }

    void attemptPlay();
  }, [isActive, pausedByTap, attemptPlay]);

  useEffect(() => {
    if (!isActive) {
      setPausedByTap(false);
    }
  }, [isActive]);

  const effectiveMuted = muted || soundBlocked;

  const handleRetryLoad = () => {
    const vid = videoRef.current;
    setLoadError(false);
    setAutoplayBlocked(false);
    setPausedByTap(false);
    if (!vid) return;
    vid.load();
    void attemptPlay();
  };

  const handleVideoTap = () => {
    const vid = videoRef.current;
    if (!vid) return;

    if (loadError) {
      handleRetryLoad();
      return;
    }

    if (autoplayBlocked || !isPlaying) {
      setPausedByTap(false);
      setAutoplayBlocked(false);
      vid.muted = muted;
      if (soundBlocked && !muted) {
        onUnlockAudio();
      }
      void vid.play().catch(() => {
        vid.muted = true;
        onSoundBlocked();
        void vid.play().catch(() => setAutoplayBlocked(true));
      });
      return;
    }

    if (soundBlocked && !muted) {
      vid.muted = false;
      onUnlockAudio();
      void vid.play().catch(() => {});
      return;
    }

    setPausedByTap(true);
    vid.pause();
  };

  const handleMuteButton = () => {
    const vid = videoRef.current;
    if (soundBlocked && !muted) {
      onUnlockAudio();
      if (vid) {
        vid.muted = false;
        if (isActive && !pausedByTap) {
          void vid.play().catch(() => {});
        }
      }
      return;
    }
    const nextMuted = !muted;
    onToggleMute();
    if (vid) {
      vid.muted = nextMuted;
      if (isActive && !pausedByTap && vid.paused) {
        void vid.play().catch(() => {});
      }
    }
  };

  const showPlayOverlay = !loadError && (pausedByTap || autoplayBlocked);

  return (
    <div
      data-inline-video-id={post.id}
      className={`relative w-full overflow-hidden bg-[#100422] ${
        post.mediaKind === 'reel' ? 'aspect-[9/13] max-h-[500px]' : 'min-h-[220px] max-h-[420px]'
      }`}
    >
      <video
        ref={videoRef}
        src={post.mediaUrl}
        playsInline
        loop
        muted={effectiveMuted}
        preload={isActive ? 'auto' : 'metadata'}
        onClick={handleVideoTap}
        onPlaying={() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
          setLoadError(false);
        }}
        onPause={() => setIsPlaying(false)}
        onCanPlay={() => {
          if (isActiveRef.current && !pausedByTapRef.current && videoRef.current?.paused) {
            void attemptPlay();
          }
        }}
        onError={() => {
          setIsPlaying(false);
          setLoadError(true);
        }}
        className={`h-full w-full cursor-pointer ${
          post.mediaKind === 'reel'
            ? 'object-cover'
            : 'min-h-[220px] max-h-[420px] object-contain'
        }`}
      />

      {loadError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#120526]/95 px-4 text-center">
          <AlertTriangle className="h-7 w-7 text-amber-300" />
          <p className="text-xs font-bold text-purple-100">تعذر تشغيل الفيديو حالياً</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleRetryLoad();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-400/20 px-4 text-xs font-extrabold text-amber-100 active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {showPlayOverlay && (
        <button
          type="button"
          onClick={handleVideoTap}
          aria-label="تشغيل الفيديو"
          className="absolute inset-0 flex items-center justify-center bg-black/25"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/65 text-white shadow-lg backdrop-blur-sm transition-transform active:scale-95">
            <Play className="h-8 w-8 fill-white pl-1" />
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenReels();
        }}
        className="absolute left-2.5 top-2.5 z-10 inline-flex min-h-[34px] items-center gap-1 rounded-full border border-amber-300/45 bg-black/65 px-2.5 py-1 text-[10px] font-extrabold text-amber-200 backdrop-blur-sm transition-transform active:scale-95"
      >
        <Clapperboard className="h-3 w-3" />
        <span>وضع الريلز</span>
      </button>

      {isActive && soundBlocked && !muted && !loadError ? (
        <button
          type="button"
          data-testid={`unmute-autoplay-${post.id}`}
          onClick={(e) => {
            e.stopPropagation();
            handleMuteButton();
          }}
          className="absolute bottom-3 right-3 z-10 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300/70 bg-black/75 px-3.5 text-xs font-extrabold text-amber-100 backdrop-blur-md transition-transform active:scale-95"
        >
          <VolumeX className="h-4 w-4 text-amber-300" />
          <span>تشغيل الصوت</span>
        </button>
      ) : (
        <button
          type="button"
          data-testid={`toggle-mute-${post.id}`}
          onClick={(e) => {
            e.stopPropagation();
            handleMuteButton();
          }}
          aria-label={effectiveMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
          className="absolute bottom-2.5 right-2.5 z-10 flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-md transition-transform active:scale-95"
        >
          {effectiveMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5 text-amber-200" />}
        </button>
      )}
    </div>
  );
}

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
  soundBlocked,
  onSoundBlocked,
  onUnlockAudio,
  currentUser,
  onToggleMute,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onOpenGift,
  onEditPrivacy,
  onDeletePost,
  onReportPost,
  onVisitProfile,
}: {
  post: FeedPost;
  isActive: boolean;
  muted: boolean;
  soundBlocked: boolean;
  onSoundBlocked: () => void;
  onUnlockAudio: () => void;
  currentUser: UserProfile;
  onToggleMute: () => void;
  onToggleLike: (post: FeedPost) => void;
  onToggleSave: (post: FeedPost) => void;
  onOpenComments: (postId: string) => void;
  onOpenGift: (post: FeedPost) => void;
  onEditPrivacy: (post: FeedPost) => void;
  onDeletePost: (post: FeedPost) => void;
  onReportPost: (post: FeedPost) => void;
  onVisitProfile: (uid: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mutedRef = useRef(muted);
  const soundBlockedRef = useRef(soundBlocked);
  const isActiveRef = useRef(isActive);
  const pausedByTapRef = useRef(false);
  const playAttemptRef = useRef(0);

  const [pausedByTap, setPausedByTap] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [loadError, setLoadError] = useState(false);

  mutedRef.current = muted;
  soundBlockedRef.current = soundBlocked;
  isActiveRef.current = isActive;
  pausedByTapRef.current = pausedByTap;

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.setAttribute('webkit-playsinline', 'true');
    vid.setAttribute('playsinline', 'true');
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = muted || soundBlocked;
  }, [muted, soundBlocked]);

  const attemptPlay = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || !isActiveRef.current || pausedByTapRef.current) return;
    const attemptId = ++playAttemptRef.current;
    vid.muted = mutedRef.current || soundBlockedRef.current;
    try {
      await vid.play();
      if (playAttemptRef.current === attemptId) {
        setAutoplayBlocked(false);
        setLoadError(false);
      }
    } catch (err) {
      if (playAttemptRef.current !== attemptId || !isActiveRef.current || pausedByTapRef.current) {
        return;
      }
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'AbortError') return;
      if (!vid.muted && (name === 'NotAllowedError' || name === 'SecurityError')) {
        vid.muted = true;
        onSoundBlocked();
        try {
          await vid.play();
          if (playAttemptRef.current === attemptId) {
            setAutoplayBlocked(false);
          }
          return;
        } catch {
          // Even muted autoplay blocked
        }
      }
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setAutoplayBlocked(true);
      }
    }
  }, [onSoundBlocked]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isActive && !pausedByTap) {
      void attemptPlay();
      return;
    }
    playAttemptRef.current += 1;
    vid.pause();
    if (!isActive) {
      setPausedByTap(false);
      setAutoplayBlocked(false);
    }
  }, [isActive, pausedByTap, attemptPlay]);

  const effectiveMuted = muted || soundBlocked;

  const isMine = post.authorUid === currentUser.uid;
  const canDelete = isMine || Boolean(currentUser.isAdmin);
  const liked = Boolean(post.likedByMe ?? post.likeUids?.includes(currentUser.uid));
  const likesCount = post.likesCount ?? post.likeUids?.length ?? 0;
  const commentsCount = post.comments?.length ?? 0;

  const handleReelTap = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (loadError) {
      setLoadError(false);
      setAutoplayBlocked(false);
      vid.load();
      void attemptPlay();
      return;
    }
    if (autoplayBlocked || !isPlaying) {
      setPausedByTap(false);
      setAutoplayBlocked(false);
      vid.muted = muted;
      if (soundBlocked && !muted) onUnlockAudio();
      void vid.play().catch(() => {
        vid.muted = true;
        onSoundBlocked();
        void vid.play().catch(() => setAutoplayBlocked(true));
      });
      return;
    }
    if (soundBlocked && !muted) {
      onUnlockAudio();
      vid.muted = false;
      void vid.play().catch(() => {});
      return;
    }
    setPausedByTap(true);
    vid.pause();
  };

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
        muted={effectiveMuted}
        preload={isActive ? 'auto' : 'metadata'}
        onClick={handleReelTap}
        onPlaying={() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
          setLoadError(false);
        }}
        onPause={() => setIsPlaying(false)}
        onCanPlay={() => {
          if (isActiveRef.current && !pausedByTapRef.current && videoRef.current?.paused) {
            void attemptPlay();
          }
        }}
        onError={() => {
          setIsPlaying(false);
          setLoadError(true);
        }}
        className="h-full w-full cursor-pointer object-cover"
      />

      {loadError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-black/90 px-4 text-center">
          <AlertTriangle className="h-8 w-8 text-amber-300" />
          <p className="text-sm font-bold text-white">تعذر تشغيل الريلز حالياً</p>
          <button
            type="button"
            onClick={handleReelTap}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/20 px-4 text-xs font-extrabold text-amber-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {isActive && soundBlocked && !muted && !loadError && (
        <button
          type="button"
          onClick={() => {
            onUnlockAudio();
            if (videoRef.current) {
              videoRef.current.muted = false;
              void videoRef.current.play().catch(() => {});
            }
          }}
          className="absolute right-4 top-20 z-20 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300/70 bg-black/75 px-3.5 text-xs font-extrabold text-amber-100 backdrop-blur-md active:scale-95"
        >
          <VolumeX className="h-4 w-4 text-amber-300" />
          <span>تشغيل الصوت</span>
        </button>
      )}

      {!loadError && (pausedByTap || autoplayBlocked) && (
        <button
          type="button"
          onClick={handleReelTap}
          aria-label="تشغيل الريلز"
          className="absolute inset-0 z-10 flex items-center justify-center bg-black/20"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm">
            <Play className="h-8 w-8 fill-white pl-1" />
          </span>
        </button>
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
          onClick={() => onToggleSave(post)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md active:scale-90 transition-transform"
          aria-label={post.savedByMe ? 'إلغاء الحفظ' : 'حفظ'}
        >
          <Bookmark
            className={`h-4 w-4 ${post.savedByMe ? 'fill-amber-300 text-amber-300' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            if (soundBlocked && !muted) {
              onUnlockAudio();
              return;
            }
            onToggleMute();
          }}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md"
          aria-label={effectiveMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
        >
          {effectiveMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        {isMine && (
          <button
            type="button"
            onClick={() => onEditPrivacy(post)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-300/35 bg-black/45 text-amber-200 backdrop-blur-md"
            aria-label="الخصوصية"
          >
            <Lock className="h-4 w-4" />
          </button>
        )}

        {!isMine && (
          <button
            type="button"
            onClick={() => onReportPost(post)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-400/30 bg-black/45 text-rose-200 backdrop-blur-md"
            aria-label="الإبلاغ عن الريلز"
          >
            <Flag className="h-4 w-4" />
          </button>
        )}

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
  friends = [],
  onPostsChange,
  onStoriesChange,
  onUserUpdated,
  onVisitProfile,
  onShowToast,
  onRefresh,
  deepLinkPostId = null,
  deepLinkCommentId = null,
  deepLinkOpenComments = false,
  deepLinkStoryId = null,
  onDeepLinkConsumed,
}: SocialFeedViewProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [newsScopeFilter, setNewsScopeFilter] = useState<NewsScopeFilter>('all');
  const [expandedNewsIds, setExpandedNewsIds] = useState<Record<string, boolean>>({});
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const [savedPosts, setSavedPosts] = useState<FeedPost[] | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [composerTarget, setComposerTarget] = useState<ComposerTarget>('image');
  // Staged file from studio: user must explicitly tap "نعم، إضافة" before it is confirmed
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string>('');
  const [mediaConfirmed, setMediaConfirmed] = useState(false);
  const [videoAnalyzing, setVideoAnalyzing] = useState(false);
  const [stagedVideoDurationSec, setStagedVideoDurationSec] = useState<number | null>(null);
  const [stagedVideoSummary, setStagedVideoSummary] = useState<{
    originalDurationSec: number;
  } | null>(null);
  const fileCheckSeqRef = useRef(0);
  const [composerCaption, setComposerCaption] = useState('');
  const [composerVisibility, setComposerVisibility] = useState<FeedPostVisibility>('public');
  const [composerAllowedUids, setComposerAllowedUids] = useState<string[]>([]);
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerError, setComposerError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!showFilterMenu) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(ev.target as Node)) {
        setShowFilterMenu(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showFilterMenu]);

  const [deleteConfirmPost, setDeleteConfirmPost] = useState<FeedPost | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [privacyEditPost, setPrivacyEditPost] = useState<FeedPost | null>(null);
  const [privacyDraft, setPrivacyDraft] = useState<FeedPostVisibility>('public');
  const [privacyAllowedDraft, setPrivacyAllowedDraft] = useState<string[]>([]);
  const [privacyBusy, setPrivacyBusy] = useState(false);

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
  const [storyReplyDraft, setStoryReplyDraft] = useState('');
  const [storyInputFocused, setStoryInputFocused] = useState(false);
  const [storyReplyBusy, setStoryReplyBusy] = useState(false);
  const [storyLikeBusy, setStoryLikeBusy] = useState(false);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTargetRequest | null>(null);
  const deepLinkStartedLoadingRef = useRef<string | null>(null);
  const deepLinkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (deepLinkStoryId) {
      const idx = stories.findIndex((s) => s.id === deepLinkStoryId);
      if (idx >= 0) {
        setActiveStoryIndex(idx);
        setStoryProgress(0);
        onDeepLinkConsumed?.();
        return;
      }
      if (loading) {
        deepLinkStartedLoadingRef.current = `story:${deepLinkStoryId}`;
        return;
      }
      // Wait briefly for refreshFeed() to kick off before giving up
      if (deepLinkStartedLoadingRef.current !== `story:${deepLinkStoryId}`) {
        const t = window.setTimeout(() => {
          onDeepLinkConsumed?.();
        }, 1800);
        return () => window.clearTimeout(t);
      }
      onDeepLinkConsumed?.();
      return;
    }
    if (!deepLinkPostId) {
      deepLinkStartedLoadingRef.current = null;
      return;
    }
    const targetPost =
      posts.find((p) => p.id === deepLinkPostId) ??
      savedPosts?.find((p) => p.id === deepLinkPostId);
    if (!targetPost) {
      if (loading) {
        deepLinkStartedLoadingRef.current = `post:${deepLinkPostId}`;
        return;
      }
      // Give refreshFeed() a moment to start and return fresh posts before clearing the deep link
      if (deepLinkStartedLoadingRef.current !== `post:${deepLinkPostId}`) {
        if (deepLinkTimerRef.current) window.clearTimeout(deepLinkTimerRef.current);
        deepLinkTimerRef.current = window.setTimeout(() => {
          onDeepLinkConsumed?.();
        }, 2000);
        return () => {
          if (deepLinkTimerRef.current) {
            window.clearTimeout(deepLinkTimerRef.current);
            deepLinkTimerRef.current = null;
          }
        };
      }
      onDeepLinkConsumed?.();
      return;
    }

    if (deepLinkTimerRef.current) {
      window.clearTimeout(deepLinkTimerRef.current);
      deepLinkTimerRef.current = null;
    }
    deepLinkStartedLoadingRef.current = null;

    setFilter('all');
    if (targetPost.mediaKind === 'reel' || targetPost.mediaKind === 'video') {
      setActiveReelId(targetPost.id);
      setReelsViewerOpen(true);
    }
    if (deepLinkCommentId || deepLinkOpenComments) {
      setCommentPostId(targetPost.id);
      if (deepLinkCommentId) {
        setHighlightedCommentId(deepLinkCommentId);
        const t = window.setTimeout(() => {
          const el = document.querySelector(`[data-comment-id="${deepLinkCommentId}"]`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 380);
        onDeepLinkConsumed?.();
        return () => window.clearTimeout(t);
      }
    }
    onDeepLinkConsumed?.();
  }, [
    deepLinkPostId,
    deepLinkCommentId,
    deepLinkOpenComments,
    deepLinkStoryId,
    posts,
    savedPosts,
    stories,
    loading,
    onDeepLinkConsumed,
  ]);

  useEffect(() => {
    setStoryReplyDraft('');
    setStoryInputFocused(false);
  }, [activeStoryIndex]);

  // Full-screen swipeable reels/videos viewer + shared scroll autoplay audio state (Sound ON by default)
  const [reelsViewerOpen, setReelsViewerOpen] = useState(false);
  const [activeReelId, setActiveReelId] = useState<string | null>(null);
  const [reelsMuted, setReelsMuted] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [activeInlineVideoId, setActiveInlineVideoId] = useState<string | null>(null);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  const [newsSyncBusy, setNewsSyncBusy] = useState(false);
  const inlineRatiosRef = useRef<Record<string, number>>({});
  const reelsScrollRef = useRef<HTMLDivElement | null>(null);

  const handleSoundBlocked = useCallback(() => {
    setSoundBlocked(true);
  }, []);

  const handleUnlockAudio = useCallback(() => {
    setSoundBlocked(false);
    setReelsMuted(false);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      setIsTabVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Track which inline video/reel is currently centered in Moments scroll viewport
  useEffect(() => {
    if (reelsViewerOpen || activeStoryIndex !== null || !isTabVisible) {
      setActiveInlineVideoId(null);
      return;
    }

    let rafId = 0;

    const pickMostVisible = () => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-inline-video-id]');
      if (nodes.length === 0) {
        setActiveInlineVideoId(null);
        return;
      }

      const vh = window.innerHeight || document.documentElement.clientHeight;
      const topSafe = Math.min(80, vh * 0.12);
      const bottomSafe = vh - Math.min(90, vh * 0.14);
      const viewportCenter = (topSafe + bottomSafe) / 2;

      let bestId: string | null = null;
      let bestScore = -Infinity;

      nodes.forEach((el) => {
        const id = el.dataset.inlineVideoId;
        if (!id) return;
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0) return;

        const visibleTop = Math.max(rect.top, topSafe);
        const visibleBottom = Math.min(rect.bottom, bottomSafe);
        const visibleHeight = Math.max(0, visibleBottom - visibleTop);
        const ratio = visibleHeight / rect.height;
        const minNeeded = Math.min(160, rect.height * 0.35);

        if (visibleHeight < minNeeded && ratio < 0.35) return;

        const centerDist = Math.abs(rect.top + rect.height / 2 - viewportCenter);
        const score = ratio * 100 - centerDist * 0.08;
        if (score > bestScore) {
          bestScore = score;
          bestId = id;
        }
      });

      setActiveInlineVideoId((prev) => (prev === bestId ? prev : bestId));
    };

    const schedulePick = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        pickMostVisible();
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.inlineVideoId;
          if (!id) continue;
          if (entry.isIntersecting) {
            inlineRatiosRef.current[id] = entry.intersectionRatio;
          } else {
            delete inlineRatiosRef.current[id];
          }
        }
        schedulePick();
      },
      { threshold: [0, 0.15, 0.3, 0.5, 0.75, 1] }
    );

    const nodes = document.querySelectorAll<HTMLElement>('[data-inline-video-id]');
    nodes.forEach((el) => observer.observe(el));

    // Immediately pick any video already visible on screen (e.g. tab switch or initial load)
    schedulePick();

    window.addEventListener('scroll', schedulePick, { passive: true, capture: true });
    window.addEventListener('resize', schedulePick, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedulePick, true);
      window.removeEventListener('resize', schedulePick);
      observer.disconnect();
      inlineRatiosRef.current = {};
    };
  }, [posts, savedPosts, filter, newsScopeFilter, reelsViewerOpen, activeStoryIndex, isTabVisible]);

  const handleManualNewsSync = async () => {
    if (newsSyncBusy) return;
    setNewsSyncBusy(true);
    try {
      const res = await syncFeedNewsApi(currentUser.uid);
      if (res.added > 0) {
        onShowToast(`تم نشر ${res.added} خبر رياضي جديد`);
        onRefresh();
      } else {
        onShowToast('جميع الأخبار الرياضية الحالية محدّثة');
      }
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر تحديث الأخبار الرياضية حالياً');
    } finally {
      setNewsSyncBusy(false);
    }
  };

  const availableGifts = useMemo(
    () => giftCatalog.filter((g) => g.enabled !== false).sort((a, b) => a.price - b.price),
    [giftCatalog]
  );

  const reelAndVideoPosts = useMemo(
    () => posts.filter((p) => !p.isNews && (p.mediaKind === 'reel' || p.mediaKind === 'video')),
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
    if (!activeStory || giftTarget || storyInputFocused || storyReplyDraft.trim().length > 0 || storyReplyBusy) {
      return;
    }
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
  }, [activeStory, stories.length, giftTarget, storyInputFocused, storyReplyDraft, storyReplyBusy]);

  const loadSavedPosts = useCallback(async () => {
    setSavedLoading(true);
    try {
      const res = await fetchSavedFeedPostsApi(currentUser.uid);
      setSavedPosts(res.posts);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر تحميل المنشورات المحفوظة');
    } finally {
      setSavedLoading(false);
    }
  }, [currentUser.uid, onShowToast]);

  useEffect(() => {
    if (filter === 'saved') {
      void loadSavedPosts();
    }
  }, [filter, loadSavedPosts]);

  const filteredPosts = useMemo(() => {
    const sportsNewsOnly = (p: FeedPost) => Boolean(p.isNews) && p.newsScope === 'sports';
    if (filter === 'all') {
      // Keep user posts & reels prominent so news volume never crowds them out
      const userAndReels = posts.filter((p) => !p.isNews);
      const sportsNews = posts.filter(sportsNewsOnly);
      if (userAndReels.length === 0) {
        return sportsNews.slice(0, 6);
      }
      const maxNewsInMain = Math.min(4, Math.max(1, Math.floor(userAndReels.length / 3)));
      const mixed: FeedPost[] = [];
      let newsIdx = 0;
      for (let i = 0; i < userAndReels.length; i++) {
        mixed.push(userAndReels[i]);
        if ((i + 1) % 3 === 0 && newsIdx < maxNewsInMain && newsIdx < sportsNews.length) {
          mixed.push(sportsNews[newsIdx]);
          newsIdx += 1;
        }
      }
      if (newsIdx === 0 && sportsNews.length > 0 && userAndReels.length <= 2) {
        mixed.push(sportsNews[0]);
      }
      return mixed;
    }
    if (filter === 'news') {
      return posts.filter(sportsNewsOnly);
    }
    if (filter === 'image') {
      return posts.filter((p) => p.mediaKind === 'image' && !p.isNews && !p.isVideoSummary);
    }
    if (filter === 'video') {
      return posts.filter((p) => p.mediaKind === 'video' || Boolean(p.isVideoSummary));
    }
    if (filter === 'saved') {
      return savedPosts ?? posts.filter((p) => p.savedByMe);
    }
    return posts.filter((p) => !p.isNews && p.mediaKind === filter);
  }, [posts, filter, savedPosts]);

  const activeCommentPost = useMemo(() => {
    if (!commentPostId) return null;
    return (
      posts.find((p) => p.id === commentPostId) ??
      savedPosts?.find((p) => p.id === commentPostId) ??
      null
    );
  }, [commentPostId, posts, savedPosts]);

  const clearStagedMedia = useCallback(() => {
    fileCheckSeqRef.current += 1;
    setVideoAnalyzing(false);
    setStagedFile(null);
    setStagedVideoDurationSec(null);
    setStagedVideoSummary(null);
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
      setComposerVisibility('public');
      setComposerAllowedUids([]);
      clearStagedMedia();
      setShowComposer(true);
    },
    [clearStagedMedia]
  );

  const closeComposer = useCallback(() => {
    if (composerBusy) return;
    setShowComposer(false);
    setComposerCaption('');
    setComposerVisibility('public');
    setComposerAllowedUids([]);
    setComposerError('');
    clearStagedMedia();
  }, [composerBusy, clearStagedMedia]);

  const handleFileChange = async (file: File | null) => {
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
    if (isImage) {
      if (file.size > 6 * 1024 * 1024) {
        setComposerError('حجم الصورة يتجاوز الحد المسموح (6MB).');
        return;
      }
      setStagedVideoDurationSec(null);
      setStagedVideoSummary(null);
      setMediaConfirmed(false);
      setStagedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setStagedFile(file);
      return;
    }

    // Video inspection: allow larger local files so long videos can be detected & summarized instead of uploaded
    if (file.size > LONG_VIDEO_INSPECT_MAX_BYTES) {
      setComposerError('حجم ملف الفيديو كبير جداً للفحص على هذا الجهاز.');
      return;
    }

    const seq = ++fileCheckSeqRef.current;
    setVideoAnalyzing(true);
    setMediaConfirmed(false);
    setStagedFile(null);
    setStagedVideoDurationSec(null);
    setStagedVideoSummary(null);
    setStagedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });

    try {
      const duration = await probeVideoDuration(file);
      if (fileCheckSeqRef.current !== seq) return;

      if (duration !== null && duration > LONG_VIDEO_MAX_SECONDS) {
        // Automatically block publishing the full long video and generate a summary card instead
        const summaryFile = await generateVideoSummaryCard(file, duration);
        if (fileCheckSeqRef.current !== seq) return;

        const roundedDuration = Math.round(duration);
        setStagedVideoDurationSec(roundedDuration);
        setStagedVideoSummary({ originalDurationSec: roundedDuration });
        setComposerCaption((prev) =>
          prev.trim().length > 0 ? prev : buildDefaultVideoSummaryCaption(roundedDuration)
        );
        setStagedPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(summaryFile);
        });
        setStagedFile(summaryFile);
        onShowToast(
          `تم اكتشاف فيديو طويل (${formatVideoDuration(roundedDuration)}) — تم منع نشره كاملاً وإنشاء ملخص تلقائي له`
        );
        return;
      }

      if (file.size > 25 * 1024 * 1024) {
        setComposerError('حجم الفيديو القصير يتجاوز الحد المسموح (25MB).');
        return;
      }

      setStagedVideoDurationSec(duration !== null ? Math.round(duration) : null);
      setStagedVideoSummary(null);
      setStagedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setStagedFile(file);
    } catch (err) {
      if (fileCheckSeqRef.current !== seq) return;
      setComposerError(
        err instanceof Error ? err.message : 'تعذر تحليل الفيديو أو إنشاء الملخص.'
      );
    } finally {
      if (fileCheckSeqRef.current === seq) {
        setVideoAnalyzing(false);
      }
    }
  };

  const handlePublish = async () => {
    if (!stagedFile || !mediaConfirmed || composerBusy || videoAnalyzing) {
      setComposerError('يرجى اختيار الملف وتأكيد إضافته أولاً.');
      return;
    }
    setComposerBusy(true);
    setComposerError('');
    try {
      const isSummaryUpload = Boolean(stagedVideoSummary);
      const uploaded = await uploadFeedMediaApi(currentUser.uid, stagedFile);
      if (composerTarget === 'story') {
        const created = await createFeedStoryApi(currentUser.uid, {
          mediaKind: isSummaryUpload ? 'image' : uploaded.kind,
          mediaUrl: uploaded.url,
          caption: composerCaption.trim(),
          durationSec:
            !isSummaryUpload && uploaded.kind === 'video' && stagedVideoDurationSec !== null
              ? stagedVideoDurationSec
              : undefined,
          isVideoSummary: isSummaryUpload || undefined,
          originalVideoDurationSec: stagedVideoSummary?.originalDurationSec,
        });
        onStoriesChange((prev) =>
          prev.some((s) => s.id === created.story.id) ? prev : [created.story, ...prev]
        );
        onShowToast(
          isSummaryUpload
            ? 'تم منع نشر الفيديو الطويل ونُشر ملخصه في القصة'
            : 'تم نشر القصة بنجاح'
        );
      } else {
        const mediaKind: FeedMediaKind = isSummaryUpload
          ? 'image'
          : composerTarget === 'reel'
            ? 'reel'
            : uploaded.kind === 'video'
              ? 'video'
              : 'image';
        const created = await createFeedPostApi(currentUser.uid, {
          mediaKind,
          mediaUrl: uploaded.url,
          caption: composerCaption.trim(),
          visibility: composerVisibility,
          allowedUids: composerVisibility === 'selected_friends' ? composerAllowedUids : undefined,
          durationSec:
            !isSummaryUpload && (mediaKind === 'video' || mediaKind === 'reel') && stagedVideoDurationSec !== null
              ? stagedVideoDurationSec
              : undefined,
          isVideoSummary: isSummaryUpload || undefined,
          originalVideoDurationSec: stagedVideoSummary?.originalDurationSec,
        });
        onPostsChange((prev) =>
          prev.some((p) => p.id === created.post.id) ? prev : [created.post, ...prev]
        );
        onShowToast(
          isSummaryUpload
            ? 'تم منع نشر الفيديو الطويل ونُشر ملخصه فقط'
            : mediaKind === 'reel'
              ? 'تم نشر الريلز بنجاح'
              : mediaKind === 'video'
                ? 'تم نشر الفيديو بنجاح'
                : 'تم نشر الصورة بنجاح'
        );
      }
      setShowComposer(false);
      setComposerCaption('');
      setComposerVisibility('public');
      setComposerAllowedUids([]);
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
      setSavedPosts((prev) =>
        prev ? prev.map((p) => (p.id === post.id ? { ...res.post, savedByMe: p.savedByMe } : p)) : prev
      );
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر تحديث الإعجاب');
    }
  };

  const handleToggleSave = async (post: FeedPost) => {
    try {
      const res = await toggleSaveFeedPostApi(currentUser.uid, post.id);
      onPostsChange((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, savedByMe: res.saved } : p))
      );
      setSavedPosts((prev) => {
        if (!prev) return prev;
        if (!res.saved) return prev.filter((p) => p.id !== post.id);
        return prev.some((p) => p.id === post.id)
          ? prev.map((p) => (p.id === post.id ? { ...p, savedByMe: true } : p))
          : [{ ...post, savedByMe: true }, ...prev];
      });
      onShowToast(
        res.saved
          ? 'تم حفظ المنشور في المحفوظات بقسم اللحظات'
          : 'تمت إزالة المنشور من المحفوظات'
      );
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر تحديث الحفظ');
    }
  };

  const openPrivacyEditor = (post: FeedPost) => {
    setPrivacyEditPost(post);
    setPrivacyDraft(post.visibility || 'public');
    setPrivacyAllowedDraft(Array.isArray(post.allowedUids) ? post.allowedUids : []);
  };

  const handleSavePrivacy = async () => {
    if (!privacyEditPost || privacyBusy) return;
    if (privacyDraft === 'selected_friends' && privacyAllowedDraft.length === 0) {
      onShowToast('اختر صديقاً واحداً على الأقل أو اختر عام / الأصدقاء');
      return;
    }
    setPrivacyBusy(true);
    try {
      const res = await updateFeedPostPrivacyApi(currentUser.uid, privacyEditPost.id, {
        visibility: privacyDraft,
        allowedUids: privacyDraft === 'selected_friends' ? privacyAllowedDraft : undefined,
      });
      onPostsChange((prev) => prev.map((p) => (p.id === privacyEditPost.id ? res.post : p)));
      setSavedPosts((prev) =>
        prev ? prev.map((p) => (p.id === privacyEditPost.id ? res.post : p)) : prev
      );
      setPrivacyEditPost(null);
      onShowToast('تم تحديث خصوصية المنشور');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر تحديث الخصوصية');
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleDeletePost = (post: FeedPost) => {
    setDeleteConfirmPost(post);
  };

  const confirmDeletePost = async () => {
    if (!deleteConfirmPost || deleteBusy) return;
    const post = deleteConfirmPost;
    setDeleteBusy(true);
    try {
      await deleteFeedPostApi(currentUser.uid, post.id);
      onPostsChange((prev) => prev.filter((p) => p.id !== post.id));
      setSavedPosts((prev) => (prev ? prev.filter((p) => p.id !== post.id) : prev));
      if (activeReelId === post.id) {
        setActiveReelId(null);
      }
      setDeleteConfirmPost(null);
      onShowToast(
        post.mediaKind === 'reel'
          ? 'تم حذف الريلز'
          : post.mediaKind === 'video'
            ? 'تم حذف الفيديو'
            : 'تم حذف المنشور'
      );
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر حذف المنشور');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDeleteStory = async (story: FeedStory) => {
    try {
      await deleteFeedStoryApi(currentUser.uid, story.id);
      onStoriesChange((prev) => prev.filter((s) => s.id !== story.id));
      setActiveStoryIndex(null);
      onShowToast('تم حذف القصة');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'تعذر حذف القصة');
    }
  };

  const handleSendComment = async () => {
    if (!activeCommentPost || !commentDraft.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      const res = await addFeedCommentApi(currentUser.uid, activeCommentPost.id, commentDraft.trim());
      onPostsChange((prev) => prev.map((p) => (p.id === activeCommentPost.id ? res.post : p)));
      setSavedPosts((prev) =>
        prev ? prev.map((p) => (p.id === activeCommentPost.id ? res.post : p)) : prev
      );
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
      setSavedPosts((prev) => (prev ? prev.map((p) => (p.id === postId ? res.post : p)) : prev));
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
  const selectedGiftCurrency = selectedGift?.currency === 'gems' ? 'gems' : 'coins';
  const selectedTotalCost = selectedGift ? selectedGift.price * selectedQty : 0;
  const canAffordSelected =
    selectedGiftCurrency === 'gems'
      ? Math.max(0, Math.floor(Number(currentUser.gems) || 0)) >= selectedTotalCost
      : hasUserUnlimitedCoins(currentUser) || (Number(currentUser.coins) || 0) >= selectedTotalCost;

  const filterOptions: {
    key: string;
    label: string;
    filter: FeedFilter;
    newsScope?: NewsScopeFilter;
    icon: typeof Sparkles;
  }[] = [
    { key: 'all', label: 'الكل', filter: 'all', newsScope: 'all', icon: Sparkles },
    { key: 'reel', label: 'ريلز', filter: 'reel', icon: Clapperboard },
    { key: 'video', label: 'فيديو', filter: 'video', icon: Film },
    { key: 'image', label: 'صور', filter: 'image', icon: ImageIcon },
    { key: 'news_sports', label: 'أخبار الرياضة', filter: 'news', newsScope: 'sports', icon: Trophy },
    { key: 'saved', label: 'المحفوظات', filter: 'saved', icon: Bookmark },
  ];

  const activeFilterOption =
    filterOptions.find(
      (opt) =>
        opt.filter === filter &&
        (filter !== 'news' || opt.newsScope === newsScopeFilter)
    ) ?? filterOptions[0];

  return (
    <div className="space-y-4 pb-6" dir="rtl">
      {/* Header Row with Filter beside Publish */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-black text-amber-100">اللحظات والريلز</h1>
          <p className="text-[11px] font-semibold text-purple-200/75">
            شارك صورك وفيديوهاتك وقصصك وادعم المبدعين بالهدايا
          </p>
        </div>
        <div className="relative flex shrink-0 items-center gap-1.5" ref={filterMenuRef}>
          <button
            type="button"
            data-testid="feed-filter-trigger"
            aria-expanded={showFilterMenu}
            onClick={() => setShowFilterMenu((prev) => !prev)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold whitespace-nowrap transition-colors ${
              filter !== 'all'
                ? 'border-amber-300/65 bg-amber-400/20 text-amber-100'
                : 'border-amber-300/25 bg-[#180734]/85 text-purple-100 hover:border-amber-300/45 hover:text-amber-100'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" />
            <span>{filter === 'all' ? 'فلترة' : activeFilterOption.label}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showFilterMenu ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            type="button"
            data-testid="feed-create-btn"
            onClick={() => openComposer('image')}
            className="luxe-gold-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-black whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.8]" />
            <span>نشر</span>
          </button>

          {showFilterMenu && (
            <div
              data-testid="feed-filter-menu"
              className="absolute left-0 top-[calc(100%+6px)] z-30 w-52 overflow-hidden rounded-2xl border border-amber-300/35 bg-[#1a0936]/98 p-1.5 shadow-2xl backdrop-blur-md"
            >
              {filterOptions.map((opt) => {
                const Icon = opt.icon;
                const isSelected = activeFilterOption.key === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={`feed-filter-${opt.key}`}
                    onClick={() => {
                      setFilter(opt.filter);
                      if (opt.newsScope) setNewsScopeFilter(opt.newsScope);
                      setShowFilterMenu(false);
                      if (opt.filter === 'reel' && reelAndVideoPosts.length > 0) {
                        openReelsViewer(
                          reelAndVideoPosts.find((p) => p.mediaKind === 'reel')?.id ??
                            reelAndVideoPosts[0].id
                        );
                      }
                    }}
                    className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 text-right text-xs font-bold transition-colors ${
                      isSelected
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'text-purple-100 hover:bg-white/8 hover:text-amber-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className={`h-3.5 w-3.5 ${isSelected ? 'text-amber-300' : 'text-purple-200/80'}`} />
                      <span>{opt.label}</span>
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Stories Strip (frameless, no duration label) */}
      <section className="py-1">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-extrabold text-amber-200">القصص</span>
          <span className="text-[11px] font-semibold text-purple-200/70">
            {stories.length > 0 ? `${stories.length} نشطة` : 'لا توجد قصص بعد'}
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
            <span className="w-full truncate text-[10.5px] font-bold text-amber-100">قصتك</span>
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

      {filter === 'news' && currentUser.isAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={newsSyncBusy}
            onClick={() => void handleManualNewsSync()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-300/35 bg-[#1b0b36]/85 px-3 text-[11px] font-bold text-amber-200 transition-colors hover:bg-amber-400/15 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${newsSyncBusy ? 'animate-spin' : ''}`} />
            <span>{newsSyncBusy ? 'جاري التحديث...' : 'تحديث الأخبار الرياضية'}</span>
          </button>
        </div>
      )}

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
      {filter === 'saved' && savedLoading && filteredPosts.length === 0 ? (
        <div className="studio-panel flex flex-col items-center justify-center gap-3 rounded-2xl py-14 text-purple-100/80">
          <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
          <p className="text-xs font-bold">جاري تحميل المحفوظات...</p>
        </div>
      ) : loading && posts.length === 0 && filter !== 'saved' ? (
        <div className="studio-panel flex flex-col items-center justify-center gap-3 rounded-2xl py-14 text-purple-100/80">
          <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
          <p className="text-xs font-bold">جاري تحميل المنشورات...</p>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="studio-panel flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 text-amber-300">
            {filter === 'saved' ? (
              <Bookmark className="h-7 w-7" />
            ) : (
              <Camera className="h-7 w-7" />
            )}
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-black text-amber-100">
              {filter === 'saved'
                ? 'لا توجد منشورات محفوظة بعد'
                : filter === 'all'
                  ? 'لا توجد منشورات حتى الآن'
                  : 'لا يوجد محتوى في هذا القسم بعد'}
            </h2>
            <p className="text-xs text-purple-200/75">
              {filter === 'saved'
                ? 'اضغط على أيقونة الحفظ على أي صورة أو ريلز أو فيديو لتظهر هنا.'
                : 'كن أول من يشارك صورة أو ريلز أو فيديو مع مجتمع صوتنا.'}
            </p>
          </div>
          {filter === 'saved' ? (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="luxe-gold-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-black"
            >
              <Sparkles className="h-4 w-4" />
              <span>استكشف اللحظات</span>
            </button>
          ) : (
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
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const isNews = Boolean(post.isNews);
            const isMine = !isNews && post.authorUid === currentUser.uid;
            const canDelete = isMine || Boolean(currentUser.isAdmin);
            const liked = Boolean(post.likedByMe ?? post.likeUids?.includes(currentUser.uid));
            const likesCount = post.likesCount ?? post.likeUids?.length ?? 0;
            const commentsCount = post.comments?.length ?? 0;
            const isVideo = !isNews && (post.mediaKind === 'reel' || post.mediaKind === 'video');

            return (
              <article
                key={post.id}
                data-testid={isNews ? `news-post-${post.id}` : undefined}
                className="studio-panel overflow-hidden rounded-2xl border border-amber-300/20"
              >
                {/* Author Header */}
                <div
                  className={`flex items-center justify-between gap-2 ${
                    isNews ? 'px-3 pt-2.5 pb-1' : 'px-3.5 py-2.5'
                  }`}
                >
                  {isNews ? (
                    <div className="flex min-w-0 items-center gap-2 text-right">
                      <img
                        src={post.authorAvatar}
                        alt={post.authorName}
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-full border border-amber-300/45 bg-[#190933] object-cover"
                      />
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px]">
                        <span className="truncate font-black text-amber-100">
                          {post.authorName}
                        </span>
                        {post.authorVerifyBadge && (
                          <UserVerifyBadge badgeId={post.authorVerifyBadge} size="sm" />
                        )}
                        <span aria-hidden="true" className="text-purple-200/45">·</span>
                        <span
                          className={
                            post.newsScope === 'iraq'
                              ? 'font-extrabold text-emerald-300'
                              : post.newsScope === 'sports'
                                ? 'font-extrabold text-amber-300'
                                : 'font-extrabold text-sky-300'
                          }
                        >
                          {post.newsScope === 'iraq'
                            ? 'العراق'
                            : post.newsScope === 'sports'
                              ? 'رياضة'
                              : 'عالمي'}
                        </span>
                        {post.newsSourceName && (
                          <>
                            <span aria-hidden="true" className="text-purple-200/45">·</span>
                            <span className="truncate font-medium text-purple-200/75">
                              {post.newsSourceName}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-purple-200/45">·</span>
                        <span className="font-medium text-purple-200/65">
                          {formatRelativeTime(post.createdAt)}
                        </span>
                      </div>
                    </div>
                  ) : (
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
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-purple-200/70">
                          <span>{formatRelativeTime(post.createdAt)}</span>
                          <span>•</span>
                          <span className={post.isVideoSummary ? 'font-extrabold text-amber-300' : undefined}>
                            {post.isVideoSummary
                              ? `ملخص فيديو${post.originalVideoDurationSec ? ` · ${formatVideoDuration(post.originalVideoDurationSec)}` : ''}`
                              : post.mediaKind === 'reel'
                                ? 'ريلز'
                                : post.mediaKind === 'video'
                                  ? 'فيديو'
                                  : 'صورة'}
                          </span>
                          <span>•</span>
                          {(() => {
                            const visMeta = getVisibilityMeta(post.visibility);
                            const VisIcon = visMeta.Icon;
                            return (
                              <span className="inline-flex items-center gap-0.5 text-amber-200/80">
                                <VisIcon className="h-3 w-3" />
                                {visMeta.label}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    </button>
                  )}

                  <div className="flex shrink-0 items-center gap-1">
                    {!isNews && post.giftsTotal > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-200">
                        <Gift className="h-3 w-3" />
                        {post.giftsTotal.toLocaleString('en-US')}
                      </span>
                    )}
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => openPrivacyEditor(post)}
                        aria-label="تعديل خصوصية المنشور"
                        title="الخصوصية"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-amber-200/80 transition-colors hover:bg-amber-400/15 hover:text-amber-200"
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {!isMine && !isNews && (
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            targetType: post.mediaKind === 'reel' ? 'reel' : 'post',
                            targetId: post.id,
                            targetUid: post.authorUid,
                            targetName: post.authorName,
                            targetLabel:
                              post.mediaKind === 'reel'
                                ? `ريلز من ${post.authorName}`
                                : `منشور من ${post.authorName}`,
                            evidence: {
                              mediaUrl: post.mediaUrl,
                              mediaKind:
                                post.mediaKind === 'reel' || post.mediaKind === 'video'
                                  ? 'video'
                                  : 'image',
                              caption: post.caption,
                            },
                          })
                        }
                        aria-label="الإبلاغ عن المنشور"
                        title="إبلاغ"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-purple-200/70 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post)}
                        aria-label="حذف المنشور"
                        className="flex h-8 w-8 items-center justify-center rounded-full text-purple-200/70 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Compact Horizontal News Body OR Standard Post Media + Caption */}
                {isNews ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedNewsIds((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                    }
                    className="group flex w-full items-start gap-2.5 px-3 pt-1 pb-2 text-right transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      {post.newsTitle && (
                        <h3
                          className={`text-[13px] font-black leading-snug text-amber-50 transition-all ${
                            expandedNewsIds[post.id] ? '' : 'line-clamp-2'
                          }`}
                        >
                          {post.newsTitle}
                        </h3>
                      )}
                      {post.caption && (
                        <p
                          className={`text-[11.5px] leading-relaxed text-purple-100/80 transition-all ${
                            expandedNewsIds[post.id] ? '' : 'line-clamp-2'
                          }`}
                        >
                          {post.caption}
                        </p>
                      )}
                      {post.caption && post.caption.length > 90 && (
                        <span className="inline-block text-[10px] font-extrabold text-amber-300/90">
                          {expandedNewsIds[post.id] ? 'عرض أقل' : 'عرض المزيد'}
                        </span>
                      )}
                    </div>
                    <NewsMediaCard post={post} />
                  </button>
                ) : (
                  <>
                    {!isVideo ? (
                      <div className="relative max-h-[420px] w-full overflow-hidden bg-[#100422]">
                        <img
                          src={post.mediaUrl}
                          alt={post.caption || 'منشور'}
                          loading="lazy"
                          className="h-full max-h-[420px] w-full object-cover"
                        />
                      </div>
                    ) : (
                      <FeedVideoPlayer
                        post={post}
                        isActive={activeInlineVideoId === post.id}
                        muted={reelsMuted}
                        soundBlocked={soundBlocked}
                        onSoundBlocked={handleSoundBlocked}
                        onToggleMute={() => setReelsMuted((m) => !m)}
                        onUnlockAudio={handleUnlockAudio}
                        onOpenReels={() => openReelsViewer(post.id)}
                      />
                    )}

                    {post.caption && (
                      <p className="px-3.5 pt-2.5 text-xs leading-relaxed text-purple-50 whitespace-pre-line">
                        {post.caption}
                      </p>
                    )}
                  </>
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

                    <button
                      type="button"
                      data-testid={`save-post-${post.id}`}
                      onClick={() => void handleToggleSave(post)}
                      aria-label={post.savedByMe ? 'إزالة من المحفوظات' : 'حفظ المنشور'}
                      className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-xs font-extrabold transition-all active:scale-95 ${
                        post.savedByMe
                          ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                          : 'border-white/10 bg-white/5 text-purple-100 hover:bg-white/10'
                      }`}
                    >
                      <Bookmark
                        className={`h-4 w-4 ${post.savedByMe ? 'fill-amber-300 text-amber-300' : ''}`}
                      />
                    </button>
                  </div>

                  {!isMine && !isNews && (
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
                  isActive={activeReelId === post.id && !commentPostId && !giftTarget && isTabVisible}
                  muted={reelsMuted}
                  soundBlocked={soundBlocked}
                  onSoundBlocked={handleSoundBlocked}
                  onUnlockAudio={handleUnlockAudio}
                  currentUser={currentUser}
                  onToggleMute={() => setReelsMuted((m) => !m)}
                  onToggleLike={(p) => void handleToggleLike(p)}
                  onToggleSave={(p) => void handleToggleSave(p)}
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
                  onEditPrivacy={(p) => openPrivacyEditor(p)}
                  onDeletePost={(p) => handleDeletePost(p)}
                  onReportPost={(p) =>
                    setReportTarget({
                      targetType: 'reel',
                      targetId: p.id,
                      targetUid: p.authorUid,
                      targetName: p.authorName,
                      targetLabel: `ريلز من ${p.authorName}`,
                      evidence: {
                        mediaUrl: p.mediaUrl,
                        mediaKind: 'video',
                        caption: p.caption,
                      },
                    })
                  }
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
                    { id: 'story', label: 'قصة', icon: Sparkles },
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
                onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
              />

              {videoAnalyzing ? (
                <div className="flex min-h-[150px] w-full flex-col items-center justify-center gap-2.5 rounded-2xl border border-amber-300/35 bg-purple-950/55 p-5 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
                  <span className="text-xs font-extrabold text-amber-100">
                    جاري فحص مدة الفيديو وإنشاء الملخص عند الحاجة...
                  </span>
                  <span className="text-[11px] text-purple-200/75">
                    الفيديوهات الأطول من دقيقة يُمنع نشرها كاملة ويُنشر ملخصها فقط
                  </span>
                </div>
              ) : stagedPreviewUrl && stagedFile ? (
                <div className="space-y-3">
                  {stagedVideoSummary && (
                    <div
                      data-testid="long-video-blocked-notice"
                      className="flex items-start gap-2 rounded-2xl border border-amber-300/50 bg-amber-500/15 px-3 py-2.5 text-right text-[11px] font-bold leading-relaxed text-amber-100"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <span>
                        تم اكتشاف فيديو طويل ({formatVideoDuration(stagedVideoSummary.originalDurationSec)}) — تم منع نشره كاملاً وتحويله تلقائياً إلى ملخص فقط.
                      </span>
                    </div>
                  )}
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
                        alt={stagedVideoSummary ? 'ملخص الفيديو الطويل' : 'معاينة الملف المختار'}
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
                        {stagedVideoSummary
                          ? 'هل تريد نشر ملخص هذا الفيديو الطويل فقط؟'
                          : `هل تريد إضافة هذا الملف إلى ${
                              composerTarget === 'story'
                                ? 'القصة'
                                : composerTarget === 'reel'
                                  ? 'الريلز'
                                  : composerTarget === 'video'
                                    ? 'الفيديو'
                                    : 'المنشور'
                            }؟`}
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
                          : 'تحديد صورة أو فيديو للقصة'}
                  </span>
                  <span className="text-[11px] text-purple-200/70">
                    {composerTarget === 'image'
                      ? 'سيُطلب منك تأكيد «نعم» قبل الإضافة'
                      : 'الفيديو الأطول من دقيقة يُمنع نشره كاملاً ويُحوّل تلقائياً إلى ملخص فقط'}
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

                  {composerTarget !== 'story' && (
                    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-3">
                      <span className="block text-xs font-bold text-amber-200">خصوصية النشر</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'public', label: 'عام', Icon: Globe },
                            { id: 'friends', label: 'الأصدقاء', Icon: Users },
                            { id: 'selected_friends', label: 'أشخاص محددون', Icon: Lock },
                          ] as const
                        ).map(({ id, label, Icon }) => {
                          const active = composerVisibility === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setComposerVisibility(id)}
                              className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-extrabold transition-all ${
                                active
                                  ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                                  : 'border-white/10 bg-white/5 text-purple-100/75'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {composerVisibility === 'selected_friends' && (
                        <div className="max-h-[140px] space-y-1.5 overflow-y-auto pt-1">
                          {friends.length === 0 ? (
                            <p className="text-[11px] text-purple-200/70">
                              لا يوجد أصدقاء مضافون بعد لتحديدهم.
                            </p>
                          ) : (
                            friends.map((fr) => {
                              const checked = composerAllowedUids.includes(fr.uid);
                              return (
                                <button
                                  key={fr.uid}
                                  type="button"
                                  onClick={() =>
                                    setComposerAllowedUids((prev) =>
                                      prev.includes(fr.uid)
                                        ? prev.filter((id) => id !== fr.uid)
                                        : [...prev, fr.uid]
                                    )
                                  }
                                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-right text-xs transition-colors ${
                                    checked
                                      ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
                                      : 'border-white/10 bg-white/5 text-purple-100/85'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    {fr.avatarUrl ? (
                                      <img
                                        src={fr.avatarUrl}
                                        alt={fr.displayName}
                                        className="h-6 w-6 rounded-full object-cover"
                                      />
                                    ) : (
                                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-800 text-[10px] font-bold">
                                        {fr.displayName.slice(0, 1)}
                                      </span>
                                    )}
                                    <span className="truncate font-bold">{fr.displayName}</span>
                                  </div>
                                  <span
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                      checked
                                        ? 'border-amber-300 bg-amber-400 text-[#2b1202]'
                                        : 'border-white/25'
                                    }`}
                                  >
                                    {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="feed-publish-btn"
                    disabled={
                      composerBusy ||
                      (composerTarget !== 'story' &&
                        composerVisibility === 'selected_friends' &&
                        composerAllowedUids.length === 0)
                    }
                    onClick={() => void handlePublish()}
                    className="luxe-gold-btn flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-black disabled:opacity-50"
                  >
                    {composerBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>جاري الرفع والنشر...</span>
                      </>
                    ) : (
                      <span>{composerTarget === 'story' ? 'نشر القصة' : 'نشر الآن'}</span>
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
                      data-comment-id={cmt.id}
                      className={`flex items-start gap-2.5 rounded-2xl border p-3 transition-colors ${
                        highlightedCommentId === cmt.id
                          ? 'border-amber-300/80 bg-amber-400/15 shadow-[0_0_16px_rgba(251,191,36,0.25)]'
                          : 'border-white/10 bg-white/5'
                      }`}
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
                          <div className="flex items-center gap-1.5">
                            {cmt.authorUid !== currentUser.uid && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReportTarget({
                                    targetType: 'comment',
                                    targetId: cmt.id,
                                    targetUid: cmt.authorUid,
                                    targetName: cmt.authorName,
                                    targetLabel: `تعليق من ${cmt.authorName}`,
                                    evidence: {
                                      reportedText: cmt.text,
                                      parentPostId: activeCommentPost.id,
                                      commentId: cmt.id,
                                      mediaUrl: activeCommentPost.mediaUrl,
                                      mediaKind:
                                        activeCommentPost.mediaKind === 'reel' ||
                                        activeCommentPost.mediaKind === 'video'
                                          ? 'video'
                                          : 'image',
                                    },
                                  })
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-purple-300/70 hover:bg-rose-500/15 hover:text-rose-300"
                                aria-label="الإبلاغ عن التعليق"
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDel && (
                              <button
                                type="button"
                                data-testid={`delete-comment-${cmt.id}`}
                                onClick={() => void handleDeleteComment(activeCommentPost.id, cmt.id)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/25"
                                aria-label="حذف التعليق"
                                title="حذف التعليق"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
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
                  {selectedGiftCurrency === 'gems' ? (
                    <>
                      <Gem className="h-3 w-3 text-teal-300" />
                      <span className="text-teal-200">
                        رصيد الجواهر: {Math.max(0, Math.floor(Number(currentUser.gems) || 0)).toLocaleString('en-US')}
                      </span>
                    </>
                  ) : (
                    <>
                      <Coins className="h-3 w-3" />
                      <span>رصيدك: {formatUserCoins(currentUser, { withLabel: true })}</span>
                    </>
                  )}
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
                    <span
                      className={`font-mono-num inline-flex items-center gap-0.5 text-[10px] font-bold ${
                        gift.currency === 'gems' ? 'text-teal-300' : 'text-amber-300'
                      }`}
                    >
                      {gift.currency === 'gems' ? (
                        <Gem className="h-2.5 w-2.5" />
                      ) : (
                        <Coins className="h-2.5 w-2.5" />
                      )}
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
                      إرسال ({selectedTotalCost.toLocaleString('en-US')}{' '}
                      {selectedGiftCurrency === 'gems' ? 'جوهرة' : 'ذهب'})
                    </span>
                  </>
                )}
              </button>
              <p className="text-center text-[10px] text-slate-300/80">
                يحصل المستلم على ÷3 من قيمة الهدية بنفس العملة (
                {Math.floor(selectedTotalCost / 3).toLocaleString('en-US')}{' '}
                {selectedGiftCurrency === 'gems' ? 'جوهرة' : 'ذهب'})
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==================== FULL-SCREEN STORY VIEWER ==================== */}
      {activeStory && (
        <div
          data-testid="story-viewer-modal"
          className="fixed inset-0 z-[55] flex h-[100dvh] items-center justify-center bg-black/95"
        >
          <div className="relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#0c031b]">
            <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))]">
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

            <div className="absolute inset-x-0 top-[max(1.25rem,calc(env(safe-area-inset-top)+0.95rem))] z-20 flex items-center justify-between gap-2 px-3">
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
                    aria-label="حذف القصة"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-rose-300 backdrop-blur-sm"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveStoryIndex(null)}
                  aria-label="إغلاق القصة"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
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
                  alt={activeStory.caption || 'قصة'}
                  decoding="async"
                  className="max-h-full w-full object-contain"
                />
              )}

              {(activeStoryIndex ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveStoryIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev))
                  }
                  aria-label="القصة السابقة"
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
                  aria-label="القصة التالية"
                  className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
            </div>

            <div
              data-testid="story-viewer-bottom-bar"
              className="relative z-30 shrink-0 space-y-2 bg-gradient-to-t from-black via-black/85 to-black/15 px-3.5 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]"
            >
              {activeStory.caption && (
                <p className="text-xs font-semibold leading-relaxed text-white drop-shadow">
                  {activeStory.caption}
                </p>
              )}
              <div className="flex items-center gap-2">
                {activeStory.authorUid !== currentUser.uid ? (
                  <form
                    className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-white/25 bg-black/55 px-3 py-1 backdrop-blur-md"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const text = storyReplyDraft.trim();
                      if (!text || storyReplyBusy) return;
                      setStoryReplyBusy(true);
                      try {
                        await replyFeedStoryApi(currentUser.uid, activeStory.id, text);
                        setStoryReplyDraft('');
                        onShowToast('تم إرسال تعليقك إلى دردشة صاحب القصة');
                      } catch (err) {
                        onShowToast(err instanceof Error ? err.message : 'تعذر إرسال التعليق');
                      } finally {
                        setStoryReplyBusy(false);
                      }
                    }}
                  >
                    <input
                      type="text"
                      value={storyReplyDraft}
                      onFocus={() => setStoryInputFocused(true)}
                      onBlur={() => setStoryInputFocused(false)}
                      onChange={(e) => setStoryReplyDraft(e.target.value)}
                      maxLength={320}
                      placeholder="اكتب تعليقاً يصل لدردشته..."
                      data-testid="story-reply-input"
                      className="min-h-[38px] min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-white/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!storyReplyDraft.trim() || storyReplyBusy}
                      aria-label="إرسال تعليق على القصة"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#281202] disabled:opacity-45"
                    >
                      {storyReplyBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </form>
                ) : (
                  <div className="flex min-h-[42px] min-w-0 flex-1 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 text-[11px] font-bold text-white/90 backdrop-blur-md">
                    <MessageCircle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate">قصتك — تصل تعليقات الأصدقاء للدردشة</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={storyLikeBusy}
                  data-testid="story-like-btn"
                  aria-label="إعجاب بالقصة"
                  onClick={async () => {
                    if (storyLikeBusy) return;
                    setStoryLikeBusy(true);
                    try {
                      const res = await toggleFeedStoryLikeApi(currentUser.uid, activeStory.id);
                      onStoriesChange((prev) =>
                        prev.map((s) => (s.id === res.story.id ? res.story : s))
                      );
                    } catch (err) {
                      onShowToast(err instanceof Error ? err.message : 'تعذر التفاعل');
                    } finally {
                      setStoryLikeBusy(false);
                    }
                  }}
                  className={`inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-black backdrop-blur-md transition-transform active:scale-95 ${
                    activeStory.likedByMe || activeStory.likeUids?.includes(currentUser.uid)
                      ? 'border-rose-400/80 bg-rose-500/30 text-rose-100'
                      : 'border-white/25 bg-black/50 text-white'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${
                      activeStory.likedByMe || activeStory.likeUids?.includes(currentUser.uid)
                        ? 'fill-rose-400 text-rose-400'
                        : ''
                    }`}
                  />
                  <span className="font-mono-num">
                    {activeStory.likesCount ?? activeStory.likeUids?.length ?? 0}
                  </span>
                </button>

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
                    className="luxe-gold-btn inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-full px-3 text-xs font-black"
                  >
                    <Gift className="h-4 w-4" />
                    <span>هدية</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== DELETE CONFIRMATION MODAL ==================== */}
      {deleteConfirmPost && (
        <div
          data-testid="feed-delete-confirm-modal"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[360px] rounded-3xl border border-rose-400/45 bg-gradient-to-b from-[#2b1156] to-[#14072b] p-5 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/20 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-black text-amber-100">
              تأكيد حذف{' '}
              {deleteConfirmPost.mediaKind === 'reel'
                ? 'الريلز'
                : deleteConfirmPost.mediaKind === 'video'
                  ? 'الفيديو'
                  : 'المنشور'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-purple-100/85">
              تنبيه: سيتم حذف هذا{' '}
              {deleteConfirmPost.mediaKind === 'reel'
                ? 'الريلز'
                : deleteConfirmPost.mediaKind === 'video'
                  ? 'الفيديو'
                  : 'المنشور'}{' '}
              نهائياً مع جميع تعليقاته وإعجاباته ولا يمكن التراجع عن ذلك. هل تريد المتابعة؟
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void confirmDeletePost()}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-black text-white transition-colors hover:bg-rose-500 disabled:opacity-50"
              >
                {deleteBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>نعم، حذف</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteConfirmPost(null)}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-purple-100 hover:bg-white/15"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EDIT PRIVACY MODAL ==================== */}
      {privacyEditPost && (
        <div
          data-testid="feed-privacy-modal"
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="w-full max-w-[400px] rounded-t-3xl border border-amber-300/40 bg-gradient-to-b from-[#2b1156] to-[#14072b] p-4 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <h3 className="font-display text-sm font-black text-amber-100">
                تعديل خصوصية المنشور
              </h3>
              <button
                type="button"
                onClick={() => setPrivacyEditPost(null)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'public', label: 'عام', Icon: Globe },
                  { id: 'friends', label: 'الأصدقاء', Icon: Users },
                  { id: 'selected_friends', label: 'أشخاص محددون', Icon: Lock },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = privacyDraft === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPrivacyDraft(id)}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10.5px] font-extrabold transition-all ${
                      active
                        ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                        : 'border-white/10 bg-white/5 text-purple-100/75'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {privacyDraft === 'selected_friends' && (
              <div className="mt-3 max-h-[180px] space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/20 p-2.5">
                {friends.length === 0 ? (
                  <p className="text-center text-[11px] text-purple-200/70">
                    لا يوجد أصدقاء مضافون لتحديدهم.
                  </p>
                ) : (
                  friends.map((fr) => {
                    const checked = privacyAllowedDraft.includes(fr.uid);
                    return (
                      <button
                        key={fr.uid}
                        type="button"
                        onClick={() =>
                          setPrivacyAllowedDraft((prev) =>
                            prev.includes(fr.uid)
                              ? prev.filter((id) => id !== fr.uid)
                              : [...prev, fr.uid]
                          )
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-right text-xs transition-colors ${
                          checked
                            ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
                            : 'border-white/10 bg-white/5 text-purple-100/85'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {fr.avatarUrl ? (
                            <img
                              src={fr.avatarUrl}
                              alt={fr.displayName}
                              className="h-6 w-6 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-800 text-[10px] font-bold">
                              {fr.displayName.slice(0, 1)}
                            </span>
                          )}
                          <span className="truncate font-bold">{fr.displayName}</span>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-amber-300 bg-amber-400 text-[#2b1202]'
                              : 'border-white/25'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            <button
              type="button"
              disabled={privacyBusy}
              onClick={() => void handleSavePrivacy()}
              className="luxe-gold-btn mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-sm font-black disabled:opacity-50"
            >
              {privacyBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>حفظ الخصوصية</span>}
            </button>
          </div>
        </div>
      )}

      <ReportContentModal
        reporterUid={currentUser.uid}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(msg) => onShowToast(msg)}
      />
    </div>
  );
}
