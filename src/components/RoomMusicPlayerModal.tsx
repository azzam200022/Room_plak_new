import { useEffect, useRef } from 'react';
import {
  Disc3,
  FolderOpen,
  Music2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export interface RoomMusicTrack {
  id: string;
  name: string;
  url: string;
  sizeBytes: number;
}

interface RoomMusicPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tracks: RoomMusicTrack[];
  currentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  repeat: boolean;
  audioChannelJoined: boolean;
  onAddFiles: (files: FileList | null) => void;
  onPlayIndex: (index: number) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleRepeat: () => void;
  onRemoveTrack: (id: string) => void;
  onClearAll: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function RoomMusicPlayerModal({
  isOpen,
  onClose,
  tracks,
  currentIndex,
  isPlaying,
  currentTime,
  duration,
  volume,
  repeat,
  audioChannelJoined,
  onAddFiles,
  onPlayIndex,
  onTogglePlayPause,
  onStop,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleRepeat,
  onRemoveTrack,
  onClearAll,
}: RoomMusicPlayerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentTrack = currentIndex >= 0 ? tracks[currentIndex] ?? null : null;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مشغل أغاني الغرفة"
      data-testid="room-music-player-modal"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-t-3xl border border-[#e5ba56]/40 bg-[linear-gradient(180deg,#230e47_0%,#130728_55%,#0d041d_100%)] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)] md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/45 bg-amber-400/15 text-amber-300">
              <Music2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-extrabold text-white">
                مشغل أغاني الغرفة
              </h2>
              <p className="text-[10px] font-semibold text-purple-200/80">
                {audioChannelJoined
                  ? isPlaying
                    ? '🟢 يبث الأغنية الآن لجميع المتواجدين بالغرفة'
                    : 'جاهز للبث الصوتي داخل الغرفة'
                  : 'وضع تشغيل محلي — فعّل الاتصال الصوتي للبث للجميع'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق مشغل الأغاني"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-slate-200 hover:bg-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* File Picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac"
          multiple
          data-testid="room-music-file-input"
          onChange={(e) => {
            onAddFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        <button
          type="button"
          data-testid="room-music-pick-btn"
          onClick={() => fileInputRef.current?.click()}
          className="luxe-gold-btn mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-black transition-transform active:scale-[0.98]"
        >
          <FolderOpen className="h-4 w-4" aria-hidden="true" />
          <span>اختيار أغاني من الجهاز</span>
        </button>

        {/* Now Playing Deck */}
        <div className="mt-3 rounded-2xl border border-[#e5ba56]/28 bg-black/30 p-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-amber-300/60 bg-[radial-gradient(circle,#4c1d95_0%,#1e093d_65%,#090312_100%)] text-amber-300 shadow-[0_0_16px_rgba(245,180,50,0.28)] ${
                isPlaying ? 'animate-[spin_6s_linear_infinite]' : ''
              }`}
            >
              <Disc3 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold text-amber-100">
                {currentTrack ? currentTrack.name : 'لم يتم اختيار أغنية بعد'}
              </p>
              <p className="mt-0.5 font-mono-num text-[10px] text-purple-200/80">
                {currentTrack
                  ? `${formatTime(currentTime)} / ${formatTime(duration)}`
                  : 'أضف مقاطع صوتية من جهازك لتشغيلها على المايك'}
              </p>
            </div>
          </div>

          {/* Progress Seek Bar */}
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 0}
            step={0.5}
            value={Math.min(currentTime, duration || 0)}
            disabled={!currentTrack || duration <= 0}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="تقديم أو تأخير الأغنية"
            className="mt-3 h-1.5 w-full cursor-pointer accent-amber-400 disabled:opacity-40"
          />

          {/* Transport Controls */}
          <div className="mt-3 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onToggleRepeat}
              aria-label={repeat ? 'إيقاف التكرار' : 'تفعيل التكرار'}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                repeat
                  ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
                  : 'border-white/12 bg-white/[0.05] text-slate-300 hover:text-white'
              }`}
            >
              <Repeat className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={onPrev}
              aria-label="الأغنية السابقة"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white hover:bg-white/15 disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={tracks.length === 0}
              data-testid="room-music-play-pause-btn"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#fff2b8]/85 bg-[linear-gradient(180deg,#fce694_0%,#e4ab38_60%,#bd8017_100%)] text-[#211303] shadow-[0_0_18px_rgba(245,180,50,0.45)] active:scale-95 disabled:opacity-40"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={onNext}
              aria-label="الأغنية التالية"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white hover:bg-white/15 disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!currentTrack}
              data-testid="room-music-stop-btn"
              onClick={onStop}
              aria-label="إيقاف كامل"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/12 text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            </button>
          </div>

          {/* Volume Control */}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onVolumeChange(volume > 0 ? 0 : 0.7)}
              aria-label={volume === 0 ? 'رفع الصوت' : 'كتم صوت الأغنية'}
              className="text-amber-300"
            >
              {volume === 0 ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="مستوى صوت الأغاني"
              className="h-1.5 flex-1 cursor-pointer accent-amber-400"
            />
            <span className="w-9 text-left font-mono-num text-[10px] font-bold text-amber-200">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>

        {/* Playlist */}
        <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-200">
              قائمة الأغاني ({tracks.length})
            </span>
            {tracks.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[10px] font-semibold text-rose-300 hover:text-rose-200"
              >
                مسح الكل
              </button>
            )}
          </div>

          {tracks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-6 text-center text-[11px] text-purple-200/75">
              اضغط على «اختيار أغاني من الجهاز» لإضافة ملفات صوتية (MP3, WAV, M4A...) وتشغيلها في الغرفة.
            </div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto pr-0.5">
              {tracks.map((track, idx) => {
                const active = idx === currentIndex;
                return (
                  <div
                    key={track.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                      active
                        ? 'border-amber-300/60 bg-amber-400/15'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayIndex(idx)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-right"
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${
                          active
                            ? 'bg-amber-400 text-[#1b0c02]'
                            : 'bg-white/10 text-purple-100'
                        }`}
                      >
                        {active && isPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        )}
                      </span>
                      <span
                        className={`truncate text-[11.5px] font-bold ${
                          active ? 'text-amber-100' : 'text-white'
                        }`}
                      >
                        {track.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveTrack(track.id)}
                      aria-label={`حذف ${track.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
