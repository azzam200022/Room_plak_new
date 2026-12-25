import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AudioLines,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RoomCustomSound, SoundboardCategory } from '../types';
import {
  BUILT_IN_SOUNDBOARD_ITEMS,
  SOUNDBOARD_CATEGORIES,
  roomSoundboardEngine,
} from '../utils/roomSoundboard';

interface SoundboardTriggerPayload {
  soundId: string;
  label: string;
  emoji: string;
  category: SoundboardCategory;
  audioUrl?: string;
}

interface RoomSoundboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  customSounds: RoomCustomSound[];
  canManageCustomSounds: boolean;
  sfxMuted: boolean;
  onToggleSfxMute: () => void;
  playingSoundId: string | null;
  onPlaySound: (item: SoundboardTriggerPayload) => void;
  onUploadCustomSound?: (
    file: File,
    meta: { label: string; category: SoundboardCategory; emoji: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteCustomSound?: (soundId: string) => Promise<{ ok: boolean; error?: string }>;
}

const CUSTOM_UPLOAD_EMOJIS = ['👑', '👏', '🎉', '🔔', '✨', '🪕', '🙌', '🥳'];

const UPLOAD_CATEGORY_OPTIONS: Array<{ id: SoundboardCategory; label: string }> = [
  { id: 'welcome', label: 'ترحيب' },
  { id: 'applause', label: 'تصفيق' },
  { id: 'reaction', label: 'تفاعل' },
  { id: 'events', label: 'فعاليات' },
];

const MAX_CUSTOM_AUDIO_BYTES = 3 * 1024 * 1024;
const MAX_CUSTOM_SOUNDS_PER_ROOM = 12;

export function RoomSoundboardModal({
  isOpen,
  onClose,
  customSounds,
  canManageCustomSounds,
  sfxMuted,
  onToggleSfxMute,
  playingSoundId,
  onPlaySound,
  onUploadCustomSound,
  onDeleteCustomSound,
}: RoomSoundboardModalProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | SoundboardCategory | 'custom'>('all');
  const [volume, setVolume] = useState<number>(() => roomSoundboardEngine.getVolume());
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadLabel, setUploadLabel] = useState('');
  const [uploadCategory, setUploadCategory] = useState<SoundboardCategory>('welcome');
  const [uploadEmoji, setUploadEmoji] = useState('👑');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setVolume(roomSoundboardEngine.getVolume());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const visibleBuiltIn = useMemo(() => {
    if (activeCategory === 'custom') return [];
    if (activeCategory === 'all') return BUILT_IN_SOUNDBOARD_ITEMS;
    return BUILT_IN_SOUNDBOARD_ITEMS.filter((item) => item.category === activeCategory);
  }, [activeCategory]);

  const visibleCustom = useMemo(() => {
    if (activeCategory === 'all' || activeCategory === 'custom') return customSounds;
    return customSounds.filter((s) => s.category === activeCategory);
  }, [activeCategory, customSounds]);

  if (!isOpen) return null;

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    roomSoundboardEngine.setVolume(next);
  };

  const handleFileChange = (file: File | null) => {
    setUploadError('');
    if (!file) {
      setUploadFile(null);
      return;
    }
    if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
      setUploadError('حجم الملف يتجاوز الحد المسموح (3 ميجابايت).');
      setUploadFile(null);
      return;
    }
    setUploadFile(file);
    if (!uploadLabel.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setUploadLabel(base.slice(0, 28));
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onUploadCustomSound) return;
    setUploadError('');
    const trimmed = uploadLabel.trim();
    if (!trimmed) {
      setUploadError('اكتب اسماً مختصراً للمؤثر الصوتي.');
      return;
    }
    if (!uploadFile) {
      setUploadError('اختر ملفاً صوتياً (mp3, wav, m4a, ogg, webm, aac).');
      return;
    }
    if (customSounds.length >= MAX_CUSTOM_SOUNDS_PER_ROOM) {
      setUploadError(`وصلت الغرفة إلى الحد الأقصى (${MAX_CUSTOM_SOUNDS_PER_ROOM} أصوات مخصصة).`);
      return;
    }

    setUploading(true);
    try {
      const res = await onUploadCustomSound(uploadFile, {
        label: trimmed.slice(0, 32),
        category: uploadCategory,
        emoji: uploadEmoji,
      });
      if (!res.ok) {
        setUploadError(res.error || 'تعذر رفع المؤثر الصوتي.');
        return;
      }
      setUploadLabel('');
      setUploadFile(null);
      setShowUploadForm(false);
      setActiveCategory('custom');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCustom = async (soundId: string) => {
    if (!onDeleteCustomSound || deletingId) return;
    setDeletingId(soundId);
    try {
      const res = await onDeleteCustomSound(soundId);
      if (!res.ok && res.error) {
        setUploadError(res.error);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="لوحة المؤثرات الصوتية"
      data-testid="room-soundboard-modal"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86dvh] w-full max-w-[428px] flex-col overflow-hidden rounded-t-3xl border border-[#e5ba56]/40 bg-[linear-gradient(180deg,#230e47_0%,#130728_58%,#0d041d_100%)] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)] md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-300/45 bg-amber-400/15 text-amber-300 shadow-[0_0_16px_rgba(245,196,81,0.22)]">
              <AudioLines className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-extrabold text-white">
                لوحة المؤثرات الصوتية
              </h2>
              <p className="text-[10.5px] font-semibold text-purple-200/80">
                اضغط على أي مؤثر لبثه فوراً لجميع المتواجدين بالغرفة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق لوحة المؤثرات الصوتية"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-slate-200 transition-colors hover:bg-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Volume Bar & Mute Toggle */}
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-[#e5ba56]/22 bg-black/30 px-3 py-2">
          <button
            type="button"
            onClick={onToggleSfxMute}
            aria-label={sfxMuted ? 'إلغاء كتم المؤثرات' : 'كتم المؤثرات'}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
              sfxMuted
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                : 'border-amber-300/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
            }`}
          >
            {sfxMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="text-purple-100/90">
                {sfxMuted ? 'صوت المؤثرات مكتوم على جهازك' : 'مستوى صوت المؤثرات'}
              </span>
              <span className="font-mono-num text-amber-300">
                {sfxMuted ? '0%' : `${Math.round(volume * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxMuted ? 0 : volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (sfxMuted && next > 0) onToggleSfxMute();
                handleVolumeChange(next);
              }}
              aria-label="مستوى صوت المؤثرات الصوتية"
              className="h-1.5 w-full cursor-pointer accent-amber-400"
            />
          </div>
          {canManageCustomSounds && onUploadCustomSound && (
            <button
              type="button"
              data-testid="soundboard-toggle-upload-btn"
              onClick={() => {
                setUploadError('');
                setShowUploadForm((prev) => !prev);
              }}
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[10.5px] font-extrabold transition-all ${
                showUploadForm
                  ? 'border-amber-300/75 bg-amber-400/25 text-amber-100'
                  : 'border-[#e5ba56]/40 bg-[#2a144e]/85 text-amber-200 hover:border-amber-300/70'
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>صوت مخصص</span>
            </button>
          )}
        </div>

        {/* Inline Upload Form for Room Owner / Moderators */}
        {canManageCustomSounds && onUploadCustomSound && showUploadForm && (
          <form
            onSubmit={handleUploadSubmit}
            data-testid="soundboard-upload-form"
            className="mt-3 rounded-2xl border border-amber-300/35 bg-[#1b0b36]/95 p-3 shadow-inner"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-amber-200">
                إضافة صوت مخصص للغرفة ({customSounds.length}/{MAX_CUSTOM_SOUNDS_PER_ROOM})
              </span>
              <span className="text-[9.5px] text-purple-200/75">
                mp3 / wav / m4a / ogg — حتى 3MB
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                maxLength={32}
                value={uploadLabel}
                onChange={(e) => setUploadLabel(e.target.value)}
                placeholder="مثال: ترحيب أبو محمد"
                data-testid="soundboard-upload-label-input"
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-amber-300/60 focus:outline-none"
              />
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as SoundboardCategory)}
                aria-label="تصنيف الصوت المخصص"
                className="w-full rounded-xl border border-white/15 bg-[#14072b] px-3 py-2 text-xs font-bold text-amber-100 focus:border-amber-300/60 focus:outline-none"
              >
                {UPLOAD_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {CUSTOM_UPLOAD_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setUploadEmoji(em)}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border text-sm transition-transform active:scale-95 ${
                      uploadEmoji === em
                        ? 'border-amber-300 bg-amber-400/25 shadow-[0_0_10px_rgba(245,196,81,0.35)]'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.aac"
                data-testid="soundboard-upload-file-input"
                onChange={(e) => {
                  handleFileChange(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/18 bg-white/[0.08] px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-white/15"
              >
                <Upload className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span className="max-w-[130px] truncate">
                  {uploadFile ? uploadFile.name : 'اختر ملف صوت'}
                </span>
              </button>
            </div>

            {uploadError && (
              <p className="mt-2 text-[10.5px] font-bold text-rose-300">{uploadError}</p>
            )}

            <button
              type="submit"
              disabled={uploading}
              data-testid="soundboard-upload-submit-btn"
              className="luxe-gold-btn mt-2.5 flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl text-xs font-black transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>جاري رفع الصوت للغرفة...</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>حفظ ومشاركة مع الغرفة</span>
                </>
              )}
            </button>
          </form>
        )}

        {/* Category Filter Tabs */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {SOUNDBOARD_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const customBadge = cat.id === 'custom' && customSounds.length > 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                data-testid={`soundboard-cat-${cat.id}`}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition-all ${
                  active
                    ? 'border-amber-300/80 bg-[linear-gradient(180deg,rgba(245,196,81,0.3)_0%,rgba(180,115,24,0.22)_100%)] text-amber-100 shadow-[0_0_12px_rgba(245,196,81,0.22)]'
                    : 'border-white/10 bg-white/[0.04] text-purple-100/80 hover:border-white/20 hover:text-white'
                }`}
              >
                <span>{cat.label}</span>
                {customBadge && (
                  <span className="rounded-md bg-amber-400/25 px-1.5 text-[9.5px] font-mono-num text-amber-200">
                    {customSounds.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sound Pads Grid */}
        <div className="mt-2.5 flex-1 min-h-0 overflow-y-auto pl-0.5 pb-1">
          {visibleCustom.length === 0 && visibleBuiltIn.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 px-4 py-8 text-center">
              <AudioLines className="mb-2 h-8 w-8 text-purple-300/50" aria-hidden="true" />
              <p className="text-xs font-extrabold text-purple-100">
                لا توجد أصوات مخصصة في هذه الغرفة بعد
              </p>
              <p className="mt-1 text-[10.5px] text-purple-200/70">
                {canManageCustomSounds
                  ? 'يمكنك الضغط على «صوت مخصص» بالأعلى لإضافة ترحيب أو تصفيق خاص بغرفتك.'
                  : 'يستطيع مالك الغرفة أو المشرفون إضافة أصوات ترحيب وتصفيق مخصصة.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {/* Custom Room Sounds */}
              {visibleCustom.map((sound) => {
                const isPlayingNow = playingSoundId === sound.id;
                return (
                  <div
                    key={sound.id}
                    className={`group relative overflow-hidden rounded-2xl border transition-all ${
                      isPlayingNow
                        ? 'border-amber-300 bg-[linear-gradient(145deg,rgba(245,196,81,0.28),rgba(88,28,135,0.55))] shadow-[0_0_18px_rgba(245,196,81,0.45)]'
                        : 'border-amber-300/28 bg-[linear-gradient(145deg,rgba(67,25,120,0.55),rgba(23,9,45,0.8))] hover:border-amber-300/55'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`soundboard-pad-${sound.id}`}
                      onClick={() =>
                        onPlaySound({
                          soundId: sound.id,
                          label: sound.label,
                          emoji: sound.emoji,
                          category: sound.category,
                          audioUrl: sound.audioUrl,
                        })
                      }
                      className="flex w-full items-start gap-2.5 p-2.5 text-right active:scale-[0.98]"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-black/35 text-xl ${
                          isPlayingNow ? 'animate-bounce' : ''
                        }`}
                      >
                        {sound.emoji || '🔊'}
                      </span>
                      <div className="min-w-0 flex-1 pl-4">
                        <p className="truncate text-xs font-extrabold text-amber-100">
                          {sound.label}
                        </p>
                        <p className="mt-0.5 truncate text-[9.5px] font-semibold text-purple-200/75">
                          مخصص • {sound.uploadedByName}
                        </p>
                      </div>
                    </button>
                    {canManageCustomSounds && onDeleteCustomSound && (
                      <button
                        type="button"
                        disabled={deletingId === sound.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteCustom(sound.id);
                        }}
                        aria-label={`حذف ${sound.label}`}
                        className="absolute top-2 left-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-rose-400/35 bg-rose-950/85 text-rose-200 transition-colors hover:bg-rose-600/80 disabled:opacity-50"
                      >
                        {deletingId === sound.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Built-in Studio Sound Effects */}
              {visibleBuiltIn.map((item) => {
                const isPlayingNow = playingSoundId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`soundboard-pad-${item.id}`}
                    onClick={() =>
                      onPlaySound({
                        soundId: item.id,
                        label: item.label,
                        emoji: item.emoji,
                        category: item.category,
                      })
                    }
                    className={`relative flex items-start gap-2.5 overflow-hidden rounded-2xl border p-2.5 text-right transition-all active:scale-[0.97] ${
                      isPlayingNow
                        ? 'border-amber-300 bg-[linear-gradient(145deg,rgba(245,196,81,0.3),rgba(91,33,182,0.5))] shadow-[0_0_18px_rgba(245,196,81,0.45)]'
                        : 'border-white/12 bg-[linear-gradient(145deg,rgba(45,19,86,0.72),rgba(19,8,38,0.86))] hover:border-amber-300/45 hover:bg-[linear-gradient(145deg,rgba(63,27,118,0.8),rgba(24,10,48,0.9))]'
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-black/35 text-xl ${
                        isPlayingNow ? 'animate-bounce' : ''
                      }`}
                      style={{ borderColor: `${item.accentHex}66` }}
                    >
                      {item.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate text-xs font-extrabold text-white">
                          {item.label}
                        </p>
                        <span className="shrink-0 font-mono-num text-[9px] font-bold text-amber-200/80">
                          {item.durationSec.toFixed(1)}ث
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[9.5px] font-medium text-purple-200/72">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
