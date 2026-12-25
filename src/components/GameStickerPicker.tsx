import { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { UserProfile } from '../types';
import { getUserOwnedStickerPacks } from '../data/cosmeticsRegistry';
import { isUserPrimaryOwner } from '../utils/ownerPrivileges';
import { BUILT_IN_ANIMATED_STICKERS } from '../data/throwableActions';

interface GameStickerPickerProps {
  currentUser: UserProfile;
  disabled?: boolean;
  onSelectSticker: (stickerUrl: string) => void;
}

const ANIMATED_PACK_ID = '__builtin_animated__';

export function GameStickerPicker({
  currentUser,
  disabled = false,
  onSelectSticker,
}: GameStickerPickerProps) {
  const ownedPacks = useMemo(
    () => getUserOwnedStickerPacks(currentUser.ownedCosmetics, isUserPrimaryOwner(currentUser)),
    [currentUser]
  );
  const [selectedPackId, setSelectedPackId] = useState<string>(ANIMATED_PACK_ID);

  const isAnimatedTab = selectedPackId === ANIMATED_PACK_ID;
  const activePack = !isAnimatedTab
    ? ownedPacks.find((p) => p.id === selectedPackId) ?? null
    : null;

  return (
    <div
      data-testid="game-sticker-picker"
      className="flex flex-col gap-2 rounded-2xl border border-amber-300/25 bg-[#0e0722]/95 p-2.5"
    >
      {/* Pack Selector Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          data-testid="game-sticker-pack-tab-animated"
          onClick={() => setSelectedPackId(ANIMATED_PACK_ID)}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
            isAnimatedTab
              ? 'border-amber-400/80 bg-amber-400/20 text-amber-200'
              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
          }`}
        >
          <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
          <span>متحركة مجانية</span>
        </button>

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
      {isAnimatedTab ? (
        <div className="grid max-h-[164px] grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
          {BUILT_IN_ANIMATED_STICKERS.map((stk, idx) => (
            <button
              key={stk.id}
              type="button"
              disabled={disabled}
              data-testid={`game-sticker-animated-${stk.id}`}
              onClick={() => onSelectSticker(stk.url)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-amber-300/20 bg-white/[0.04] p-1.5 transition-transform hover:scale-105 hover:border-amber-300/60 hover:bg-amber-400/15 active:scale-95 disabled:opacity-45"
              data-index={idx}
            >
              <img
                src={stk.url}
                alt={stk.label}
                decoding="async"
                className="h-10 w-10 object-contain"
              />
              <span className="truncate text-[9px] font-bold text-purple-100/85">
                {stk.label}
              </span>
            </button>
          ))}
        </div>
      ) : (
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
      )}
    </div>
  );
}
