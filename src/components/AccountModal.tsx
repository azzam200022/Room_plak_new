import { useState, type FormEvent } from 'react';
import { LogIn, LogOut, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import type { GiftPreferences, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  isFirebaseSignedIn: boolean;
  authError: string;
  giftPreferences: GiftPreferences;
  onUpdateGiftPreferences: (next: GiftPreferences) => void;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateProfile: (displayName: string, bio: string) => void;
}

export function AccountModal({
  isOpen,
  onClose,
  currentUser,
  isFirebaseSignedIn,
  authError,
  giftPreferences,
  onUpdateGiftPreferences,
  onGoogleSignIn,
  onSignOut,
  onUpdateProfile,
}: AccountModalProps) {
  const [name, setName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [validationError, setValidationError] = useState('');

  if (!isOpen) return null;

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setValidationError('الاسم المعروض مطلوب.');
      return;
    }
    onUpdateProfile(trimmed.slice(0, 50), bio.trim().slice(0, 180));
    setValidationError('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إعدادات الحساب والملف الشخصي"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="studio-panel w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="font-display text-lg font-bold text-white">الملف الشخصي والإعدادات</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الحساب"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-amber-200/12 bg-[#161230] text-slate-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <Avatar src={currentUser.avatarUrl} name={currentUser.displayName} size="lg" />
          <div>
            <p className="text-base font-bold text-white">{currentUser.displayName}</p>
            <p className="text-xs text-slate-400">@{currentUser.handle} · المستوى {currentUser.level}</p>
            <p className="mt-1 text-xs text-amber-400">
              {isFirebaseSignedIn
                ? 'حساب سحابي موثق عبر Google'
                : !currentUser.isDemoAccount
                  ? 'حساب مسجل ومفعل'
                  : 'وضع المعاينة المحلي'}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-amber-200/12 bg-[#161230] p-4">
          {isFirebaseSignedIn || !currentUser.isDemoAccount ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>تسجيل الخروج</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-300 leading-relaxed">
                سجّل الدخول بحساب Google لحفظ رصيد العملات، الأصدقاء، والغرف بشكل دائم عبر السحابة.
              </p>
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-[#0B0D12] hover:bg-slate-200"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>تسجيل الدخول بحساب Google</span>
              </button>
            </div>
          )}
          {authError && <p className="mt-2 text-xs text-rose-300">{authError}</p>}
        </div>

        {/* Gift Sound & Visual Effect Settings */}
        <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4">
          <p className="text-xs font-bold text-white">تفضيلات عرض الهدايا داخل الغرف</p>

          <button
            type="button"
            role="switch"
            aria-checked={giftPreferences.sfxMuted}
            data-testid="pref-toggle-sfx-mute"
            onClick={() =>
              onUpdateGiftPreferences({
                ...giftPreferences,
                sfxMuted: !giftPreferences.sfxMuted,
              })
            }
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-amber-200/12 bg-[#161230] px-3.5 py-2.5 text-right transition-colors hover:border-amber-200/25"
          >
            <div className="flex items-center gap-2.5">
              {giftPreferences.sfxMuted ? (
                <VolumeX className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="text-xs font-semibold text-white">كتم المؤثرات الصوتية للهدايا</p>
                <p className="text-[11px] text-slate-400">إيقاف نغمات الهدايا دون التأثير على صوت الغرفة</p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                giftPreferences.sfxMuted
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {giftPreferences.sfxMuted ? 'مكتوم' : 'مفعّل'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={giftPreferences.reducedEffects}
            data-testid="pref-toggle-reduced-effects"
            onClick={() =>
              onUpdateGiftPreferences({
                ...giftPreferences,
                reducedEffects: !giftPreferences.reducedEffects,
              })
            }
            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-amber-200/12 bg-[#161230] px-3.5 py-2.5 text-right transition-colors hover:border-amber-200/25"
          >
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-white">تقليل المؤثرات البصرية</p>
                <p className="text-[11px] text-slate-400">إلغاء الشرارات والموجات لتوفير البطارية والأداء</p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                giftPreferences.reducedEffects
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {giftPreferences.reducedEffects ? 'مفعّل' : 'كامل'}
            </span>
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4 border-t border-white/10 pt-4">
          <div>
            <label htmlFor="profile-display-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              الاسم المعروض
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              className="min-h-[44px] w-full rounded-xl border border-amber-200/12 bg-[#0B0918] px-3.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="profile-bio" className="block text-xs font-medium text-slate-300 mb-1.5">
              النبذة التعريفية
            </label>
            <input
              id="profile-bio"
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={180}
              className="min-h-[44px] w-full rounded-xl border border-amber-200/12 bg-[#0B0918] px-3.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
          </div>
          {validationError && <p className="text-xs text-rose-300">{validationError}</p>}
          <button
            type="submit"
            className="luxe-gold-btn min-h-[44px] w-full rounded-xl text-sm font-extrabold"
          >
            حفظ التعديلات
          </button>
        </form>
      </div>
    </div>
  );
}
