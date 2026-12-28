import { useState } from 'react';
import {
  BadgeCheck,
  Check,
  Coins,
  Crown,
  DoorOpen,
  Gem,
  Image as ImageIcon,
  MessageSquare,
  Palette,
  Sparkles,
  Sticker,
} from 'lucide-react';
import type { CosmeticCategory, CosmeticItem, CurrencyType, RoomThemeItem, UserProfile, VipPackage } from '../types';
import { getLiveRoomThemesCatalog, getLiveVipPackagesCatalog } from '../data/themesRegistry';
import { getCosmeticsByCategory } from '../data/cosmeticsRegistry';
import { formatUserCoins, isUserPrimaryOwner } from '../utils/ownerPrivileges';
import { Avatar } from './Avatar';
import { UserVerifyBadge } from './CosmeticVisuals';
import { OwnerEmblem } from './OwnerEmblem';
import { CustomEntryBanner, VipEntryBanner } from './VipEntryBanner';
import { AnimatedRoomBackground } from './AnimatedRoomBackground';

interface StoreViewProps {
  currentUser: UserProfile;
  storeCosmetics?: CosmeticItem[];
  storeThemes?: RoomThemeItem[];
  storeVipPackages?: VipPackage[];
  onPurchaseVip: (
    packageId: string
  ) => Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number; remainingGems?: number; currency?: CurrencyType }>;
  onPurchaseTheme: (
    themeId: string
  ) => Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number; remainingGems?: number; currency?: CurrencyType }>;
  onPurchaseCosmetic: (
    itemId: string
  ) => Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number; remainingGems?: number; currency?: CurrencyType }>;
  onEquipCosmetic: (
    category: 'avatar_frame' | 'verify_badge' | 'chat_frame' | 'chat_wallpaper' | 'entry_banner',
    itemId: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

type StoreTab =
  | 'vip'
  | 'entry_banners'
  | 'frames'
  | 'badges'
  | 'chat_frames'
  | 'chat_wallpapers'
  | 'stickers'
  | 'themes';

const STORE_TABS: Array<{ id: StoreTab; label: string; icon: typeof Crown }> = [
  { id: 'vip', label: 'VIP', icon: Crown },
  { id: 'entry_banners', label: 'إشعارات الدخول', icon: DoorOpen },
  { id: 'frames', label: 'إطارات الصور', icon: Sparkles },
  { id: 'badges', label: 'التوثيق', icon: BadgeCheck },
  { id: 'chat_frames', label: 'إطارات الدردشة', icon: MessageSquare },
  { id: 'chat_wallpapers', label: 'خلفية الدردشة', icon: ImageIcon },
  { id: 'stickers', label: 'الملصقات', icon: Sticker },
  { id: 'themes', label: 'خلفية الغرف', icon: Palette },
];

export function StoreView({
  currentUser,
  storeCosmetics,
  storeThemes,
  storeVipPackages,
  onPurchaseVip,
  onPurchaseTheme,
  onPurchaseCosmetic,
  onEquipCosmetic,
}: StoreViewProps) {
  const [subTab, setSubTab] = useState<StoreTab>('vip');
  const [statusMsg, setStatusMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const myGems = Math.max(0, Math.floor(Number(currentUser.gems) || 0));
  const liveVipPackages =
    storeVipPackages && storeVipPackages.length > 0
      ? storeVipPackages
      : getLiveVipPackagesCatalog();

  const ownedThemeSet = new Set(currentUser.ownedThemes ?? []);
  const ownedCosmeticSet = new Set(currentUser.ownedCosmetics ?? []);
  const isUnlimited = isUserPrimaryOwner(currentUser);
  const isRoyalVip = currentUser.vipTier === 'royal' || isUnlimited;

  const liveSourceCosmetics = storeCosmetics;
  const pickLiveCategory = (cat: CosmeticCategory): CosmeticItem[] => {
    if (liveSourceCosmetics && liveSourceCosmetics.length > 0) {
      return liveSourceCosmetics.filter((c) => c.category === cat && c.enabled !== false);
    }
    return getCosmeticsByCategory(cat);
  };
  const liveFrames = pickLiveCategory('avatar_frame');
  const liveBadges = pickLiveCategory('verify_badge');
  const liveChatFrames = pickLiveCategory('chat_frame');
  const liveChatWallpapers = pickLiveCategory('chat_wallpaper');
  const liveEntryBanners = pickLiveCategory('entry_banner');
  const liveStickerPacks = pickLiveCategory('sticker_pack');
  const liveThemes =
    storeThemes && storeThemes.length > 0
      ? storeThemes.filter((t) => t.enabled !== false)
      : getLiveRoomThemesCatalog().filter((t) => t.enabled !== false);

  const getEquippedForCategory = (cat: CosmeticCategory): string | undefined => {
    if (cat === 'avatar_frame') return currentUser.equippedAvatarFrame;
    if (cat === 'verify_badge') return currentUser.equippedVerifyBadge;
    if (cat === 'chat_frame') return currentUser.equippedChatFrame;
    if (cat === 'chat_wallpaper') return currentUser.equippedChatWallpaper;
    if (cat === 'entry_banner') return currentUser.equippedEntryBanner;
    return undefined;
  };

  const handleBuyOrEquip = async (item: CosmeticItem) => {
    const owned = isUnlimited || ownedCosmeticSet.has(item.id);
    const equippable = item.category !== 'sticker_pack';
    const equippedId = getEquippedForCategory(item.category);
    const isEquipped = equippable && equippedId === item.id;

    setBusyId(item.id);
    try {
      if (owned) {
        if (item.category === 'sticker_pack') return;
        const nextId = isEquipped ? '' : item.id;
        const res = await onEquipCosmetic(item.category, nextId);
        if (!res.ok) {
          setStatusMsg(res.error || 'تعذر تحديث التفعيل.');
          return;
        }
        setStatusMsg(nextId ? `تم تفعيل "${item.name}" لحسابك` : `تم إزالة "${item.name}"`);
        return;
      }

      const itemCurrency: CurrencyType = item.currency === 'gems' ? 'gems' : 'coins';
      const res = await onPurchaseCosmetic(item.id);
      if (!res.ok) {
        setStatusMsg(res.error || 'تعذر إتمام الشراء.');
        return;
      }
      if (itemCurrency === 'gems') {
        const remGems = typeof res.remainingGems === 'number' ? res.remainingGems : Math.max(0, myGems - item.price);
        setStatusMsg(
          isUnlimited
            ? `تم الحصول على "${item.name}" · الرصيد: ∞ بلا حدود`
            : `تم شراء "${item.name}" بـ ${(res.deductedAmount ?? item.price).toLocaleString('en-US')} جوهرة · المتبقي: ${remGems.toLocaleString('en-US')} جوهرة`
        );
      } else {
        const remCoins =
          typeof res.remainingCoins === 'number'
            ? res.remainingCoins
            : Math.max(0, currentUser.coins - item.price);
        setStatusMsg(
          isUnlimited
            ? `تم الحصول على "${item.name}" · الرصيد: ∞ بلا حدود`
            : `تم شراء "${item.name}" · تم خصم ${(res.deductedAmount ?? item.price).toLocaleString('en-US')} ذهب · المتبقي: ${remCoins.toLocaleString('en-US')} ذهب`
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const renderCosmeticFooter = (item: CosmeticItem) => {
    const owned = isUnlimited || ownedCosmeticSet.has(item.id);
    const equippable = item.category !== 'sticker_pack';
    const isEquipped = equippable && getEquippedForCategory(item.category) === item.id;
    const itemCurrency: CurrencyType = item.currency === 'gems' ? 'gems' : 'coins';
    const activeBalance = itemCurrency === 'gems' ? myGems : currentUser.coins;
    const canAfford = isUnlimited || owned || activeBalance >= item.price;
    const remainingAfter = Math.max(0, activeBalance - item.price);

    return (
      <div className="mt-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className={`inline-flex items-center gap-1 font-mono-num font-bold ${itemCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}>
            {itemCurrency === 'gems' ? <Gem className="h-3 w-3" /> : <Coins className="h-3 w-3" />}
            {item.price.toLocaleString('en-US')} {itemCurrency === 'gems' ? 'جوهرة' : 'ذهب'}
          </span>
          {!owned && !isUnlimited && (
            <span className={`font-mono-num truncate text-[10px] ${canAfford ? 'text-slate-300' : 'text-rose-300'}`}>
              {canAfford ? `المتبقي: ${remainingAfter.toLocaleString('en-US')}` : 'غير كافٍ'}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={busyId === item.id || (!owned && !canAfford) || (owned && !equippable)}
          onClick={() => void handleBuyOrEquip(item)}
          className={`min-h-[34px] w-full rounded-xl text-[11px] font-extrabold transition-colors disabled:opacity-55 ${
            isEquipped
              ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
              : owned
                ? equippable
                  ? 'luxe-violet-btn text-white'
                  : 'bg-emerald-500/20 text-emerald-300 cursor-default'
                : 'luxe-gold-btn'
          }`}
        >
          {busyId === item.id
            ? 'جاري...'
            : isEquipped
              ? 'مفعّل (اضغط للإزالة)'
              : owned
                ? equippable
                  ? 'تفعيل'
                  : 'مملوكة ✓'
                : 'شراء وتفعيل'}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4" data-testid="store-view">
      {/* Store Header & Category Strip */}
      <section className="studio-panel relative overflow-hidden rounded-3xl p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(245,158,11,0.22),transparent_55%),radial-gradient(circle_at_10%_100%,rgba(168,85,247,0.22),transparent_55%)]"
        />
        <div className="relative flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-lg font-extrabold text-white">متجر صَوتنا الملكي</h1>
              {isUnlimited && <OwnerEmblem variant="mark" />}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">
              VIP، إطارات، توثيق، خلفيات دردشة وغرف، وملصقات حصرية
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0" data-testid="store-coins-balance">
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#12062a] px-2.5 py-1.5">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-200">
                <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span className="font-mono-num">{formatUserCoins(currentUser)}</span>
              </span>
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-teal-200">
                <Gem className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                <span className="font-mono-num">{myGems.toLocaleString('en-US')}</span>
              </span>
            </div>
            <span className="text-[10px] text-slate-300/80">
              العملة محددة لكل منتج
            </span>
          </div>
        </div>

        {/* Scrollable Luxury Sub-Tabs */}
        <div className="relative mt-3 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {STORE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`store-tab-${tab.id}`}
                onClick={() => {
                  setSubTab(tab.id);
                  setStatusMsg('');
                }}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition-all ${
                  active
                    ? 'luxe-gold-btn shadow-[0_4px_14px_rgba(245,196,76,0.35)]'
                    : 'border border-white/10 bg-[#12062a]/90 text-slate-200 hover:border-amber-300/35'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {statusMsg && (
        <div className="rounded-2xl border border-amber-300/35 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
          {statusMsg}
        </div>
      )}

      {/* 1. VIP Subscriptions with animated room entry banners */}
      {subTab === 'vip' && (
        <div className="space-y-3">
          {liveVipPackages.map((pkg, idx) => {
            const isOwned = currentUser.vipTier === pkg.tier;
            const tierRank: Record<string, number> = { none: 0, silver: 1, gold: 2, royal: 3 };
            const currentRank = isUnlimited ? 3 : tierRank[currentUser.vipTier || 'none'] ?? 0;
            const pkgRank = tierRank[pkg.tier] ?? 1;
            const isHigherOwned = !isOwned && currentRank > pkgRank;
            const pkgCurrency: CurrencyType = pkg.currency === 'gems' ? 'gems' : 'coins';
            const pkgUnitLabel = pkgCurrency === 'gems' ? 'جوهرة' : 'ذهب';
            const activeBalance = pkgCurrency === 'gems' ? myGems : currentUser.coins;
            const canAfford = isUnlimited || activeBalance >= pkg.priceCoins;
            const remainingAfter = Math.max(0, activeBalance - pkg.priceCoins);
            return (
              <div
                key={pkg.id}
                data-testid={`vip-package-card-${pkg.tier}`}
                className={`studio-panel rounded-3xl p-4 transition-all ${
                  isOwned
                    ? 'border-amber-300/70 shadow-[0_0_24px_rgba(245,196,76,0.16)]'
                    : pkg.tier === 'royal'
                      ? 'border-amber-300/40'
                      : ''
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
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h2 className="font-display text-sm font-extrabold text-white">{pkg.name}</h2>
                        <span className="rounded-md border border-amber-300/25 bg-amber-400/10 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                          المستوى {idx + 1}
                        </span>
                      </div>
                      <p className={`inline-flex items-center gap-1 text-xs font-bold ${pkgCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}>
                        {pkgCurrency === 'gems' ? <Gem className="h-3.5 w-3.5" aria-hidden="true" /> : <Coins className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span className="font-mono-num">{pkg.priceCoins.toLocaleString('en-US')}</span> {pkgUnitLabel}
                      </p>
                      {!isOwned && !isUnlimited && (
                        <p className={`text-[10px] font-mono-num ${canAfford ? 'text-slate-300' : 'text-rose-300'}`}>
                          {canAfford
                            ? `المتبقي بعد التفعيل: ${remainingAfter.toLocaleString('en-US')} ${pkgUnitLabel}`
                            : 'الرصيد غير كافٍ للتفعيل'}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isOwned || (!canAfford && !isUnlimited)}
                    onClick={async () => {
                      const res = await onPurchaseVip(pkg.id);
                      if (!res.ok) {
                        setStatusMsg(res.error || 'تعذر تفعيل الباقة.');
                        return;
                      }
                      const remValue =
                        pkgCurrency === 'gems'
                          ? typeof res.remainingGems === 'number'
                            ? res.remainingGems
                            : Math.max(0, myGems - pkg.priceCoins)
                          : typeof res.remainingCoins === 'number'
                            ? res.remainingCoins
                            : Math.max(0, currentUser.coins - pkg.priceCoins);
                      setStatusMsg(
                        isUnlimited
                          ? `تم تفعيل ${pkg.name} لحسابك! الرصيد: ∞ بلا حدود`
                          : `تم تفعيل ${pkg.name} · المتبقي: ${remValue.toLocaleString('en-US')} ${pkgUnitLabel}`
                      );
                    }}
                    className={`min-h-[36px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold disabled:opacity-55 ${
                      isOwned
                        ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                        : isHigherOwned
                          ? 'border border-white/15 bg-white/10 text-slate-200'
                          : 'luxe-gold-btn'
                    }`}
                  >
                    {isOwned ? 'مفعّلة' : isHigherOwned ? 'اختيار' : 'تفعيل'}
                  </button>
                </div>

                {/* Live Animated Preview of the Unlocked Room Entry Banner */}
                <div className="mt-3 rounded-2xl border border-amber-300/18 bg-[#160730]/90 px-2.5 py-2.5">
                  <p className="mb-1.5 text-[10px] font-bold text-amber-200/85">
                    معاينة حركة إشعار دخول الغرفة المرفق بهذه الباقة:
                  </p>
                  <div className="mx-auto max-w-[264px]">
                    <VipEntryBanner
                      tier={pkg.tier}
                      displayName={currentUser.displayName}
                      avatarUrl={currentUser.avatarUrl}
                      level={currentUser.level}
                      compact
                    />
                  </div>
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

      {/* 2. Avatar Frames */}
      {subTab === 'frames' && (
        <div className="grid grid-cols-2 gap-3" data-testid="store-frames-grid">
          {liveFrames.map((item) => {
            const isAnimatedFrame = Boolean(
              item.isAnimated ||
                item.frameAnimation ||
                item.frameVideoUrl ||
                item.frameImageUrl?.includes('/assets/frames/')
            );
            return (
              <div key={item.id} className="studio-card relative flex flex-col rounded-2xl p-3">
                {isAnimatedFrame && (
                  <span className="absolute top-2 left-2 z-20 rounded-md border border-amber-300/45 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200 backdrop-blur-xs">
                    متحرك ✨
                  </span>
                )}
                <div className="flex flex-col items-center py-8">
                  <Avatar
                    src={currentUser.avatarUrl}
                    name={currentUser.displayName}
                    size="lg"
                    avatarFrameId={item.id}
                    showOwnerBadge={false}
                  />
                  <p className="mt-6 text-center text-xs font-bold text-white">{item.name}</p>
                  <p className="mt-0.5 text-center text-[10px] leading-snug text-slate-400">
                    {item.description}
                  </p>
                </div>
                {renderCosmeticFooter(item)}
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Verification Badges */}
      {subTab === 'badges' && (
        <div className="grid grid-cols-2 gap-3" data-testid="store-badges-grid">
          {liveBadges.map((item) => (
            <div key={item.id} className="studio-card relative flex flex-col justify-between rounded-2xl p-3">
              {(item.isAnimated || item.badgeAnimation) && (
                <span className="absolute top-2 left-2 z-20 rounded-md border border-teal-300/45 bg-teal-500/20 px-1.5 py-0.5 text-[9px] font-black text-teal-200 backdrop-blur-xs">
                  متحرك ✨
                </span>
              )}
              <div>
                <div className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#12062a] px-2.5 py-3">
                  <UserVerifyBadge badgeId={item.id} size="md" />
                  <span className="truncate text-xs font-extrabold text-amber-50">
                    {currentUser.displayName}
                  </span>
                </div>
                <p className="mt-2 text-xs font-bold text-white">{item.name}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{item.description}</p>
              </div>
              {renderCosmeticFooter(item)}
            </div>
          ))}
        </div>
      )}

      {/* 4. Chat Bubble Frames */}
      {subTab === 'chat_frames' && (
        <div className="space-y-2.5" data-testid="store-chat-frames-grid">
          {liveChatFrames.map((item) => (
            <div key={item.id} className="studio-card rounded-2xl p-3">
              <div className="mb-2.5 flex justify-center">
                <div
                  className="max-w-[92%] rounded-2xl px-3.5 py-2 text-xs font-semibold text-white"
                  style={{
                    background: item.bubbleBg,
                    border: item.bubbleBorder,
                    boxShadow: item.bubbleShadow,
                  }}
                >
                  أهلاً بالجميع في غرفة صَوتنا الملكية ✨
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{item.name}</p>
                  <p className="text-[10px] text-slate-400">{item.description}</p>
                </div>
              </div>
              {renderCosmeticFooter(item)}
            </div>
          ))}
        </div>
      )}

      {/* 5. Chat Wallpapers */}
      {subTab === 'chat_wallpapers' && (
        <div className="grid grid-cols-2 gap-3" data-testid="store-chat-wallpapers-grid">
          {liveChatWallpapers.map((item) => (
            <div key={item.id} className="studio-card flex flex-col overflow-hidden rounded-2xl p-2">
              <div
                className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/10"
                style={item.wallpaperCss ? { background: item.wallpaperCss } : undefined}
              >
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-x-2 bottom-2 space-y-1">
                  <div className="w-3/4 rounded-lg bg-white/15 px-2 py-1 text-[9px] text-white backdrop-blur-sm">
                    مرحباً يا صديقي
                  </div>
                  <div className="mr-auto w-2/3 rounded-lg bg-amber-400/30 px-2 py-1 text-[9px] text-amber-50 backdrop-blur-sm">
                    أهلاً بك ✨
                  </div>
                </div>
              </div>
              <p className="mt-2 truncate px-1 text-xs font-bold text-white">{item.name}</p>
              <div className="px-0.5">{renderCosmeticFooter(item)}</div>
            </div>
          ))}
        </div>
      )}

      {/* 5b. Animated Login / Room Entry Notifications */}
      {subTab === 'entry_banners' && (
        <div className="space-y-3" data-testid="store-entry-banners-grid">
          {liveEntryBanners.map((item) => (
            <div key={item.id} className="studio-panel rounded-3xl p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate font-display text-sm font-extrabold text-white">
                      {item.name}
                    </h2>
                    <span className="shrink-0 rounded-md border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-200">
                      متحرك ✨
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">{item.description}</p>
                </div>
              </div>

              <div className="mt-3 rounded-2xl border border-white/10 bg-[#120528]/90 px-2.5 py-3">
                <div className="mx-auto max-w-[274px]">
                  <CustomEntryBanner
                    entryStyle={item.entryStyle}
                    displayName={currentUser.displayName}
                    avatarUrl={currentUser.avatarUrl}
                    level={currentUser.level}
                  />
                </div>
              </div>

              {renderCosmeticFooter(item)}
            </div>
          ))}
        </div>
      )}

      {/* 6. Sticker Packs (36 extracted stickers) */}
      {subTab === 'stickers' && (
        <div className="space-y-3" data-testid="store-stickers-grid">
          {liveStickerPacks.map((pack) => (
            <div key={pack.id} className="studio-panel rounded-3xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-extrabold text-white">{pack.name}</h2>
                  <p className="mt-0.5 text-[11px] text-slate-300">{pack.description}</p>
                </div>
                <span className="shrink-0 rounded-full border border-amber-300/35 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                  {(pack.stickers ?? []).length} ملصقاً
                </span>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2 rounded-2xl border border-amber-300/18 bg-[#14062b]/90 p-2.5">
                {(pack.stickers ?? []).slice(0, 8).map((url, idx) => (
                  <div
                    key={url}
                    className="flex aspect-square items-center justify-center rounded-xl bg-white/[0.04] p-1"
                  >
                    <img
                      src={url}
                      alt={`${pack.name} ${idx + 1}`}
                      loading="lazy"
                      className="h-full w-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
                    />
                  </div>
                ))}
              </div>

              {renderCosmeticFooter(pack)}
            </div>
          ))}
        </div>
      )}

      {/* 7. Room Backgrounds */}
      {subTab === 'themes' && (
        <div className="grid grid-cols-2 gap-3" data-testid="store-themes-grid">
          {liveThemes.map((theme) => {
            const isOwned = theme.price === 0 || isRoyalVip || ownedThemeSet.has(theme.id);
            const themeCurrency: CurrencyType = theme.currency === 'gems' ? 'gems' : 'coins';
            const activeBalance = themeCurrency === 'gems' ? myGems : currentUser.coins;
            const canAfford = isUnlimited || isOwned || activeBalance >= theme.price;
            return (
              <div
                key={theme.id}
                className="studio-card flex flex-col overflow-hidden rounded-2xl p-2"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#0D0A1C]">
                  {theme.isAnimated && theme.animatedVariant ? (
                    <AnimatedRoomBackground variant={theme.animatedVariant} compact />
                  ) : theme.imageUrl ? (
                    <img src={theme.imageUrl} alt={theme.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full" style={{ background: theme.gradientCss }} />
                  )}
                  {theme.isAnimated && (
                    <span className="absolute top-1.5 left-1.5 rounded-md border border-amber-300/45 bg-black/65 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-200">
                      متحرك ✨
                    </span>
                  )}
                  <span className={`absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-0.5 text-[10px] font-bold ${themeCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}>
                    {themeCurrency === 'gems' ? <Gem className="h-3 w-3" /> : <Coins className="h-3 w-3" />}
                    <span className="font-mono-num">
                      {theme.price === 0 ? 'مجاني' : `${theme.price.toLocaleString('en-US')} ${themeCurrency === 'gems' ? 'جوهرة' : 'ذهب'}`}
                    </span>
                  </span>
                </div>
                <p className="mt-2 truncate px-1 text-xs font-bold text-white">{theme.name}</p>
                {!isOwned && !isUnlimited && (
                  <p className={`px-1 text-[10px] font-mono-num ${canAfford ? 'text-slate-300' : 'text-rose-300'}`}>
                    {canAfford
                      ? `المتبقي بعد الشراء: ${(activeBalance - theme.price).toLocaleString('en-US')} ${themeCurrency === 'gems' ? 'جوهرة' : 'ذهب'}`
                      : 'الرصيد غير كافٍ'}
                  </p>
                )}
                <button
                  type="button"
                  disabled={isOwned || (!canAfford && !isUnlimited)}
                  onClick={async () => {
                    const res = await onPurchaseTheme(theme.id);
                    if (!res.ok) {
                      setStatusMsg(res.error || 'تعذر شراء الخلفية.');
                      return;
                    }
                    const remValue =
                      themeCurrency === 'gems'
                        ? typeof res.remainingGems === 'number'
                          ? res.remainingGems
                          : Math.max(0, myGems - theme.price)
                        : typeof res.remainingCoins === 'number'
                          ? res.remainingCoins
                          : Math.max(0, currentUser.coins - theme.price);
                    setStatusMsg(
                      isUnlimited
                        ? `تم امتلاك خلفية "${theme.name}" · الرصيد: ∞ بلا حدود`
                        : `تم امتلاك "${theme.name}" · تم خصم ${(res.deductedAmount ?? theme.price).toLocaleString('en-US')} ${themeCurrency === 'gems' ? 'جوهرة' : 'ذهب'} · المتبقي: ${remValue.toLocaleString('en-US')} ${themeCurrency === 'gems' ? 'جوهرة' : 'ذهب'}`
                    );
                  }}
                  className={`mt-2 min-h-[34px] w-full rounded-xl text-[11px] font-extrabold disabled:opacity-50 ${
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
