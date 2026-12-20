import { useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  Crown,
  Edit3,
  Headphones,
  LogIn,
  LogOut,
  Plus,
  Radio,
  Shield,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GiftItem, GiftPreferences, UserProfile, VoiceRoom, WalletTransaction } from '../types';
import { GIFT_CATALOG } from '../data/seedData';
import { Avatar } from './Avatar';
import { GiftSvg } from './GiftArtwork';
import { OwnerEmblem } from './OwnerEmblem';
import {
  formatUserCoins,
  hasUserUnlimitedCoins,
  isUserPrimaryOwner,
  PRIMARY_OWNER_EMAIL,
} from '../utils/ownerPrivileges';

interface ProfileViewProps {
  currentUser: UserProfile;
  ownedRooms: VoiceRoom[];
  giftCatalog?: GiftItem[];
  isFirebaseSignedIn: boolean;
  authError: string;
  transactions: WalletTransaction[];
  dailyClaimed: boolean;
  giftPreferences: GiftPreferences;
  onUpdateGiftPreferences: (next: GiftPreferences) => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailLogin?: (email: string, password: string) => Promise<void>;
  onEmailRegister?: (displayName: string, email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchAccount?: (uid: string) => void;
  onOpenAdminDashboard?: () => void;
  onUpdateProfile: (displayName: string, bio: string) => void;
  onClaimDailyReward: () => void;
  onPreviewGift: (gift: GiftItem) => void;
  onEnterRoom: (roomId: string) => void;
  onReopenRoom: (roomId: string) => Promise<void>;
  onOpenCreateRoom: () => void;
}

type ProfileTab = 'overview' | 'wallet' | 'settings';

const DEMO_ACCOUNTS = [
  { uid: 'guest_samar_user', label: 'خالد العتيبي (VIP)' },
  { uid: 'host_tariq', label: 'طارق المنصور (مضيف)' },
  { uid: 'host_noura', label: 'نورة القحطاني (مضيفة)' },
  { uid: 'admin_zzam', label: 'المالك الرئيسي (zzam8160@gmail.com)' },
];

const HIGHLIGHT_GIFT_IDS = ['rose', 'coffee', 'mic_gold', 'crown'];

export function ProfileView({
  currentUser,
  ownedRooms,
  giftCatalog,
  isFirebaseSignedIn,
  authError,
  transactions,
  dailyClaimed,
  giftPreferences,
  onUpdateGiftPreferences,
  onGoogleSignIn,
  onEmailLogin,
  onEmailRegister,
  onSignOut,
  onSwitchAccount,
  onOpenAdminDashboard,
  onUpdateProfile,
  onClaimDailyReward,
  onPreviewGift,
  onEnterRoom,
  onReopenRoom,
  onOpenCreateRoom,
}: ProfileViewProps) {
  const [profileTab, setProfileTab] = useState<ProfileTab>('overview');
  const [isEditing, setIsEditing] = useState(false);
  const [nameInput, setNameInput] = useState(currentUser.displayName);
  const [bioInput, setBioInput] = useState(currentUser.bio);
  const [validationError, setValidationError] = useState('');
  const [showAllTransactions, setShowAllTransactions] = useState(false);
  const [showDemoSwitcher, setShowDemoSwitcher] = useState(false);
  const [emailAuthMode, setEmailAuthMode] = useState<'login' | 'register'>('login');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [emailAuthError, setEmailAuthError] = useState('');
  const [emailAuthSubmitting, setEmailAuthSubmitting] = useState(false);

  const visibleTransactions = showAllTransactions ? transactions : transactions.slice(0, 6);
  const levelProgressPct = Math.min(
    94,
    Math.max(18, ((currentUser.totalGiftsSent % 1000) / 1000) * 100)
  );

  const vipLabel =
    currentUser.vipTier === 'royal'
      ? 'VIP الملكية'
      : currentUser.vipTier === 'gold'
        ? 'VIP الذهبية'
        : currentUser.vipTier === 'silver'
          ? 'VIP الفضية'
          : null;

  const sourceCatalog = giftCatalog && giftCatalog.length > 0 ? giftCatalog : GIFT_CATALOG;
  const highlightGifts = sourceCatalog.filter((g) => HIGHLIGHT_GIFT_IDS.includes(g.id)).slice(0, 4);

  const handleOpenEdit = () => {
    setNameInput(currentUser.displayName);
    setBioInput(currentUser.bio);
    setValidationError('');
    setIsEditing(true);
  };

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setValidationError('الاسم المعروض مطلوب.');
      return;
    }
    onUpdateProfile(trimmedName.slice(0, 50), bioInput.trim().slice(0, 180));
    setValidationError('');
    setIsEditing(false);
  };

  return (
    <div className="space-y-4" data-testid="profile-view">
      {/* 1. Calm Unified Identity Header (Zero Box-Inside-Box Clutter) */}
      <section className="studio-panel rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              src={currentUser.avatarUrl}
              name={currentUser.displayName}
              size="lg"
              isOnline
              isPrimaryOwner={isUserPrimaryOwner(currentUser)}
            />
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-extrabold text-white">
                {currentUser.displayName}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-300">
                <span className="whitespace-nowrap">@{currentUser.handle}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="whitespace-nowrap font-semibold text-amber-300">
                  المستوى <span className="font-mono-num">{currentUser.level}</span>
                </span>
                {vipLabel && (
                  <>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-amber-200">
                      <Crown className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      {vipLabel}
                    </span>
                  </>
                )}
                {isUserPrimaryOwner(currentUser) ? (
                  <OwnerEmblem variant="mark" />
                ) : currentUser.isAdmin ? (
                  <>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-bold text-emerald-300">
                      <Shield className="h-3 w-3" aria-hidden="true" />
                      مشرف عام
                    </span>
                  </>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">
                {currentUser.bio || 'مستمع متفاعل في غرف صَوتنا الصوتية.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (isEditing ? setIsEditing(false) : handleOpenEdit())}
            aria-label={isEditing ? 'إلغاء تعديل الملف' : 'تعديل الملف الشخصي'}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 shrink-0"
          >
            <Edit3 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{isEditing ? 'إغلاق' : 'تعديل'}</span>
          </button>
        </div>

        {isUserPrimaryOwner(currentUser) && (
          <OwnerEmblem
            variant="seal"
            email={currentUser.email || PRIMARY_OWNER_EMAIL}
            className="mt-3.5"
          />
        )}

        {/* Quiet Level Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>تقدم المستوى</span>
            <span className="font-mono-num text-amber-300">
              {Math.round(levelProgressPct)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-l from-amber-400 to-violet-400 transition-all duration-300"
              style={{ width: `${levelProgressPct}%` }}
            />
          </div>
        </div>

        {/* Clean Hairline-Divided 3-Metric Row (No nested colorful boxes) */}
        <div className="mt-4 grid grid-cols-3 divide-x divide-x-reverse divide-white/10 border-t border-white/10 pt-3.5 text-center">
          <div className="px-2">
            <p className="text-[11px] text-slate-400">الرصيد</p>
            <p
              className="mt-0.5 font-mono-num text-sm font-bold text-amber-300 tabular-nums"
              data-testid="profile-coins-balance"
            >
              {formatUserCoins(currentUser, { withLabel: true })}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[11px] text-slate-400">هدايا مُرسلة</p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-white tabular-nums">
              {currentUser.totalGiftsSent.toLocaleString('en-US')}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[11px] text-slate-400">هدايا مُستلمة</p>
            <p className="mt-0.5 font-mono-num text-sm font-bold text-emerald-300 tabular-nums">
              {currentUser.totalGiftsReceived.toLocaleString('en-US')}
            </p>
          </div>
        </div>

        {isEditing && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-4 space-y-3 border-t border-white/10 pt-4"
          >
            <div>
              <label htmlFor="profile-page-name" className="mb-1 block text-xs font-medium text-slate-200">
                الاسم المعروض
              </label>
              <input
                id="profile-page-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={50}
                className="min-h-[42px] w-full rounded-xl border border-amber-300/25 bg-[#1b083b] px-3.5 text-sm text-white focus:border-amber-400/70 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="profile-page-bio" className="mb-1 block text-xs font-medium text-slate-200">
                النبذة التعريفية
              </label>
              <input
                id="profile-page-bio"
                type="text"
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                maxLength={180}
                className="min-h-[42px] w-full rounded-xl border border-amber-300/25 bg-[#1b083b] px-3.5 text-sm text-white focus:border-amber-400/70 focus:outline-none"
              />
            </div>
            {validationError && <p className="text-xs text-rose-300">{validationError}</p>}
            <button
              type="submit"
              className="luxe-gold-btn inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>حفظ التعديلات</span>
            </button>
          </form>
        )}

        {currentUser.isAdmin && onOpenAdminDashboard && (
          <button
            type="button"
            onClick={onOpenAdminDashboard}
            data-testid="open-admin-dashboard-btn"
            className="luxe-violet-btn mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-extrabold text-white"
          >
            <Shield className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>فتح لوحة الإدارة العامة</span>
          </button>
        )}
      </section>

      {/* 2. Calm 3-Tab Profile Organizer (نظرة عامة · المحفظة · الإعدادات) */}
      <div
        role="tablist"
        aria-label="أقسام الملف الشخصي"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-[#0E0B1D] p-1"
      >
        {[
          { id: 'overview', label: 'نظرة عامة' },
          { id: 'wallet', label: 'المحفظة' },
          { id: 'settings', label: 'الإعدادات' },
        ].map((t) => {
          const active = profileTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`profile-tab-${t.id}`}
              onClick={() => setProfileTab(t.id as ProfileTab)}
              className={`min-h-[36px] rounded-xl text-xs font-bold transition-colors ${
                active
                  ? 'bg-amber-400 text-[#090712]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {profileTab === 'overview' ? (
        <div className="space-y-3.5">
          {/* Permanent Saved Room Row */}
          <section className="studio-panel rounded-3xl p-4" data-testid="profile-my-rooms">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-white">غرفتي الدائمة</h2>
              <Radio className="h-4 w-4 text-amber-300" aria-hidden="true" />
            </div>

            {ownedRooms.length === 0 ? (
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                <p className="text-xs text-slate-400">لم تقم بإنشاء غرفتك الخاصة بعد</p>
                <button
                  type="button"
                  onClick={onOpenCreateRoom}
                  className="luxe-gold-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-extrabold"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إنشاء غرفتي</span>
                </button>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-white/[0.07] border-t border-white/10">
                {ownedRooms.map((room) => (
                  <div key={room.id} className="flex items-center justify-between gap-3 pt-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{room.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        المستوى {room.roomLevel ?? 1} · {room.maxSeats} مايك ·{' '}
                        <span className="font-mono-num">#{room.roomNumber ?? 10001}</span>
                      </p>
                    </div>
                    {room.status === 'live' ? (
                      <button
                        type="button"
                        onClick={() => onEnterRoom(room.id)}
                        className="luxe-gold-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>دخول</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onReopenRoom(room.id)}
                        className="luxe-violet-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold text-white"
                      >
                        <span>إعادة فتح</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Daily Reward Row */}
          <section className="studio-panel rounded-3xl p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-white">المكافأة اليومية</h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {dailyClaimed ? 'تمت إضافة 300 عملة إلى رصيدك اليوم' : 'احصل على 300 عملة مجانية'}
                </p>
              </div>
              <button
                type="button"
                disabled={dailyClaimed}
                onClick={onClaimDailyReward}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold ${
                  dailyClaimed
                    ? 'border border-emerald-400/25 bg-emerald-500/15 text-emerald-300 cursor-default'
                    : 'luxe-gold-btn'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{dailyClaimed ? 'تم الاستلام' : 'استلام'}</span>
              </button>
            </div>
          </section>

          {/* Curated 4-Item Signature Gift Strip (Replaces giant noisy 69-card wall) */}
          <section className="studio-panel rounded-3xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-white">معرض مختار للهدايا</h2>
              <span className="text-[11px] text-slate-400">اضغط للمعاينة</span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {highlightGifts.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  onClick={() => onPreviewGift(gift)}
                  className={`flex flex-col items-center justify-between overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] text-center hover:border-amber-300/40 hover:bg-white/[0.06] ${
                    gift.imageUrl ? 'p-0 pb-2' : 'px-1.5 py-2.5'
                  }`}
                >
                  {gift.imageUrl ? (
                    <div className="h-14 w-full overflow-hidden bg-black/25">
                      <GiftSvg
                        giftId={gift.id}
                        imageUrl={gift.imageUrl}
                        alt={gift.name}
                        fillMode="cover"
                        className="h-full w-full"
                      />
                    </div>
                  ) : (
                    <GiftSvg giftId={gift.id} imageUrl={gift.imageUrl} alt={gift.name} className="h-11 w-11" />
                  )}
                  <span className="mt-1.5 w-full truncate px-1 text-[10px] font-semibold text-white">
                    {gift.name}
                  </span>
                  <span className="mt-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                    {gift.price.toLocaleString('en-US')}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : profileTab === 'wallet' ? (
        <section className="studio-panel rounded-3xl p-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h2 className="font-display text-sm font-bold text-white">سجل المحفظة</h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                الرصيد الحالي:{' '}
                {hasUserUnlimitedCoins(currentUser)
                  ? '∞ بلا حدود'
                  : `${currentUser.coins.toLocaleString('en-US')} عملة`}
              </p>
            </div>
            {transactions.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllTransactions((v) => !v)}
                className="text-xs font-semibold text-amber-300 hover:text-amber-200"
              >
                {showAllTransactions ? 'عرض أقل' : 'عرض الكل'}
              </button>
            )}
          </div>

          {visibleTransactions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">لا توجد عمليات مسجلة بعد.</p>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {visibleTransactions.map((tx) => {
                const isPositive = tx.amount > 0;
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          isPositive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{tx.title}</p>
                        <p className="truncate text-[11px] text-slate-400">
                          {tx.counterpartyName ? `مع ${tx.counterpartyName}` : 'عملية محفظة'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono-num shrink-0 text-xs font-bold tabular-nums ${
                        isPositive ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isPositive
                        ? `+${tx.amount.toLocaleString('en-US')}`
                        : tx.amount.toLocaleString('en-US')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="studio-panel rounded-3xl p-4 space-y-3">
          {/* Clean Hairline Preferences List */}
          <div className="divide-y divide-white/[0.07]">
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
              className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-right"
            >
              <div className="flex items-center gap-2.5">
                {giftPreferences.sfxMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <p className="text-xs font-semibold text-white">صوت المؤثرات والهدايا</p>
                  <p className="text-[11px] text-slate-400">تشغيل أو كتم مؤثرات الهدايا</p>
                </div>
              </div>
              <span
                className={`text-xs font-bold ${
                  giftPreferences.sfxMuted ? 'text-rose-300' : 'text-emerald-300'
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
              className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2 text-right"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-violet-300 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-white">تقليل المؤثرات البصرية</p>
                  <p className="text-[11px] text-slate-400">أداء أخف وتوفير البطارية</p>
                </div>
              </div>
              <span
                className={`text-xs font-bold ${
                  giftPreferences.reducedEffects ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {giftPreferences.reducedEffects ? 'مفعّل' : 'كامل'}
              </span>
            </button>
          </div>

          <div className="border-t border-white/10 pt-3 space-y-3">
            {isFirebaseSignedIn ? (
              <button
                type="button"
                data-testid="profile-signout-btn"
                onClick={() => void onSignOut()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/12 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-100 via-white to-amber-50 text-xs font-bold text-[#090712] hover:brightness-95"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>تسجيل الدخول والمزامنة عبر Google</span>
                </button>
                {authError && (
                  <p className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 text-[11px] leading-relaxed text-rose-200">
                    {authError}
                  </p>
                )}

                {(onEmailLogin || onEmailRegister) && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setEmailAuthError('');
                      setEmailAuthSubmitting(true);
                      try {
                        if (emailAuthMode === 'register' && onEmailRegister) {
                          await onEmailRegister(authDisplayName, authEmail, authPassword);
                        } else if (onEmailLogin) {
                          await onEmailLogin(authEmail, authPassword);
                        }
                        setAuthPassword('');
                      } catch (err) {
                        setEmailAuthError(
                          err instanceof Error ? err.message : 'تعذر إتمام العملية.'
                        );
                      } finally {
                        setEmailAuthSubmitting(false);
                      }
                    }}
                    className="space-y-2.5 rounded-2xl border border-white/10 bg-[#120F24] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white">
                        {emailAuthMode === 'login'
                          ? 'الدخول بالبريد الإلكتروني'
                          : 'إنشاء حساب جديد'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                          setEmailAuthError('');
                        }}
                        className="text-[11px] font-semibold text-amber-300 hover:text-amber-200"
                      >
                        {emailAuthMode === 'login' ? 'إنشاء حساب جديد' : 'لديك حساب؟ دخول'}
                      </button>
                    </div>

                    {emailAuthMode === 'register' && (
                      <input
                        type="text"
                        value={authDisplayName}
                        onChange={(e) => setAuthDisplayName(e.target.value)}
                        placeholder="الاسم المعروض"
                        required
                        minLength={2}
                        maxLength={50}
                        className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                      />
                    )}
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="البريد الإلكتروني"
                      required
                      dir="ltr"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                    />
                    <input
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="كلمة المرور (6 أحرف فأكثر)"
                      required
                      minLength={6}
                      dir="ltr"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                    />
                    {emailAuthError && (
                      <p className="text-[11px] text-rose-300">{emailAuthError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={emailAuthSubmitting}
                      className="luxe-gold-btn min-h-[40px] w-full rounded-xl text-xs font-extrabold disabled:opacity-60"
                    >
                      {emailAuthSubmitting
                        ? 'جاري التنفيذ...'
                        : emailAuthMode === 'login'
                          ? 'تسجيل الدخول بالبريد'
                          : 'إنشاء الحساب والدخول'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {onSwitchAccount && (
            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setShowDemoSwitcher((v) => !v)}
                className="flex w-full items-center justify-between py-1 text-xs font-semibold text-slate-300 hover:text-white"
              >
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>تبديل الحساب التجريبي</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showDemoSwitcher ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {showDemoSwitcher && (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const isSelected = currentUser.uid === acc.uid;
                    return (
                      <button
                        key={acc.uid}
                        type="button"
                        data-testid={`switch-account-${acc.uid}`}
                        onClick={() => onSwitchAccount(acc.uid)}
                        className={`flex min-h-[36px] items-center justify-between rounded-xl border px-2.5 py-1 text-right text-[10.5px] font-semibold transition-colors ${
                          isSelected
                            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                            : 'border-amber-300/20 bg-[#250d4d] text-purple-100 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{acc.label}</span>
                        {isSelected && <Check className="h-3 w-3 text-amber-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
