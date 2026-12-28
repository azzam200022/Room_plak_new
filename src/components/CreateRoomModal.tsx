import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Crown, ImagePlus, Loader2, Lock, Mic, Sparkles, Trash2, X } from 'lucide-react';
import type { RoomCategory, RoomLanguage, RoomPrivacy } from '../types';
import { ROOM_THEMES_CATALOG } from '../data/themesRegistry';
import { validateRoomCreation } from '../utils/roomLogic';
import { uploadUserImageApi } from '../services/apiClient';
import { saveMediaBlobBackup } from '../services/localPersistenceBackup';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';

interface CreateRoomModalProps {
  isOpen: boolean;
  currentUserUid: string;
  categories: Exclude<RoomCategory, 'الكل'>[];
  ownedThemes: string[];
  onClose: () => void;
  onCreateRoom: (payload: {
    title: string;
    category: Exclude<RoomCategory, 'الكل'>;
    description: string;
    maxSeats: 8;
    privacy: RoomPrivacy;
    password?: string;
    language: RoomLanguage;
    backgroundId: string;
    coverImage?: string;
    announcement: string;
    isLiveBroadcast: boolean;
    micAccessMode: 'open' | 'request_only';
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function CreateRoomModal({
  isOpen,
  currentUserUid,
  categories,
  ownedThemes,
  onClose,
  onCreateRoom,
}: CreateRoomModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Exclude<RoomCategory, 'الكل'>>(
    categories[0] || 'موسيقى وطرب'
  );
  const [description, setDescription] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [privacy, setPrivacy] = useState<RoomPrivacy>('public');
  const [password, setPassword] = useState('');
  const [language, setLanguage] = useState<RoomLanguage>('ar');
  const [micAccessMode, setMicAccessMode] = useState<'open' | 'request_only'>('open');
  const [backgroundId, setBackgroundId] = useState(ROOM_THEMES_CATALOG[0].id);
  const [coverImage, setCoverImage] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [isLiveBroadcast, setIsLiveBroadcast] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setError('يرجى اختيار صورة بصيغة PNG أو JPG أو WebP أو GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('حجم صورة الغرفة يجب ألا يتجاوز 5 ميجابايت.');
      return;
    }
    setError('');
    setUploadingCover(true);
    try {
      const [res, bytes] = await Promise.all([
        uploadUserImageApi(currentUserUid, file, 'room'),
        file.arrayBuffer(),
      ]);
      await saveMediaBlobBackup(res.url, file.type, bytes);
      setCoverImage(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع صورة الغرفة.');
    } finally {
      setUploadingCover(false);
    }
  };

  const availableThemes = ROOM_THEMES_CATALOG.filter(
    (t) => t.price === 0 || ownedThemes.includes(t.id)
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateRoomCreation(title, category);
    if (!check.valid) {
      setError(check.error || 'يرجى التحقق من البيانات المدخلة.');
      return;
    }
    if (privacy === 'private' && password.trim().length < 3) {
      setError('يرجى تحديد كلمة مرور للغرفة الخاصة لا تقل عن 3 أحرف أو أرقام.');
      return;
    }

    setSubmitting(true);
    const res = await onCreateRoom({
      title: title.trim(),
      category,
      description:
        description.trim() ||
        'غرفة صوتية دائمة للحوار الراقي واللعب وتبادل الهدايا مع الأصدقاء.',
      maxSeats: 8,
      privacy,
      password: privacy === 'private' ? password.trim() : undefined,
      language,
      backgroundId,
      coverImage: coverImage || undefined,
      announcement: announcement.trim(),
      isLiveBroadcast,
      micAccessMode,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'تعذر إنشاء الغرفة.');
      return;
    }
    setTitle('');
    setDescription('');
    setAnnouncement('');
    setPassword('');
    setCoverImage('');
    setError('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إنشاء غرفة صوتية جديدة"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="studio-panel max-h-[90dvh] w-full max-w-[410px] overflow-y-auto rounded-3xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">إنشاء غرفتي الدائمة</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إنشاء الغرفة"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-amber-200/15 bg-[#190F33] text-slate-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-amber-100">
          تُحفظ غرفتك دائماً باسمك! تبدأ بالمستوى 1 (سعة 30 مستمع). تفتح المايكات عند المستوى 10 (تبدأ بـ 4 مايكات) وترتقي الغرفة حتى المستوى 50 لفتح حتى 12 مايكاً وسعة 2,000 مستمع.
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="create-room-title" className="mb-1 block text-xs font-semibold text-slate-300">
              اسم الغرفة
            </label>
            <input
              id="create-room-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              maxLength={80}
              placeholder="مثال: ديوانية الطرب والسهرات"
              className="min-h-[42px] w-full rounded-xl border border-violet-300/20 bg-[#0B0618] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="create-room-category" className="mb-1 block text-xs font-semibold text-slate-300">
                التصنيف
              </label>
              <select
                id="create-room-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as Exclude<RoomCategory, 'الكل'>)}
                className="min-h-[42px] w-full rounded-xl border border-violet-300/20 bg-[#0B0618] px-3 text-xs text-white focus:border-amber-400/60 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-300">المايكات الأولية</span>
              <div className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-violet-300/20 bg-[#0B0618] px-3 text-xs font-semibold text-amber-300">
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>8 مايكات (Lv.1)</span>
              </div>
            </div>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-300">نظام استخدام المايكات</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-violet-300/20 bg-[#0B0618] p-1">
              <button
                type="button"
                onClick={() => setMicAccessMode('open')}
                className={`min-h-[36px] rounded-lg text-[11px] font-bold ${
                  micAccessMode === 'open' ? 'bg-emerald-500/85 text-[#06130D]' : 'text-slate-400'
                }`}
              >
                مفتوح لأي شخص
              </button>
              <button
                type="button"
                onClick={() => setMicAccessMode('request_only')}
                className={`min-h-[36px] rounded-lg text-[11px] font-bold ${
                  micAccessMode === 'request_only' ? 'bg-amber-400 text-[#090612]' : 'text-slate-400'
                }`}
              >
                بموافقة الإدارة
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-300">الخصوصية</span>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-violet-300/20 bg-[#0B0618] p-1">
                <button
                  type="button"
                  onClick={() => setPrivacy('public')}
                  className={`min-h-[34px] rounded-lg text-xs font-bold ${
                    privacy === 'public' ? 'bg-violet-600 text-white' : 'text-slate-400'
                  }`}
                >
                  عامة
                </button>
                <button
                  type="button"
                  onClick={() => setPrivacy('private')}
                  className={`min-h-[34px] rounded-lg text-xs font-bold ${
                    privacy === 'private' ? 'bg-amber-400 text-[#090612]' : 'text-slate-400'
                  }`}
                >
                  خاصة
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="create-room-language" className="mb-1 block text-xs font-semibold text-slate-300">
                لغة الغرفة
              </label>
              <select
                id="create-room-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as RoomLanguage)}
                className="min-h-[42px] w-full rounded-xl border border-violet-300/20 bg-[#0B0618] px-3 text-xs text-white focus:border-amber-400/60 focus:outline-none"
              >
                <option value="ar">العربية</option>
                <option value="en">الإنجليزية</option>
                <option value="mixed">متعددة اللغات</option>
              </select>
            </div>
          </div>

          {privacy === 'private' && (
            <div>
              <label htmlFor="create-room-password" className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>كلمة مرور الغرفة الخاصة</span>
              </label>
              <input
                id="create-room-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={32}
                placeholder="أدخل رمز الدخول للغرفة..."
                className="min-h-[42px] w-full rounded-xl border border-amber-400/35 bg-[#0B0618] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-300">خلفية الغرفة</span>
            <div className="grid grid-cols-3 gap-2">
              {availableThemes.slice(0, 6).map((theme) => {
                const active = backgroundId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setBackgroundId(theme.id)}
                    className={`relative overflow-hidden rounded-xl border p-1.5 text-right transition-all ${
                      active
                        ? 'border-amber-400 ring-2 ring-amber-400/40'
                        : 'border-white/10 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={theme.imageUrl}
                      alt={theme.name}
                      className="h-12 w-full rounded-lg object-cover"
                    />
                    <span className="mt-1 block truncate text-[10px] font-semibold text-white">
                      {theme.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-300">
              صورة الغرفة الخاصة (اختياري)
            </span>
            <input
              ref={coverFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              data-testid="create-room-cover-input"
              onChange={(e) => void handleCoverUpload(e)}
              className="hidden"
            />
            {sanitizeDisplayMediaUrl(coverImage) ? (
              <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-amber-400/40 bg-[#120A26] p-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={sanitizeDisplayMediaUrl(coverImage) || ''}
                    alt="معاينة صورة الغرفة"
                    data-testid="create-room-cover-preview"
                    className="h-12 w-16 shrink-0 rounded-xl object-cover border border-white/10"
                  />
                  <div className="min-w-0 text-[11px]">
                    <p className="font-bold text-amber-200">تم رفع صورة الغرفة</p>
                    <p className="truncate text-slate-400">تظهر في بطاقة الغرفة والخلفية</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    disabled={uploadingCover}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:bg-white/10"
                  >
                    تغيير
                  </button>
                  <button
                    type="button"
                    data-testid="create-room-clear-cover-btn"
                    onClick={() => setCoverImage('')}
                    aria-label="إزالة صورة الغرفة"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid="create-room-cover-btn"
                disabled={uploadingCover}
                onClick={() => coverFileInputRef.current?.click()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300/35 bg-[#120A26] px-3 py-2 text-xs font-semibold text-amber-200 hover:border-amber-300/70 hover:bg-amber-500/10 disabled:opacity-60"
              >
                {uploadingCover ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{uploadingCover ? 'جارٍ رفع الصورة...' : 'رفع صورة للغرفة من جهازك'}</span>
              </button>
            )}
          </div>

          <div>
            <label htmlFor="create-room-desc" className="mb-1 block text-xs font-semibold text-slate-300">
              الوصف
            </label>
            <textarea
              id="create-room-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={240}
              placeholder="نبذة قصيرة عن الغرفة..."
              className="w-full rounded-xl border border-violet-300/20 bg-[#0B0618] p-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="create-room-announcement" className="mb-1 block text-xs font-semibold text-slate-300">
              إعلان الترحيب المثبت (اختياري)
            </label>
            <input
              id="create-room-announcement"
              type="text"
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              maxLength={240}
              placeholder="رسالة تظهر في لوحة الإعلان داخل الغرفة..."
              className="min-h-[40px] w-full rounded-xl border border-violet-300/20 bg-[#0B0618] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-violet-300/15 bg-[#120A26] px-3 py-2.5 text-xs">
            <span className="flex items-center gap-2 font-semibold text-white">
              <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>بث مباشر (Live Room)</span>
            </span>
            <input
              type="checkbox"
              checked={isLiveBroadcast}
              onChange={(e) => setIsLiveBroadcast(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-white/10 pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/15 bg-[#190F33] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="luxe-gold-btn min-h-[42px] rounded-xl px-6 py-2 text-xs font-extrabold disabled:opacity-60"
            >
              {submitting ? 'جارٍ الإنشاء...' : 'إطلاق الغرفة الآن'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
