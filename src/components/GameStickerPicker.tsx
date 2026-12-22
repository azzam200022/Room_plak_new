import { useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import type { UserProfile } from '../types';
import { getUserOwnedStickerPacks } from '../data/cosmeticsRegistry';
import { isUserPrimaryOwner } from '../utils/ownerPrivileges';

interface GameStickerPickerProps {
  currentUser: UserProfile;
  disabled?: boolean;
  onSelectSticker: (stickerUrl: string) => void;
}

export function GameStickerPicker({
  currentUser,
  disabled = false,
  onSelectSticker,
}: GameStickerPickerProps) {
  const ownedPacks = useMemo(
    () => getUserOwnedStickerPacks(currentUser.ownedCosmetics, isUserPrimaryOwner(currentUser)),
    [currentUser]
  );
  const [selectedPackId, setSelectedPackId] = useState<string>(ownedPacks[0]?.id ?? '');

  const activePack =
    ownedPacks.find((p) => p.id === selectedPackId) ?? ownedPacks[0] ?? null;

  if (ownedPacks.length === 0) {
    return (
      <div
        data-testid="game-sticker-picker-empty"
        className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#0d061f]/90 px-4 py-5 text-center"
      >
        <Lock className="h-5 w-5 text-amber-300/75" aria-hidden="true" />
        <p className="text-[11px] font-bold text-slate-200">لا تملك باقات ملصقات بعد</p>
        <p className="text-[10px] text-purple-200/70">
          قم بشراء باقات الملصقات من المتجر لتظهر لك وتستخدمها داخل الألعاب.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="game-sticker-picker"
      className="flex flex-col gap-2 rounded-2xl border border-amber-300/25 bg-[#0e0722]/95 p-2.5"
    >
      {/* Pack Selector Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {ownedPacks.map((pack) => {
          const active = activePack?.id === pack.id;
          return (
            <button
              key={pack.id}
              type="button"
              data-testid={`game-sticker-pack-tab-${pack.id}`}
              onClick={() => setSelectedPackId(pack.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'border-amber-400/80 bg-amber-400/20 text-amber-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {pack.imageUrl && (
                <img
                  src={pack.imageUrl}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  className="h-4 w-4 rounded object-contain"
                />
              )}
              <span>{pack.name}</span>
            </button>
          );
        })}
      </div>

      {/* Stickers Grid */}
      <div className="grid max-h-[156px] grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
        {(activePack?.stickers ?? []).map((url, idx) => (
          <button
            key={url}
            type="button"
            disabled={disabled}
            data-testid={`game-sticker-item-${idx}`}
            onClick={() => onSelectSticker(url)}
            className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-1 transition-transform hover:scale-105 hover:border-amber-300/60 hover:bg-amber-400/15 active:scale-95 disabled:opacity-45"
          >
            <img
              src={url}
              alt="ملصق"
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
