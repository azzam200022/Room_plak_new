import { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Clapperboard,
  Film,
  Loader2,
  MessageSquare,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  fetchAdminReportDetailsApi,
  type AdminReportDetailsResponse,
} from '../services/apiClient';
import type { ModerationReportTargetType } from '../types';

const TARGET_LABEL: Record<ModerationReportTargetType, string> = {
  user: 'حساب عضو',
  room: 'غرفة صوتية',
  room_cover: 'صورة غلاف الغرفة',
  message: 'رسالة دردشة غرفة',
  room_image: 'صورة في الغرفة',
  dm_message: 'رسالة خاصة',
  post: 'منشور / صورة',
  reel: 'ريلز / فيديو',
  comment: 'تعليق',
};

const DURATION_OPTIONS = [
  { label: 'ساعة واحدة', hours: 1 },
  { label: '6 ساعات', hours: 6 },
  { label: 'يوم واحد (24 ساعة)', hours: 24 },
  { label: '3 أيام', hours: 72 },
  { label: 'أسبوع', hours: 168 },
  { label: 'شهر', hours: 720 },
];

export function AdminReportDetailsModal({
  currentUserUid,
  adminToken,
  reportId,
  onClose,
  onExecuteAction,
}: {
  currentUserUid: string;
  adminToken: string;
  reportId: string | null;
  onClose: () => void;
  onExecuteAction: (payload: Record<string, unknown>, successMsg: string) => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [details, setDetails] = useState<AdminReportDetailsResponse | null>(null);
  const [error, setError] = useState('');
  const [viewTab, setViewTab] = useState<'evidence' | 'reels' | 'chat'>('evidence');
  const [banType, setBanType] = useState<'temporary' | 'permanent'>('temporary');
  const [banDurationHours, setBanDurationHours] = useState<number>(24);
  const [actionReason, setActionReason] = useState('');
  const [acting, setActing] = useState(false);

  useEffect(() => {
    if (!reportId) {
      setDetails(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setViewTab('evidence');
    fetchAdminReportDetailsApi(currentUserUid, adminToken, reportId)
      .then((res) => {
        if (!cancelled) {
          setDetails(res);
          setActionReason(res.report.reason || '');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'تعذر تحميل تفاصيل البلاغ.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUserUid, adminToken, reportId]);

  if (!reportId) return null;

  const rep = details?.report;
  const ev = rep?.evidence;

  const run = async (payload: Record<string, unknown>, msg: string) => {
    setActing(true);
    try {
      await onExecuteAction(payload, msg);
      onClose();
    } finally {
      setActing(false);
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="admin-report-details-modal"
      className="fixed inset-0 z-[100] flex flex-col bg-[#0c041b] text-white"
    >
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-amber-300/25 bg-[#1b0836] px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-black text-amber-200">
            <ShieldAlert className="h-4 w-4 text-rose-400" />
            <span>فحص تفاصيل البلاغ الكاملة</span>
          </h2>
          {rep && (
            <p className="truncate text-[10.5px] text-purple-200/80">
              النوع: {TARGET_LABEL[rep.targetType]} · المُبلّغ: {rep.reporterName}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-purple-200">
          <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
          <p className="text-xs font-bold">جاري تحميل الأدلة والريلز والمحادثات...</p>
        </div>
      ) : error || !details || !rep ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-xs font-bold text-rose-300">
          {error || 'تعذر تحميل البلاغ.'}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Sub Tabs */}
          <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-white/10 bg-[#140729] p-2">
            <button
              type="button"
              onClick={() => setViewTab('evidence')}
              className={`min-h-[36px] rounded-xl text-[11px] font-extrabold ${
                viewTab === 'evidence'
                  ? 'bg-amber-400 text-[#220e02]'
                  : 'bg-white/5 text-purple-200'
              }`}
            >
              الدليل المُبلّغ عنه
            </button>
            <button
              type="button"
              onClick={() => setViewTab('reels')}
              className={`min-h-[36px] rounded-xl text-[11px] font-extrabold ${
                viewTab === 'reels'
                  ? 'bg-amber-400 text-[#220e02]'
                  : 'bg-white/5 text-purple-200'
              }`}
            >
              ريلز ومنشورات ({details.targetUserPosts.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('chat')}
              className={`min-h-[36px] rounded-xl text-[11px] font-extrabold ${
                viewTab === 'chat'
                  ? 'bg-amber-400 text-[#220e02]'
                  : 'bg-white/5 text-purple-200'
              }`}
            >
              سجل الدردشات
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Target User Summary */}
            {details.targetUser && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/25 bg-[#1b0936] p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {details.targetUser.avatarUrl ? (
                    <img
                      src={details.targetUser.avatarUrl}
                      alt={details.targetUser.displayName}
                      className="h-11 w-11 shrink-0 rounded-full border border-amber-300/50 object-cover"
                    />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-900 text-amber-200">
                      <User className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-amber-100">
                      {details.targetUser.displayName}
                    </p>
                    <p className="text-[10.5px] text-purple-200/80">
                      ID: {details.targetUser.userCode || details.targetUser.uid}
                      {details.targetUser.isBanned ? ' · محظور حالياً' : ''}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-200">
                  {TARGET_LABEL[rep.targetType]}
                </span>
              </div>
            )}

            {viewTab === 'evidence' && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-rose-400/30 bg-rose-950/25 p-3">
                  <p className="text-[11px] font-bold text-rose-300">سبب البلاغ:</p>
                  <p className="mt-1 text-xs font-bold text-white">{rep.reason}</p>
                </div>

                {ev?.mediaUrl && (
                  <div className="overflow-hidden rounded-2xl border border-amber-300/30 bg-black">
                    {ev.mediaKind === 'video' || ev.mediaKind === 'reel' ? (
                      <video
                        src={ev.mediaUrl}
                        controls
                        playsInline
                        className="max-h-[380px] w-full object-contain"
                      />
                    ) : (
                      <img
                        src={ev.mediaUrl}
                        alt="الدليل المرفق"
                        className="max-h-[380px] w-full object-contain"
                      />
                    )}
                    {ev.caption && (
                      <p className="border-t border-white/10 bg-[#14072b] p-3 text-xs text-purple-100">
                        {ev.caption}
                      </p>
                    )}
                  </div>
                )}

                {ev?.reportedText && (
                  <div className="rounded-2xl border border-amber-300/30 bg-[#1f0c3f] p-3">
                    <p className="text-[11px] font-bold text-amber-200">النص المُبلّغ عنه:</p>
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-white">
                      «{ev.reportedText}»
                    </p>
                  </div>
                )}

                {ev?.roomTitle && (
                  <div className="rounded-2xl border border-white/15 bg-[#190933] p-3 space-y-2">
                    <p className="text-xs font-black text-amber-200">الغرفة: {ev.roomTitle}</p>
                    {ev.roomDescription && (
                      <p className="text-[11px] text-purple-200/80">{ev.roomDescription}</p>
                    )}
                    {ev.roomCoverUrl && (
                      <img
                        src={ev.roomCoverUrl}
                        alt={ev.roomTitle}
                        className="max-h-[200px] w-full rounded-xl object-cover"
                      />
                    )}
                  </div>
                )}

                {ev?.contextMessages && ev.contextMessages.length > 0 && (
                  <div className="rounded-2xl border border-white/15 bg-[#140729] p-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-black text-sky-200">
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>سياق المحادثة وقت البلاغ ({ev.contextMessages.length})</span>
                    </p>
                    <div className="space-y-1.5">
                      {ev.contextMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl border p-2 text-[11px] ${
                            m.isReported
                              ? 'border-rose-400 bg-rose-500/20 text-white'
                              : 'border-white/10 bg-black/25 text-purple-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-200">{m.senderName}</span>
                            {m.isReported && (
                              <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-black text-white">
                                مُبلّغ عنها
                              </span>
                            )}
                          </div>
                          {m.text && <p className="mt-0.5">{m.text}</p>}
                          {m.imageUrl && (
                            <img
                              src={m.imageUrl}
                              alt="صورة"
                              className="mt-1.5 max-h-[160px] rounded-lg object-cover"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {viewTab === 'reels' && (
              <div className="space-y-3">
                {details.targetUserPosts.length === 0 ? (
                  <p className="py-10 text-center text-xs text-purple-200/75">
                    لا توجد ريلز أو منشورات لهذا العضو.
                  </p>
                ) : (
                  details.targetUserPosts.map((post) => {
                    const isVideo = post.mediaKind === 'reel' || post.mediaKind === 'video';
                    return (
                      <div
                        key={post.id}
                        className="overflow-hidden rounded-2xl border border-amber-300/25 bg-[#160830]"
                      >
                        <div className="flex items-center justify-between px-3 py-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-200">
                            {post.mediaKind === 'reel' ? (
                              <Clapperboard className="h-3.5 w-3.5" />
                            ) : (
                              <Film className="h-3.5 w-3.5" />
                            )}
                            {post.mediaKind === 'reel' ? 'ريلز' : post.mediaKind === 'video' ? 'فيديو' : 'صورة'}
                          </span>
                          <span className="text-purple-200/70">
                            {new Date(post.createdAt).toLocaleString('ar-EG')}
                          </span>
                        </div>
                        {isVideo ? (
                          <video
                            src={post.mediaUrl}
                            controls
                            playsInline
                            className="max-h-[300px] w-full bg-black object-contain"
                          />
                        ) : (
                          <img
                            src={post.mediaUrl}
                            alt={post.caption || 'منشور'}
                            className="max-h-[300px] w-full bg-black object-contain"
                          />
                        )}
                        {post.caption && (
                          <p className="p-2.5 text-xs text-purple-100">{post.caption}</p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {viewTab === 'chat' && (
              <div className="space-y-3">
                {details.recentRoomMessages.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-black text-amber-200">آخر رسائل الغرفة:</p>
                    {details.recentRoomMessages.map((m) => (
                      <div key={m.id} className="rounded-xl border border-white/10 bg-black/30 p-2 text-[11px]">
                        <span className="font-bold text-amber-200">{m.senderName}: </span>
                        <span>{m.text}</span>
                        {m.imageUrl && (
                          <img src={m.imageUrl} alt="صورة" className="mt-1 max-h-[120px] rounded-lg" />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {details.recentDirectMessages.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-black text-sky-200">آخر الرسائل الخاصة للعضو:</p>
                    {details.recentDirectMessages.map((m) => (
                      <div key={m.id} className="rounded-xl border border-white/10 bg-black/30 p-2 text-[11px]">
                        <span className="font-bold text-sky-200">{m.senderName}: </span>
                        <span>{m.text}</span>
                        {m.imageUrl && (
                          <img src={m.imageUrl} alt="صورة" className="mt-1 max-h-[120px] rounded-lg" />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {details.recentRoomMessages.length === 0 && details.recentDirectMessages.length === 0 && (
                  <p className="py-10 text-center text-xs text-purple-200/75">
                    لا توجد رسائل مسجلة مرتبطة بهذا البلاغ.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Decision Panel */}
          <div className="shrink-0 space-y-2.5 border-t border-amber-300/25 bg-[#190833] p-3.5">
            <input
              type="text"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="سبب القرار / سبب الحظر الذي سيظهر للعضو..."
              className="min-h-[38px] w-full rounded-xl border border-white/15 bg-[#0c041a] px-3 text-xs text-white"
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setBanType('temporary')}
                className={`min-h-[32px] rounded-lg text-[11px] font-extrabold ${
                  banType === 'temporary' ? 'bg-amber-400 text-[#220e02]' : 'bg-white/10 text-purple-100'
                }`}
              >
                حظر مؤقت
              </button>
              <button
                type="button"
                onClick={() => setBanType('permanent')}
                className={`min-h-[32px] rounded-lg text-[11px] font-extrabold ${
                  banType === 'permanent' ? 'bg-rose-500 text-white' : 'bg-white/10 text-purple-100'
                }`}
              >
                حظر نهائي
              </button>
            </div>

            {banType === 'temporary' && (
              <select
                value={banDurationHours}
                onChange={(e) => setBanDurationHours(Number(e.target.value))}
                className="min-h-[34px] w-full rounded-xl border border-white/15 bg-[#0c041a] px-3 text-xs font-bold text-white"
              >
                {DURATION_OPTIONS.map((opt) => (
                  <option key={opt.hours} value={opt.hours}>
                    مدة الحظر: {opt.label}
                  </option>
                ))}
              </select>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={acting}
                onClick={() =>
                  void run(
                    {
                      action: 'resolve_report',
                      targetId: rep.id,
                      reason: actionReason,
                      enforceAction: 'delete_content',
                    },
                    'تم حذف المحتوى المخالف ومعالجة البلاغ'
                  )
                }
                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl border border-amber-300/40 bg-amber-500/20 px-2.5 text-[10.5px] font-black text-amber-100"
              >
                <Trash2 className="h-3.5 w-3.5" /> حذف المحتوى
              </button>

              <button
                type="button"
                disabled={acting}
                onClick={() =>
                  void run(
                    {
                      action: 'resolve_report',
                      targetId: rep.id,
                      reason: actionReason,
                      enforceAction: 'ban_user',
                      banType,
                      banDurationHours: banType === 'temporary' ? banDurationHours : undefined,
                    },
                    banType === 'temporary' ? 'تم الحظر المؤقت ومعالجة البلاغ' : 'تم الحظر النهائي ومعالجة البلاغ'
                  )
                }
                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 px-2.5 text-[10.5px] font-black text-white"
              >
                <Ban className="h-3.5 w-3.5" /> {banType === 'temporary' ? 'حظر مؤقت' : 'حظر نهائي'}
              </button>

              <button
                type="button"
                disabled={acting}
                onClick={() =>
                  void run(
                    {
                      action: 'resolve_report',
                      targetId: rep.id,
                      reason: actionReason,
                      enforceAction: 'none',
                    },
                    'تمت معالجة البلاغ'
                  )
                }
                className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl bg-emerald-500/20 px-3 text-[10.5px] font-black text-emerald-200"
              >
                <Check className="h-3.5 w-3.5" /> معالجة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
