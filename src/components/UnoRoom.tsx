/**
 * واجهة غرفة «أونو • صوتنا» (UNO • Sawtna Room)
 * مطابقة 100% للتصميم الملكي المرفوع (Portrait 9:16 بدون تمرير أفقي):
 *  - الشريط العلوي بصفّين: (اسم الغرفة + العدد + رصيد العملات) و(أزرار الإعدادات والصوت والمغادرة + مؤقت الدور).
 *  - الطاولة البنفسجية ثلاثية الأبعاد المرفوعة ذات الإطار الذهبي المزخرف (table_royal_v3.webp).
 *  - قوس الخصوم: 3 خصوم في وضع 4 لاعبين (يسار، وسط مرتفع، يمين) أو خصم واحد متمركز في وضع لاعبين (1v1).
 *  - وسط الطاولة: حلقة اللون النشط الرباعية مع أسهم الاتجاه الذهبية، كومة الرمي في المنتصف، وكومة السحب بجانبها.
 *  - منطقة اللاعب: الإطار المتوّج المجنّح مع هالة الموجات الصوتية + زرّي «أونو!» و«سحب بطاقة» بمسافة آمنة فوق اليد المروحية.
 *  - البطاقات غير القابلة للعب تبقى ملوّنة بشفافية opacity: 0.45 بدون grayscale.
 *  - شريط الدردشة السريعة + الكبسولة الصوتية السفلية بالأيقونات المقطّعة (مايك، سماعة، موجات الصوت، دردشة، هدايا، تفاعلات).
 *
 * ملاحظة: منطق اللعبة بالكامل داخل src/game-engine/unoEngine.ts ونظام الصوتيات عبر src/audioManager.ts
 * بدون إرسال صوت اللعبة عبر Agora وبدون تشغيل مؤثرات عند اللمس الخام.
 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Crown,
  Loader2,
  Mic,
  MicOff,
  Music,
  RefreshCw,
  Send,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { GameChatMessage, RoomGameState, RoomSeat, UserProfile } from '../types';
import {
  arrangePlayersAroundUnoTable,
  canPlayCardInTurn,
  computeUnoTurnTimerState,
  findCatchableUnoOpponent,
  getUnoCardVisualOpacity,
  resolveUnoCardRenderSpec,
  resolveUnoTransitionSounds,
  UNO_CARD_ASSETS,
  UNO_COLOR_META,
  UNO_COLORS,
  UNO_TURN_DURATION_SECONDS,
  UNO_UI_V3_ASSETS,
  type UnoCard,
  type UnoColor,
  type UnoMatchState,
  type UnoSoundSnapshot,
} from '../game-engine/unoEngine';
import { unoAudioManager, type UnoAudioStateSnapshot } from '../audioManager';

export interface UnoRoomProps {
  game: RoomGameState;
  currentUser: UserProfile;
  mySeat?: RoomSeat | null;
  matchChatMessages?: GameChatMessage[];
  wsReady?: boolean;
  isSpectating?: boolean;
  agoraHasActiveSpeaker?: boolean;
  activeSpeakerUids?: string[];
  mutedUids?: string[];
  onToggleMic?: () => void;
  onOpenGifts?: () => void;
  onSelectPlayer?: (player: RoomGameState['players'][number]) => void;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendMatchChat?: (gameId: string, text: string) => Promise<{ ok: boolean; error?: string }>;
  onPlayAgain?: (finishedGame: RoomGameState) => Promise<void> | void;
  onLeaveRoom: () => void;
}

const QUICK_EMOJIS = ['👏', '🔥', '😂', '👑', '🎉', '😮'];
const QUICK_PHRASES = ['كفو!', 'بالتوفيق!', 'أونو!'];

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  offsetX: number;
}

/**
 * صورة رمزية دائرية نظيفة تملأ فتحة الإطار الذهبي بالكامل بدون أي حدود مربعة أو فراغ داخلي.
 */
function FrameAvatarFill({
  src,
  name,
}: {
  src?: string;
  name: string;
}) {
  const [imgErr, setImgErr] = useState(false);
  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
    return (name.trim().slice(0, 2) || 'س').toUpperCase();
  }, [name]);

  if (src && !imgErr) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setImgErr(true)}
        className="h-full w-full rounded-full object-cover"
      />
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#4a2287] via-[#2c1359] to-[#1a0a38] text-sm font-black text-amber-200">
      <span>{initials}</span>
    </div>
  );
}

/**
 * بطاقة أونو ملكية:
 * - القالب المقطوع من /assets/uno/cards/
 * - البطاقات غير القابلة للعب تحافظ على ألوانها بشفافية opacity: 0.45 بدون grayscale
 */
function RoyalUnoCard({
  card,
  playable,
  isMyTurn,
  size = 'hand',
  disabled = false,
  onClick,
}: {
  card: UnoCard;
  playable: boolean;
  isMyTurn: boolean;
  size?: 'hand' | 'pile';
  disabled?: boolean;
  onClick?: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = useMemo(() => resolveUnoCardRenderSpec(card), [card]);
  const colorMeta = card.color === 'wild' ? null : UNO_COLOR_META[card.color];
  const opacity = size === 'pile' ? 1 : getUnoCardVisualOpacity(playable, isMyTurn);

  const dims =
    size === 'pile'
      ? 'h-[98px] w-[68px] sm:h-[108px] sm:w-[75px]'
      : 'h-[94px] w-[64px] sm:h-[104px] sm:w-[71px]';

  const fallbackBg =
    card.color === 'red'
      ? 'from-rose-700 via-red-600 to-rose-900'
      : card.color === 'blue'
        ? 'from-sky-600 via-blue-700 to-indigo-900'
        : card.color === 'yellow'
          ? 'from-amber-400 via-yellow-500 to-amber-700'
          : card.color === 'green'
            ? 'from-emerald-600 via-green-600 to-emerald-900'
            : 'from-violet-900 via-fuchsia-800 to-indigo-950';

  const glyphStyle = {
    background: 'linear-gradient(180deg, #FFF7C2 0%, #F7C948 48%, #B4690E 100%)',
    WebkitBackgroundClip: 'text' as const,
    WebkitTextFillColor: 'transparent',
    filter: 'drop-shadow(0 1.5px 1.5px rgba(15, 8, 2, 0.85))',
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`بطاقة أونو ${spec.labelAr}`}
      data-testid={size === 'hand' ? `uno-hand-card-${card.id}` : 'uno-top-card'}
      data-playable={size === 'hand' ? String(playable) : undefined}
      style={{
        opacity,
        filter: 'none', // صراحة: بدون grayscale إطلاقاً للبطاقات غير القابلة للعب
      }}
      className={[
        'relative shrink-0 select-none overflow-hidden rounded-[10px] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300',
        dims,
        size === 'hand' && playable
          ? 'cursor-pointer ring-2 ring-[#FFE58F]/95 shadow-[0_0_18px_rgba(255,212,96,0.62),0_10px_18px_rgba(0,0,0,0.62)] hover:-translate-y-2.5 active:scale-95'
          : size === 'hand'
            ? 'cursor-not-allowed shadow-[0_8px_14px_rgba(0,0,0,0.5)]'
            : 'shadow-[0_12px_26px_rgba(0,0,0,0.75)]',
      ].join(' ')}
    >
      {!imgFailed ? (
        <img
          src={spec.baseImage}
          alt={spec.labelAr}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-fill pointer-events-none"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center rounded-[10px] border-2 border-amber-300/80 bg-gradient-to-br ${fallbackBg}`}
        >
          <span className="font-display text-2xl font-black text-amber-200">{spec.centerText}</span>
        </div>
      )}

      {!imgFailed && spec.needsOverlay && (
        <div className="pointer-events-none absolute inset-0">
          <span
            dir="ltr"
            style={glyphStyle}
            className={`absolute top-[6%] left-[10%] font-display font-black leading-none ${
              spec.cornerText.length > 1 ? 'text-[11px]' : 'text-[13px]'
            }`}
          >
            {spec.cornerText}
          </span>

          <span
            dir="ltr"
            style={glyphStyle}
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display font-black leading-none ${
              spec.symbolType === 'number'
                ? 'text-[34px] sm:text-[38px]'
                : spec.symbolType === 'draw2'
                  ? 'text-[25px] sm:text-[27px]'
                  : 'text-[29px] sm:text-[33px]'
            }`}
          >
            {spec.centerText}
          </span>

          <span
            dir="ltr"
            style={{
              ...glyphStyle,
              transform: 'rotate(180deg)',
            }}
            className={`absolute bottom-[6.5%] right-[10.5%] font-display font-black leading-none ${
              spec.cornerText.length > 1 ? 'text-[9.5px]' : 'text-[11.5px]'
            }`}
          >
            {spec.cornerText}
          </span>
        </div>
      )}

      {size === 'pile' && colorMeta && card.color === 'wild' && (
        <span
          aria-hidden="true"
          style={{ boxShadow: `inset 0 0 0 2px ${colorMeta.borderHex}` }}
          className="pointer-events-none absolute inset-0 rounded-[10px]"
        />
      )}
    </button>
  );
}

/**
 * إطار خصم ملكي مطابق للتصميم المرفوع (إطار ذهبي ماسي + درع عدد البطاقات + شارة المايك)
 */
function OpponentPortrait({
  player,
  cardCount,
  isActiveTurn,
  unoCalled,
  isSpeaking,
  isMuted,
  isForfeited,
  elevated = false,
  large = false,
  testId,
  timerSeconds,
  timerProgress,
  onSelect,
}: {
  player: RoomGameState['players'][number];
  cardCount: number;
  isActiveTurn: boolean;
  unoCalled: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isForfeited: boolean;
  elevated?: boolean;
  large?: boolean;
  testId: string;
  timerSeconds: number;
  timerProgress: number;
  onSelect?: () => void;
}) {
  const frameDims = large
    ? 'h-[86px] w-[86px] sm:h-[94px] sm:w-[94px]'
    : 'h-[76px] w-[76px] sm:h-[82px] sm:w-[82px]';
  const showActiveGlow = isSpeaking || (isActiveTurn && !isForfeited);

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onSelect}
      aria-label={`${player.displayName} — ${cardCount} بطاقات`}
      className={[
        'group relative flex flex-col items-center transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-amber-300',
        large ? 'mt-8 sm:mt-9' : elevated ? '-mt-6 sm:-mt-7' : 'mt-2',
        isForfeited ? 'opacity-50' : 'opacity-100',
        onSelect ? 'cursor-pointer active:scale-95' : 'cursor-default',
      ].join(' ')}
    >
      <div className={`relative ${frameDims}`}>
        {/* توهج دائري ناعم عند الدور أو التحدث (بدون أي إطار مربع) */}
        {showActiveGlow && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-[49.8%] top-[50.5%] h-[84%] w-[84%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-md ${
              isSpeaking
                ? 'bg-emerald-400/60 animate-pulse'
                : timerSeconds <= 4
                  ? 'bg-rose-500/55 animate-pulse'
                  : 'bg-amber-400/60'
            }`}
          />
        )}

        {/* حلقة مؤقت الدور حول الصورة عند دور الخصم */}
        {isActiveTurn && !isForfeited && (
          <span
            aria-hidden="true"
            style={{
              background: `conic-gradient(${
                timerSeconds <= 4 ? '#FB7185' : '#FFE28A'
              } ${Math.round(Math.max(0, Math.min(1, timerProgress)) * 360)}deg, rgba(255,255,255,0.16) 0deg)`,
            }}
            className="pointer-events-none absolute left-[49.8%] top-[50.5%] h-[75%] w-[75%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          />
        )}

        {/* الصورة الرمزية الدائرية تملأ فتحة الإطار الماسي بالكامل */}
        <div className="absolute left-[49.8%] top-[50.5%] h-[69%] w-[70%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-[#1a0d36]">
          <FrameAvatarFill src={player.avatarUrl || ''} name={player.displayName} />
        </div>

        {/* الإطار الذهبي الماسي المقطوع */}
        <img
          src={UNO_UI_V3_ASSETS.frameNormal}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.68)]"
        />

        {/* درع عدد البطاقات */}
        <div className="pointer-events-none absolute -right-2 -top-1 z-20 flex h-8 w-7 items-center justify-center">
          <img
            src={UNO_UI_V3_ASSETS.badgeShield}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain drop-shadow-md"
          />
          <span className="font-mono-num absolute inset-0 flex items-center justify-center pb-0.5 text-[10.5px] font-black text-amber-50 drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)]">
            {cardCount}
          </span>
        </div>

        {/* مؤشر المايك (أخضر عند التحدث أو بنفسجي مكتوم) */}
        <span
          aria-label={isSpeaking ? 'يتحدث الآن' : isMuted ? 'المايك مكتوم' : 'المايك مفتوح'}
          className="pointer-events-none absolute -bottom-1 -right-1 z-20 flex h-6 w-6 items-center justify-center"
        >
          <img
            src={isSpeaking || !isMuted ? UNO_UI_V3_ASSETS.micOn : UNO_UI_V3_ASSETS.micOff}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`h-full w-full object-contain drop-shadow-md ${
              isSpeaking ? 'scale-110 transition-transform' : ''
            }`}
          />
        </span>

        {/* شارة قول أونو! */}
        {unoCalled && (
          <span className="pointer-events-none absolute -left-2 -top-1 z-20 rounded-full border border-amber-200 bg-gradient-to-l from-rose-600 to-amber-500 px-1.5 py-0.5 text-[9px] font-black text-white shadow-lg">
            أونو!
          </span>
        )}
      </div>

      {/* الاسم تحت المنصة بتباين واضح */}
      <span className="mt-1 max-w-[96px] truncate rounded-full bg-[rgba(15,6,34,0.78)] px-2.5 py-0.5 text-[10.5px] font-extrabold text-white shadow backdrop-blur-sm">
        {player.displayName}
      </span>
      {isForfeited && (
        <span className="text-[9px] font-bold text-rose-300">منسحب</span>
      )}
    </button>
  );
}

/**
 * الإطار المتوّج المجنّح الخاص بك — دائري نظيف بدون أي إطار مربع أو شفاف خلفه
 */
function SelfCrownPortrait({
  player,
  isActiveTurn,
  isSpeaking,
  isMuted,
  unoCalled,
  timerSeconds,
  timerProgress,
}: {
  player: RoomGameState['players'][number] | null;
  isActiveTurn: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  unoCalled: boolean;
  timerSeconds: number;
  timerProgress: number;
}) {
  const name = player?.displayName || 'أنت';

  return (
    <div
      data-testid="uno-podium-bottom"
      className="relative flex shrink-0 flex-col items-center"
    >
      <div className="relative h-[84px] w-[74px] sm:h-[92px] sm:w-[80px]">
        {/* توهج دائري ناعم مطابق للون الدور أو التحدث بدون أي مربع خلف الصورة */}
        {(isSpeaking || isActiveTurn) && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-[49.7%] top-[55.8%] h-[78%] w-[86%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-md ${
              isSpeaking
                ? 'bg-emerald-400/60 animate-pulse'
                : timerSeconds <= 4
                  ? 'bg-rose-500/55 animate-pulse'
                  : 'bg-amber-400/55'
            }`}
          />
        )}

        {/* حلقة تقدم مؤقت الدور عند دورك */}
        {isActiveTurn && (
          <span
            aria-hidden="true"
            style={{
              background: `conic-gradient(${
                timerSeconds <= 4 ? '#FB7185' : '#FFE28A'
              } ${Math.round(Math.max(0, Math.min(1, timerProgress)) * 360)}deg, rgba(255,255,255,0.16) 0deg)`,
            }}
            className="pointer-events-none absolute left-[49.7%] top-[55.8%] h-[65%] w-[74%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          />
        )}

        {/* الصورة الرمزية الدائرية تملأ فتحة الإطار المتوّج بدون أي حواف مربعة */}
        <div className="absolute left-[49.7%] top-[55.8%] h-[59%] w-[68%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-[#1a0d36]">
          <FrameAvatarFill src={player?.avatarUrl || ''} name={name} />
        </div>

        {/* الإطار الذهبي المتوّج المجنّح */}
        <img
          src={UNO_UI_V3_ASSETS.frameCrown}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.72)]"
        />

        {/* شارة المايك */}
        <span
          aria-label={isMuted ? 'المايك مكتوم' : 'المايك مفتوح'}
          className="pointer-events-none absolute bottom-1 -right-0.5 z-20 flex h-6 w-6 items-center justify-center"
        >
          <img
            src={isMuted ? UNO_UI_V3_ASSETS.micOff : UNO_UI_V3_ASSETS.micOn}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain drop-shadow-md"
          />
        </span>

        {unoCalled && (
          <span className="pointer-events-none absolute -left-1.5 top-2 z-20 rounded-full border border-amber-200 bg-gradient-to-l from-rose-600 to-amber-500 px-1.5 py-0.5 text-[9px] font-black text-white shadow-lg">
            أونو!
          </span>
        )}
      </div>

      {/* شارة أنت الذهبية أسفل الإطار المتوّج */}
      <span className="-mt-2 z-20 rounded-lg border border-amber-100/80 bg-gradient-to-b from-[#ffe494] via-[#eab33e] to-[#ba7912] px-3.5 py-0.5 text-[10.5px] font-black text-[#261202] shadow-md whitespace-nowrap">
        أنت
      </span>
    </div>
  );
}

export function UnoRoom({
  game,
  currentUser,
  mySeat,
  matchChatMessages = [],
  wsReady = true,
  isSpectating = false,
  agoraHasActiveSpeaker = false,
  activeSpeakerUids = [],
  mutedUids = [],
  onToggleMic,
  onOpenGifts,
  onSelectPlayer,
  onPerformAction,
  onSendMatchChat,
  onPlayAgain,
  onLeaveRoom,
}: UnoRoomProps) {
  const unoState = game.state as unknown as UnoMatchState;
  const myHand = unoState.hands?.[currentUser.uid] ?? [];
  const activeColor: UnoColor = unoState.activeColor ?? 'blue';
  const colorMeta = UNO_COLOR_META[activeColor];
  const direction: 1 | -1 = unoState.direction === -1 ? -1 : 1;
  const amInGame = !isSpectating && game.players.some((p) => p.uid === currentUser.uid);
  const isMyTurn =
    amInGame &&
    game.status === 'playing' &&
    game.currentTurnUid === currentUser.uid &&
    !game.forfeitedUids?.includes(currentUser.uid);

  const [audioSnap, setAudioSnap] = useState<UnoAudioStateSnapshot>(() =>
    unoAudioManager.getSnapshot()
  );
  const [busy, setBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(
    game.status === 'playing' ? UNO_TURN_DURATION_SECONDS : 0
  );
  const [turnProgress, setTurnProgress] = useState(game.status === 'playing' ? 1 : 0);

  const shuffledForGameIdRef = useRef<string | null>(null);
  const timerTickPlayedRef = useRef<boolean>(false);
  const prevSoundSnapshotRef = useRef<UnoSoundSnapshot>({
    status: game.status,
    topCardId: unoState.topCard?.id ?? null,
    topCardValue: unoState.topCard?.value ? String(unoState.topCard.value) : null,
    activeColor: unoState.activeColor ?? null,
    direction: unoState.direction === -1 ? -1 : 1,
    drawPileCount: unoState.drawPileCount ?? 0,
    unoCalledCount: Object.values(unoState.unoCalledBy ?? {}).filter(Boolean).length,
    lastEvent: unoState.lastEvent ?? '',
  });
  const reactionTimersRef = useRef<number[]>([]);

  // اشتراك مع مدير الصوتيات المحلي + تشغيل موسيقى الغرفة وإيقافها عند المغادرة
  useEffect(() => {
    const unsubscribe = unoAudioManager.subscribe(setAudioSnap);
    unoAudioManager.preloadAll();
    if (game.status !== 'finished') {
      unoAudioManager.startBgm();
    }
    return () => {
      unsubscribe();
      unoAudioManager.stopBgm();
      reactionTimersRef.current.forEach((t) => window.clearTimeout(t));
      reactionTimersRef.current = [];
    };
  }, []);

  // تشغيل صوت خلط الأوراق مرة واحدة فقط لكل جولة جديدة (بدون إزعاج المايك)
  useEffect(() => {
    if (game.status === 'playing' && shuffledForGameIdRef.current !== game.id) {
      shuffledForGameIdRef.current = game.id;
      unoAudioManager.startBgm();
      unoAudioManager.playSfx('sfx_shuffle');
    }
  }, [game.id, game.status]);

  // ربط حالة التحدث في Agora بخفض الموسيقى تلقائياً (Auto-Ducking)
  useEffect(() => {
    unoAudioManager.setAgoraSpeaking(Boolean(agoraHasActiveSpeaker));
  }, [agoraHasActiveSpeaker]);

  // مزامنة حالة كتم المايك مع مدير الصوتيات لعرض موحد داخل الإعدادات
  useEffect(() => {
    const muted = mySeat ? Boolean(mySeat.isMuted) : true;
    unoAudioManager.setMicMuted(muted);
  }, [mySeat?.isMuted, mySeat]);

  // مؤقت الدور الموحّد والمتزامن مع السيرفر (مع حلقة تقدم ومنع البقاء عند 0 ث)
  useEffect(() => {
    timerTickPlayedRef.current = false;
    unoAudioManager.stopTimerTick();
    if (game.status !== 'playing') {
      setTurnSecondsLeft(0);
      setTurnProgress(0);
      return;
    }

    const syncLocalStart = performance.now();
    const serverRefNow = game.updatedAt || Date.now();
    const updateTimer = () => {
      const elapsedLocalMs = performance.now() - syncLocalStart;
      const timer = computeUnoTurnTimerState({
        status: game.status,
        turnStartsAt: unoState.turnStartsAt,
        turnDurationMs: unoState.turnDurationMs,
        turnDeadlineAt: unoState.turnDeadlineAt,
        serverRefNow,
        elapsedLocalMs,
      });
      setTurnSecondsLeft((prev) => (prev === timer.secondsLeft ? prev : timer.secondsLeft));
      setTurnProgress(timer.progress);
      if (
        timer.secondsLeft > 0 &&
        timer.secondsLeft <= 4 &&
        !timerTickPlayedRef.current &&
        game.currentTurnUid === currentUser.uid
      ) {
        timerTickPlayedRef.current = true;
        unoAudioManager.playTimerTick();
      }
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 200);
    return () => {
      window.clearInterval(interval);
      unoAudioManager.stopTimerTick();
    };
  }, [
    game.id,
    game.status,
    game.currentTurnUid,
    game.updatedAt,
    unoState.topCard?.id,
    unoState.phase,
    unoState.turnStartsAt,
    unoState.turnDurationMs,
    unoState.turnDeadlineAt,
    currentUser.uid,
  ]);

  // ربط جميع المؤثرات الصوتية بأحداث محرك اللعبة المعتمدة فقط (بدون لمس خام)
  useEffect(() => {
    const nextSnap: UnoSoundSnapshot = {
      status: game.status,
      topCardId: unoState.topCard?.id ?? null,
      topCardValue: unoState.topCard?.value ? String(unoState.topCard.value) : null,
      activeColor: unoState.activeColor ?? null,
      direction: unoState.direction === -1 ? -1 : 1,
      drawPileCount: unoState.drawPileCount ?? 0,
      unoCalledCount: Object.values(unoState.unoCalledBy ?? {}).filter(Boolean).length,
      lastEvent: unoState.lastEvent ?? '',
    };

    const sounds = resolveUnoTransitionSounds(prevSoundSnapshotRef.current, nextSnap);
    prevSoundSnapshotRef.current = nextSnap;

    for (const sfxKey of sounds) {
      if (sfxKey === 'sfx_victory') {
        unoAudioManager.playVictory();
      } else {
        unoAudioManager.playSfx(sfxKey);
      }
    }
  }, [
    game.status,
    unoState.topCard?.id,
    unoState.topCard?.value,
    unoState.activeColor,
    unoState.direction,
    unoState.drawPileCount,
    unoState.unoCalledBy,
    unoState.lastEvent,
  ]);

  const showTempError = (msg: string) => {
    setFeedbackError(msg);
    window.setTimeout(() => {
      setFeedbackError((curr) => (curr === msg ? '' : curr));
    }, 2600);
  };

  const runAction = async (payload: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setFeedbackError('');
    try {
      const res = await onPerformAction(game.id, payload);
      if (!res.ok && res.error) {
        showTempError(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCardClick = (card: UnoCard) => {
    if (!canPlayCardInTurn(card, unoState, isMyTurn) || busy) {
      return;
    }
    if (card.color === 'wild') {
      setPendingWildCard(card);
      return;
    }
    void runAction({ type: 'play_card', cardId: card.id });
  };

  const handlePickWildColor = (chosenColor: UnoColor) => {
    if (!pendingWildCard) return;
    const cardId = pendingWildCard.id;
    setPendingWildCard(null);
    void runAction({ type: 'play_card', cardId, chosenColor });
  };

  const handleSendReaction = (emoji: string) => {
    setShowEmojis(false);
    const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 140);
    setReactions((prev) => [
      ...prev.slice(-8),
      { id, emoji, senderName: currentUser.displayName, offsetX },
    ]);
    const timer = window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 1800);
    reactionTimersRef.current.push(timer);
    if (onSendMatchChat) {
      void onSendMatchChat(game.id, emoji);
    }
  };

  const handleQuickPhrase = (phrase: string) => {
    if (onSendMatchChat) {
      void onSendMatchChat(game.id, phrase);
    }
    if (phrase === 'أونو!' && canCallUno && !busy) {
      void runAction({ type: 'call_uno' });
    }
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || !onSendMatchChat) return;
    setChatInput('');
    await onSendMatchChat(game.id, text);
  };

  const handleQuickSoundToggle = () => {
    const allMuted = audioSnap.sfxMuted && audioSnap.bgmMuted;
    unoAudioManager.setSfxMuted(!allMuted);
    unoAudioManager.setBgmMuted(!allMuted);
  };

  const seats = useMemo(
    () => arrangePlayersAroundUnoTable(game.players, currentUser.uid),
    [game.players, currentUser.uid]
  );

  // ترتيب الخصوم حول الحافة العلوية للطاولة الملكية (3 في قوس أو 1 بالوسط)
  const opponentsList = useMemo(() => {
    const list: Array<{ player: RoomGameState['players'][number]; slot: 'right' | 'top' | 'left' }> =
      [];
    if (seats.right) list.push({ player: seats.right, slot: 'right' });
    if (seats.top) list.push({ player: seats.top, slot: 'top' });
    if (seats.left) list.push({ player: seats.left, slot: 'left' });
    return list;
  }, [seats.left, seats.right, seats.top]);

  const catchableOpponent = useMemo(
    () =>
      amInGame && game.status === 'playing'
        ? findCatchableUnoOpponent(
            game.players,
            currentUser.uid,
            unoState,
            game.forfeitedUids ?? []
          )
        : null,
    [amInGame, game.status, game.players, currentUser.uid, unoState, game.forfeitedUids]
  );

  const canCallUno =
    amInGame &&
    game.status === 'playing' &&
    myHand.length > 0 &&
    myHand.length <= 2 &&
    !unoState.unoCalledBy?.[currentUser.uid];

  const isLocalMicMuted = mySeat ? Boolean(mySeat.isMuted) : audioSnap.micMuted;
  const maxPlayersDisplay = game.maxPlayers || game.players.length || 4;
  const allGameAudioMuted = audioSnap.sfxMuted && audioSnap.bgmMuted;
  const coinsLabel =
    currentUser.isPrimaryOwner
      ? '∞'
      : Number(currentUser.coins ?? 0).toLocaleString('en-US');

  const getPlayerCount = (uid: string | undefined) =>
    uid ? unoState.handCounts?.[uid] ?? unoState.hands?.[uid]?.length ?? 0 : 0;

  const isPlayerSpeaking = (uid: string | undefined) =>
    Boolean(uid && activeSpeakerUids.includes(uid));

  const isOpponentMuted = (uid: string) =>
    mutedUids.includes(uid) || !isPlayerSpeaking(uid);

  const rankedForVictory = useMemo(() => {
    return [...game.players].sort((a, b) => {
      if (game.winnerUid === a.uid) return -1;
      if (game.winnerUid === b.uid) return 1;
      const aForf = game.forfeitedUids?.includes(a.uid) ? 1 : 0;
      const bForf = game.forfeitedUids?.includes(b.uid) ? 1 : 0;
      if (aForf !== bForf) return aForf - bForf;
      return getPlayerCount(a.uid) - getPlayerCount(b.uid);
    });
  }, [game.players, game.winnerUid, game.forfeitedUids, unoState.handCounts, unoState.hands]);

  return (
    <div
      dir="rtl"
      data-testid="uno-room-root"
      className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#0e051d] text-[#FFF8E7]"
    >
      {/* إطار الموبايل العمودي (Portrait 9:16 بدون تمرير أفقي) */}
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden overflow-x-hidden bg-[radial-gradient(ellipse_95%_60%_at_50%_40%,#3b1c6e_0%,#1c0b3a_58%,#120624_100%)] shadow-[0_0_80px_rgba(124,58,237,0.32)]">
        {/* إضاءة محيطية ناعمة */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-12 h-72 bg-[radial-gradient(ellipse_75%_55%_at_50%_48%,rgba(251,191,36,0.12),transparent_72%)]"
        />

        {/* شريط حالة انقطاع الاتصال الآمن */}
        {!wsReady && (
          <div
            role="status"
            data-testid="uno-offline-banner"
            className="z-40 flex shrink-0 items-center justify-center gap-2 border-b border-amber-400/35 bg-amber-950/90 px-3 py-1.5 text-[11px] font-bold text-amber-200"
          >
            <WifiOff className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
            <span>جاري إعادة الاتصال والمزامنة تلقائياً...</span>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════
            1) الشريط العلوي (Top Bar) — صفّان مطابقان للتصميم المرفوع
            ═══════════════════════════════════════════════════════════ */}
        <header className="relative z-30 shrink-0 px-3 pt-[max(0.45rem,env(safe-area-inset-top))] pb-1">
          {/* الصف الأول: اسم الغرفة والعدد + رصيد العملات */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <h1 className="truncate font-display text-[13px] font-black tracking-tight text-amber-300 drop-shadow">
                غرفة الصوت • أونو الملكي
              </h1>
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-amber-300/90" aria-hidden="true" />
              <span
                data-testid="uno-player-count"
                className="font-mono-num shrink-0 text-[12px] font-black text-amber-100"
              >
                {game.players.length}/{maxPlayersDisplay}
              </span>
            </div>

            {/* شريط رصيد العملات المقطوع */}
            <div className="relative flex h-7 w-[108px] shrink-0 items-center justify-center">
              <img
                src={UNO_UI_V3_ASSETS.barCoins}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none h-full w-full object-fill drop-shadow-md"
              />
              <span className="font-mono-num absolute inset-0 flex items-center justify-center pl-5 pr-5 text-[11px] font-black text-amber-50 drop-shadow">
                {coinsLabel}
              </span>
            </div>
          </div>

          {/* الصف الثاني: أزرار الإعدادات والصوت والمغادرة + مؤقت الدور */}
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="uno-settings-btn"
                onClick={() => setShowSettings(true)}
                aria-label="إعدادات الصوت واللعبة"
                className="h-9 w-9 shrink-0 transition-transform active:scale-95 hover:brightness-110"
              >
                <img
                  src={UNO_UI_V3_ASSETS.iconSettings}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain drop-shadow-md"
                />
              </button>

              <button
                type="button"
                data-testid="uno-header-sound-btn"
                onClick={handleQuickSoundToggle}
                aria-label={allGameAudioMuted ? 'تشغيل صوت اللعبة' : 'كتم صوت اللعبة'}
                className={`h-9 w-9 shrink-0 transition-transform active:scale-95 hover:brightness-110 ${
                  allGameAudioMuted ? 'opacity-50' : ''
                }`}
              >
                <img
                  src={UNO_UI_V3_ASSETS.iconSound}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain drop-shadow-md"
                />
              </button>

              <button
                type="button"
                data-testid="uno-leave-btn"
                onClick={onLeaveRoom}
                aria-label="مغادرة الغرفة"
                className="h-9 w-9 shrink-0 transition-transform active:scale-95 hover:brightness-110"
              >
                <img
                  src={UNO_UI_V3_ASSETS.iconLeave}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain drop-shadow-md"
                />
              </button>
            </div>

            {/* مؤقت الدور المتزامن مع السيرفر */}
            <div
              data-testid="uno-turn-timer"
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-black backdrop-blur-md ${
                game.status === 'playing' && turnSecondsLeft <= 4
                  ? 'border-rose-400/75 bg-rose-950/75 text-rose-200 animate-pulse'
                  : 'border-amber-300/35 bg-[rgba(18,8,36,0.78)] text-amber-200'
              }`}
            >
              <img
                src={UNO_UI_V3_ASSETS.iconTimer}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-5 w-5 object-contain"
              />
              <span className="font-mono-num whitespace-nowrap">
                دور: {turnSecondsLeft} ث
              </span>
              {isMyTurn && (
                <span
                  aria-label="دورك الآن"
                  className="h-2 w-2 rounded-full bg-amber-300 animate-pulse"
                />
              )}
            </div>
          </div>
        </header>

        {/* ═══════════════════════════════════════════════════════════
            2 + 3) الطاولة الملكية الحقيقية (table_royal_v3.webp)
                   تضم قوس الخصوم + وسط الطاولة + صف التحكم المتوّج
            ═══════════════════════════════════════════════════════════ */}
        <main className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden px-1">
          {/* صورة الطاولة البنفسجية ثلاثية الأبعاد ذات الزخرفة الذهبية */}
          <img
            src={UNO_UI_V3_ASSETS.tableRoyal}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="pointer-events-none absolute left-1/2 top-4 h-[97%] w-[98%] max-w-[420px] -translate-x-1/2 object-fill drop-shadow-[0_24px_45px_rgba(0,0,0,0.82)]"
          />

          {/* التفاعلات الطائرة */}
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden">
            {reactions.map((rx) => (
              <div
                key={rx.id}
                style={{ transform: `translateX(${rx.offsetX}px)` }}
                className="animate-float-reaction absolute bottom-1/3 flex flex-col items-center"
              >
                <span className="text-4xl drop-shadow-lg">{rx.emoji}</span>
                <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  {rx.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* 2) قوس الخصوم على الحافة العلوية للطاولة الملكية */}
          <section
            aria-label="الخصوم على الطاولة"
            data-testid="uno-opponents-arc"
            className={`relative z-20 flex w-full shrink-0 items-start px-3 pt-6 ${
              opponentsList.length === 1
                ? 'justify-center'
                : opponentsList.length === 2
                  ? 'justify-around'
                  : 'justify-between'
            }`}
          >
            {opponentsList.map(({ player, slot }) => (
              <OpponentPortrait
                key={player.uid}
                player={player}
                cardCount={getPlayerCount(player.uid)}
                isActiveTurn={
                  game.currentTurnUid === player.uid && game.status === 'playing'
                }
                unoCalled={Boolean(unoState.unoCalledBy?.[player.uid])}
                isSpeaking={isPlayerSpeaking(player.uid)}
                isMuted={isOpponentMuted(player.uid)}
                isForfeited={Boolean(game.forfeitedUids?.includes(player.uid))}
                elevated={opponentsList.length >= 3 && slot === 'top'}
                large={opponentsList.length === 1}
                testId={`uno-podium-${slot}`}
                timerSeconds={turnSecondsLeft}
                timerProgress={turnProgress}
                onSelect={onSelectPlayer ? () => onSelectPlayer(player) : undefined}
              />
            ))}
          </section>

          {/* 3) وسط الطاولة (Center Arena): تمركز دقيق لكومة الرمي وحلقة الألوان مع كومة السحب */}
          <section
            aria-label="وسط الطاولة"
            data-testid="uno-center-arena"
            className="relative z-20 my-auto flex w-full flex-col items-center justify-center px-3"
          >
            {/* صف متوازن أفقياً وعمودياً في قلب الطاولة الملكية */}
            <div className="flex w-full items-center justify-center gap-5 sm:gap-7">
              {/* حلقة اللون النشط وأسهم الاتجاه وكومة الرمي بالمنتصف */}
              <div className="relative flex h-[170px] w-[170px] shrink-0 items-center justify-center sm:h-[186px] sm:w-[186px]">
                {/* هالة ضوئية ديناميكية حول الحلقة حسب اللون النشط */}
                <span
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(circle, ${colorMeta.glowRgba} 0%, transparent 72%)`,
                  }}
                  className="pointer-events-none absolute -inset-2 rounded-full opacity-80 blur-md transition-colors duration-300"
                />

                {/* السهم العلوي لاتجاه الدور */}
                <img
                  src={UNO_UI_V3_ASSETS.arrowRight}
                  alt={direction === 1 ? 'اتجاه اللعب مع عقارب الساعة' : 'اتجاه اللعب عكس عقارب الساعة'}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{
                    transform: direction === -1 ? 'scaleX(-1)' : 'scaleX(1)',
                  }}
                  className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 h-[26px] w-[110px] object-contain drop-shadow-[0_0_10px_rgba(255,214,102,0.72)] transition-transform duration-500"
                />

                {/* السهم السفلي لاتجاه الدور */}
                <img
                  src={UNO_UI_V3_ASSETS.arrowLeft}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{
                    transform: direction === -1 ? 'scaleX(-1)' : 'scaleX(1)',
                  }}
                  className="pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 h-[26px] w-[110px] object-contain drop-shadow-[0_0_10px_rgba(255,214,102,0.72)] transition-transform duration-500"
                />

                {/* حلقة الألوان الأربعة المقطوعة */}
                <img
                  src={UNO_UI_V3_ASSETS.colorRing}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="pointer-events-none relative h-[150px] w-[150px] object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.68)] sm:h-[166px] sm:w-[166px]"
                />

                {/* بطاقة كومة الرمي العليا في منتصف الحلقة */}
                <div className="absolute flex items-center justify-center rotate-1">
                  {unoState.topCard ? (
                    <RoyalUnoCard
                      card={unoState.topCard}
                      playable={false}
                      isMyTurn={false}
                      size="pile"
                      disabled
                    />
                  ) : (
                    <img
                      src={UNO_CARD_ASSETS.back}
                      alt="كومة الرمي"
                      referrerPolicy="no-referrer"
                      className="h-[96px] w-[66px] object-contain drop-shadow-xl"
                    />
                  )}
                </div>
              </div>

              {/* كومة السحب الملكية متوازنة تماماً مع الحلقة */}
              <button
                type="button"
                data-testid="uno-draw-pile-btn"
                disabled={!isMyTurn || busy || unoState.phase === 'drawn_playable'}
                onClick={() => void runAction({ type: 'draw_card' })}
                aria-label={`سحب بطاقة (${unoState.drawPileCount ?? 0} متبقية)`}
                className={`group relative flex shrink-0 flex-col items-center justify-center transition-transform ${
                  isMyTurn && unoState.phase !== 'drawn_playable'
                    ? 'cursor-pointer hover:scale-105 active:scale-95'
                    : 'opacity-85 cursor-default'
                }`}
              >
                <div className="relative h-[116px] w-[84px] sm:h-[126px] sm:w-[92px]">
                  {isMyTurn && unoState.phase !== 'drawn_playable' && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1.5 rounded-2xl bg-amber-300/25 blur-md"
                    />
                  )}
                  <img
                    src={UNO_UI_V3_ASSETS.deckStack}
                    alt="كومة السحب"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="relative h-full w-full object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)]"
                  />
                  <span className="font-mono-num absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-amber-300/75 bg-[#1a0d38]/95 px-2.5 py-0.5 text-[10.5px] font-black text-amber-200 shadow-lg">
                    {unoState.drawPileCount ?? 0}
                  </span>
                </div>
                <span className="mt-3 rounded-full border border-amber-300/25 bg-[rgba(18,8,36,0.82)] px-2.5 py-0.5 text-[10px] font-bold text-amber-100 shadow-sm backdrop-blur-md whitespace-nowrap">
                  كومة السحب
                </span>
              </button>
            </div>

            {/* كبسولة اللون النشط النظيفة والوحيدة بدون أي رموز زائدة */}
            <div
              data-testid="uno-active-color-indicator"
              className="mt-4 flex items-center gap-2 rounded-full border border-amber-300/45 bg-[rgba(16,7,32,0.86)] px-4 py-1 shadow-lg backdrop-blur-md"
              style={{ boxShadow: `0 0 14px ${colorMeta.glowRgba}` }}
            >
              <span
                aria-hidden="true"
                style={{ backgroundColor: colorMeta.hex, borderColor: colorMeta.borderHex }}
                className="h-2.5 w-2.5 rounded-full border"
              />
              <span className="text-[11px] font-extrabold text-amber-100 whitespace-nowrap">
                اللون: {colorMeta.labelAr}
              </span>
            </div>
          </section>

          {/* رسالة الخطأ الموقتة */}
          {feedbackError && (
            <div
              role="alert"
              className="z-30 mx-auto mb-1 rounded-full border border-rose-400/50 bg-rose-950/92 px-3.5 py-1 text-[11px] font-bold text-rose-200 shadow-lg"
            >
              {feedbackError}
            </div>
          )}

          {/* صف الإطار المتوّج المجنّح + زرّي «أونو!» و«سحب بطاقة» بمسافة عمودية آمنة (14px+) فوق اليد */}
          <div className="relative z-20 mb-3.5 flex w-full shrink-0 items-center justify-between gap-2.5 px-4">
            <SelfCrownPortrait
              player={seats.bottom}
              isActiveTurn={Boolean(
                seats.bottom &&
                  game.currentTurnUid === seats.bottom.uid &&
                  game.status === 'playing'
              )}
              isSpeaking={isPlayerSpeaking(seats.bottom?.uid)}
              isMuted={isLocalMicMuted}
              unoCalled={Boolean(seats.bottom && unoState.unoCalledBy?.[seats.bottom.uid])}
              timerSeconds={turnSecondsLeft}
              timerProgress={turnProgress}
            />

            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
              {catchableOpponent ? (
                <button
                  type="button"
                  data-testid="uno-catch-btn"
                  disabled={busy}
                  onClick={() =>
                    void runAction({ type: 'catch_uno', targetUid: catchableOpponent.uid })
                  }
                  className="relative flex h-[44px] min-w-[106px] flex-1 max-w-[140px] items-center justify-center rounded-xl border-2 border-rose-200 bg-gradient-to-b from-rose-500 to-red-700 px-2.5 text-[11px] font-black text-white shadow-[0_0_20px_rgba(244,63,94,0.65)] transition-transform active:scale-95"
                >
                  <span className="truncate">اكشف {catchableOpponent.displayName} (+2)</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="uno-call-btn"
                  disabled={!canCallUno || busy}
                  onClick={() => {
                    void runAction({ type: 'call_uno' });
                  }}
                  className={`relative flex h-[46px] min-w-[104px] flex-1 max-w-[138px] items-center justify-center transition-all active:scale-95 ${
                    canCallUno
                      ? 'brightness-110 drop-shadow-[0_0_16px_rgba(255,212,96,0.88)]'
                      : 'opacity-80 cursor-not-allowed'
                  }`}
                >
                  <img
                    src={UNO_UI_V3_ASSETS.btnUno}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                  />
                  <span className="relative font-display text-[15px] font-black tracking-wide text-[#2a1201] drop-shadow-[0_1px_0_rgba(255,248,210,0.65)] whitespace-nowrap">
                    أونو!
                  </span>
                </button>
              )}

              <button
                type="button"
                data-testid="uno-action-draw-btn"
                disabled={!isMyTurn || busy}
                onClick={() =>
                  void runAction({
                    type: unoState.phase === 'drawn_playable' ? 'pass_turn' : 'draw_card',
                  })
                }
                className={`relative flex h-[46px] min-w-[114px] flex-1 max-w-[144px] items-center justify-center transition-all active:scale-95 ${
                  isMyTurn
                    ? 'brightness-105 drop-shadow-[0_8px_16px_rgba(0,0,0,0.55)] hover:brightness-110'
                    : 'opacity-65 cursor-not-allowed'
                }`}
              >
                <img
                  src={UNO_UI_V3_ASSETS.btnDraw}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                />
                <span className="relative flex items-center justify-center pl-8 pr-2 text-[11.5px] font-black text-[#2a1201] drop-shadow-[0_1px_0_rgba(255,248,210,0.55)] whitespace-nowrap">
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#2a1201]" aria-hidden="true" />
                  ) : unoState.phase === 'drawn_playable' ? (
                    'احتفظ ومرر'
                  ) : (
                    'سحب بطاقة'
                  )}
                </span>
              </button>
            </div>
          </div>
        </main>

        {/* ═══════════════════════════════════════════════════════════
            4) اليد المروحية + شريط الدردشة السريعة + الكبسولة السفلية
            ═══════════════════════════════════════════════════════════ */}
        <section
          aria-label="أوراقك في اليد"
          data-testid="uno-hand-fan"
          dir="rtl"
          className="relative z-20 mt-1 w-full shrink-0 overflow-x-hidden px-2 pt-2 pb-3"
        >
          {myHand.length === 0 ? (
            <div className="flex h-[108px] items-center justify-center text-xs font-semibold text-purple-200/75">
              {isSpectating ? 'أنت تشاهد هذه المباراة الآن' : 'لا توجد أوراق في يدك'}
            </div>
          ) : (
            <div className="mx-auto flex min-h-[118px] w-full items-end justify-center pt-5 pb-2">
              {myHand.map((card, idx) => {
                const total = myHand.length;
                const mid = (total - 1) / 2;
                const rel = idx - mid;
                // قوس مروحي متماثل من اليمين إلى اليسار مع رفع البطاقات الصالحة للعب لأعلى
                const angle =
                  total <= 1
                    ? 0
                    : Math.max(-12, Math.min(12, -rel * (total > 7 ? 2.1 : 3.2)));
                const arcDropY = Math.abs(rel) * (total > 7 ? 1.8 : 2.6);
                const playable = canPlayCardInTurn(card, unoState, isMyTurn);
                const playableLiftY = playable ? -12 : 0;
                const overlapPx =
                  idx === 0
                    ? 0
                    : total > 10
                      ? -44
                      : total > 8
                        ? -38
                        : total > 6
                          ? -27
                          : total > 4
                            ? -18
                            : -10;

                return (
                  <div
                    key={card.id}
                    style={{
                      marginInlineStart: `${overlapPx}px`,
                      transform: `translateY(${arcDropY + playableLiftY}px) rotate(${angle}deg)`,
                      zIndex: playable ? 20 + idx : idx + 1,
                      transformOrigin: 'center bottom',
                    }}
                    className="shrink-0 transition-transform duration-150"
                  >
                    <RoyalUnoCard
                      card={card}
                      playable={playable}
                      isMyTurn={isMyTurn}
                      size="hand"
                      disabled={!playable || busy}
                      onClick={() => handleCardClick(card)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* صف الدردشة السريعة المطابق للتصميم المرفوع */}
        <div className="relative z-30 flex shrink-0 items-center justify-between gap-2 border-t border-amber-300/20 bg-[#140728]/92 px-3 py-1 backdrop-blur-md">
          <form onSubmit={handleChatSubmit} className="flex min-w-0 flex-1 items-center gap-1.5">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="اكتب رسالة..."
              maxLength={220}
              disabled={!onSendMatchChat}
              className="min-w-0 flex-1 bg-transparent text-[11.5px] font-semibold text-white placeholder:text-purple-200/50 focus:outline-none"
            />
          </form>
          <div className="flex shrink-0 items-center gap-2">
            {QUICK_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => handleQuickPhrase(phrase)}
                className="text-[11px] font-extrabold text-amber-200/95 transition-colors hover:text-amber-300 whitespace-nowrap"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>

        {/* الشريط السفلي الملكي بالأيقونات المقطّعة (مايك، سماعة، موجات الصوت، دردشة، هدايا، تفاعلات) */}
        <footer className="relative z-30 flex shrink-0 items-center justify-between gap-1.5 border-t border-amber-300/18 bg-[#100522]/96 px-2.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md">
          {/* المايك */}
          <button
            type="button"
            data-testid="uno-dock-mic-btn"
            onClick={() => onToggleMic?.()}
            aria-label={isLocalMicMuted ? 'تشغيل المايك' : 'كتم المايك'}
            className="relative h-10 w-10 shrink-0 transition-transform active:scale-95"
          >
            <img
              src={isLocalMicMuted ? UNO_UI_V3_ASSETS.micOff : UNO_UI_V3_ASSETS.dockMic}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className={`h-full w-full object-contain drop-shadow-md ${
                !isLocalMicMuted ? 'drop-shadow-[0_0_10px_rgba(52,211,153,0.75)]' : ''
              }`}
            />
          </button>

          {/* السماعة (كتم/تشغيل صوت اللعبة سريعاً) */}
          <button
            type="button"
            data-testid="uno-dock-headphone-btn"
            onClick={handleQuickSoundToggle}
            aria-label={allGameAudioMuted ? 'تشغيل صوت اللعبة' : 'كتم صوت اللعبة'}
            className={`h-10 w-10 shrink-0 transition-transform active:scale-95 ${
              allGameAudioMuted ? 'opacity-45' : ''
            }`}
          >
            <img
              src={UNO_UI_V3_ASSETS.dockHeadphone}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain drop-shadow-md"
            />
          </button>

          {/* كبسولة موجات الغرفة الصوتية النظيفة بدون أي نص متداخل */}
          <button
            type="button"
            data-testid="uno-turn-status-pill"
            onClick={() => setShowSettings(true)}
            aria-label="إعدادات الصوت والغرفة"
            className="relative flex h-10 min-w-0 flex-1 items-center justify-center transition-transform active:scale-98"
          >
            <img
              src={UNO_UI_V3_ASSETS.dockWave}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className={`h-full w-full object-fill drop-shadow-md transition-all ${
                agoraHasActiveSpeaker ? 'brightness-125 animate-pulse' : 'opacity-95'
              }`}
            />
          </button>

          {/* الدردشة */}
          <button
            type="button"
            data-testid="uno-dock-chat-btn"
            onClick={() => {
              setShowEmojis(false);
              setShowChat((v) => !v);
            }}
            aria-label="فتح الدردشة"
            className="h-10 w-10 shrink-0 transition-transform active:scale-95"
          >
            <img
              src={UNO_UI_V3_ASSETS.dockChat}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain drop-shadow-md"
            />
          </button>

          {/* الهدايا */}
          <button
            type="button"
            data-testid="uno-dock-gift-btn"
            onClick={() => {
              if (onOpenGifts) {
                onOpenGifts();
              } else {
                showTempError('لا يوجد لاعبون آخرون لإرسال هدية لهم الآن');
              }
            }}
            aria-label="إرسال هدية"
            className="h-10 w-10 shrink-0 transition-transform active:scale-95"
          >
            <img
              src={UNO_UI_V3_ASSETS.dockGift}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain drop-shadow-md"
            />
          </button>

          {/* التفاعلات السريعة / الأوراق */}
          <button
            type="button"
            data-testid="uno-dock-emoji-btn"
            onClick={() => {
              setShowChat(false);
              setShowEmojis((v) => !v);
            }}
            aria-label="تفاعلات سريعة"
            className="h-10 w-10 shrink-0 transition-transform active:scale-95"
          >
            <img
              src={UNO_UI_V3_ASSETS.dockCards}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain drop-shadow-md"
            />
          </button>
        </footer>

        {/* شريط التفاعلات السريعة */}
        {showEmojis && (
          <div
            role="dialog"
            aria-label="اختر تفاعلاً"
            className="absolute bottom-[88px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-300/45 bg-[#1b0d38]/96 px-3 py-1.5 shadow-2xl backdrop-blur-md"
          >
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => handleSendReaction(em)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform hover:scale-115 active:scale-95"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* نافذة اختيار اللون عند لعب بطاقة الجوكر */}
        {pendingWildCard && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="اختر اللون الجديد"
            data-testid="uno-wild-color-modal"
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={() => setPendingWildCard(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[320px] rounded-3xl border border-amber-300/45 bg-gradient-to-b from-[#2a1455] to-[#120729] p-5 text-center shadow-2xl"
            >
              <h2 className="font-display text-base font-extrabold text-amber-200">
                اختر اللون الجديد
              </h2>
              <p className="mt-1 text-[11px] text-purple-200/85">
                {pendingWildCard.value === 'wild4'
                  ? 'سيُسحب +4 للاعب التالي ويستمر اللعب باللون الذي تختاره'
                  : 'سيستمر اللعب باللون الذي تختاره'}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {UNO_COLORS.map((col) => {
                  const meta = UNO_COLOR_META[col];
                  return (
                    <button
                      key={col}
                      type="button"
                      data-testid={`uno-pick-color-${col}`}
                      onClick={() => handlePickWildColor(col)}
                      style={{
                        backgroundColor: meta.hex,
                        borderColor: meta.borderHex,
                        color: meta.textHex,
                        boxShadow: `0 8px 20px ${meta.glowRgba}`,
                      }}
                      className="flex min-h-[52px] items-center justify-center rounded-2xl border-2 text-sm font-black transition-transform hover:scale-[1.03] active:scale-95"
                    >
                      {meta.labelAr}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setPendingWildCard(null)}
                className="mt-3 min-h-[40px] w-full rounded-xl bg-white/10 text-xs font-bold text-slate-200"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        {/* نافذة إعدادات الصوت المستقلة (SFX / BGM / Mic) */}
        {showSettings && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="إعدادات الصوت"
            data-testid="uno-settings-modal"
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={() => setShowSettings(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[330px] rounded-3xl border border-amber-300/45 bg-gradient-to-b from-[#2a1455] to-[#120729] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="font-display text-sm font-extrabold text-amber-200">
                  إعدادات الصوت المستقلة
                </h2>
                <button
                  type="button"
                  aria-label="إغلاق"
                  onClick={() => setShowSettings(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 divide-y divide-white/10">
                <button
                  type="button"
                  role="switch"
                  aria-checked={!audioSnap.sfxMuted}
                  data-testid="uno-toggle-sfx"
                  onClick={() => unoAudioManager.toggleSfxMute()}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 py-2.5 text-right"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    {audioSnap.sfxMuted ? (
                      <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    )}
                    <span>المؤثرات الصوتية (SFX)</span>
                  </span>
                  <span
                    className={`text-xs font-extrabold ${
                      audioSnap.sfxMuted ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {audioSnap.sfxMuted ? 'مكتوم' : 'مفعّل'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={!audioSnap.bgmMuted}
                  data-testid="uno-toggle-bgm"
                  onClick={() => unoAudioManager.toggleBgmMute()}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 py-2.5 text-right"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <Music
                      className={`h-4 w-4 ${audioSnap.bgmMuted ? 'text-rose-400' : 'text-violet-300'}`}
                      aria-hidden="true"
                    />
                    <span>الموسيقى الخلفية (BGM)</span>
                  </span>
                  <span
                    className={`text-xs font-extrabold ${
                      audioSnap.bgmMuted ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {audioSnap.bgmMuted ? 'مكتوم' : audioSnap.agoraSpeaking ? 'مخفّض تلقائياً' : 'مفعّل'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={!isLocalMicMuted}
                  data-testid="uno-toggle-mic"
                  onClick={() => onToggleMic?.()}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 py-2.5 text-right"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    {isLocalMicMuted ? (
                      <MicOff className="h-4 w-4 text-rose-400" aria-hidden="true" />
                    ) : (
                      <Mic className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    )}
                    <span>الميكروفون (Agora Mic)</span>
                  </span>
                  <span
                    className={`text-xs font-extrabold ${
                      isLocalMicMuted ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {isLocalMicMuted ? 'مكتوم' : 'مفتوح'}
                  </span>
                </button>
              </div>

              <p className="mt-3 rounded-xl border border-amber-300/20 bg-[#1a0d36] p-2.5 text-[10.5px] leading-relaxed text-purple-200/85">
                تنخفض الموسيقى الخلفية تلقائياً أثناء تحدث أي لاعب عبر قناة Agora، وتعمل المؤثرات الصوتية محلياً دون استهلاك شبكة الصوت.
              </p>
            </div>
          </div>
        )}

        {/* درج الدردشة داخل الغرفة */}
        {showChat && (
          <div
            role="dialog"
            aria-label="دردشة المباراة"
            className="absolute inset-x-0 bottom-0 z-50 flex max-h-[58dvh] flex-col rounded-t-3xl border-t border-amber-300/40 bg-[#170b33]/98 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="font-display text-xs font-extrabold text-amber-200">دردشة أونو</h2>
              <button
                type="button"
                aria-label="إغلاق الدردشة"
                onClick={() => setShowChat(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
              {matchChatMessages.length === 0 ? (
                <p className="py-6 text-center text-xs text-purple-200/60">
                  لا توجد رسائل بعد. ابدأ التحية!
                </p>
              ) : (
                matchChatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl px-3 py-2 text-xs ${
                      msg.senderUid === currentUser.uid
                        ? 'bg-amber-400/20 text-amber-50'
                        : 'bg-white/8 text-slate-100'
                    }`}
                  >
                    <span className="font-bold text-amber-300">{msg.senderName}: </span>
                    <span>{msg.text}</span>
                  </div>
                ))
              )}
            </div>
            {onSendMatchChat && (
              <form
                onSubmit={handleChatSubmit}
                className="flex items-center gap-2 border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="اكتب رسالة..."
                  maxLength={220}
                  className="min-h-[42px] flex-1 rounded-xl border border-amber-300/25 bg-[#0c051c] px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="إرسال"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#ffe58f] to-[#d99219] text-[#281302]"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        )}

        {/* شاشة الفوز والترتيب الملكية */}
        {game.status === 'finished' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="نتيجة مباراة أونو"
            data-testid="uno-victory-modal"
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-[360px] rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#331964] via-[#1c0c3b] to-[#0f0622] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200/60 bg-amber-400/20 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.45)]">
                <Trophy className="h-8 w-8" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-lg font-extrabold text-amber-200">
                {game.winnerUid === currentUser.uid ? 'مبروك! فزت بالمباراة' : 'انتهت الجولة'}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-purple-200/90">
                الفائز: <strong className="text-amber-300">{game.winnerName || '—'}</strong>
              </p>

              <div className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#120729]/80">
                {rankedForVictory.map((p, idx) => {
                  const isWin = game.winnerUid === p.uid;
                  const count = getPlayerCount(p.uid);
                  return (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[11px] font-black text-amber-200">
                          {idx + 1}
                        </span>
                        <span className="truncate font-bold text-white">{p.displayName}</span>
                        {isWin && (
                          <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                        )}
                      </div>
                      <span className="font-mono-num shrink-0 text-[11px] text-purple-200">
                        {isWin ? 'فائز ✓' : `${count} بطاقة`}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center gap-2">
                {onPlayAgain && amInGame && (
                  <button
                    type="button"
                    data-testid="uno-play-again-btn"
                    onClick={() => void onPlayAgain(game)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ffe58f] via-[#f4be44] to-[#c78615] px-4 text-xs font-black text-[#281302]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>لعب مجدداً</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="uno-victory-leave-btn"
                  onClick={onLeaveRoom}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300/35 bg-white/10 px-4 text-xs font-bold text-white"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>مغادرة</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
