import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Crown,
  Eye,
  EyeOff,
  Gamepad2,
  Loader2,
  Lock,
  Mail,
  Mic,
  User,
} from 'lucide-react';

interface LoginScreenProps {
  isCheckingSession?: boolean;
  authError: string;
  onGoogleSignIn: () => Promise<void>;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (displayName: string, email: string, password: string) => Promise<void>;
  onGuestSignIn?: () => Promise<void> | void;
}

function SawtnaRoyalEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-2xl border border-amber-300/35 bg-gradient-to-br from-[#2a1759] via-[#170e36] to-[#0c071e] shadow-[0_14px_34px_-10px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(253,230,138,0.35)] ${
        compact ? 'h-14 w-14' : 'h-16 w-16'
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        className={compact ? 'h-9 w-9' : 'h-10 w-10'}
        fill="none"
      >
        <defs>
          <linearGradient id="sawtna-gold-grad" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <path
          d="M16 23L22.5 13L32 20.5L41.5 13L48 23L45.5 27.5H18.5L16 23Z"
          fill="url(#sawtna-gold-grad)"
        />
        <rect x="19" y="32" width="4.5" height="14" rx="2.25" fill="url(#sawtna-gold-grad)" opacity="0.88" />
        <rect x="26.5" y="28" width="4.5" height="22" rx="2.25" fill="url(#sawtna-gold-grad)" />
        <rect x="34" y="30" width="4.5" height="18" rx="2.25" fill="url(#sawtna-gold-grad)" opacity="0.94" />
        <rect x="41.5" y="34" width="4.5" height="10" rx="2.25" fill="url(#sawtna-gold-grad)" opacity="0.8" />
      </svg>
    </div>
  );
}

function GoogleMarkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

export function LoginScreen({
  isCheckingSession = false,
  authError,
  onGoogleSignIn,
  onEmailLogin,
  onEmailRegister,
  onGuestSignIn,
}: LoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [submittingGuest, setSubmittingGuest] = useState(false);

  const combinedError = localError || authError;
  const isBusy = submittingEmail || submittingGoogle || submittingGuest;

  const handleModeSwitch = (nextMode: 'login' | 'register') => {
    if (isBusy) return;
    setMode(nextMode);
    setLocalError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    if (mode === 'register' && trimmedName.length < 2) {
      setLocalError('يرجى إدخال الاسم المعروض (حرفان على الأقل).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (password.length < 6) {
      setLocalError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }

    setSubmittingEmail(true);
    try {
      if (mode === 'register') {
        await onEmailRegister(trimmedName, trimmedEmail, password);
      } else {
        await onEmailLogin(trimmedEmail, password);
      }
      setPassword('');
    } catch (err) {
      setLocalError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إتمام العملية، يرجى التحقق من البيانات والمحاولة مجدداً.'
      );
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleGoogleClick = async () => {
    if (isBusy) return;
    setLocalError('');
    setSubmittingGoogle(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSubmittingGoogle(false);
    }
  };

  const handleGuestClick = async () => {
    if (isBusy || !onGuestSignIn) return;
    setLocalError('');
    setSubmittingGuest(true);
    try {
      await onGuestSignIn();
    } finally {
      setSubmittingGuest(false);
    }
  };

  if (isCheckingSession) {
    return (
      <div
        dir="rtl"
        data-testid="auth-loading-screen"
        className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[#190836] bg-[radial-gradient(ellipse_90%_50%_at_50%_18%,rgba(124,58,237,0.34),transparent_68%),radial-gradient(ellipse_75%_45%_at_50%_85%,rgba(88,28,135,0.42),transparent_70%),radial-gradient(circle_at_50%_0%,rgba(251,191,36,0.16),transparent_48%),linear-gradient(180deg,#250d4d_0%,#170733_52%,#110528_100%)] px-6 text-center text-[#F8F7FC]"
      >
        <SawtnaRoyalEmblem />
        <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-white">
          صَوتنا
        </h1>
        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-amber-200/85">
          <Loader2 className="h-4 w-4 animate-spin text-amber-300" aria-hidden="true" />
          <span>جاري التحقق من الجلسة...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      data-testid="login-screen"
      className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#190836] bg-[linear-gradient(180deg,#250d4d_0%,#170733_52%,#110528_100%)] text-[#F8F7FC]"
    >
      {/* Royal Velvet Atmospheric Backdrop matching Games Hub */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_90%_50%_at_50%_18%,rgba(124,58,237,0.34),transparent_68%),radial-gradient(ellipse_75%_45%_at_50%_85%,rgba(88,28,135,0.42),transparent_70%),radial-gradient(circle_at_50%_0%,rgba(251,191,36,0.16),transparent_48%)]"
      />
      <div aria-hidden="true" className="royal-spotlight pointer-events-none fixed inset-x-0 top-0 h-80 opacity-45" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col justify-center px-4 py-6 sm:px-6 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-10">
        {/* Brand Showcase Column (Compact Header on Mobile, Architectural Showcase on Desktop) */}
        <section className="mb-5 flex flex-col items-center text-center lg:col-span-6 lg:mb-0 lg:items-start lg:text-right">
          <div className="flex items-center gap-3.5">
            <SawtnaRoyalEmblem compact />
            <div className="text-right">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                <span className="bg-gradient-to-l from-amber-200 via-amber-100 to-white bg-clip-text text-transparent">
                  صَوتنا
                </span>
              </h1>
              <p className="mt-0.5 text-xs font-semibold text-amber-300/90 sm:text-sm">
                غرف صوتية فاخرة وألعاب جماعية مباشرة
              </p>
            </div>
          </div>

          <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm lg:mt-5 lg:text-base">
            سجّل دخولك للانضمام إلى الغرف الصوتية الحية، ومنافسة أصدقائك في الدومنة والشطرنج والأونو والسلم والثعبان.
          </p>

          {/* Desktop Architectural Feature Highlights (Hairline, Clean Icons, Zero Pill Clutter) */}
          <div className="mt-7 hidden w-full max-w-md divide-y divide-amber-200/12 rounded-3xl border border-amber-300/25 bg-[#220b46]/78 backdrop-blur-md lg:block">
            <div className="flex items-center gap-3.5 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-400/10 text-amber-300">
                <Mic className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-white">صوت نقي وزمن استجابة فائق</p>
                <p className="text-xs text-slate-400">تحدث مباشرة مع أصدقائك على المنصة بجودة عالية</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-500/15 text-violet-200">
                <Gamepad2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-white">طاولات ألعاب ثلاثية الأبعاد</p>
                <p className="text-xs text-slate-400">دومنة عاجية، شطرنج، أونو، وتحديات فردية وجماعية</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-400/10 text-amber-300">
                <Crown className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-white">حفظ الرصيد والترتيب والمقتنيات</p>
                <p className="text-xs text-slate-400">عملاتك، هداياك، وأصدقاؤك محفوظون دائماً في حسابك</p>
              </div>
            </div>
          </div>
        </section>

        {/* Auth Card Column */}
        <section className="w-full max-w-[440px] self-center lg:col-span-6 lg:justify-self-end">
          <div className="studio-panel relative overflow-hidden rounded-[1.75rem] p-5 sm:p-7">
            {/* Subtle Gold Top Rim Accent */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent"
            />

            {/* Mode Switcher Tabs */}
            <div
              role="tablist"
              aria-label="خيارات الدخول"
              className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-[#0A0718] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                data-testid="auth-tab-login"
                onClick={() => handleModeSwitch('login')}
                className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-all sm:text-sm ${
                  mode === 'login'
                    ? 'bg-gradient-to-b from-amber-300/22 to-amber-500/12 text-amber-200 border border-amber-300/35 shadow-[inset_0_1px_0_rgba(253,230,138,0.28)]'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                data-testid="auth-tab-register"
                onClick={() => handleModeSwitch('register')}
                className={`min-h-[44px] rounded-xl text-xs font-extrabold transition-all sm:text-sm ${
                  mode === 'register'
                    ? 'bg-gradient-to-b from-amber-300/22 to-amber-500/12 text-amber-200 border border-amber-300/35 shadow-[inset_0_1px_0_rgba(253,230,138,0.28)]'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                إنشاء حساب جديد
              </button>
            </div>

            <div className="mt-5">
              <h2 className="font-display text-lg font-extrabold text-white sm:text-xl">
                {mode === 'login' ? 'مرحباً بعودتك' : 'أنشئ حسابك الآن'}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {mode === 'login'
                  ? 'أدخل بياناتك للمتابعة إلى الغرف الصوتية وساحة اللعب'
                  : 'سجّل حساباً شخصياً لحفظ نقاطك ومستواك واللعب مع الآخرين'}
              </p>
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="login-display-name"
                    className="mb-1.5 block text-xs font-semibold text-slate-200"
                  >
                    الاسم المعروض
                  </label>
                  <div className="relative flex items-center">
                    <User
                      className="pointer-events-none absolute right-3.5 h-4 w-4 text-amber-300/75"
                      aria-hidden="true"
                    />
                    <input
                      id="login-display-name"
                      data-testid="login-name-input"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="مثال: خالد العتيبي"
                      autoComplete="name"
                      maxLength={50}
                      disabled={isBusy}
                      className="min-h-[46px] w-full rounded-xl border border-amber-200/18 bg-[#0A0718] pr-10 pl-3.5 text-sm text-white placeholder:text-slate-500 transition-colors focus:border-amber-400/70 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-200"
                >
                  البريد الإلكتروني
                </label>
                <div className="relative flex items-center">
                  <Mail
                    className="pointer-events-none absolute right-3.5 h-4 w-4 text-amber-300/75"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    data-testid="login-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    dir="ltr"
                    disabled={isBusy}
                    className="min-h-[46px] w-full rounded-xl border border-amber-200/18 bg-[#0A0718] pr-10 pl-3.5 text-left text-sm text-white placeholder:text-slate-500 transition-colors focus:border-amber-400/70 focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-slate-200"
                >
                  كلمة المرور
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute right-3.5 h-4 w-4 text-amber-300/75"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    data-testid="login-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? '6 أحرف على الأقل' : '••••••••'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    dir="ltr"
                    disabled={isBusy}
                    className="min-h-[46px] w-full rounded-xl border border-amber-200/18 bg-[#0A0718] pr-10 pl-11 text-left text-sm text-white placeholder:text-slate-500 transition-colors focus:border-amber-400/70 focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-1 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-amber-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {combinedError && (
                <div
                  role="alert"
                  data-testid="login-error-banner"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                  <span>{combinedError}</span>
                </div>
              )}

              <button
                type="submit"
                data-testid="login-submit-btn"
                disabled={isBusy}
                className="luxe-gold-btn mt-1 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold transition-all disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submittingEmail ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{mode === 'login' ? 'جاري تسجيل الدخول...' : 'جاري إنشاء الحساب...'}</span>
                  </>
                ) : (
                  <span>{mode === 'login' ? 'دخول إلى صَوتنا' : 'إنشاء الحساب والدخول'}</span>
                )}
              </button>
            </form>

            {/* Hairline Divider */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-semibold text-slate-400">أو المتابعة السريعة</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              data-testid="google-signin-btn"
              onClick={() => void handleGoogleClick()}
              disabled={isBusy}
              className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-amber-100/25 bg-gradient-to-b from-white to-amber-50 px-4 text-sm font-bold text-[#0B0D12] shadow-[0_8px_20px_-8px_rgba(255,255,255,0.28)] transition-all hover:brightness-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {submittingGoogle ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#0B0D12]" aria-hidden="true" />
                  <span>جاري الاتصال بحساب Google...</span>
                </>
              ) : (
                <>
                  <GoogleMarkIcon />
                  <span>المتابعة عبر حساب Google</span>
                </>
              )}
            </button>

            {onGuestSignIn && (
              <button
                type="button"
                data-testid="guest-signin-btn"
                onClick={() => void handleGuestClick()}
                disabled={isBusy}
                className="mt-2.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300/28 bg-[#1a1135]/85 px-4 text-sm font-bold text-amber-100 shadow-[inset_0_1px_0_rgba(253,230,138,0.16)] transition-all hover:border-amber-300/50 hover:bg-[#231747] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submittingGuest ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-300" aria-hidden="true" />
                    <span>جاري الدخول كزائر...</span>
                  </>
                ) : (
                  <>
                    <User className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>الدخول كزائر</span>
                  </>
                )}
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
