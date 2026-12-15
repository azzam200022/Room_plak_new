import { useState } from 'react';
import { Crown, Dices, Gamepad2, Layers, Loader2, Sparkles, X } from 'lucide-react';
import type { RoomGameState, RoomGameType, RoomSeat, UserProfile } from '../types';
import { GamePlayArenaOverlay } from './GamePlayArenaOverlay';

interface GameTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  roomTitle: string;
  currentUser: UserProfile;
  mySeat: RoomSeat | null;
  onToggleMute: () => void;
  activeGame: RoomGameState | null;
  wsReady?: boolean;
  onCreateGame: (gameType: RoomGameType) => Promise<{ ok: boolean; error?: string }>;
  onJoinGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartPractice?: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onCloseGame: (gameId: string) => Promise<void>;
}

const ROOM_3D_GAMES: Array<{
  type: RoomGameType;
  title: string;
  subtitle: string;
  playersRange: string;
}> = [
  {
    type: 'domino',
    title: 'الدومينو 3D',
    subtitle: '28 قطعة كاملة على طاولة لباد ثلاثية الأبعاد',
    playersRange: '2-4 لاعبين',
  },
  {
    type: 'snakes_ladders',
    title: 'الحية والدرج 3D',
    subtitle: 'رقعة 100 خانة بسلالم وثعابين مجسمة ونرد تفاعلي',
    playersRange: '2-4 لاعبين',
  },
  {
    type: 'chess',
    title: 'الشطرنج 3D',
    subtitle: 'قطع منحوتة مع تحقق كامل من النقلات والكش',
    playersRange: 'لاعبان',
  },
  {
    type: 'uno',
    title: 'أونو 3D',
    subtitle: '108 بطاقات بألوان وأدوار وتفاعلات ثلاثية الأبعاد',
    playersRange: '2-4 لاعبين',
  },
];

export function GameTableModal({
  isOpen,
  onClose,
  roomTitle,
  currentUser,
  mySeat,
  onToggleMute,
  activeGame,
  wsReady = true,
  onCreateGame,
  onJoinGame,
  onStartGame,
  onStartPractice,
  onPerformAction,
  onCloseGame,
}: GameTableModalProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  if (activeGame) {
    return (
      <GamePlayArenaOverlay
        game={activeGame}
        currentUser={currentUser}
        contextTitle={roomTitle}
        mySeat={mySeat}
        wsReady={wsReady}
        onToggleMic={onToggleMute}
        onCloseView={onClose}
        onJoinGame={onJoinGame}
        onStartGame={onStartGame}
        onStartPractice={onStartPractice}
        onPerformAction={onPerformAction}
        onCloseGame={onCloseGame}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ألعاب الغرفة ثلاثية الأبعاد"
    >
      <div className="studio-panel relative w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-500/20 text-amber-300 border border-violet-300/30">
              <Gamepad2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-white">
                ألعاب الغرفة ثلاثية الأبعاد
              </h2>
              <p className="text-[11px] text-slate-300 truncate max-w-[230px]">
                العب مع أعضاء {roomTitle} مع بقاء الصوت متصلاً
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-slate-200 hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2.5">
          {ROOM_3D_GAMES.map((card) => (
            <button
              key={card.type}
              type="button"
              disabled={busy}
              data-testid={`room-launch-game-${card.type}`}
              onClick={() =>
                void (async () => {
                  setBusy(true);
                  setErrorMsg('');
                  const res = await onCreateGame(card.type);
                  setBusy(false);
                  if (!res.ok && res.error) setErrorMsg(res.error);
                })()
              }
              className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3.5 text-right transition-all hover:border-amber-300/45 disabled:opacity-50"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/25 to-violet-500/25 text-amber-300 border border-amber-300/25">
                  {card.type === 'chess' ? (
                    <Crown className="h-5 w-5" />
                  ) : card.type === 'snakes_ladders' ? (
                    <Dices className="h-5 w-5" />
                  ) : card.type === 'uno' ? (
                    <Layers className="h-5 w-5" />
                  ) : (
                    <Sparkles className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-extrabold text-white">{card.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-300">{card.subtitle}</p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  {card.playersRange}
                </span>
                <span className="text-[11px] font-extrabold text-violet-300">
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'فتح الطاولة'}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
