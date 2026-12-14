import { Crown, Dices, Gamepad2, Headphones, Spade, Users } from 'lucide-react';
import type { RoomGameState, RoomGameType, VoiceRoom } from '../types';

interface GamesHubViewProps {
  rooms: VoiceRoom[];
  activeRoomId: string | null;
  activeGamesByRoom: Record<string, RoomGameState>;
  onLaunchGameInRoom: (roomId: string, gameType: RoomGameType) => Promise<void>;
  onEnterRoomGame: (roomId: string) => void;
}

const HUB_GAMES: Array<{
  type: RoomGameType;
  title: string;
  desc: string;
  players: string;
}> = [
  {
    type: 'tarneeb',
    title: 'الطرنيب العربي',
    desc: 'لعبة الورق الاستراتيجية مع مزايدة حية، حكم الطرنيب، وحساب النقاط على الخادم.',
    players: '2 إلى 4 لاعبين',
  },
  {
    type: 'ludo',
    title: 'اللودو الملكية',
    desc: 'سباق القطع الأربع مع الأكل التلقائي وأدوار المكافأة مع أصدقائك داخل الغرفة.',
    players: '2 إلى 4 لاعبين',
  },
  {
    type: 'chess',
    title: 'الشطرنج الاحترافي',
    desc: 'تحقق كامل من القانون، التبييت، الترقية، كش ملك، وحفظ سجل النقلات.',
    players: 'لاعبان',
  },
  {
    type: 'dice',
    title: 'الزهر الملكي',
    desc: 'تحدي سرعة إلى 50 نقطة مع مكافآت الدبل ورميات إضافية.',
    players: '2 إلى 4 لاعبين',
  },
];

export function GamesHubView({
  rooms,
  activeRoomId,
  activeGamesByRoom,
  onLaunchGameInRoom,
  onEnterRoomGame,
}: GamesHubViewProps) {
  const defaultTargetRoom =
    rooms.find((r) => r.id === activeRoomId) ??
    rooms.find((r) => r.id === 'room_games_arena') ??
    rooms[0];

  const liveGames = Object.values(activeGamesByRoom).filter((g) => g.status !== 'finished');

  return (
    <div className="space-y-4" data-testid="games-hub-view">
      <section className="studio-panel relative overflow-hidden rounded-3xl p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(168,85,247,0.24),transparent_55%),radial-gradient(circle_at_15%_90%,rgba(245,158,11,0.20),transparent_55%)]"
        />
        <div className="relative">
          <h1 className="font-display text-lg font-extrabold text-white">مركز الألعاب التفاعلية</h1>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            العب مع أصدقائك وأنت متصل بالغرفة الصوتية بتحقق كامل من القواعد على الخادم
          </p>
        </div>
      </section>

      {liveGames.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-bold text-amber-300">طاولات نشطة الآن ({liveGames.length})</h2>
          {liveGames.map((game) => {
            const room = rooms.find((r) => r.id === game.roomId);
            return (
              <div
                key={game.id}
                className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {HUB_GAMES.find((g) => g.type === game.gameType)?.title} · {room?.title || 'غرفة صوتية'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    <Users className="inline h-3 w-3 ml-1 text-amber-300" />
                    <span className="font-mono-num">{game.players.length}</span> لاعبين ·{' '}
                    {game.status === 'waiting' ? 'بانتظار منافسين' : 'جارية الآن'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterRoomGame(game.roomId)}
                  className="luxe-gold-btn min-h-[36px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold"
                >
                  انضمام
                </button>
              </div>
            );
          })}
        </section>
      )}

      <div className="grid grid-cols-1 gap-3">
        {HUB_GAMES.map((g) => (
          <div key={g.type} className="studio-panel rounded-3xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/25 to-violet-500/25 text-amber-300 border border-amber-300/25">
                  {g.type === 'tarneeb' ? (
                    <Spade className="h-5 w-5" />
                  ) : g.type === 'chess' ? (
                    <Crown className="h-5 w-5" />
                  ) : g.type === 'dice' ? (
                    <Dices className="h-5 w-5" />
                  ) : (
                    <Gamepad2 className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <h3 className="font-display text-sm font-extrabold text-white">{g.title}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{g.desc}</p>
                  <span className="mt-2 inline-block rounded-lg bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    {g.players}
                  </span>
                </div>
              </div>
            </div>

            {defaultTargetRoom && (
              <button
                type="button"
                onClick={() => void onLaunchGameInRoom(defaultTargetRoom.id, g.type)}
                className="luxe-violet-btn mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white"
              >
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ابدأ {g.title} في {activeRoomId ? 'غرفتك الحالية' : defaultTargetRoom.title}</span>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
