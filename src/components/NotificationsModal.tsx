import {
  Bell,
  CheckCheck,
  Gift,
  Headphones,
  MessageCircle,
  Mic,
  Shield,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { AppNotification } from '../types';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkRead: (notifId?: string) => Promise<void>;
  onOpenRoom: (roomId: string) => void;
  onSelectNotification?: (notification: AppNotification) => void;
}

export function NotificationsModal({
  isOpen,
  onClose,
  notifications,
  onMarkRead,
  onOpenRoom,
  onSelectNotification,
}: NotificationsModalProps) {
  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const isLegacyFeedInteraction = (n: AppNotification) =>
    Boolean(n.title && /^(علّق|علق|أُعجب|اعجب)/.test(n.title.trim())) &&
    !n.title.includes('قصتك');

  const isMatchVotingNotif = (n: AppNotification) =>
    Boolean(n.matchId || n.targetTab === 'voting' || (n.title && n.title.includes('المباراة')));

  const isFriendNotif = (n: AppNotification) =>
    Boolean(
      n.type === 'friend_joined' ||
        (n.title && (n.title.includes('صداقة') || n.title.includes('الصداقة')))
    );

  const isDirectMessageNotif = (n: AppNotification) =>
    n.type === 'message' &&
    Boolean(n.fromUid) &&
    !n.postId &&
    !n.commentId &&
    !n.roomId &&
    !n.matchId &&
    n.targetTab !== 'feed' &&
    n.targetTab !== 'voting' &&
    n.targetTab !== 'games' &&
    !isLegacyFeedInteraction(n) &&
    !(n.storyId && n.title && n.title.includes('أُعجب'));

  const renderIcon = (n: AppNotification) => {
    if (n.postId || n.commentId || isLegacyFeedInteraction(n)) {
      return <MessageCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />;
    }
    if (isMatchVotingNotif(n)) {
      return <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />;
    }
    switch (n.type) {
      case 'gift':
        return <Gift className="h-4 w-4 text-amber-300" aria-hidden="true" />;
      case 'message':
        return <MessageCircle className="h-4 w-4 text-sky-300" aria-hidden="true" />;
      case 'mic_accepted':
        return <Mic className="h-4 w-4 text-emerald-300" aria-hidden="true" />;
      case 'moderator_assigned':
        return <Shield className="h-4 w-4 text-violet-300" aria-hidden="true" />;
      case 'favorite_live':
      case 'invite':
        return <Headphones className="h-4 w-4 text-amber-300" aria-hidden="true" />;
      default:
        return <Sparkles className="h-4 w-4 text-violet-300" aria-hidden="true" />;
    }
  };

  const getActionHint = (n: AppNotification): string | null => {
    if (n.commentId) return 'اضغط للانتقال إلى التعليق ←';
    if (n.postId && n.type === 'gift') return 'اضغط لعرض المنشور ←';
    if (n.postId) return 'اضغط لعرض المنشور/الفيديو ←';
    if (isLegacyFeedInteraction(n)) return 'اضغط لعرض اللحظات ←';
    if (n.storyId && n.title && n.title.includes('أُعجب')) return 'اضغط لعرض القصة ←';
    if (n.storyId) return 'اضغط لفتح تعليق القصة في الدردشة ←';
    if (n.roomId) return 'اضغط للدخول إلى الغرفة ←';
    if (isMatchVotingNotif(n)) return 'اضغط لعرض مباريات التصويت ←';
    if (isFriendNotif(n)) return 'اضغط لفتح قسم الأصدقاء ←';
    if (isDirectMessageNotif(n)) return 'اضغط لفتح الدردشة ←';
    if (n.targetTab === 'games' || n.gameId) return 'اضغط لفتح الألعاب ←';
    if (n.type === 'gift') return 'اضغط لعرض الهدايا في ملفك ←';
    return null;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مركز الإشعارات"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="studio-panel w-full max-w-[430px] rounded-t-3xl md:rounded-3xl p-4 max-h-[84vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        data-testid="notifications-modal"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-white">الإشعارات</h2>
            {unreadCount > 0 && (
              <span className="font-mono-num rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#080612]">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void onMarkRead()}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-amber-300/25 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-200"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>قراءة الكل</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق الإشعارات"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-300"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {notifications.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              لا توجد إشعارات جديدة حالياً.
            </p>
          ) : (
            notifications.map((n) => {
              const hint = getActionHint(n);
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.isRead) void onMarkRead(n.id);
                    if (onSelectNotification) {
                      onClose();
                      onSelectNotification(n);
                      return;
                    }
                    if (n.roomId) {
                      onClose();
                      onOpenRoom(n.roomId);
                    }
                  }}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-right transition-colors ${
                    n.isRead
                      ? 'border-white/10 bg-[#141028] text-slate-300'
                      : 'border-amber-300/40 bg-gradient-to-l from-amber-500/14 via-violet-500/10 to-[#181334] text-white'
                  }`}
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0A0817] border border-white/10">
                    {renderIcon(n)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold">{n.title}</p>
                      {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{n.body}</p>
                    {hint && (
                      <span className="mt-1.5 inline-block text-[10px] font-bold text-amber-300">
                        {hint}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
