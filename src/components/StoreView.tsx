import { useState } from 'react';
import { Check, Crown, Palette } from 'lucide-react';
import type { UserProfile } from '../types';
import { ROOM_THEMES_CATALOG, VIP_PACKAGES } from '../data/themesRegistry';
import { formatUserCoins, isUserPrimaryOwner } from '../utils/ownerPrivileges';
import { OwnerEmblem } from './OwnerEmblem';

interface StoreViewProps {
  currentUser: UserProfile;
  onPurchaseVip: (packageId: string) => Promise<{ ok: boolean; error?: string }>;
  onPurchaseTheme: (themeId: string) => Promise<{ ok: boolean; error?: string }>;
}

type StoreTab = 'vip' | 'themes';

export function StoreView({
  currentUser,
  onPurchaseVip,
  onPurchaseTheme,
}: StoreViewProps) {
  const [subTab, setSubTab] = useState<StoreTab>('vip');
  const [statusMsg, setStatusMsg] = useState('');

  const ownedSet = new Set(currentUser.ownedThemes ?? []);

  return (
    <div className="space-y-4" data-testid="store-view">
      {/* Store Banner */}
      <section className="studio-panel relative overflow-hidden rounded-3xl p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(245,158,11,0.22),transparent_55%),radial-gradient(circle_at_10%_100%,rgba(168,85,247,0.22),transparent_55%)]"
        />
        <div className="relative flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-lg font-extrabold text-white">متجر صَوتنا الملكي</h1>
              {isUserPrimaryOwner(currentUser) && <OwnerEmblem variant="mark" />}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">
              عضويات VIP وخلفيات الغرف الفاخرة
            </p>
          </div>
          <div className="rounded-2xl border border-amber-400/35 bg-[#161230] px-3 py-2 text-center shrink-0">
            <p className="text-[10px] text-amber-200/80">رصيدك</p>
            <p className="font-mono-num text-sm font-black text-amber-300" data-testid="store-coins-balance">
              {formatUserCoins(currentUser, { withLabel: true })}
            </p>
          </div>
        </div>

        <div className="relative mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0D0A1D] p-1">
          <button
            type="button"
            onClick={() => setSubTab('vip')}
            className={`min-h-[36px] rounded-xl text-xs font-bold transition-colors ${
              subTab === 'vip' ? 'luxe-gold-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            باقات VIP
          </button>
          <button
            type="button"
            onClick={() => setSubTab('themes')}
            className={`min-h-[36px] rounded-xl text-xs font-bold transition-colors ${
              subTab === 'themes' ? 'luxe-gold-btn' : 'text-slate-300 hover:text-white'
            }`}
          >
            خلفيات الغرف
          </button>
        </div>
      </section>

      {statusMsg && (
        <div className="rounded-2xl border border-amber-300/35 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
          {statusMsg}
        </div>
      )}

      {subTab === 'vip' && (
        <div className="space-y-3">
          {VIP_PACKAGES.map((pkg) => {
            const isOwned = currentUser.vipTier === pkg.tier;
            return (
              <div
                key={pkg.id}
                className={`studio-panel rounded-3xl p-4 transition-all ${
                  isOwned ? 'border-amber-300/70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-[#1A1538]"
                      style={{ color: pkg.badgeColor }}
                    >
                      <Crown className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-sm font-extrabold text-white">{pkg.name}</h2>
                      <p className="text-xs font-bold text-amber-300">
                        <span className="font-mono-num">{pkg.priceCoins.toLocaleString('en-US')}</span> عملة
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isOwned}
                    onClick={async () => {
                      const res = await onPurchaseVip(pkg.id);
                      setStatusMsg(
                        res.ok
                          ? `تم تفعيل ${pkg.name} لحسابك بنجاح!`
                          : res.error || 'تعذر تفعيل الباقة.'
                      );
                    }}
                    className={`min-h-[36px] rounded-xl px-3.5 text-xs font-extrabold ${
                      isOwned
                        ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                        : 'luxe-gold-btn'
                    }`}
                  >
                    {isOwned ? 'مفعّلة' : 'تفعيل'}
                  </button>
                </div>

                <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
                  {pkg.perks.map((perk) => (
                    <li key={perk} className="flex items-center gap-2 text-[11px] text-slate-200">
                      <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'themes' && (
        <div className="grid grid-cols-2 gap-3">
          {ROOM_THEMES_CATALOG.map((theme) => {
            const isOwned = theme.price === 0 || ownedSet.has(theme.id);
            return (
              <div
                key={theme.id}
                className="studio-card flex flex-col overflow-hidden rounded-2xl p-2"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#0D0A1C]">
                  {theme.imageUrl ? (
                    <img src={theme.imageUrl} alt={theme.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full" style={{ background: theme.gradientCss }} />
                  )}
                  <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    <Palette className="h-3 w-3" />
                    <span className="font-mono-num">
                      {theme.price === 0 ? 'مجاني' : theme.price.toLocaleString('en-US')}
                    </span>
                  </span>
                </div>
                <p className="mt-2 truncate text-xs font-bold text-white px-1">{theme.name}</p>
                <button
                  type="button"
                  disabled={isOwned}
                  onClick={async () => {
                    const res = await onPurchaseTheme(theme.id);
                    setStatusMsg(
                      res.ok
                        ? `تم امتلاك خلفية "${theme.name}" بنجاح`
                        : res.error || 'تعذر شراء الخلفية.'
                    );
                  }}
                  className={`mt-2 min-h-[34px] w-full rounded-xl text-[11px] font-extrabold ${
                    isOwned ? 'bg-emerald-500/20 text-emerald-300' : 'luxe-violet-btn text-white'
                  }`}
                >
                  {isOwned ? 'مملوكة' : 'شراء الخلفية'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
