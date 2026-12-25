import { useState } from 'react';
import { Check, Coins, Sparkles, X } from 'lucide-react';
import type { RoomThemeItem } from '../types';
import { ROOM_THEMES_CATALOG, getLiveRoomThemesCatalog } from '../data/themesRegistry';
import { AnimatedRoomBackground } from './AnimatedRoomBackground';

interface RoomThemeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBackgroundId?: string;
  ownedThemes: string[];
  userCoins: number;
  isRoyalVip?: boolean;
  hasUnlimitedCoins?: boolean;
  onSelectOrPurchaseTheme: (
    theme: RoomThemeItem
  ) => Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }>;
}

export function RoomThemeModal({
  isOpen,
  onClose,
  currentBackgroundId,
  ownedThemes,
  userCoins,
  isRoyalVip = false,
  hasUnlimitedCoins = false,
  onSelectOrPurchaseTheme,
}: RoomThemeModalProps) {
  const [activeCat, setActiveCat] = useState<'gallery' | 'premium' | 'customize'>('premium');
  const [selectedId, setSelectedId] = useState(currentBackgroundId || ROOM_THEMES_CATALOG[0].id);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const list = getLiveRoomThemesCatalog().filter((t) => t.category === activeCat);

  const handleApply = async (theme: RoomThemeItem) => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusyId(theme.id);
    const res = await onSelectOrPurchaseTheme(theme);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'تعذر تفعيل الخلفية.');
      return;
    }
    setSelectedId(theme.id);
    const deducted = res.deductedAmount ?? 0;
    if (deducted > 0 && !hasUnlimitedCoins) {
      const rem =
        typeof res.remainingCoins === 'number'
          ? res.remainingCoins
          : Math.max(0, userCoins - deducted);
      setSuccessMsg(
        `تم شراء "${theme.name}" · تم خصم ${deducted.toLocaleString('en-US')} عملة · المتبقي: ${rem.toLocaleString('en-US')} عملة`
      );
    } else {
      setSuccessMsg(`تم تفعيل خلفية "${theme.name}" بنجاح`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="اختيار خلفية الغرفة"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="studio-panel max-h-[88dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl md:rounded-3xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق متجر الخلفيات"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#170E2E] text-slate-200 hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="text-center">
            <h2 className="font-display text-base font-bold text-white">اختر خلفية الغرفة</h2>
            <p className="text-[10px] text-slate-400">كل خلفية تملكها تعمل في الغرف والدردشة</p>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-amber-400/35 bg-[#1B1136] px-2.5 py-1 text-[11px] font-bold text-amber-300">
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono-num">
              {hasUnlimitedCoins ? '∞ بلا حدود' : userCoins.toLocaleString('en-US')}
            </span>
          </div>
        </div>

        {/* Reference-inspired 3-tab switcher (Gallery / Premium / Customize) */}
        <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-2xl bg-[#110924] p-1 border border-violet-300/15">
          {(
            [
              { id: 'gallery', label: 'المعرض' },
              { id: 'premium', label: 'مميز VIP' },
              { id: 'customize', label: 'تخصيص' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCat(tab.id)}
              className={`min-h-[36px] rounded-xl text-xs font-bold transition-all ${
                activeCat === tab.id
                  ? 'luxe-violet-btn'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        {successMsg && !errorMsg && (
          <p className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
            {successMsg}
          </p>
        )}

        {/* 3-Column Theme Grid matching luxury reference */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {list.map((theme) => {
            const isOwned = theme.price === 0 || isRoyalVip || ownedThemes.includes(theme.id);
            const isSelected = selectedId === theme.id || currentBackgroundId === theme.id;

            return (
              <div
                key={theme.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-[#120A26] transition-all ${
                  isSelected
                    ? 'border-amber-400 ring-2 ring-amber-400/35'
                    : 'border-violet-300/15 hover:border-violet-400/50'
                }`}
              >
                <div className="relative h-24 w-full overflow-hidden bg-[#0b0419]">
                  {theme.isAnimated && theme.animatedVariant ? (
                    <AnimatedRoomBackground variant={theme.animatedVariant} compact />
                  ) : theme.imageUrl ? (
                    <img
                      src={theme.imageUrl}
                      alt={theme.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full" style={{ background: theme.gradientCss }} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D071D] via-transparent to-transparent" />
                  {theme.isAnimated && (
                    <span className="absolute top-1.5 left-1.5 rounded-md border border-amber-300/45 bg-black/65 px-1.5 py-0.5 text-[8.5px] font-extrabold text-amber-200">
                      متحرك ✨
                    </span>
                  )}
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[#090612] shadow">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                  <span className="absolute bottom-1 inset-x-1.5 truncate text-[10px] font-bold text-white drop-shadow">
                    {theme.name}
                  </span>
                </div>

                <div className="p-1.5 text-center space-y-1.5">
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-amber-300">
                    {isOwned ? (
                      <span className="text-emerald-300">ممتلك</span>
                    ) : (
                      <>
                        <Coins className="h-3 w-3" aria-hidden="true" />
                        <span className="font-mono-num">{theme.price.toLocaleString('en-US')}</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === theme.id}
                    onClick={() => void handleApply(theme)}
                    className={`w-full rounded-xl py-1.5 text-[11px] font-bold transition-all ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : isOwned
                          ? 'luxe-gold-btn'
                          : 'luxe-violet-btn'
                    }`}
                  >
                    {busyId === theme.id
                      ? '...'
                      : isSelected
                        ? 'مفعّل'
                        : isOwned
                          ? 'تطبيق'
                          : 'شراء'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-sky-400 via-violet-500 to-fuchsia-500 text-sm font-extrabold text-white shadow-lg"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>حفظ والعودة للغرفة</span>
        </button>
      </div>
    </div>
  );
}
