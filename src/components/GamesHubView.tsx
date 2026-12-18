import { useState } from 'react';
import {
  Bot,
  Check,
  Eye,
  Gamepad2,
  Loader2,
  Play,
  Swords,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { gameSoundFx } from '../three/soundFx';
import type {
  DominoMatchMode,
  OnlineGameInvite,
  RoomGameState,
  RoomGameType,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';
import { GameEmblemSvg } from './GameEmblemSvg';

interface GamesHubViewProps {
  currentUser: UserProfile;
  friends: UserProfile[];
  myOnlineGames: RoomGameState[];
  openOnlineGames: RoomGameState[];
  friendGames?: RoomGameState[];
  onlineInvites: OnlineGameInvite[];
  onMatchmake: (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: { matchMode?: DominoMatchMode; targetPoints?: number }
  ) => Promise<void>;
  onStartPractice: (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: { matchMode?: DominoMatchMode; targetPoints?: number }
  ) => Promise<void>;
  onChallengeFriend: (
    gameType: RoomGameType,
    friendUid: string,
    maxPlayers?: 2 | 4,
    matchConfig?: { matchMode?: DominoMatchMode; targetPoints?: number }
  ) => Promise<void>;
  onJoinOnlineGame: (gameId: string) => Promise<void>;
  onOpenOnlineGame: (gameId: string) => void;
  onSpectateGame?: (gameId: string) => Promise<void> | void;
  onRespondInvite: (inviteId: string, decision: 'accepted' | 'declined') => Promise<void>;
}

const HUB_GAMES: Array<{
  type: RoomGameType;
  title: string;
  desc: string;
  players: string;
  cardBorder: string;
  glowBg: string;
}> = [
  {
    type: 'domino',
    title: 'الدومينو 3D',
    desc: 'طقم 28 حجر دبل ستة كامل على طاولة لباد ثلاثية الأبعاد مع سحب تلقائي من الساحة.',
    players: '2 – 4 لاعبين',
    cardBorder: 'border-emerald-400/25 hover:border-emerald-300/45',
    glowBg: 'radial-gradient(circle at 12% 18%, rgba(16,185,129,0.16), transparent 56%)',
  },
  {
    type: 'snakes_ladders',
    title: 'الحية والدرج 3D',
    desc: 'رقعة 100 خانة بسلالم خشبية وثعابين منحوتة ثلاثية الأبعاد ونرد تفاعلي.',
    players: '2 – 4 لاعبين',
    cardBorder: 'border-amber-400/25 hover:border-amber-300/45',
    glowBg: 'radial-gradient(circle at 12% 18%, rgba(245,158,11,0.16), transparent 56%)',
  },
  {
    type: 'chess',
    title: 'الشطرنج 3D',
    desc: 'قطع منحوتة فاخرة مع تحقق كامل من النقلات، التبييت، الترقية وكش الملك.',
    players: 'لاعبان',
    cardBorder: 'border-violet-400/25 hover:border-violet-300/45',
    glowBg: 'radial-gradient(circle at 12% 18%, rgba(168,85,247,0.18), transparent 56%)',
  },
  {
    type: 'uno',
    title: 'أونو 3D',
    desc: 'مجموعة 108 بطاقات كاملة مع عكس الاتجاه، المنع، +2، الجوكر +4 وصيحة أونو.',
    players: '2 – 4 لاعبين',
    cardBorder: 'border-sky-400/25 hover:border-sky-300/45',
    glowBg: 'radial-gradient(circle at 12% 18%, rgba(56,189,248,0.16), transparent 56%)',
  },
];

function getGameTitle(type: RoomGameType): string {
  return HUB_GAMES.find((g) => g.type === type)?.title ?? 'لعبة 3D';
}

export function GamesHubView({
  currentUser,
  friends,
  myOnlineGames,
  openOnlineGames,
  friendGames = [],
  onlineInvites,
  onMatchmake,
  onStartPractice,
  onChallengeFriend,
  onJoinOnlineGame,
  onOpenOnlineGame,
  onSpectateGame,
  onRespondInvite,
}: GamesHubViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [challengePickerGame, setChallengePickerGame] = useState<RoomGameType | null>(null);
  const [playerCountByGame, setPlayerCountByGame] = useState<Record<RoomGameType, 2 | 4>>({
    domino: 2,
    snakes_ladders: 2,
    chess: 2,
    uno: 2,
  });
  const [dominoMatchMode, setDominoMatchMode] = useState<DominoMatchMode>('points');
  const [dominoTargetPoints, setDominoTargetPoints] = useState<101 | 201>(101);

  const friendUidSet = new Set(friends.map((f) => f.uid));

  const incomingInvites = onlineInvites.filter((inv) => inv.toUid === currentUser.uid);

  return (
    <div className="space-y-4" data-testid="games-hub-view">
      {/* Isolated Online Arena Hero */}
      <section className="studio-panel relative overflow-hidden rounded-3xl p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(168,85,247,0.28),transparent_55%),radial-gradient(circle_at_15%_90%,rgba(245,158,11,0.22),transparent_55%)]"
        />
        <div className="relative">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <h1 className="font-display text-lg font-extrabold text-white">
              ساحة الألعاب الأونلاين 3D
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            تحدَّ لاعبين أونلاين أو أصدقاءك مباشرة في ألعاب ثلاثية الأبعاد مستقلة تماماً عن الغرف الصوتية
          </p>
        </div>
      </section>

      {/* Incoming Friend Challenges */}
      {incomingInvites.length > 0 && (
        <section className="space-y-2" data-testid="online-game-invites">
          <h2 className="text-xs font-extrabold text-amber-300">
            دعوات تحدي واردة ({incomingInvites.length})
          </h2>
          {incomingInvites.map((inv) => (
            <div
              key={inv.id}
              className="studio-card flex items-center justify-between gap-2.5 rounded-2xl border border-amber-300/35 p-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar src={inv.fromAvatar} name={inv.fromName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-white">
                    تحدي {getGameTitle(inv.gameType)} من {inv.fromName}
                  </p>
                  <p className="text-[11px] text-amber-200/80">مباراة أونلاين فورية</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyKey === inv.id}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(inv.id);
                      await onRespondInvite(inv.id, 'accepted');
                      setBusyKey(null);
                    })()
                  }
                  className="luxe-gold-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-xs font-extrabold"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>قبول</span>
                </button>
                <button
                  type="button"
                  disabled={busyKey === inv.id}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(inv.id);
                      await onRespondInvite(inv.id, 'declined');
                      setBusyKey(null);
                    })()
                  }
                  aria-label="رفض الدعوة"
                  className="inline-flex min-h-[34px] w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Your Active Online Matches */}
      {myOnlineGames.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold text-emerald-300">
            مبارياتك الأونلاين الحالية ({myOnlineGames.length})
          </h2>
          {myOnlineGames.map((game) => (
            <div
              key={game.id}
              className="studio-card flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 p-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {getGameTitle(game.gameType)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  <Users className="inline h-3 w-3 ml-1 text-emerald-300" aria-hidden="true" />
                  <span className="font-mono-num">{game.players.length}</span> لاعبين ·{' '}
                  {game.status === 'waiting'
                    ? 'في صالة الانتظار'
                    : game.currentTurnUid === currentUser.uid
                      ? 'دورك الآن!'
                      : 'جارية الآن'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenOnlineGame(game.id)}
                className="luxe-gold-btn inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-extrabold"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>دخول 3D</span>
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Open Public Online Tables */}
      {openOnlineGames.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold text-amber-300">
            طاولات أونلاين بانتظار منافسين ({openOnlineGames.length})
          </h2>
          {openOnlineGames.map((game) => (
            <div
              key={game.id}
              className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {getGameTitle(game.gameType)} · {game.players[0]?.displayName}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  <Users className="inline h-3 w-3 ml-1 text-amber-300" aria-hidden="true" />
                  <span className="font-mono-num">
                    {game.players.length}/{game.gameType === 'chess' ? 2 : (game.maxPlayers ?? 4)}
                  </span>{' '}
                  لاعبين · انضمام فوري أونلاين
                </p>
              </div>
              <button
                type="button"
                disabled={busyKey === game.id}
                onClick={() =>
                  void (async () => {
                    setBusyKey(game.id);
                    await onJoinOnlineGame(game.id);
                    setBusyKey(null);
                  })()
                }
                className="luxe-violet-btn min-h-[36px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold text-white"
              >
                {busyKey === game.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'منافسة'}
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Friends' Active Matches (Spectator Mode) */}
      {friendGames.length > 0 && onSpectateGame && (
        <section className="space-y-2" data-testid="friend-live-matches-section">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-sky-300">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>مباريات الأصدقاء المباشرة ({friendGames.length})</span>
          </h2>
          {friendGames.map((game) => {
            const friendPlayer =
              game.players.find((p) => friendUidSet.has(p.uid)) ?? game.players[0];
            return (
              <div
                key={game.id}
                className="studio-card flex items-center justify-between gap-3 rounded-2xl border border-sky-400/30 p-3.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {friendPlayer && (
                    <Avatar
                      src={friendPlayer.avatarUrl}
                      name={friendPlayer.displayName}
                      size="sm"
                      isOnline
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">
                      {getGameTitle(game.gameType)} · {friendPlayer?.displayName || 'صديق'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      <span className="font-mono-num">{game.players.length}</span> لاعبين ·{' '}
                      {game.status === 'playing' ? 'تُلعب الآن مباشرة' : 'في صالة الانتظار'}
                      {game.scope === 'room' ? ' · داخل غرفة' : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === `watch_${game.id}`}
                  data-testid={`watch-friend-game-${game.id}`}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(`watch_${game.id}`);
                      await onSpectateGame(game.id);
                      setBusyKey(null);
                    })()
                  }
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-sky-300/45 bg-sky-500/20 px-3.5 text-xs font-extrabold text-sky-100 transition-colors hover:bg-sky-500/30 disabled:opacity-50"
                >
                  {busyKey === `watch_${game.id}` ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                  )}
                  <span>مشاهدة</span>
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* The 4 Standalone 3D Games */}
      <div className="grid grid-cols-1 gap-3.5">
        {HUB_GAMES.map((g) => {
          const isMatchmaking = busyKey === `mm_${g.type}`;
          const supportsFour = g.type !== 'chess';
          const selectedCount: 2 | 4 = supportsFour ? playerCountByGame[g.type] : 2;
          return (
            <div
              key={g.type}
              className={`studio-panel relative overflow-hidden rounded-3xl border p-4 transition-all duration-200 hover:-translate-y-0.5 ${g.cardBorder}`}
            >
              <div
                aria-hidden="true"
                style={{ background: g.glowBg }}
                className="pointer-events-none absolute inset-0"
              />
              <div className="relative flex items-start gap-3.5">
                <GameEmblemSvg
                  type={g.type}
                  className="h-14 w-14 shrink-0 drop-shadow-[0_8px_16px_rgba(4,4,18,0.65)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[15px] font-black text-white">{g.title}</h3>
                    <span className="whitespace-nowrap text-[11px] font-bold text-amber-300/90">
                      {g.players} · 3D
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{g.desc}</p>
                </div>
              </div>

              {supportsFour && (
                <div
                  className="relative mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300/20 bg-[#140d2b]/85 px-3 py-1.5"
                  role="group"
                  aria-label={`عدد اللاعبين في ${g.title}`}
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-200">
                    <Users className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>عدد اللاعبين</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
                    {([2, 4] as const).map((cnt) => {
                      const active = selectedCount === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          data-testid={`select-players-${g.type}-${cnt}`}
                          onClick={() => {
                            gameSoundFx.unlock();
                            gameSoundFx.playUiTap();
                            setPlayerCountByGame((prev) => ({ ...prev, [g.type]: cnt }));
                          }}
                          className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-black transition-all ${
                            active
                              ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#190934] shadow'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {cnt === 2 ? 'لاعبان (2)' : '4 لاعبين'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {g.type === 'domino' && (
                <div className="relative mt-2 space-y-2 rounded-2xl border border-[#e3b94b]/25 bg-[#140d2b]/90 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-amber-200">نظام اللعب</span>
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
                      {(
                        [
                          ['points', 'نقاط مستمرة'],
                          ['single_round', 'جولة واحدة'],
                        ] as const
                      ).map(([modeVal, label]) => {
                        const active = dominoMatchMode === modeVal;
                        return (
                          <button
                            key={modeVal}
                            type="button"
                            data-testid={`domino-mode-${modeVal}`}
                            onClick={() => {
                              gameSoundFx.unlock();
                              gameSoundFx.playUiTap();
                              setDominoMatchMode(modeVal);
                            }}
                            className={`min-h-[28px] rounded-lg px-2.5 text-[10.5px] font-black transition-all ${
                              active
                                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#190934] shadow'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {dominoMatchMode === 'points' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-purple-200">الهدف النهائي</span>
                      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
                        {([101, 201] as const).map((pts) => {
                          const active = dominoTargetPoints === pts;
                          return (
                            <button
                              key={pts}
                              type="button"
                              data-testid={`domino-target-${pts}`}
                              onClick={() => {
                                gameSoundFx.unlock();
                                gameSoundFx.playUiTap();
                                setDominoTargetPoints(pts);
                              }}
                              className={`min-h-[28px] rounded-lg px-3 font-mono-num text-[10.5px] font-black transition-all ${
                                active
                                  ? 'bg-gradient-to-b from-[#a855f7] to-[#6d28d9] text-white shadow'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {pts} نقطة
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="relative mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  data-testid={`online-matchmake-${g.type}`}
                  onClick={() =>
                    void (async () => {
                      gameSoundFx.unlock();
                      gameSoundFx.playUiTap();
                      setBusyKey(`mm_${g.type}`);
                      await onMatchmake(
                        g.type,
                        selectedCount,
                        g.type === 'domino'
                          ? { matchMode: dominoMatchMode, targetPoints: dominoTargetPoints }
                          : undefined
                      );
                      setBusyKey(null);
                    })()
                  }
                  className="luxe-gold-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap disabled:opacity-50"
                >
                  {isMatchmaking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>مطابقة أونلاين</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  data-testid={`challenge-friend-${g.type}`}
                  onClick={() => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setChallengePickerGame(g.type);
                  }}
                  className="luxe-violet-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold text-white whitespace-nowrap disabled:opacity-50"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تحدي صديق</span>
                </button>
              </div>

              <button
                type="button"
                disabled={Boolean(busyKey)}
                data-testid={`practice-game-${g.type}`}
                onClick={() =>
                  void (async () => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setBusyKey(`pr_${g.type}`);
                    await onStartPractice(
                      g.type,
                      selectedCount,
                      g.type === 'domino'
                        ? { matchMode: dominoMatchMode, targetPoints: dominoTargetPoints }
                        : undefined
                    );
                    setBusyKey(null);
                  })()
                }
                className="relative mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/18 text-xs font-extrabold text-emerald-100 whitespace-nowrap transition-colors hover:bg-emerald-500/28 disabled:opacity-50"
              >
                {busyKey === `pr_${g.type}` ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bot className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                )}
                <span>
                  {supportsFour
                    ? `لعب تجريبي فوري (${selectedCount === 4 ? '4 لاعبين' : 'لاعبان'})`
                    : 'لعب تجريبي فوري (ضد البوت)'}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Friend Challenge Picker Modal */}
      {challengePickerGame && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="اختر صديقاً للتحدي"
        >
          <div className="studio-panel w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-extrabold text-white">
                  تحدي صديق في {getGameTitle(challengePickerGame)}
                </h2>
                <p className="text-[11px] text-slate-300">
                  تُرسل دعوة فورية وتبدأ المباراة ثلاثية الأبعاد عند قبوله
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChallengePickerGame(null)}
                aria-label="إغلاق"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
              {friends.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center text-xs text-slate-300">
                  لا توجد لديك صداقات مضافة حالياً. أضف أصدقاء من تبويب الأصدقاء لتحديهم مباشرة.
                </p>
              ) : (
                friends.map((friend) => (
                  <div
                    key={friend.uid}
                    className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={friend.avatarUrl} name={friend.displayName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-white">
                          {friend.displayName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {friend.isOnline ? 'متصل الآن' : 'غير متصل'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `ch_${friend.uid}`}
                      onClick={() =>
                        void (async () => {
                          const targetGame = challengePickerGame;
                          const maxPlayers = targetGame === 'chess' ? 2 : playerCountByGame[targetGame];
                          setBusyKey(`ch_${friend.uid}`);
                          await onChallengeFriend(
                            targetGame,
                            friend.uid,
                            maxPlayers,
                            targetGame === 'domino'
                              ? { matchMode: dominoMatchMode, targetPoints: dominoTargetPoints }
                              : undefined
                          );
                          setBusyKey(null);
                          setChallengePickerGame(null);
                        })()
                      }
                      className="luxe-gold-btn min-h-[36px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold"
                    >
                      {busyKey === `ch_${friend.uid}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        'إرسال تحدي'
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
