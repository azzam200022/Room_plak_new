import { useRef, useState } from 'react';
import {
  BadgeCheck,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Palette,
  Plus,
  Save,
  Sparkles,
  Sticker,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CosmeticCategory, CosmeticItem, CurrencyType, RoomThemeItem, VipPackage } from '../types';
import {
  deleteAdminCosmeticApi,
  deleteAdminThemeApi,
  updateAdminVipPackageApi,
  uploadAdminMediaApi,
  upsertAdminCosmeticApi,
  upsertAdminThemeApi,
} from '../services/apiClient';
import { setLiveCosmeticsCatalog } from '../data/cosmeticsRegistry';
import { getLiveVipPackagesCatalog, setLiveRoomThemesCatalog, setLiveVipPackagesCatalog } from '../data/themesRegistry';
import { AnimatedAvatarFrameOverlay, isVideoAssetUrl } from './CosmeticVisuals';

type StoreManageCategory = CosmeticCategory | 'room_theme';

interface AdminStoreManagerProps {
  actorUid: string;
  adminToken: string;
  storeCosmetics: CosmeticItem[];
  storeThemes: RoomThemeItem[];
  storeVipPackages?: VipPackage[];
  onUpdated: (cosmetics: CosmeticItem[], themes: RoomThemeItem[], message: string) => void;
  onVipUpdated?: (vipPackages: VipPackage[], message: string) => void;
}

const CATEGORY_META: Array<{
  id: StoreManageCategory;
  label: string;
  icon: typeof Sparkles;
}> = [
  { id: 'avatar_frame', label: 'إطارات الصور', icon: Sparkles },
  { id: 'verify_badge', label: 'التوثيق', icon: BadgeCheck },
  { id: 'chat_frame', label: 'إطارات الدردشة', icon: MessageSquare },
  { id: 'chat_wallpaper', label: 'خلفية الدردشة', icon: ImageIcon },
  { id: 'sticker_pack', label: 'الملصقات', icon: Sticker },
  { id: 'uno_board', label: 'أغلفة الأونو', icon: Palette },
  { id: 'domino_board', label: 'أغلفة الدومينو', icon: Palette },
  { id: 'domino_back', label: 'ظهر الدومينو', icon: Sparkles },
  { id: 'room_theme', label: 'خلفية الغرف', icon: Palette },
];

const BADGE_KINDS: Array<{ id: NonNullable<CosmeticItem['badgeKind']>; label: string }> = [
  { id: 'check', label: 'صح' },
  { id: 'crown', label: 'تاج' },
  { id: 'diamond', label: 'ماسة' },
  { id: 'shield', label: 'درع' },
  { id: 'flame', label: 'شعلة' },
  { id: 'star', label: 'نجمة' },
];

const FRAME_ANIMATIONS: Array<{
  id: '' | NonNullable<CosmeticItem['frameAnimation']>;
  label: string;
}> = [
  { id: '', label: 'بدون حركة إضافية' },
  { id: 'wings', label: 'أجنحة ملكية' },
  { id: 'flame', label: 'لهب متحرك' },
  { id: 'prism', label: 'منشور ماسي' },
  { id: 'celestial', label: 'شمس سيادية' },
  { id: 'aurora', label: 'دوامة السديم' },
  { id: 'spin', label: 'طوق دوّار' },
  { id: 'imperial', label: 'العرش الإمبراطوري' },
  { id: 'dragon', label: 'التنين الذهبي' },
];

export function AdminStoreManager({
  actorUid,
  adminToken,
  storeCosmetics,
  storeThemes,
  storeVipPackages,
  onUpdated,
  onVipUpdated,
}: AdminStoreManagerProps) {
  const [filterCat, setFilterCat] = useState<'all' | StoreManageCategory>('all');
  const [vipDrafts, setVipDrafts] = useState<Record<string, { price: string; currency: CurrencyType }>>({});
  const [savingVipId, setSavingVipId] = useState<string | null>(null);
  const liveVipPackages =
    storeVipPackages && storeVipPackages.length > 0
      ? storeVipPackages
      : getLiveVipPackagesCatalog();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<StoreManageCategory>('avatar_frame');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('1000');
  const [currency, setCurrency] = useState<CurrencyType>('coins');
  const [accentHex, setAccentHex] = useState('#F5C451');
  const [imageUrl, setImageUrl] = useState('');
  const [frameVideoUrl, setFrameVideoUrl] = useState('');
  const [frameFit, setFrameFit] = useState<'contain' | 'screen_ring'>('screen_ring');
  const [frameAnimation, setFrameAnimation] = useState<'' | NonNullable<CosmeticItem['frameAnimation']>>('');
  const [badgeKind, setBadgeKind] = useState<NonNullable<CosmeticItem['badgeKind']>>('check');
  const [badgeAnimation, setBadgeAnimation] = useState<'' | NonNullable<CosmeticItem['badgeAnimation']>>('');
  const [themeTier, setThemeTier] = useState<'gallery' | 'premium' | 'customize'>('premium');
  const [stickers, setStickers] = useState<string[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setPrice('1000');
    setCurrency('coins');
    setAccentHex('#F5C451');
    setImageUrl('');
    setFrameVideoUrl('');
    setFrameFit('screen_ring');
    setFrameAnimation('');
    setBadgeKind('check');
    setBadgeAnimation('');
    setThemeTier('premium');
    setStickers([]);
    setEnabled(true);
    setFormError('');
  };

  const openNew = () => {
    resetForm();
    if (filterCat !== 'all') setCategory(filterCat);
    setShowForm(true);
  };

  const openEditCosmetic = (item: CosmeticItem) => {
    setEditingId(item.id);
    setCategory(item.category);
    setName(item.name);
    setDescription(item.description || '');
    setPrice(String(item.price));
    setCurrency(item.currency === 'gems' ? 'gems' : 'coins');
    setAccentHex(item.accentHex || '#F5C451');
    const rawFrameUrl = item.frameImageUrl || item.imageUrl || '';
    if (item.category === 'avatar_frame') {
      setImageUrl(isVideoAssetUrl(rawFrameUrl) ? '' : rawFrameUrl);
      setFrameVideoUrl(item.frameVideoUrl || (isVideoAssetUrl(rawFrameUrl) ? rawFrameUrl : ''));
      setFrameFit(item.frameFit || 'screen_ring');
      setFrameAnimation(item.frameAnimation || '');
    } else {
      setImageUrl(
        item.category === 'verify_badge'
          ? item.badgeImageUrl || item.imageUrl || ''
          : item.imageUrl || ''
      );
      setFrameVideoUrl('');
      setFrameFit('screen_ring');
      setFrameAnimation('');
    }
    setBadgeKind(item.badgeKind || 'check');
    setBadgeAnimation(item.badgeAnimation || '');
    setStickers(item.stickers ?? []);
    setEnabled(item.enabled !== false);
    setFormError('');
    setShowForm(true);
  };

  const openEditTheme = (item: RoomThemeItem) => {
    setEditingId(item.id);
    setCategory('room_theme');
    setName(item.name);
    setDescription('');
    setPrice(String(item.price));
    setCurrency(item.currency === 'gems' ? 'gems' : 'coins');
    setAccentHex(item.accentHex || '#F5C451');
    setImageUrl(item.imageUrl || '');
    setThemeTier(item.category || 'premium');
    setEnabled(item.enabled !== false);
    setFormError('');
    setShowForm(true);
  };

  const handleUploadImage = async (file: File | undefined) => {
    if (!file) return;
    setFormError('');
    setUploading(true);
    try {
      const res = await uploadAdminMediaApi(actorUid, adminToken, file);
      if (category === 'sticker_pack') {
        setStickers((prev) => (prev.includes(res.url) ? prev : [...prev, res.url]));
        if (!imageUrl) setImageUrl(res.url);
      } else if (category === 'avatar_frame' && (file.type.startsWith('video/') || isVideoAssetUrl(res.url))) {
        setFrameVideoUrl(res.url);
        setImageUrl('');
        setFrameFit(file.type === 'video/webm' ? 'contain' : 'screen_ring');
      } else {
        setImageUrl(res.url);
        if (category === 'avatar_frame') setFrameVideoUrl('');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر رفع الملف.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('اسم المنتج مطلوب.');
      return;
    }
    const parsedPrice = Math.floor(Number(price));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError('أدخل سعراً صحيحاً.');
      return;
    }

    setSaving(true);
    try {
      if (category === 'room_theme') {
        const res = await upsertAdminThemeApi(actorUid, adminToken, {
          id: editingId || undefined,
          name: trimmedName,
          category: themeTier,
          price: parsedPrice,
          currency,
          imageUrl: imageUrl.trim() || undefined,
          accentHex,
          enabled,
        });
        setLiveCosmeticsCatalog(res.storeCosmetics);
        setLiveRoomThemesCatalog(res.storeThemes);
        onUpdated(
          res.storeCosmetics,
          res.storeThemes,
          editingId ? `تم تحديث الخلفية "${trimmedName}"` : `تمت إضافة الخلفية "${trimmedName}" للمتجر`
        );
      } else {
        const trimmedImg = imageUrl.trim();
        const trimmedVideo = frameVideoUrl.trim();
        const isImgVideo = category === 'avatar_frame' && isVideoAssetUrl(trimmedImg);
        const finalFrameVideo =
          category === 'avatar_frame' ? (trimmedVideo || (isImgVideo ? trimmedImg : '')) : undefined;
        const finalFrameImg =
          category === 'avatar_frame' ? (isImgVideo ? '' : trimmedImg) : undefined;

        const res = await upsertAdminCosmeticApi(actorUid, adminToken, {
          id: editingId || undefined,
          category,
          name: trimmedName,
          description: description.trim(),
          price: parsedPrice,
          currency,
          accentHex,
          enabled,
          imageUrl: trimmedImg || undefined,
          frameImageUrl: finalFrameImg,
          frameVideoUrl: finalFrameVideo,
          frameFit: category === 'avatar_frame' ? frameFit : undefined,
          frameAnimation:
            category === 'avatar_frame' ? (frameAnimation || undefined) : undefined,
          isAnimated:
            category === 'avatar_frame'
              ? Boolean(finalFrameVideo || frameAnimation)
              : category === 'verify_badge'
                ? Boolean(badgeAnimation)
                : undefined,
          badgeImageUrl: category === 'verify_badge' ? trimmedImg || '' : undefined,
          badgeKind: category === 'verify_badge' ? badgeKind : undefined,
          badgeAnimation:
            category === 'verify_badge' ? (badgeAnimation || undefined) : undefined,
          stickers: category === 'sticker_pack' ? stickers : undefined,
        });
        setLiveCosmeticsCatalog(res.storeCosmetics);
        setLiveRoomThemesCatalog(res.storeThemes);
        onUpdated(
          res.storeCosmetics,
          res.storeThemes,
          editingId ? `تم تحديث المنتج "${trimmedName}"` : `تمت إضافة "${trimmedName}" إلى المتجر`
        );
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ المنتج.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCosmetic = async (item: CosmeticItem) => {
    try {
      const res = await upsertAdminCosmeticApi(actorUid, adminToken, {
        ...item,
        enabled: item.enabled === false,
      });
      setLiveCosmeticsCatalog(res.storeCosmetics);
      setLiveRoomThemesCatalog(res.storeThemes);
      onUpdated(
        res.storeCosmetics,
        res.storeThemes,
        item.enabled === false ? `تم إظهار "${item.name}"` : `تم إخفاء "${item.name}"`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر تغيير الحالة.');
    }
  };

  const handleToggleTheme = async (item: RoomThemeItem) => {
    try {
      const res = await upsertAdminThemeApi(actorUid, adminToken, {
        ...item,
        enabled: item.enabled === false,
      });
      setLiveCosmeticsCatalog(res.storeCosmetics);
      setLiveRoomThemesCatalog(res.storeThemes);
      onUpdated(
        res.storeCosmetics,
        res.storeThemes,
        item.enabled === false ? `تم إظهار "${item.name}"` : `تم إخفاء "${item.name}"`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر تغيير الحالة.');
    }
  };

  const handleDeleteCosmetic = async (item: CosmeticItem) => {
    try {
      const res = await deleteAdminCosmeticApi(actorUid, adminToken, item.id);
      setLiveCosmeticsCatalog(res.storeCosmetics);
      setLiveRoomThemesCatalog(res.storeThemes);
      onUpdated(res.storeCosmetics, res.storeThemes, `تم حذف "${item.name}" من المتجر`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  const handleDeleteTheme = async (item: RoomThemeItem) => {
    try {
      const res = await deleteAdminThemeApi(actorUid, adminToken, item.id);
      setLiveCosmeticsCatalog(res.storeCosmetics);
      setLiveRoomThemesCatalog(res.storeThemes);
      onUpdated(res.storeCosmetics, res.storeThemes, `تم حذف "${item.name}" من المتجر`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر الحذف.');
    }
  };

  const visibleCosmetics =
    filterCat === 'all'
      ? storeCosmetics
      : filterCat === 'room_theme'
        ? []
        : storeCosmetics.filter((c) => c.category === filterCat);

  const visibleThemes =
    filterCat === 'all' || filterCat === 'room_theme' ? storeThemes : [];

  return (
    <div className="space-y-3" data-testid="admin-store-manager">
      {/* Header & Add Button */}
      <div className="studio-card rounded-2xl p-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold text-amber-200">
            إدارة المتجر ({storeCosmetics.length + storeThemes.length} منتج)
          </h3>
          <p className="text-[10.5px] text-slate-400">
            أضف أو عدّل أو أخفِ الإطارات، التوثيق، الخلفيات والملصقات وحدد عملة كل منتج (ذهب أو جواهر)
          </p>
        </div>
        <button
          type="button"
          data-testid="admin-store-add-btn"
          onClick={() => (showForm ? (resetForm(), setShowForm(false)) : openNew())}
          className="luxe-gold-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-black"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{showForm ? 'إغلاق' : 'منتج جديد'}</span>
        </button>
      </div>

      {/* VIP Packages Price & Currency Config */}
      <div className="studio-card rounded-2xl p-3 space-y-2" data-testid="admin-vip-packages-panel">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
          <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span>أسعار وعملة باقات VIP</span>
        </div>
        <div className="space-y-1.5">
          {liveVipPackages.map((pkg) => {
            const draft = vipDrafts[pkg.id] ?? {
              price: String(pkg.priceCoins),
              currency: pkg.currency === 'gems' ? 'gems' : 'coins',
            };
            return (
              <div
                key={pkg.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#0D081B] px-2.5 py-2"
              >
                <span className="min-w-[84px] flex-1 text-[11px] font-bold text-white">
                  {pkg.name}
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={draft.price}
                  onChange={(e) =>
                    setVipDrafts((prev) => ({
                      ...prev,
                      [pkg.id]: { ...draft, price: e.target.value },
                    }))
                  }
                  className="font-mono-num min-h-[34px] w-24 rounded-lg border border-white/15 bg-[#141028] px-2 text-[11px] text-white"
                />
                <select
                  value={draft.currency}
                  onChange={(e) =>
                    setVipDrafts((prev) => ({
                      ...prev,
                      [pkg.id]: { ...draft, currency: e.target.value === 'gems' ? 'gems' : 'coins' },
                    }))
                  }
                  className="min-h-[34px] rounded-lg border border-white/15 bg-[#141028] px-2 text-[11px] font-bold text-amber-200"
                >
                  <option value="coins">ذهب</option>
                  <option value="gems">جواهر</option>
                </select>
                <button
                  type="button"
                  disabled={savingVipId === pkg.id}
                  onClick={async () => {
                    setFormError('');
                    setSavingVipId(pkg.id);
                    try {
                      const nextPrice = Math.max(0, Math.floor(Number(draft.price) || 0));
                      const res = await updateAdminVipPackageApi(actorUid, adminToken, {
                        id: pkg.id,
                        priceCoins: nextPrice,
                        currency: draft.currency,
                      });
                      setLiveVipPackagesCatalog(res.storeVipPackages);
                      onVipUpdated?.(
                        res.storeVipPackages,
                        `تم تحديث ${pkg.name} إلى ${nextPrice.toLocaleString('en-US')} ${draft.currency === 'gems' ? 'جوهرة' : 'ذهب'}`
                      );
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : 'تعذر تحديث باقة VIP.');
                    } finally {
                      setSavingVipId(null);
                    }
                  }}
                  className="luxe-gold-btn inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-[10.5px] font-black disabled:opacity-55"
                >
                  {savingVipId === pkg.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                  <span>حفظ</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`shrink-0 rounded-full border px-3 py-1 text-[10.5px] font-bold ${
            filterCat === 'all'
              ? 'border-amber-300/80 bg-amber-400/20 text-amber-100'
              : 'border-white/10 bg-[#141028] text-slate-300'
          }`}
        >
          الكل
        </button>
        {CATEGORY_META.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setFilterCat(cat.id)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-bold whitespace-nowrap ${
              filterCat === cat.id
                ? 'border-amber-300/80 bg-amber-400/20 text-amber-100'
                : 'border-white/10 bg-[#141028] text-slate-300'
            }`}
          >
            <cat.icon className="h-3 w-3" />
            <span>{cat.label}</span>
          </button>
        ))}
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="studio-card rounded-2xl border border-amber-300/35 p-3 space-y-2.5"
          data-testid="admin-store-form"
        >
          <p className="text-xs font-black text-amber-200">
            {editingId ? 'تعديل منتج في المتجر' : 'إضافة منتج جديد للمتجر'}
          </p>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">الفئة</label>
              <select
                value={category}
                disabled={Boolean(editingId)}
                onChange={(e) => setCategory(e.target.value as StoreManageCategory)}
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2 text-[11px] text-white"
              >
                {CATEGORY_META.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">السعر</label>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className="font-mono-num min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2 text-[11px] text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">العملة</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyType)}
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2 text-[11px] font-bold text-amber-200"
              >
                <option value="coins">ذهب</option>
                <option value="gems">جواهر</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-2">
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">اسم المنتج</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: إطار النمر الذهبي"
                maxLength={60}
                required
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2.5 text-[11px] text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">اللون</label>
              <input
                type="color"
                value={accentHex}
                onChange={(e) => setAccentHex(e.target.value)}
                className="h-[36px] w-12 cursor-pointer rounded-xl border border-white/12 bg-[#0A0817] p-0.5"
              />
            </div>
          </div>

          {category !== 'room_theme' && (
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">الوصف المختصر</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="وصف يظهر للمشتري داخل المتجر..."
                maxLength={180}
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2.5 text-[11px] text-white"
              />
            </div>
          )}

          {category === 'verify_badge' && (
            <div className="space-y-2 rounded-xl border border-amber-300/20 bg-[#0d0720] p-2.5">
              <div>
                <label className="mb-1 block text-[10px] text-slate-300">شكل الأيقونة الافتراضي</label>
                <div className="flex flex-wrap gap-1">
                  {BADGE_KINDS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBadgeKind(b.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                        badgeKind === b.id
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-slate-300">حركة شارة التوثيق</label>
                <div className="flex flex-wrap gap-1">
                  {([
                    { id: '', label: 'ثابت' },
                    { id: 'pulse_ring', label: 'نبض ملكي' },
                    { id: 'shimmer', label: 'بريق لامع' },
                    { id: 'rainbow', label: 'قوس قزح VIP' },
                    { id: 'sparkle', label: 'شرارة نجوم' },
                  ] as const).map((a) => (
                    <button
                      key={a.id || 'none'}
                      type="button"
                      onClick={() => setBadgeAnimation(a.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                        badgeAnimation === a.id
                          ? 'border-teal-300 bg-teal-400/25 text-teal-100'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {category === 'room_theme' && (
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">تصنيف الخلفية</label>
              <select
                value={themeTier}
                onChange={(e) => setThemeTier(e.target.value as 'gallery' | 'premium' | 'customize')}
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2.5 text-[11px] text-white"
              >
                <option value="gallery">معرض عام</option>
                <option value="premium">فاخرة</option>
                <option value="customize">مخصصة</option>
              </select>
            </div>
          )}

          {category === 'avatar_frame' && (
            <div className="space-y-2 rounded-xl border border-amber-300/20 bg-[#0d0720] p-2.5">
              <div>
                <label className="mb-1 block text-[10px] text-slate-300">
                  شكل الحركة الإضافي (للإطارات المتحركة بدون فيديو)
                </label>
                <div className="flex flex-wrap gap-1">
                  {FRAME_ANIMATIONS.map((anim) => (
                    <button
                      key={anim.id || 'none'}
                      type="button"
                      onClick={() => setFrameAnimation(anim.id)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                        frameAnimation === anim.id
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      {anim.label}
                    </button>
                  ))}
                </div>
              </div>

              {(frameVideoUrl || isVideoAssetUrl(imageUrl)) && (
                <div>
                  <label className="mb-1 block text-[10px] text-slate-300">
                    طريقة ملائمة فيديو الإطار حول الصورة
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFrameFit('screen_ring')}
                      className={`rounded-lg border py-1.5 text-[10px] font-bold ${
                        frameFit === 'screen_ring'
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      حلقة مضيئة (إزالة الأسود)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFrameFit('contain')}
                      className={`rounded-lg border py-1.5 text-[10px] font-bold ${
                        frameFit === 'contain'
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      احتواء شفاف كامل (WebM)
                    </button>
                  </div>
                </div>
              )}

              {/* Live circular avatar preview to confirm exact fit */}
              <div className="flex items-center justify-center gap-4 pt-2 pb-1">
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full">
                  <div
                    className="h-full w-full overflow-hidden rounded-full p-[2px]"
                    style={{
                      background: `linear-gradient(135deg, #fff3b0 0%, ${accentHex} 50%, #4c1d95 100%)`,
                    }}
                  >
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#3b1c6d] to-[#170931] text-sm font-black text-amber-200">
                      ص
                    </div>
                  </div>
                  <AnimatedAvatarFrameOverlay
                    frameItem={{
                      id: editingId || 'preview_frame',
                      category: 'avatar_frame',
                      name: name || 'معاينة',
                      description: '',
                      price: 0,
                      accentHex,
                      frameImageUrl: isVideoAssetUrl(imageUrl) ? undefined : imageUrl.trim() || undefined,
                      frameVideoUrl:
                        frameVideoUrl.trim() || (isVideoAssetUrl(imageUrl) ? imageUrl.trim() : undefined),
                      frameFit,
                      frameAnimation: frameAnimation || undefined,
                    }}
                    sizePercent={132}
                    zIndexClass="z-[5]"
                  />
                </div>
                <div className="text-[10px] leading-relaxed text-slate-300">
                  <p className="font-bold text-amber-200">معاينة حية حول الصورة</p>
                  <p>تم ضبط الإطار والفيديو ليجلس بدقة في المنتصف الدائري.</p>
                </div>
              </div>
            </div>
          )}

          {/* Image / Video Upload & URL */}
          <div>
            <label className="mb-1 block text-[10px] text-slate-300">
              {category === 'sticker_pack'
                ? 'رفع صور الملصقات (يمكنك رفع أكثر من صورة)'
                : category === 'avatar_frame'
                  ? 'صورة إطار (PNG/WebP/GIF) أو فيديو إطار متحرك (MP4/WebM)'
                  : 'صورة المنتج (اختياري للإطارات/التوثيق، وموصى به للخلفيات)'}
            </label>
            <input
              ref={fileRef}
              type="file"
              accept={
                category === 'avatar_frame'
                  ? 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime'
                  : 'image/png,image/jpeg,image/webp,image/gif'
              }
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleUploadImage(file);
              }}
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={category === 'avatar_frame' ? frameVideoUrl || imageUrl : imageUrl}
                onChange={(e) => {
                  const v = e.target.value;
                  if (category === 'avatar_frame' && isVideoAssetUrl(v)) {
                    setFrameVideoUrl(v);
                    setImageUrl('');
                  } else {
                    setImageUrl(v);
                    if (category === 'avatar_frame') setFrameVideoUrl('');
                  }
                }}
                dir="ltr"
                placeholder={
                  category === 'avatar_frame'
                    ? '/uploads/gifts/... (صورة أو فيديو MP4/WebM)'
                    : '/uploads/gifts/... أو رابط صورة مباشر'
                }
                className="min-h-[36px] flex-1 rounded-xl border border-white/12 bg-[#0A0817] px-2.5 text-[11px] text-white"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-amber-300/45 bg-amber-500/15 px-3 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{category === 'avatar_frame' ? 'رفع صورة/فيديو' : 'رفع صورة'}</span>
              </button>
            </div>
            {(imageUrl || frameVideoUrl) && category !== 'sticker_pack' && category !== 'avatar_frame' && (
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-[#0A0817] p-1.5">
                <img
                  src={imageUrl}
                  alt="معاينة المنتج"
                  className="h-12 w-12 rounded-lg object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-[10.5px] font-bold text-rose-300 hover:underline"
                >
                  إزالة الصورة
                </button>
              </div>
            )}
            {(imageUrl || frameVideoUrl) && category === 'avatar_frame' && (
              <div className="mt-1.5 flex items-center justify-between text-[10px]">
                <span className="truncate text-emerald-300">
                  {frameVideoUrl ? 'تم إرفاق فيديو إطار متحرك' : 'تم إرفاق صورة إطار'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setFrameVideoUrl('');
                  }}
                  className="font-bold text-rose-300 hover:underline"
                >
                  إزالة الملف
                </button>
              </div>
            )}
            {category === 'sticker_pack' && stickers.length > 0 && (
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {stickers.map((sUrl) => (
                  <div
                    key={sUrl}
                    className="relative aspect-square rounded-lg border border-white/15 bg-[#0A0817] p-1"
                  >
                    <img src={sUrl} alt="ملصق" className="h-full w-full object-contain" />
                    <button
                      type="button"
                      onClick={() => setStickers((prev) => prev.filter((u) => u !== sUrl))}
                      aria-label="حذف الملصق"
                      className="absolute -top-1 -left-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-white"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-amber-400"
            />
            <span>متاح للعرض والشراء داخل المتجر</span>
          </label>

          {formError && <p className="text-[11px] font-bold text-rose-300">{formError}</p>}

          <button
            type="submit"
            disabled={saving || uploading}
            className="luxe-gold-btn min-h-[38px] w-full rounded-xl text-xs font-black disabled:opacity-50"
          >
            {saving ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'إضافة للمتجر'}
          </button>
        </form>
      )}

      {formError && !showForm && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
          {formError}
        </p>
      )}

      {/* Cosmetics List */}
      <div className="space-y-2">
        {visibleCosmetics.map((item) => {
          const catLabel = CATEGORY_META.find((c) => c.id === item.category)?.label || item.category;
          const previewImg = item.frameImageUrl || item.badgeImageUrl || item.imageUrl;
          return (
            <div
              key={item.id}
              className={`studio-card rounded-2xl p-2.5 flex items-center justify-between gap-2 ${
                item.enabled === false ? 'opacity-60' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15"
                  style={{
                    background: item.ringCss || item.badgeBg || item.wallpaperCss || item.accentHex,
                  }}
                >
                  {item.frameVideoUrl ? (
                    <video
                      src={item.frameVideoUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : previewImg ? (
                    <img
                      src={previewImg}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Sparkles className="h-4 w-4 text-white drop-shadow" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {item.name}
                    {(item.isAnimated || item.frameVideoUrl || item.frameAnimation) && (
                      <span className="mr-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-200">
                        متحرك
                      </span>
                    )}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {catLabel} ·{' '}
                    <span className={`font-mono-num font-bold ${item.currency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}>
                      {item.price.toLocaleString('en-US')} {item.currency === 'gems' ? 'جوهرة' : 'ذهب'}
                    </span>
                    {item.enabled === false ? ' · مخفي' : ''}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditCosmetic(item)}
                  aria-label={`تعديل ${item.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141028] text-amber-200 hover:border-amber-300/40"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleCosmetic(item)}
                  aria-label={item.enabled === false ? 'إظهار' : 'إخفاء'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141028] text-slate-300 hover:text-white"
                >
                  {item.enabled === false ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCosmetic(item)}
                  aria-label={`حذف ${item.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Room Themes List */}
        {visibleThemes.map((theme) => (
          <div
            key={theme.id}
            className={`studio-card rounded-2xl p-2.5 flex items-center justify-between gap-2 ${
              theme.enabled === false ? 'opacity-60' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15"
                style={{ background: theme.gradientCss }}
              >
                {theme.imageUrl ? (
                  <img
                    src={theme.imageUrl}
                    alt={theme.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Palette className="h-4 w-4 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{theme.name}</p>
                <p className="text-[10px] text-slate-400">
                  خلفية غرف ·{' '}
                  <span className={`font-mono-num font-bold ${theme.currency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}>
                    {theme.price.toLocaleString('en-US')} {theme.currency === 'gems' ? 'جوهرة' : 'ذهب'}
                  </span>
                  {theme.enabled === false ? ' · مخفي' : ''}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => openEditTheme(theme)}
                aria-label={`تعديل ${theme.name}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141028] text-amber-200 hover:border-amber-300/40"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleToggleTheme(theme)}
                aria-label={theme.enabled === false ? 'إظهار' : 'إخفاء'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141028] text-slate-300 hover:text-white"
              >
                {theme.enabled === false ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTheme(theme)}
                aria-label={`حذف ${theme.name}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
