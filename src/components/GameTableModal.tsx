import { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Dices,
  Flag,
  Gamepad2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Spade,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { RoomGameState, RoomGameType, RoomSeat, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface GameTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  roomTitle: string;
  currentUser: UserProfile;
  mySeat: RoomSeat | null;
  onToggleMute: () => void;
  activeGame: RoomGameState | null;
  onCreateGame: (gameType: RoomGameType) => Promise<{ ok: boolean; error?: string }>;
  onJoinGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onPerformAction: (gameId: string, action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onCloseGame: (gameId: string) => Promise<void>;
}

const GAME_CARDS: Array<{
  type: RoomGameType;
  title: string;
  subtitle: string;
  playersRange: string;
}> = [
  { type: 'tarneeb', title: 'الطرنيب', subtitle: 'مزايدة وأكلات جماعية', playersRange: '2-4 لاعبين' },
  { type: 'dice', title: 'الزهر الملكي', subtitle: 'سباق إلى 50 نقطة', playersRange: '2-4 لاعبين' },
  { type: 'chess', title: 'الشطرنج', subtitle: 'تحقق كامل من القانون', playersRange: 'لاعبان' },
  { type: 'ludo', title: 'اللودو الملكية', subtitle: '4 قطع وأكل الخصوم', playersRange: '2-4 لاعبين' },
];

const PIECE_GLYPHS: Record<string, string> = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};

const SUIT_SYMBOLS: Record<string, { icon: string; color: string; label: string }> = {
  spades: { icon: '♠', color: 'text-slate-100', label: 'بستوني' },
  hearts: { icon: '♥', color: 'text-rose-400', label: 'كبة' },
  diamonds: { icon: '♦', color: 'text-amber-300', label: 'ديناري' },
  clubs: { icon: '♣', color: 'text-emerald-300', label: 'سباتي' },
};

const RANK_LABELS: Record<number, string> = {
  14: 'A', 13: 'K', 12: 'Q', 11: 'J',
};

const LUDO_COLOR_CLASSES: Record<string, string> = {
  red: 'bg-rose-500 border-rose-300 text-white',
  green: 'bg-emerald-500 border-emerald-300 text-white',
  yellow: 'bg-amber-400 border-amber-200 text-[#070512]',
  blue: 'bg-sky-500 border-sky-300 text-white',
};

function computeSimpleChessTargets(
  board: (string | null)[][],
  r: number,
  c: number,
  turnColor: 'w' | 'b'
): Array<[number, number]> {
  const piece = board[r]?.[c];
  if (!piece || piece[0] !== turnColor) return [];
  const kind = piece[1];
  const opp = turnColor === 'w' ? 'b' : 'w';
  const targets: Array<[number, number]> = [];
  const inB = (rr: number, cc: number) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8;

  if (kind === 'P') {
    const dir = turnColor === 'w' ? -1 : 1;
    const start = turnColor === 'w' ? 6 : 1;
    if (inB(r + dir, c) && !board[r + dir][c]) {
      targets.push([r + dir, c]);
      if (r === start && !board[r + 2 * dir][c]) targets.push([r + 2 * dir, c]);
    }
    for (const dc of [-1, 1]) {
      if (inB(r + dir, c + dc) && board[r + dir][c + dc]?.[0] === opp) {
        targets.push([r + dir, c + dc]);
      }
    }
  } else if (kind === 'N') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (inB(nr, nc) && board[nr][nc]?.[0] !== turnColor) targets.push([nr, nc]);
    }
  } else if (kind === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (inB(nr, nc) && board[nr][nc]?.[0] !== turnColor) targets.push([nr, nc]);
      }
    }
  } else {
    const dirs: Array<[number, number]> = [];
    if (kind === 'B' || kind === 'Q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (kind === 'R' || kind === 'Q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr, nc = c + dc;
      while (inB(nr, nc)) {
        const p = board[nr][nc];
        if (!p) targets.push([nr, nc]);
        else {
          if (p[0] === opp) targets.push([nr, nc]);
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  }
  return targets;
}

export function GameTableModal({
  isOpen,
  onClose,
  roomTitle,
  currentUser,
  mySeat,
  onToggleMute,
  activeGame,
  onCreateGame,
  onJoinGame,
  onStartGame,
  onPerformAction,
  onCloseGame,
}: GameTableModalProps) {
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [bidChoice, setBidChoice] = useState(7);

  useEffect(() => {
    setErrorMsg('');
    setSelectedSquare(null);
  }, [activeGame?.id, activeGame?.updatedAt, isOpen]);

  const isMyTurn = activeGame?.currentTurnUid === currentUser.uid;
  const amInGame = Boolean(activeGame?.players.some((p) => p.uid === currentUser.uid));

  const chessLegalTargets = useMemo(() => {
    if (!activeGame || activeGame.gameType !== 'chess' || !selectedSquare) return [];
    const st = activeGame.state as {
      board: (string | null)[][];
      turnColor: 'w' | 'b';
    };
    return computeSimpleChessTargets(st.board, selectedSquare[0], selectedSquare[1], st.turnColor);
  }, [activeGame, selectedSquare]);

  if (!isOpen) return null;

  const runAsync = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fn();
      if (!res.ok) setErrorMsg(res.error || 'تعذر تنفيذ الحركة.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="طاولة الألعاب التفاعلية"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="studio-panel w-full max-w-[430px] rounded-t-3xl md:rounded-3xl p-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        data-testid="game-table-modal"
      >
        {/* Header with live voice continuity bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
              <Gamepad2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>ألعاب {roomTitle}</span>
            </h2>
            <p className="text-[10px] text-emerald-300 mt-0.5">
              أنت متصل في الغرفة الصوتية أثناء اللعب
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mySeat && (
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={mySeat.isMuted ? 'فتح المايك' : 'كتم المايك'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${
                  mySeat.isMuted ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {mySeat.isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق طاولة الألعاب"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#161230] text-slate-300"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Game Launcher when no active table */}
        {!activeGame ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-300">
              اختر لعبة لبدء طاولة جماعية ودعوة المتواجدين في الغرفة:
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {GAME_CARDS.map((card) => (
                <button
                  key={card.type}
                  type="button"
                  disabled={busy}
                  data-testid={`launch-game-${card.type}`}
                  onClick={() => void runAsync(() => onCreateGame(card.type))}
                  className="studio-card flex flex-col items-start rounded-2xl p-3.5 text-right transition-all hover:border-amber-400/50"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 to-violet-500/25 text-amber-300">
                    {card.type === 'dice' ? (
                      <Dices className="h-5 w-5" />
                    ) : card.type === 'tarneeb' ? (
                      <Spade className="h-5 w-5" />
                    ) : card.type === 'chess' ? (
                      <Crown className="h-5 w-5" />
                    ) : (
                      <Gamepad2 className="h-5 w-5" />
                    )}
                  </span>
                  <h3 className="mt-2.5 font-display text-sm font-bold text-white">{card.title}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">{card.subtitle}</p>
                  <span className="mt-2 rounded-lg bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    {card.playersRange}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {/* Players & Turn Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/20 bg-[#14102A] p-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {activeGame.players.map((p) => {
                  const isTurn = activeGame.status === 'playing' && activeGame.currentTurnUid === p.uid;
                  return (
                    <div
                      key={p.uid}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[10px] ${
                        isTurn
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-bold'
                          : 'border-white/10 bg-[#0A0817] text-slate-300'
                      }`}
                    >
                      <Avatar src={p.avatarUrl} name={p.displayName} size="xs" />
                      <span className="max-w-[70px] truncate">{p.displayName}</span>
                    </div>
                  );
                })}
              </div>

              {(activeGame.hostUid === currentUser.uid || currentUser.isAdmin) && (
                <button
                  type="button"
                  onClick={() => void onCloseGame(activeGame.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>إغلاق الطاولة</span>
                </button>
              )}
            </div>

            {/* Waiting Lobby */}
            {activeGame.status === 'waiting' && (
              <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4 text-center space-y-3">
                <Users className="mx-auto h-7 w-7 text-amber-300" aria-hidden="true" />
                <div>
                  <p className="text-xs font-bold text-white">
                    طاولة{' '}
                    {GAME_CARDS.find((g) => g.type === activeGame.gameType)?.title} بانتظار اللاعبين
                  </p>
                  <p className="mt-1 text-[11px] text-slate-300">
                    المنضمون حالياً: <span className="font-mono-num">{activeGame.players.length}</span>
                  </p>
                </div>

                <div className="flex gap-2">
                  {!amInGame && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="join-game-btn"
                      onClick={() => void runAsync(() => onJoinGame(activeGame.id))}
                      className="luxe-gold-btn min-h-[40px] flex-1 rounded-xl text-xs font-extrabold"
                    >
                      انضم للطاولة
                    </button>
                  )}
                  {activeGame.hostUid === currentUser.uid && (
                    <button
                      type="button"
                      disabled={busy || activeGame.players.length < 2}
                      data-testid="start-game-btn"
                      onClick={() => void runAsync(() => onStartGame(activeGame.id))}
                      className="luxe-violet-btn inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold text-white disabled:opacity-45"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>بدء المباراة ({activeGame.players.length < 2 ? 'بانتظار منافس' : 'جاهز'})</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Winner Banner */}
            {activeGame.status === 'finished' && (
              <div className="rounded-2xl border border-amber-300/50 bg-gradient-to-l from-amber-500/25 via-violet-500/15 to-amber-500/10 p-4 text-center space-y-2">
                <Trophy className="mx-auto h-8 w-8 text-amber-300" aria-hidden="true" />
                <p className="font-display text-sm font-extrabold text-white">
                  انتهت المباراة! الفائز: {activeGame.winnerName || 'تعادل'}
                </p>
                <button
                  type="button"
                  onClick={() => void onCloseGame(activeGame.id)}
                  className="luxe-gold-btn min-h-[38px] rounded-xl px-5 text-xs font-extrabold"
                >
                  بدء لعبة أخرى
                </button>
              </div>
            )}

            {/* 1. DICE RACE VIEW */}
            {activeGame.gameType === 'dice' && activeGame.status !== 'waiting' && (
              <DiceBoardView
                game={activeGame}
                currentUserUid={currentUser.uid}
                isMyTurn={isMyTurn}
                busy={busy}
                onRoll={() => void runAsync(() => onPerformAction(activeGame.id, { type: 'roll' }))}
              />
            )}

            {/* 2. CHESS VIEW */}
            {activeGame.gameType === 'chess' && activeGame.status !== 'waiting' && (
              <ChessBoardView
                game={activeGame}
                currentUserUid={currentUser.uid}
                isMyTurn={isMyTurn}
                selectedSquare={selectedSquare}
                legalTargets={chessLegalTargets}
                onSelectSquare={(r, c) => {
                  if (!isMyTurn || activeGame.status !== 'playing') return;
                  const st = activeGame.state as { board: (string | null)[][]; turnColor: 'w' | 'b' };
                  const clickedPiece = st.board[r][c];
                  if (selectedSquare) {
                    const isTarget = chessLegalTargets.some(([lr, lc]) => lr === r && lc === c);
                    if (isTarget) {
                      const from = selectedSquare;
                      setSelectedSquare(null);
                      void runAsync(() =>
                        onPerformAction(activeGame.id, { type: 'move', from, to: [r, c] })
                      );
                      return;
                    }
                  }
                  if (clickedPiece && clickedPiece[0] === st.turnColor) {
                    setSelectedSquare([r, c]);
                  } else {
                    setSelectedSquare(null);
                  }
                }}
                onResign={() => void runAsync(() => onPerformAction(activeGame.id, { type: 'resign' }))}
              />
            )}

            {/* 3. LUDO VIEW */}
            {activeGame.gameType === 'ludo' && activeGame.status !== 'waiting' && (
              <LudoBoardView
                game={activeGame}
                currentUserUid={currentUser.uid}
                isMyTurn={isMyTurn}
                busy={busy}
                onRoll={() => void runAsync(() => onPerformAction(activeGame.id, { type: 'roll' }))}
                onMoveToken={(tokenIndex) =>
                  void runAsync(() =>
                    onPerformAction(activeGame.id, { type: 'move_token', tokenIndex })
                  )
                }
              />
            )}

            {/* 4. TARNEEB VIEW */}
            {activeGame.gameType === 'tarneeb' && activeGame.status !== 'waiting' && (
              <TarneebBoardView
                game={activeGame}
                currentUserUid={currentUser.uid}
                isMyTurn={isMyTurn}
                bidChoice={bidChoice}
                onChangeBid={setBidChoice}
                onBid={(bid) => void runAsync(() => onPerformAction(activeGame.id, { type: 'bid', bid }))}
                onPass={() => void runAsync(() => onPerformAction(activeGame.id, { type: 'pass' }))}
                onSetTrump={(suit) =>
                  void runAsync(() => onPerformAction(activeGame.id, { type: 'set_trump', suit }))
                }
                onPlayCard={(cardId) =>
                  void runAsync(() => onPerformAction(activeGame.id, { type: 'play_card', cardId }))
                }
              />
            )}

            {errorMsg && (
              <p className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== SUB-BOARDS ==================== */

function DiceBoardView({
  game,
  isMyTurn,
  busy,
  onRoll,
}: {
  game: RoomGameState;
  currentUserUid: string;
  isMyTurn: boolean;
  busy: boolean;
  onRoll: () => void;
}) {
  const st = game.state as {
    targetScore: number;
    scores: Record<string, number>;
    lastRoll: [number, number] | null;
    lastBonusLabel: string;
    round: number;
  };

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#120D25] p-3.5">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>الجولة <span className="font-mono-num">{st.round}</span></span>
        <span>الهدف: <span className="font-mono-num text-amber-300">{st.targetScore}</span> نقطة</span>
      </div>

      <div className="flex flex-col items-center justify-center rounded-2xl bg-[#090616] py-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#1B1536] font-mono-num text-2xl font-black text-amber-300 shadow-lg">
            {st.lastRoll ? st.lastRoll[0] : '🎲'}
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-[#1B1536] font-mono-num text-2xl font-black text-amber-300 shadow-lg">
            {st.lastRoll ? st.lastRoll[1] : '🎲'}
          </div>
        </div>
        {st.lastBonusLabel && (
          <p className="mt-2.5 text-xs font-bold text-emerald-300">{st.lastBonusLabel}</p>
        )}
      </div>

      <div className="space-y-2">
        {game.players.map((p) => {
          const score = st.scores[p.uid] ?? 0;
          const pct = Math.min(100, Math.round((score / st.targetScore) * 100));
          return (
            <div key={p.uid} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">{p.displayName}</span>
                <span className="font-mono-num text-amber-300">{score} / {st.targetScore}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-amber-400 to-violet-500 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {game.status === 'playing' && (
        <button
          type="button"
          disabled={!isMyTurn || busy}
          data-testid="dice-roll-btn"
          onClick={onRoll}
          className="luxe-gold-btn min-h-[42px] w-full rounded-xl text-xs font-extrabold disabled:opacity-45"
        >
          {isMyTurn ? 'رمي النرد الآن' : 'بانتظار دور المنافس'}
        </button>
      )}
    </div>
  );
}

function ChessBoardView({
  game,
  currentUserUid,
  isMyTurn,
  selectedSquare,
  legalTargets,
  onSelectSquare,
  onResign,
}: {
  game: RoomGameState;
  currentUserUid: string;
  isMyTurn: boolean;
  selectedSquare: [number, number] | null;
  legalTargets: Array<[number, number]>;
  onSelectSquare: (r: number, c: number) => void;
  onResign: () => void;
}) {
  const st = game.state as {
    board: (string | null)[][];
    turnColor: 'w' | 'b';
    inCheck: 'w' | 'b' | null;
    lastMove: { from: [number, number]; to: [number, number] } | null;
    moveHistory: string[];
  };

  const myPlayer = game.players.find((p) => p.uid === currentUserUid);
  const myColorLabel = myPlayer?.color === 'white' ? 'الأبيض' : myPlayer?.color === 'black' ? 'الأسود' : 'مشاهد';

  return (
    <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#120D25] p-3">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300">لونك: <strong className="text-amber-300">{myColorLabel}</strong></span>
        {st.inCheck && (
          <span className="rounded-lg bg-rose-500/25 px-2 py-0.5 font-bold text-rose-200">
            كش ملك!
          </span>
        )}
        <span className="font-bold text-emerald-300">
          {isMyTurn ? 'دورك للعب' : `دور ${st.turnColor === 'w' ? 'الأبيض' : 'الأسود'}`}
        </span>
      </div>

      <div className="mx-auto grid w-full max-w-[320px] grid-cols-8 overflow-hidden rounded-xl border border-amber-300/40" dir="ltr">
        {st.board.map((row, r) =>
          row.map((piece, c) => {
            const isLight = (r + c) % 2 === 0;
            const isSelected = selectedSquare?.[0] === r && selectedSquare?.[1] === c;
            const isTarget = legalTargets.some(([lr, lc]) => lr === r && lc === c);
            const isLast =
              (st.lastMove?.from[0] === r && st.lastMove?.from[1] === c) ||
              (st.lastMove?.to[0] === r && st.lastMove?.to[1] === c);

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                data-testid={`chess-cell-${r}-${c}`}
                onClick={() => onSelectSquare(r, c)}
                className={`relative flex aspect-square items-center justify-center text-xl leading-none select-none ${
                  isSelected
                    ? 'bg-amber-400/70'
                    : isLast
                      ? 'bg-violet-500/45'
                      : isLight
                        ? 'bg-[#EAE2D6]'
                        : 'bg-[#4A3B69]'
                }`}
              >
                {isTarget && (
                  <span className="absolute h-3 w-3 rounded-full bg-emerald-400/80 ring-2 ring-white/50" />
                )}
                {piece && (
                  <span
                    className={`relative z-10 drop-shadow ${
                      piece[0] === 'w' ? 'text-white [text-shadow:0_1px_2px_#000]' : 'text-[#0E0B18]'
                    }`}
                  >
                    {PIECE_GLYPHS[piece]}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span className="truncate">
          آخر الحركات: {st.moveHistory.slice(-4).join(' ، ') || 'بداية المباراة'}
        </span>
        {game.status === 'playing' && myPlayer && (
          <button
            type="button"
            onClick={onResign}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-200 shrink-0"
          >
            <Flag className="h-3 w-3" />
            <span>انسحاب</span>
          </button>
        )}
      </div>
    </div>
  );
}

function LudoBoardView({
  game,
  currentUserUid,
  isMyTurn,
  busy,
  onRoll,
  onMoveToken,
}: {
  game: RoomGameState;
  currentUserUid: string;
  isMyTurn: boolean;
  busy: boolean;
  onRoll: () => void;
  onMoveToken: (idx: number) => void;
}) {
  const st = game.state as {
    tokens: Record<string, number[]>;
    phase: 'await_roll' | 'await_move';
    diceValue: number | null;
    lastEvent: string;
  };

  const myTokens = st.tokens[currentUserUid] ?? [-1, -1, -1, -1];
  const rollVal = st.diceValue ?? 0;

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#120D25] p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-amber-200 font-semibold">{st.lastEvent}</span>
        {st.diceValue && (
          <span className="font-mono-num inline-flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300 bg-amber-400/20 text-sm font-black text-amber-300">
            {st.diceValue}
          </span>
        )}
      </div>

      {/* Color-coded player bases & token progress tracks */}
      <div className="grid grid-cols-2 gap-2">
        {game.players.map((p) => {
          const pTokens = st.tokens[p.uid] ?? [-1, -1, -1, -1];
          const colorKey = p.color || 'red';
          const cls = LUDO_COLOR_CLASSES[colorKey] ?? LUDO_COLOR_CLASSES.red;
          const isMe = p.uid === currentUserUid;

          return (
            <div
              key={p.uid}
              className={`rounded-2xl border p-2.5 ${
                game.currentTurnUid === p.uid
                  ? 'border-amber-300/60 bg-[#1D1638]'
                  : 'border-white/10 bg-[#0A0817]'
              }`}
            >
              <p className="truncate text-[11px] font-bold text-white mb-2">
                {p.displayName} {isMe ? '(أنت)' : ''}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {pTokens.map((pos, idx) => {
                  const canMove =
                    isMe &&
                    isMyTurn &&
                    st.phase === 'await_move' &&
                    pos !== 57 &&
                    ((pos === -1 && rollVal === 6) || (pos >= 0 && pos + rollVal <= 57));
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!canMove || busy}
                      data-testid={isMe ? `ludo-token-${idx}` : undefined}
                      onClick={() => canMove && onMoveToken(idx)}
                      className={`flex h-9 flex-col items-center justify-center rounded-xl border text-[10px] font-black transition-transform ${cls} ${
                        canMove ? 'ring-2 ring-white scale-105 animate-pulse cursor-pointer' : 'opacity-85'
                      }`}
                    >
                      <span>{pos === -1 ? 'قاعدة' : pos === 57 ? '✓' : `${pos}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {game.status === 'playing' && (
        <button
          type="button"
          disabled={!isMyTurn || st.phase !== 'await_roll' || busy}
          data-testid="ludo-roll-btn"
          onClick={onRoll}
          className="luxe-gold-btn min-h-[42px] w-full rounded-xl text-xs font-extrabold disabled:opacity-45"
        >
          {!isMyTurn
            ? 'بانتظار دور المنافس'
            : st.phase === 'await_move'
              ? `اختر قطعة لتحريكها (${myTokens.filter((p) => p !== 57).length} متبقية)`
              : 'رمي زهر اللودو'}
        </button>
      )}
    </div>
  );
}

function TarneebBoardView({
  game,
  currentUserUid,
  isMyTurn,
  bidChoice,
  onChangeBid,
  onBid,
  onPass,
  onSetTrump,
  onPlayCard,
}: {
  game: RoomGameState;
  currentUserUid: string;
  isMyTurn: boolean;
  bidChoice: number;
  onChangeBid: (b: number) => void;
  onBid: (bid: number) => void;
  onPass: () => void;
  onSetTrump: (suit: 'spades' | 'hearts' | 'diamonds' | 'clubs') => void;
  onPlayCard: (cardId: string) => void;
}) {
  const st = game.state as {
    phase: 'bidding' | 'choose_trump' | 'playing';
    teamScores: [number, number];
    roundTricks: [number, number];
    hands: Record<string, Array<{ id: string; suit: string; rank: number }>>;
    highestBid: number;
    trumpSuit: string | null;
    currentTrick: Array<{ uid: string; card: { id: string; suit: string; rank: number } }>;
    leadSuit: string | null;
    lastTrickWinnerName: string | null;
  };

  const myHand = st.hands?.[currentUserUid] ?? [];
  const hasLead = Boolean(st.leadSuit && myHand.some((c) => c.suit === st.leadSuit));

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#120D25] p-3">
      {/* Teams Scoreboard */}
      <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-xl bg-[#0A0817] p-2">
          <p className="text-slate-400">فريق 1</p>
          <p className="font-mono-num font-bold text-amber-300">
            {st.teamScores[0]} <span className="text-[9px] text-slate-400">(أكلات: {st.roundTricks[0]})</span>
          </p>
        </div>
        <div className="rounded-xl bg-[#0A0817] p-2">
          <p className="text-slate-400">الطرنيب</p>
          <p className="font-bold text-white">
            {st.trumpSuit ? (
              <span className={SUIT_SYMBOLS[st.trumpSuit]?.color}>
                {SUIT_SYMBOLS[st.trumpSuit]?.icon} {SUIT_SYMBOLS[st.trumpSuit]?.label}
              </span>
            ) : (
              `طلب ${st.highestBid || '-'}`
            )}
          </p>
        </div>
        <div className="rounded-xl bg-[#0A0817] p-2">
          <p className="text-slate-400">فريق 2</p>
          <p className="font-mono-num font-bold text-violet-300">
            {st.teamScores[1]} <span className="text-[9px] text-slate-400">(أكلات: {st.roundTricks[1]})</span>
          </p>
        </div>
      </div>

      {/* Trick Center Table */}
      <div className="flex min-h-[82px] flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-300/20 bg-[#081310]/85 p-3">
        {st.currentTrick.length === 0 ? (
          <p className="text-xs text-slate-400">
            {st.lastTrickWinnerName ? `آخر أكلة لـ ${st.lastTrickWinnerName}` : 'الطاولة فارغة'}
          </p>
        ) : (
          st.currentTrick.map((entry) => {
            const pName = game.players.find((p) => p.uid === entry.uid)?.displayName ?? '';
            const suitInfo = SUIT_SYMBOLS[entry.card.suit];
            const rankStr = RANK_LABELS[entry.card.rank] ?? String(entry.card.rank);
            return (
              <div
                key={entry.card.id}
                className="flex flex-col items-center rounded-xl border border-white/20 bg-[#1B1636] px-2.5 py-1.5"
              >
                <span className={`font-mono-num text-sm font-black ${suitInfo.color}`}>
                  {rankStr} {suitInfo.icon}
                </span>
                <span className="mt-0.5 max-w-[60px] truncate text-[9px] text-slate-300">{pName}</span>
              </div>
            );
          })
        )}
      </div>

      {/* Bidding Controls */}
      {st.phase === 'bidding' && isMyTurn && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300/35 bg-amber-500/10 p-2.5">
          <select
            value={bidChoice}
            onChange={(e) => onChangeBid(Number(e.target.value))}
            className="min-h-[36px] rounded-lg bg-[#0A0817] px-2 font-mono-num text-xs text-white"
          >
            {[7, 8, 9, 10, 11, 12, 13].map((v) => (
              <option key={v} value={v} disabled={v <= st.highestBid}>
                طلب {v}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onBid(Math.max(bidChoice, st.highestBid + 1))}
            className="luxe-gold-btn min-h-[36px] flex-1 rounded-lg text-xs font-extrabold"
          >
            تثبيت الطلب
          </button>
          <button
            type="button"
            onClick={onPass}
            className="min-h-[36px] rounded-lg bg-white/10 px-3 text-xs font-bold text-slate-200"
          >
            بس
          </button>
        </div>
      )}

      {/* Choose Trump Controls */}
      {st.phase === 'choose_trump' && isMyTurn && (
        <div className="grid grid-cols-4 gap-1.5">
          {(['spades', 'hearts', 'diamonds', 'clubs'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSetTrump(s)}
              className="flex min-h-[42px] flex-col items-center justify-center rounded-xl border border-amber-300/35 bg-[#1B1638] text-xs font-bold"
            >
              <span className={`text-base ${SUIT_SYMBOLS[s].color}`}>{SUIT_SYMBOLS[s].icon}</span>
              <span className="text-[10px] text-slate-200">{SUIT_SYMBOLS[s].label}</span>
            </button>
          ))}
        </div>
      )}

      {/* My Hand */}
      <div>
        <p className="mb-1.5 text-[11px] text-slate-400">أوراقك ({myHand.length}):</p>
        <div className="flex flex-wrap gap-1.5">
          {myHand.map((card) => {
            const suitInfo = SUIT_SYMBOLS[card.suit];
            const rankStr = RANK_LABELS[card.rank] ?? String(card.rank);
            const playable =
              st.phase === 'playing' &&
              isMyTurn &&
              (!hasLead || card.suit === st.leadSuit);
            return (
              <button
                key={card.id}
                type="button"
                disabled={!playable}
                onClick={() => onPlayCard(card.id)}
                className={`flex min-h-[44px] min-w-[40px] flex-col items-center justify-center rounded-xl border px-1.5 py-1 font-mono-num text-xs font-black transition-all ${
                  playable
                    ? 'border-amber-300/60 bg-[#221B46] hover:-translate-y-1 shadow-md'
                    : 'border-white/10 bg-[#120E24] opacity-55'
                }`}
              >
                <span className={suitInfo.color}>{rankStr}</span>
                <span className={suitInfo.color}>{suitInfo.icon}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
