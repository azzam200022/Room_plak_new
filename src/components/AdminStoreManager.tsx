import { useRef, useState } from 'react';
import {
  BadgeCheck,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Palette,
  Plus,
  Sparkles,
  Sticker,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CosmeticCategory, CosmeticItem, RoomThemeItem } from '../types';
import {
  deleteAdminCosmeticApi,
  deleteAdminThemeApi,
  uploadAdminMediaApi,
  upsertAdminCosmeticApi,
  upsertAdminThemeApi,
} from '../services/apiClient';
import { setLiveCosmeticsCatalog } from '../data/cosmeticsRegistry';
import { setLiveRoomThemesCatalog } from '../data/themesRegistry';

type StoreManageCategory = CosmeticCategory | 'room_theme';

interface AdminStoreManagerProps {
  actorUid: string;
  adminToken: string;
  storeCosmetics: CosmeticItem[];
  storeThemes: RoomThemeItem[];
  onUpdated: (cosmetics: CosmeticItem[], themes: RoomThemeItem[], message: string) => void;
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

export function AdminStoreManager({
  actorUid,
  adminToken,
  storeCosmetics,
  storeThemes,
  onUpdated,
}: AdminStoreManagerProps) {
  const [filterCat, setFilterCat] = useState<'all' | StoreManageCategory>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<StoreManageCategory>('avatar_frame');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('1000');
  const [accentHex, setAccentHex] = useState('#F5C451');
  const [imageUrl, setImageUrl] = useState('');
  const [badgeKind, setBadgeKind] = useState<NonNullable<CosmeticItem['badgeKind']>>('check');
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
    setAccentHex('#F5C451');
    setImageUrl('');
    setBadgeKind('check');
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
    setAccentHex(item.accentHex || '#F5C451');
    setImageUrl(
      item.category === 'avatar_frame'
        ? item.frameImageUrl || item.imageUrl || ''
        : item.category === 'verify_badge'
          ? item.badgeImageUrl || item.imageUrl || ''
          : item.imageUrl || ''
    );
    setBadgeKind(item.badgeKind || 'check');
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
      } else {
        setImageUrl(res.url);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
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
        const res = await upsertAdminCosmeticApi(actorUid, adminToken, {
          id: editingId || undefined,
          category,
          name: trimmedName,
          description: description.trim(),
          price: parsedPrice,
          accentHex,
          enabled,
          imageUrl: imageUrl.trim() || undefined,
          frameImageUrl: category === 'avatar_frame' ? imageUrl.trim() || '' : undefined,
          badgeImageUrl: category === 'verify_badge' ? imageUrl.trim() || '' : undefined,
          badgeKind: category === 'verify_badge' ? badgeKind : undefined,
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
            أضف أو عدّل أو أخفِ الإطارات، التوثيق، الخلفيات والملصقات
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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">الفئة</label>
              <select
                value={category}
                disabled={Boolean(editingId)}
                onChange={(e) => setCategory(e.target.value as StoreManageCategory)}
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2.5 text-[11px] text-white"
              >
                {CATEGORY_META.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-slate-300">السعر (عملة)</label>
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className="font-mono-num min-h-[36px] w-full rounded-xl border border-white/12 bg-[#0A0817] px-2.5 text-[11px] text-white"
              />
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

          {/* Image Upload & URL */}
          <div>
            <label className="mb-1 block text-[10px] text-slate-300">
              {category === 'sticker_pack'
                ? 'رفع صور الملصقات (يمكنك رفع أكثر من صورة)'
                : 'صورة المنتج (اختياري للإطارات/التوثيق، وموصى به للخلفيات)'}
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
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
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                dir="ltr"
                placeholder="/uploads/gifts/... أو رابط صورة مباشر"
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
                <span>رفع صورة</span>
              </button>
            </div>
            {imageUrl && category !== 'sticker_pack' && (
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
                  {previewImg ? (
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
                  <p className="truncate text-xs font-bold text-white">{item.name}</p>
                  <p className="text-[10px] text-slate-400">
                    {catLabel} ·{' '}
                    <span className="font-mono-num font-bold text-amber-300">
                      {item.price.toLocaleString('en-US')} عملة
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
                  <span className="font-mono-num font-bold text-amber-300">
                    {theme.price.toLocaleString('en-US')} عملة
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
