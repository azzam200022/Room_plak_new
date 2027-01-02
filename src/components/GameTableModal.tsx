import { useState } from 'react';
import { Eye, Gamepad2, Loader2, Play, Users, X } from 'lucide-react';
import { gameSoundFx } from '../three/soundFx';
import type {
  DominoMatchMode,
  FriendshipRecord,
  GameChatMessage,
  GameSpectatorInfo,
  GiftItem,
  PinnedThrowState,
  RoomGameState,
  RoomGameType,
  RoomSeat,
  ThrowablePlayEvent,
  TukTukGameMode,
  UserProfile,
} from '../types';
import { GameEmblemSvg } from './GameEmblemSvg';
import { GamePlayArenaOverlay } from './GamePlayArenaOverlay';

export interface OngoingRoomMatchItem {
  game: RoomGameState;
  roomId: string;
  roomTitle: string;
  spectatorCount: number;
}

interface GameTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  roomTitle: string;
  currentUser: UserProfile;
  mySeat: RoomSeat | null;
  onToggleMute: () => void;
  activeGame: RoomGameState | null;
  viewMode?: 'arena' | 'lobby';
  ongoingRoomGames?: OngoingRoomMatchItem[];
  onWatchActiveGame?: () => void;
  onSpectateRoomGame?: (gameId: string) => void;
  communityUsers?: UserProfile[];
  friendships?: FriendshipRecord[];
  giftCatalog?: GiftItem[];
  matchChatMessages?: GameChatMessage[];
  spectatorCount?: number;
  spectators?: GameSpectatorInfo[];
  wsReady?: boolean;
  agoraHasActiveSpeaker?: boolean;
  activeSpeakerUids?: string[];
  onCreateGame: (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      teamMode?: 'solo' | 'teams';
      tukTukMode?: TukTukGameMode;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onJoinGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartPractice?: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onCloseGame: (gameId: string) => Promise<void>;
  onPlayAgain?: (finishedGame: RoomGameState) => Promise<void> | void;
  onSendMatchChat?: (
    gameId: string,
    text: string,
    stickerUrl?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  latestThrowEvent?: ThrowablePlayEvent | null;
  pinnedThrowsByUid?: Record<string, PinnedThrowState>;
  onThrowImpact?: (event: ThrowablePlayEvent) => void;
  onSendThrow?: (payload: {
    gameId: string;
    actionId: string;
    targetUid: string;
    targetName: string;
  }) => void;
  onSendFriendRequest?: (user: UserProfile) => Promise<void> | void;
  onRespondFriendRequest?: (
    friendshipId: string,
    decision: 'accepted' | 'declined'
  ) => Promise<void> | void;
  onSendMatchGift?: (
    gameId: string,
    gift: GiftItem,
    recipientUid: string,
    recipientName: string,
    quantity: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onReportUser?: (payload: {
    targetType: 'user';
    targetId: string;
    targetLabel?: string;
    roomId?: string;
    reason: string;
  }) => Promise<void> | void;
}

const ROOM_3D_GAMES: Array<{
  type: RoomGameType;
  title: string;
  subtitle: string;
  playersRange: string;
}> = [
  {
    type: 'tuk_tuk_shove',
    title: 'دفرة التكتك',
    subtitle: 'ادفع المنافسين عن جسر دجلة الدائري قبل تقلصه!',
    playersRange: '1v1 / 2v2 / 4 FFA',
  },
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
  roomId,
  roomTitle,
  currentUser,
  mySeat,
  onToggleMute,
  activeGame,
  viewMode = 'arena',
  ongoingRoomGames = [],
  onWatchActiveGame,
  onSpectateRoomGame,
  communityUsers = [],
  friendships = [],
  giftCatalog = [],
  matchChatMessages = [],
  spectatorCount = 0,
  spectators = [],
  wsReady = true,
  agoraHasActiveSpeaker = false,
  activeSpeakerUids = [],
  onCreateGame,
  onJoinGame,
  onStartGame,
  onStartPractice,
  onPerformAction,
  onCloseGame,
  onPlayAgain,
  onSendMatchChat,
  latestThrowEvent = null,
  pinnedThrowsByUid,
  onThrowImpact,
  onSendThrow,
  onSendFriendRequest,
  onRespondFriendRequest,
  onSendMatchGift,
  onReportUser,
}: GameTableModalProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedMaxPlayers, setSelectedMaxPlayers] = useState<2 | 4>(2);
  const [selectedTeamMode, setSelectedTeamMode] = useState<'solo' | 'teams'>('solo');
  const [dominoMatchMode, setDominoMatchMode] = useState<DominoMatchMode>('points');
  const [dominoTargetPoints, setDominoTargetPoints] = useState<101 | 201>(101);
  const [tukTukMode, setTukTukMode] = useState<TukTukGameMode>('fast');

  if (!isOpen) return null;

  if (activeGame && viewMode === 'arena') {
    return (
      <GamePlayArenaOverlay
        game={activeGame}
        currentUser={currentUser}
        contextTitle={roomTitle}
        mySeat={mySeat}
        communityUsers={communityUsers}
        friendships={friendships}
        giftCatalog={giftCatalog}
        matchChatMessages={matchChatMessages}
        spectatorCount={spectatorCount}
        spectators={spectators}
        wsReady={wsReady}
        agoraHasActiveSpeaker={agoraHasActiveSpeaker}
        activeSpeakerUids={activeSpeakerUids}
        onToggleMic={onToggleMute}
        onCloseView={onClose}
        onJoinGame={onJoinGame}
        onStartGame={onStartGame}
        onStartPractice={onStartPractice}
        onPerformAction={onPerformAction}
        onCloseGame={onCloseGame}
        onPlayAgain={onPlayAgain}
        onSendMatchChat={onSendMatchChat}
        latestThrowEvent={latestThrowEvent}
        pinnedThrowsByUid={pinnedThrowsByUid}
        onThrowImpact={onThrowImpact}
        onSendThrow={onSendThrow}
        onSendFriendRequest={onSendFriendRequest}
        onRespondFriendRequest={onRespondFriendRequest}
        onSendMatchGift={onSendMatchGift}
        onReportUser={onReportUser}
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

        {/* Ongoing Matches Section (return to watch current room game or other live room matches) */}
        {((activeGame && activeGame.status !== 'finished') || ongoingRoomGames.length > 0) && (
          <section
            data-testid="room-modal-ongoing-matches"
            className="mt-3 space-y-2 rounded-2xl border border-sky-400/30 bg-[#140a2b]/92 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-sky-200">
                <Eye className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>مباريات جارية</span>
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
                <span>مباشر</span>
              </span>
            </div>

            {activeGame && activeGame.status !== 'finished' && (() => {
              const title =
                ROOM_3D_GAMES.find((g) => g.type === activeGame.gameType)?.title ?? 'لعبة 3D';
              const amInGame = activeGame.players.some((p) => p.uid === currentUser.uid);
              const maxSeats = activeGame.gameType === 'chess' ? 2 : (activeGame.maxPlayers ?? 4);
              return (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-gradient-to-l from-[#26114d]/95 to-[#1a0b38]/95 p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <GameEmblemSvg type={activeGame.gameType} className="h-9 w-9 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-amber-100">{title}</p>
                      <p className="mt-0.5 text-[10.5px] text-purple-200/85">
                        داخل هذه الغرفة ·{' '}
                        <span className="font-mono-num">
                          {activeGame.players.length}/{maxSeats}
                        </span>{' '}
                        لاعبين
                        {spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="room-modal-watch-active-btn"
                    onClick={() => {
                      gameSoundFx.unlock();
                      gameSoundFx.playUiTap();
                      onWatchActiveGame?.();
                    }}
                    className="luxe-gold-btn inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-black"
                  >
                    {amInGame ? (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>عودة للعب</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>مشاهدة الآن</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })()}

            {ongoingRoomGames
              .filter((item) => item.roomId !== roomId && item.game.id !== activeGame?.id)
              .slice(0, 3)
              .map((item) => {
                const title =
                  ROOM_3D_GAMES.find((g) => g.type === item.game.gameType)?.title ?? 'لعبة 3D';
                return (
                  <div
                    key={item.game.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GameEmblemSvg type={item.game.gameType} className="h-8 w-8 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] font-extrabold text-white">{title}</p>
                        <p className="truncate text-[10px] text-slate-300">
                          {item.roomTitle} · {item.game.players.length} لاعبين
                          {item.spectatorCount > 0 ? ` · ${item.spectatorCount} مشاهد` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        gameSoundFx.unlock();
                        gameSoundFx.playUiTap();
                        onSpectateRoomGame?.(item.game.id);
                      }}
                      className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-sky-300/40 bg-sky-500/20 px-2.5 text-[10.5px] font-extrabold text-sky-100 hover:bg-sky-500/35"
                    >
                      <Eye className="h-3 w-3 text-sky-300" aria-hidden="true" />
                      <span>مشاهدة</span>
                    </button>
                  </div>
                );
              })}
          </section>
        )}

        <div className="mt-3.5 flex items-center justify-between gap-2 rounded-2xl border border-amber-300/25 bg-[#150d2d]/90 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
            <Users className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>سعة الطاولة</span>
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
            {(
              [
                { max: 2 as const, team: 'solo' as const, label: 'لاعبان', testId: 'room-select-players-2' },
                { max: 4 as const, team: 'teams' as const, label: '2 ضد 2', testId: 'room-select-players-4-teams' },
                { max: 4 as const, team: 'solo' as const, label: '4 فردي', testId: 'room-select-players-4-solo' },
              ]
            ).map((opt) => {
              const active = selectedMaxPlayers === opt.max && selectedTeamMode === opt.team;
              return (
                <button
                  key={opt.testId}
                  type="button"
                  data-testid={opt.testId}
                  onClick={() => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setSelectedMaxPlayers(opt.max);
                    setSelectedTeamMode(opt.team);
                  }}
                  className={`min-h-[32px] whitespace-nowrap rounded-lg px-2 text-[11px] font-black transition-all ${
                    active
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#190934] shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e3b94b]/20 bg-[#150d2d]/90 px-3 py-2">
          <span className="text-[11px] font-extrabold text-amber-200">نظام الدومينو</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
              {(
                [
                  ['points', 'نقاط'],
                  ['single_round', 'جولة واحدة'],
                ] as const
              ).map(([mVal, label]) => (
                <button
                  key={mVal}
                  type="button"
                  data-testid={`room-domino-mode-${mVal}`}
                  onClick={() => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setDominoMatchMode(mVal);
                  }}
                  className={`min-h-[28px] rounded-lg px-2.5 text-[10.5px] font-black transition-all ${
                    dominoMatchMode === mVal
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#190934] shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {dominoMatchMode === 'points' && (
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
                {([101, 201] as const).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    data-testid={`room-domino-target-${pts}`}
                    onClick={() => {
                      gameSoundFx.unlock();
                      gameSoundFx.playUiTap();
                      setDominoTargetPoints(pts);
                    }}
                    className={`min-h-[28px] rounded-lg px-2 font-mono-num text-[10.5px] font-black transition-all ${
                      dominoTargetPoints === pts
                        ? 'bg-gradient-to-b from-[#a855f7] to-[#6d28d9] text-white shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {pts}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e3b94b]/20 bg-[#150d2d]/90 px-3 py-2">
          <span className="text-[11px] font-extrabold text-amber-200">نظام دفرة التكتك</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
            {(
              [
                ['fast', 'سريع (سقوط وخسارة)'],
                ['classic', 'كلاسيكي (10 سقطات)'],
              ] as const
            ).map(([mVal, label]) => (
              <button
                key={mVal}
                type="button"
                data-testid={`room-tuktuk-mode-${mVal}`}
                onClick={() => {
                  gameSoundFx.unlock();
                  gameSoundFx.playUiTap();
                  setTukTukMode(mVal);
                }}
                className={`min-h-[28px] rounded-lg px-2.5 text-[10.5px] font-black transition-all ${
                  tukTukMode === mVal
                    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#190934] shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5">
          {ROOM_3D_GAMES.map((card) => {
            const effectiveMax: 2 | 4 = card.type === 'chess' ? 2 : selectedMaxPlayers;
            const roomTableLocked = Boolean(activeGame && activeGame.status !== 'finished');
            return (
              <button
                key={card.type}
                type="button"
                disabled={busy || roomTableLocked}
                data-testid={`room-launch-game-${card.type}`}
                onClick={() =>
                  void (async () => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setBusy(true);
                    setErrorMsg('');
                    const res = await onCreateGame(
                      card.type,
                      effectiveMax,
                      {
                        teamMode: effectiveMax === 4 ? selectedTeamMode : 'solo',
                        ...(card.type === 'domino'
                          ? { matchMode: dominoMatchMode, targetPoints: dominoTargetPoints }
                          : {}),
                        ...(card.type === 'tuk_tuk_shove' ? { tukTukMode } : {}),
                      }
                    );
                    setBusy(false);
                    if (!res.ok && res.error) setErrorMsg(res.error);
                  })()
                }
                className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3.5 text-right transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-300/45 disabled:opacity-50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <GameEmblemSvg
                    type={card.type}
                    className="h-12 w-12 shrink-0 drop-shadow-[0_6px_12px_rgba(4,4,16,0.65)]"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-black text-white">{card.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-300">{card.subtitle}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="whitespace-nowrap text-[10px] font-bold text-amber-300/90">
                    {card.type === 'chess' ? 'لاعبان (2)' : effectiveMax === 4 ? '4 لاعبين' : 'لاعبان (2)'}
                  </span>
                  <span className="whitespace-nowrap text-[11px] font-extrabold text-violet-300">
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : roomTableLocked ? (
                      'طاولة جارية'
                    ) : (
                      'فتح الطاولة'
                    )}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
