import { useState } from 'react';
import { Flag, Loader2, X } from 'lucide-react';
import type { ModerationReportTargetType, ReportEvidence } from '../types';
import { submitReportApi } from '../services/apiClient';

export interface ReportTargetRequest {
  targetType: ModerationReportTargetType;
  targetId: string;
  targetUid?: string;
  targetName?: string;
  targetLabel?: string;
  roomId?: string;
  evidence?: Partial<ReportEvidence>;
}

const PRESET_REASONS = [
  'محتوى غير لائق أو خادش للحياء',
  'إساءة لفظية أو تنمر أو تحرش',
  'انتحال شخصية أو احتيال',
  'سبام أو إعلانات مزعجة',
  'صورة أو فيديو مخالف',
  'تحريض أو خطاب كراهية',
];

const TYPE_ARABIC_LABEL: Record<ModerationReportTargetType, string> = {
  user: 'حساب عضو',
  room: 'غرفة صوتية',
  room_cover: 'صورة غلاف الغرفة',
  message: 'رسالة في الغرفة',
  room_image: 'صورة في الغرفة',
  dm_message: 'رسالة خاصة',
  post: 'منشور / صورة',
  reel: 'ريلز / فيديو',
  comment: 'تعليق',
};

export function ReportContentModal({
  reporterUid,
  target,
  onClose,
  onSubmitted,
}: {
  reporterUid: string;
  target: ReportTargetRequest | null;
  onClose: () => void;
  onSubmitted: (msg: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!target) return null;

  const handleSubmit = async () => {
    const clean = reason.trim();
    if (clean.length < 2) {
      setError('يرجى اختيار أو كتابة سبب البلاغ.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await submitReportApi(reporterUid, {
        ...target,
        reason: clean,
      });
      setReason('');
      onSubmitted('تم إرسال البلاغ مع كامل التفاصيل للإدارة بنجاح');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال البلاغ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="report-content-modal"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
    >
      <div className="w-full max-w-[390px] space-y-3 rounded-3xl border border-rose-400/40 bg-[#17092e] p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-rose-200">
            <Flag className="h-4 w-4 text-rose-400" aria-hidden="true" />
            <span>إبلاغ عن {TYPE_ARABIC_LABEL[target.targetType]}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(target.targetLabel || target.evidence?.reportedText) && (
          <div className="rounded-2xl border border-white/10 bg-black/30 p-2.5 text-xs text-purple-100">
            {target.targetLabel && (
              <p className="font-bold text-amber-200">{target.targetLabel}</p>
            )}
            {target.evidence?.reportedText && (
              <p className="mt-1 line-clamp-3 text-[11px] text-purple-100/90">
                «{target.evidence.reportedText}»
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-purple-200">اختر سبب البلاغ:</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className={`rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                  reason === preset
                    ? 'border-rose-300 bg-rose-500/25 text-rose-100'
                    : 'border-white/15 bg-white/5 text-purple-200 hover:bg-white/10'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={300}
          placeholder="أو اكتب تفاصيل إضافية عن المخالفة..."
          className="w-full rounded-2xl border border-white/15 bg-[#0c041a] p-3 text-xs text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
        />

        {error && <p className="text-[11px] font-bold text-rose-300">{error}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSubmit()}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-rose-600 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
            <span>إرسال البلاغ</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] items-center justify-center rounded-full border border-white/15 bg-white/5 text-xs font-bold text-purple-100"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
