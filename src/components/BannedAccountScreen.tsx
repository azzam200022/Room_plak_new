import { useEffect, useState } from 'react';
import { Ban, Clock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import type { UserProfile } from '../types';

interface BannedAccountScreenProps {
  user: UserProfile;
  onRefresh: () => void;
  onSignOut: () => void;
}

function formatRemaining(expiresAt: number): string {
  const diff = Math.max(0, expiresAt - Date.now());
  if (diff <= 0) return 'انتهت المدة — اضغط تحديث للدخول';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} يوم`);
  if (hours > 0) parts.push(`${hours} ساعة`);
  if (mins > 0) parts.push(`${mins} دقيقة`);
  parts.push(`${secs} ثانية`);
  return parts.join(' و ');
}

export function BannedAccountScreen({
  user,
  onRefresh,
  onSignOut,
}: BannedAccountScreenProps) {
  const [, setTick] = useState(0);
  const isTemporary = typeof user.banExpiresAt === 'number' && user.banExpiresAt > 0;

  useEffect(() => {
    if (!isTemporary) return;
    const t = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(t);
  }, [isTemporary]);

  const expiryText = isTemporary
    ? new Date(user.banExpiresAt!).toLocaleString('ar-EG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';

  return (
    <div
      dir="rtl"
      data-testid="banned-account-screen"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0d031c]/98 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-[400px] space-y-4 rounded-3xl border border-rose-500/45 bg-gradient-to-b from-[#2b0b1e] via-[#1c0723] to-[#12041f] p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-rose-400/60 bg-rose-500/20 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.4)]">
          <Ban className="h-8 w-8" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-xl font-black text-rose-200">
            {isTemporary ? 'تم إيقاف حسابك مؤقتاً' : 'تم حظر حسابك نهائياً'}
          </h1>
          <p className="text-xs font-semibold text-purple-200/80">
            {user.displayName} {user.userCode ? `(ID: ${user.userCode})` : ''}
          </p>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-rose-400/30 bg-black/30 p-3.5 text-right">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-amber-200">سبب الحظر:</p>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-white">
                {user.banReason || 'مخالفة شروط الاستخدام وسياسات المنصة.'}
              </p>
            </div>
          </div>

          <div className="border-t border-white/10 pt-2.5 flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-sky-200">مدة الحظر:</p>
              {isTemporary ? (
                <div className="mt-0.5 space-y-0.5">
                  <p className="text-xs font-bold text-white">ينتهي في: {expiryText}</p>
                  <p className="font-mono-num text-[11px] font-semibold text-emerald-300">
                    المتبقي: {formatRemaining(user.banExpiresAt!)}
                  </p>
                </div>
              ) : (
                <p className="mt-0.5 text-xs font-bold text-rose-300">
                  حظر نهائي (غير محدد المدة)
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onRefresh}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-amber-300/45 bg-amber-400/15 text-xs font-extrabold text-amber-100 hover:bg-amber-400/25"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>تحديث الحالة</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/20 text-xs font-extrabold text-rose-100 hover:bg-rose-500/30"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    </div>
  );
}
