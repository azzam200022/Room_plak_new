/**
 * واجهة غرفة «أونو • صوتنا» (UNO • Sawtna Room)
 * واجهة عمودية متناسقة (Portrait 9:16) للهواتف الحديثة بدون تمرير أفقي،
 * مبنية فوق الأصول الملكية المقطوعة في public/assets/uno/ui و public/assets/uno/cards
 * مع فصل كامل بين منطق اللعبة (src/game-engine/unoEngine.ts) ومدير الصوت المحلي (src/audioManager.ts).
 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Crown,
  Loader2,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Music,
  RefreshCw,
  Send,
  Settings,
  Smile,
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
  findCatchableUnoOpponent,
  getUnoCardVisualOpacity,
  resolveUnoCardRenderSpec,
  resolveUnoTransitionSounds,
  UNO_CARD_ASSETS,
  UNO_COLOR_META,
  UNO_COLORS,
  UNO_TURN_DURATION_SECONDS,
  UNO_UI_ASSETS,
  type UnoCard,
  type UnoColor,
  type UnoMatchState,
  type UnoSoundSnapshot,
} from '../game-engine/unoEngine';
import { unoAudioManager, type UnoAudioStateSnapshot } from '../audioManager';
import { Avatar } from './Avatar';

export interface UnoRoomProps {
  game: RoomGameState;
  currentUser: UserProfile;
  mySeat?: RoomSeat | null;
  matchChatMessages?: GameChatMessage[];
  wsReady?: boolean;
  isSpectating?: boolean;
  agoraHasActiveSpeaker?: boolean;
  activeSpeakerUids?: string[];
  onToggleMic?: () => void;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendMatchChat?: (gameId: string, text: string) => Promise<{ ok: boolean; error?: string }>;
  onPlayAgain?: (finishedGame: RoomGameState) => Promise<void> | void;
  onLeaveRoom: () => void;
}

const QUICK_EMOJIS = ['👏', '🔥', '😂', '👑', '🎉', '😮'];

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  offsetX: number;
}

/**
 * مكوّن بطاقة أونو ملكية:
 * - يستخدم القالب الملكي المقطوع من /assets/uno/cards/
 * - يطبع أرقاماً/رموزاً ذهبية دقيقة للبطاقات الرقمية لضمان عدم وجود أي رقم خاطئ
 * - يلتزم بقيمة opacity: 0.45 بدون grayscale للبطاقات غير القابلة للعب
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
      ? 'h-[88px] w-[62px] sm:h-[96px] sm:w-[68px]'
      : 'h-[98px] w-[68px] sm:h-[108px] sm:w-[75px]';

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
          ? 'cursor-pointer ring-2 ring-[#FFE07A] shadow-[0_0_18px_rgba(255,212,96,0.65),0_12px_20px_rgba(0,0,0,0.65)] hover:-translate-y-2 active:scale-95'
          : size === 'hand'
            ? 'cursor-not-allowed shadow-[0_8px_14px_rgba(0,0,0,0.5)]'
            : 'shadow-[0_10px_22px_rgba(0,0,0,0.6)]',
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

      {/* طباعة الأرقام والرموز الذهبية البارزة على القوالب النظيفة لضمان دقة 100% */}
      {!imgFailed && spec.needsOverlay && (
        <div className="pointer-events-none absolute inset-0">
          {/* الرقم العلوي الأيسر */}
          <span
            dir="ltr"
            style={glyphStyle}
            className={`absolute top-[6%] left-[10%] font-display font-black leading-none ${
              spec.cornerText.length > 1 ? 'text-[11px]' : 'text-[13px]'
            }`}
          >
            {spec.cornerText}
          </span>

          {/* الرمز الرئيسي بالوسط */}
          <span
            dir="ltr"
            style={glyphStyle}
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display font-black leading-none ${
              spec.symbolType === 'number'
                ? 'text-[34px] sm:text-[38px]'
                : spec.symbolType === 'draw2'
                  ? 'text-[26px] sm:text-[28px]'
                  : 'text-[30px] sm:text-[34px]'
            }`}
          >
            {spec.centerText}
          </span>

          {/* الرقم السفلي الأيمن مقلوباً */}
          <span
            dir="ltr"
            style={{
              ...glyphStyle,
              transform: 'rotate(180deg)',
            }}
            className={`absolute bottom-[6%] right-[10%] font-display font-black leading-none ${
              spec.cornerText.length > 1 ? 'text-[11px]' : 'text-[13px]'
            }`}
          >
            {spec.cornerText}
          </span>
        </div>
      )}

      {/* توهج خفيف على حافة البطاقة العلوية حسب اللون النشط عند الجوكر */}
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
 * منصة لاعب دائرية ملكية في المدرج البنفسجي والذهبي
 */
function UnoPlayerPodium({
  player,
  cardCount,
  isActiveTurn,
  isSelf,
  unoCalled,
  isSpeaking,
  isMuted,
  isForfeited,
  position,
  timerSeconds,
}: {
  player: RoomGameState['players'][number] | null;
  cardCount: number;
  isActiveTurn: boolean;
  isSelf?: boolean;
  unoCalled: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isForfeited: boolean;
  position: 'top' | 'left' | 'right' | 'bottom';
  timerSeconds: number;
}) {
  if (!player) {
    return (
      <div
        className={`flex flex-col items-center opacity-35 ${
          position === 'bottom' ? 'w-32' : 'w-[92px]'
        }`}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-amber-300/40 bg-[#1a0f35]/70 text-[10px] text-amber-200/70">
          فارغ
        </div>
      </div>
    );
  }

  const podiumImg = isActiveTurn
    ? UNO_UI_ASSETS.podiumActiveCrown
    : UNO_UI_ASSETS.podiumNormal;

  const isLarge = position === 'bottom';

  return (
    <div
      data-testid={`uno-podium-${position}`}
      className={`relative flex flex-col items-center transition-transform duration-200 ${
        isForfeited ? 'opacity-50' : 'opacity-100'
      } ${isLarge ? 'w-[146px]' : 'w-[100px]'}`}
    >
      {/* قاعدة المنصة الملكية ثلاثية الأبعاد */}
      <div className={`relative flex items-center justify-center ${isLarge ? 'h-[98px] w-[112px]' : 'h-[78px] w-[86px]'}`}>
        <img
          src={podiumImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className={`pointer-events-none h-full w-full object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)] ${
            isActiveTurn ? 'brightness-110' : ''
          }`}
        />

        {/* صورة اللاعب داخل الإطار الدائري للمنصة */}
        <div
          className={[
            'absolute left-1/2 -translate-x-1/2 overflow-hidden rounded-full border-2',
            isLarge ? 'top-[22%] h-[44px] w-[44px]' : 'top-[13%] h-[36px] w-[36px]',
            isSpeaking
              ? 'border-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.8)]'
              : isActiveTurn
                ? 'border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.75)]'
                : 'border-amber-300/60',
          ].join(' ')}
        >
          <Avatar
            src={player.avatarUrl || ''}
            name={player.displayName}
            size={isLarge ? 'sm' : 'xs'}
            isSpeaking={isSpeaking}
          />
        </div>

        {/* مؤشر حالة المايك على المنصة */}
        <span
          aria-label={isMuted ? 'المايك مكتوم' : isSpeaking ? 'يتحدث الآن' : 'المايك مفتوح'}
          className={`absolute flex items-center justify-center rounded-full border border-amber-300/70 shadow-md ${
            isLarge ? 'bottom-[34%] right-[22%] h-5 w-5' : 'bottom-[34%] right-[12%] h-5 w-5'
          } ${
            isSpeaking
              ? 'bg-emerald-500 text-white'
              : isMuted
                ? 'bg-[#2a1746] text-rose-300'
                : 'bg-[#2a1746] text-amber-200'
          }`}
        >
          {isMuted ? (
            <MicOff className="h-2.5 w-2.5" aria-hidden="true" />
          ) : (
            <Mic className="h-2.5 w-2.5" aria-hidden="true" />
          )}
        </span>

        {/* شارة قول أونو! */}
        {unoCalled && (
          <span className="absolute -top-1 left-0 rounded-full border border-amber-200 bg-gradient-to-l from-rose-600 to-amber-500 px-1.5 py-0.5 text-[9px] font-black text-white shadow-lg">
            أونو!
          </span>
        )}
      </div>

      {/* الاسم وعدد البطاقات / مؤقت الدور */}
      <div className="-mt-3 flex max-w-full flex-col items-center rounded-xl border border-amber-300/35 bg-[#1b0e38]/92 px-2 py-0.5 text-center shadow-md backdrop-blur-sm">
        <span className="max-w-[128px] truncate text-[10.5px] font-extrabold text-amber-50">
          {isSelf ? `${player.displayName} (أنت)` : player.displayName}
        </span>
        {isActiveTurn && !isForfeited ? (
          <span className="font-mono-num text-[9.5px] font-bold text-amber-300">
            {isSelf ? `دورك الآن · ${timerSeconds} ث` : `دوره الآن · ${timerSeconds} ث`}
          </span>
        ) : (
          <span className="font-mono-num text-[9.5px] font-semibold text-purple-200/90">
            {isForfeited ? 'منسحب' : `${cardCount} ${cardCount === 1 ? 'بطاقة' : 'بطاقات'}`}
          </span>
        )}
      </div>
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
  onToggleMic,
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
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(UNO_TURN_DURATION_SECONDS);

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

  // مؤقت الدور المرئي مع دقة عدّاد خفيفة لآخر 3–4 ثوانٍ فقط (تُشغَّل مرة واحدة لتجنب التداخل وتُوقف عند تغير الدور)
  useEffect(() => {
    timerTickPlayedRef.current = false;
    unoAudioManager.stopTimerTick();
    if (game.status !== 'playing') {
      setTurnSecondsLeft(0);
      return;
    }
    setTurnSecondsLeft(UNO_TURN_DURATION_SECONDS);
    const interval = window.setInterval(() => {
      setTurnSecondsLeft((prev) => {
        const next = Math.max(0, prev - 1);
        if (
          next > 0 &&
          next <= 4 &&
          !timerTickPlayedRef.current &&
          game.currentTurnUid === currentUser.uid
        ) {
          timerTickPlayedRef.current = true;
          unoAudioManager.playTimerTick();
        }
        return next;
      });
    }, 1000);
    return () => {
      window.clearInterval(interval);
      unoAudioManager.stopTimerTick();
    };
  }, [game.status, game.currentTurnUid, unoState.topCard?.id, currentUser.uid]);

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
    // يُشغَّل sfx_wild_color تلقائياً من أحداث محرك اللعبة بعد تأكيد اللون
    void runAction({ type: 'play_card', cardId, chosenColor });
  };

  const handleSendReaction = (emoji: string) => {
    setShowEmojis(false);
    const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 140);
    setReactions((prev) => [...prev.slice(-8), { id, emoji, senderName: currentUser.displayName, offsetX }]);
    const timer = window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 1800);
    reactionTimersRef.current.push(timer);
    if (onSendMatchChat) {
      void onSendMatchChat(game.id, emoji);
    }
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || !onSendMatchChat) return;
    setChatInput('');
    await onSendMatchChat(game.id, text);
  };

  const seats = useMemo(
    () => arrangePlayersAroundUnoTable(game.players, currentUser.uid),
    [game.players, currentUser.uid]
  );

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
  const isPracticeMode = game.players.some((p) => p.uid.startsWith('bot_practice_'));

  const getPlayerCount = (uid: string | undefined) =>
    uid ? unoState.handCounts?.[uid] ?? unoState.hands?.[uid]?.length ?? 0 : 0;

  const isPlayerSpeaking = (uid: string | undefined) =>
    Boolean(uid && activeSpeakerUids.includes(uid));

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
      className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#0e0720] text-[#FFF8E7]"
    >
      {/* حاوية الهاتف العمودية (Portrait 9:16) بدون تمرير أفقي */}
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden bg-[radial-gradient(ellipse_90%_55%_at_50%_40%,#4c2889_0%,#241148_52%,#110726_100%)] shadow-[0_0_80px_rgba(124,58,237,0.3)]">
        {/* إضاءة محيطية دافئة ملكية */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-12 h-64 bg-[radial-gradient(ellipse_65%_50%_at_50%_50%,rgba(255,214,102,0.16),transparent_72%)]"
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

        {/* 1) الشريط العلوي الملكي */}
        <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="uno-settings-btn"
              onClick={() => setShowSettings(true)}
              aria-label="إعدادات الصوت واللعبة"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-amber-300/45 bg-[#231245]/90 text-amber-300 shadow-[0_6px_16px_rgba(0,0,0,0.45)] transition-transform active:scale-95"
            >
              <img
                src={UNO_UI_ASSETS.settingsIcon}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-7 w-7 object-contain"
              />
            </button>

            <button
              type="button"
              data-testid="uno-header-mic-btn"
              onClick={() => onToggleMic?.()}
              aria-label={isLocalMicMuted ? 'فتح الميكروفون' : 'كتم الميكروفون'}
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border shadow-[0_6px_16px_rgba(0,0,0,0.45)] transition-transform active:scale-95 ${
                isLocalMicMuted
                  ? 'border-rose-400/50 bg-[#2a123a]/90 text-rose-300'
                  : 'border-emerald-400/70 bg-emerald-950/80 text-emerald-300'
              }`}
            >
              {isLocalMicMuted ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* شارة العنوان الملكي */}
          <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl border border-amber-300/45 bg-gradient-to-b from-[#331a61]/95 to-[#1c0d39]/95 px-2.5 py-1.5 text-center shadow-[0_8px_20px_rgba(0,0,0,0.5)]">
            <div className="flex items-center gap-1.5">
              <img
                src={UNO_UI_ASSETS.crown}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-4 w-4 object-contain"
              />
              <h1 className="font-display text-sm font-extrabold tracking-tight text-amber-200 whitespace-nowrap">
                أونو • صوتنا
              </h1>
            </div>
            <p className="truncate text-[10px] font-semibold text-purple-200/90">
              {game.players.length} لاعبين · {isPracticeMode ? 'جولة تجريبية' : 'مباراة مباشرة'}
            </p>
          </div>

          {/* زر المغادرة الذهبي */}
          <button
            type="button"
            data-testid="uno-leave-btn"
            onClick={onLeaveRoom}
            aria-label="مغادرة الغرفة"
            className="flex h-10 shrink-0 items-center gap-1 rounded-full border border-amber-100/70 bg-gradient-to-b from-[#ffe58f] via-[#f4be44] to-[#c78615] px-3 text-xs font-black text-[#261402] shadow-[0_6px_18px_rgba(245,176,45,0.45)] transition-transform active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap">مغادرة</span>
          </button>
        </header>

        {/* شريط آخر حدث مختصر */}
        <div className="z-10 shrink-0 px-4 text-center">
          <p className="truncate text-[11px] font-semibold text-amber-100/90">
            {unoState.lastEvent || 'طابق اللون أو الرقم أو العب بطاقة الجوكر'}
          </p>
        </div>

        {/* 2) ساحة المدرج الملكي والطاولة الوسطى (تأخذ المساحة المتاحة بمرونة) */}
        <section className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-1">
          {/* حلقات المدرج البنفسجية المقطوعة */}
          <img
            src={UNO_UI_ASSETS.amphitheaterRing}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute w-[98%] max-w-[410px] object-contain opacity-95 drop-shadow-[0_18px_34px_rgba(0,0,0,0.6)]"
          />

          {/* الطاولة الوسطى الدائرية */}
          <img
            src={UNO_UI_ASSETS.centerTableRing}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute w-[72%] max-w-[300px] object-contain opacity-90 drop-shadow-[0_0_28px_rgba(168,85,247,0.45)]"
          />

          {/* أسهم الاتجاه المضيئة (تنعكس عند لعب Reverse) */}
          <img
            src={UNO_UI_ASSETS.directionArrows}
            alt={direction === 1 ? 'اتجاه اللعب مع عقارب الساعة' : 'اتجاه اللعب عكس عقارب الساعة'}
            referrerPolicy="no-referrer"
            style={{
              transform: direction === -1 ? 'scaleX(-1) rotate(-8deg)' : 'rotate(8deg)',
            }}
            className="pointer-events-none absolute w-[68%] max-w-[270px] h-[58%] object-contain opacity-55 transition-transform duration-500"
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
                <span className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  {rx.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* منصات اللاعبين الأربعة حول الطاولة */}
          <div className="relative z-10 grid h-full w-full grid-rows-[auto_1fr_auto] items-center justify-items-center py-1">
            {/* اللاعب المقابل (أعلى) */}
            <UnoPlayerPodium
              player={seats.top}
              cardCount={getPlayerCount(seats.top?.uid)}
              isActiveTurn={Boolean(seats.top && game.currentTurnUid === seats.top.uid && game.status === 'playing')}
              unoCalled={Boolean(seats.top && unoState.unoCalledBy?.[seats.top.uid])}
              isSpeaking={isPlayerSpeaking(seats.top?.uid)}
              isMuted={true}
              isForfeited={Boolean(seats.top && game.forfeitedUids?.includes(seats.top.uid))}
              position="top"
              timerSeconds={turnSecondsLeft}
            />

            {/* الصف الأوسط: منافس يسار + كومة السحب والرمي واللون النشط + منافس يمين */}
            <div className="flex w-full items-center justify-between gap-1 px-0.5">
              <div className="shrink-0">
                {seats.right ? (
                  <UnoPlayerPodium
                    player={seats.right}
                    cardCount={getPlayerCount(seats.right.uid)}
                    isActiveTurn={game.currentTurnUid === seats.right.uid && game.status === 'playing'}
                    unoCalled={Boolean(unoState.unoCalledBy?.[seats.right.uid])}
                    isSpeaking={isPlayerSpeaking(seats.right.uid)}
                    isMuted={true}
                    isForfeited={Boolean(game.forfeitedUids?.includes(seats.right.uid))}
                    position="right"
                    timerSeconds={turnSecondsLeft}
                  />
                ) : (
                  <div className="w-[74px]" />
                )}
              </div>

              {/* قلب الطاولة: كومة السحب + كومة الرمي + عجلة اللون النشط */}
              <div className="relative flex flex-col items-center justify-center gap-1.5">
                <div className="flex items-center justify-center gap-2.5">
                  {/* كومة السحب */}
                  <button
                    type="button"
                    data-testid="uno-draw-pile-btn"
                    disabled={!isMyTurn || busy || unoState.phase === 'drawn_playable'}
                    onClick={() => void runAction({ type: 'draw_card' })}
                    aria-label={`سحب بطاقة (${unoState.drawPileCount ?? 0} متبقية)`}
                    className={`group relative flex flex-col items-center transition-transform ${
                      isMyTurn && unoState.phase !== 'drawn_playable'
                        ? 'cursor-pointer hover:scale-105 active:scale-95'
                        : 'opacity-85'
                    }`}
                  >
                    <div className="relative h-[86px] w-[66px] sm:h-[94px] sm:w-[72px]">
                      <img
                        src={UNO_UI_ASSETS.drawPile}
                        alt="كومة السحب"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
                      />
                      <span className="font-mono-num absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-amber-300/60 bg-[#1a0d38]/95 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200 shadow">
                        {unoState.drawPileCount ?? 0}
                      </span>
                    </div>
                    <span className="mt-1 text-[9.5px] font-bold text-amber-100/90 whitespace-nowrap">
                      كومة السحب
                    </span>
                  </button>

                  {/* كومة الرمي */}
                  <div className="flex flex-col items-center">
                    <div className="relative flex h-[92px] w-[72px] sm:h-[98px] sm:w-[78px] items-center justify-center">
                      <img
                        src={UNO_UI_ASSETS.discardPile}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-contain opacity-65"
                      />
                      {unoState.topCard ? (
                        <div className="relative rotate-3">
                          <RoyalUnoCard
                            card={unoState.topCard}
                            playable={false}
                            isMyTurn={false}
                            size="pile"
                            disabled
                          />
                        </div>
                      ) : (
                        <img
                          src={UNO_CARD_ASSETS.back}
                          alt="كومة الرمي"
                          referrerPolicy="no-referrer"
                          className="relative h-[84px] w-[58px] object-contain"
                        />
                      )}
                    </div>
                    <span className="mt-0.5 text-[9.5px] font-bold text-amber-100/90 whitespace-nowrap">
                      كومة الرمي
                    </span>
                  </div>
                </div>

                {/* مؤشر اللون النشط */}
                <div
                  data-testid="uno-active-color-indicator"
                  className="flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-[#1a0c38]/92 px-2.5 py-0.5 shadow-lg"
                  style={{ boxShadow: `0 0 14px ${colorMeta.glowRgba}` }}
                >
                  <img
                    src={UNO_UI_ASSETS.colorWheel}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="h-4 w-4 object-contain"
                  />
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: colorMeta.hex, borderColor: colorMeta.borderHex }}
                    className="h-2.5 w-2.5 rounded-full border"
                  />
                  <span className="text-[10px] font-extrabold text-amber-100 whitespace-nowrap">
                    اللون: {colorMeta.labelAr}
                  </span>
                  <span className="text-[10px] font-bold text-purple-200/90" aria-hidden="true">
                    {direction === 1 ? '↻' : '↺'}
                  </span>
                </div>
              </div>

              <div className="shrink-0">
                {seats.left ? (
                  <UnoPlayerPodium
                    player={seats.left}
                    cardCount={getPlayerCount(seats.left.uid)}
                    isActiveTurn={game.currentTurnUid === seats.left.uid && game.status === 'playing'}
                    unoCalled={Boolean(unoState.unoCalledBy?.[seats.left.uid])}
                    isSpeaking={isPlayerSpeaking(seats.left.uid)}
                    isMuted={true}
                    isForfeited={Boolean(game.forfeitedUids?.includes(seats.left.uid))}
                    position="left"
                    timerSeconds={turnSecondsLeft}
                  />
                ) : (
                  <div className="w-[74px]" />
                )}
              </div>
            </div>

            {/* اللاعب الحالي (الأسفل) */}
            <UnoPlayerPodium
              player={seats.bottom}
              cardCount={getPlayerCount(seats.bottom?.uid)}
              isActiveTurn={Boolean(seats.bottom && game.currentTurnUid === seats.bottom.uid && game.status === 'playing')}
              isSelf
              unoCalled={Boolean(seats.bottom && unoState.unoCalledBy?.[seats.bottom.uid])}
              isSpeaking={isPlayerSpeaking(seats.bottom?.uid)}
              isMuted={isLocalMicMuted}
              isForfeited={Boolean(seats.bottom && game.forfeitedUids?.includes(seats.bottom.uid))}
              position="bottom"
              timerSeconds={turnSecondsLeft}
            />
          </div>
        </section>

        {/* رسالة الخطأ الموقتة */}
        {feedbackError && (
          <div
            role="alert"
            className="z-30 mx-auto mb-1 rounded-full border border-rose-400/50 bg-rose-950/90 px-3.5 py-1 text-[11px] font-bold text-rose-200 shadow-lg"
          >
            {feedbackError}
          </div>
        )}

        {/* 3) أزرار الإجراءات: «أونو!» و«اكشف +2» و«سحب بطاقة» */}
        <div className="z-20 flex shrink-0 items-center justify-center gap-2.5 px-3 py-1.5">
          {catchableOpponent ? (
            <button
              type="button"
              data-testid="uno-catch-btn"
              disabled={busy}
              onClick={() =>
                void runAction({ type: 'catch_uno', targetUid: catchableOpponent.uid })
              }
              className="flex min-h-[44px] flex-1 max-w-[180px] items-center justify-center gap-1.5 rounded-full border-2 border-rose-200 bg-gradient-to-b from-rose-500 to-red-700 px-3 text-xs font-black text-white shadow-[0_0_20px_rgba(244,63,94,0.6)] transition-transform active:scale-95"
            >
              <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">اكشف {catchableOpponent.displayName} (+2)</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="uno-call-btn"
              disabled={!canCallUno || busy}
              onClick={() => {
                // يُشغَّل sfx_uno_call تلقائياً بعد اعتماد الإعلان من محرك اللعبة
                void runAction({ type: 'call_uno' });
              }}
              className={`flex min-h-[44px] flex-1 max-w-[165px] items-center justify-center gap-1.5 rounded-full border-2 px-4 text-sm font-black transition-all active:scale-95 ${
                canCallUno
                  ? 'border-[#fff3bd] bg-gradient-to-b from-[#ffe999] via-[#f4be44] to-[#c98412] text-[#281302] shadow-[0_0_22px_rgba(255,204,77,0.75)]'
                  : 'border-amber-300/35 bg-gradient-to-b from-[#f4d47c]/55 to-[#b58122]/45 text-[#221404]/70 cursor-not-allowed'
              }`}
            >
              <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">أونو!</span>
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
            className={`flex min-h-[44px] flex-1 max-w-[165px] items-center justify-center gap-1.5 rounded-full border-2 px-4 text-xs font-extrabold transition-all active:scale-95 ${
              isMyTurn
                ? 'border-amber-300/80 bg-gradient-to-b from-[#492684] to-[#27114e] text-amber-100 shadow-[0_8px_18px_rgba(0,0,0,0.5)] hover:brightness-110'
                : 'border-amber-300/25 bg-[#231340]/60 text-purple-200/50 cursor-not-allowed'
            }`}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <span>{unoState.phase === 'drawn_playable' ? 'احتفظ ومرر' : 'سحب بطاقة'}</span>
            )}
          </button>
        </div>

        {/* 4) يد اللاعب المروحية (بدون تمرير أفقي للغرفة الخارجية) */}
        <section
          aria-label="أوراقك في اليد"
          data-testid="uno-hand-fan"
          className="z-20 shrink-0 px-2 pt-2 pb-1"
        >
          {myHand.length === 0 ? (
            <div className="flex h-[104px] items-center justify-center text-xs font-semibold text-purple-200/75">
              {isSpectating ? 'أنت تشاهد هذه المباراة الآن' : 'لا توجد أوراق في يدك'}
            </div>
          ) : (
            <div className="mx-auto flex max-w-full items-end justify-center overflow-x-auto pb-1 pt-2 px-2">
              <div className="flex items-end justify-center">
                {myHand.map((card, idx) => {
                  const total = myHand.length;
                  const mid = (total - 1) / 2;
                  const rel = idx - mid;
                  const angle = total <= 1 ? 0 : Math.max(-14, Math.min(14, rel * (total > 7 ? 2.6 : 4.2)));
                  const liftY = Math.abs(rel) * (total > 7 ? 2.2 : 3.5);
                  const playable = canPlayCardInTurn(card, unoState, isMyTurn);
                  const overlapClass =
                    idx === 0
                      ? ''
                      : total > 8
                        ? '-mr-[38px]'
                        : total > 6
                          ? '-mr-[26px]'
                          : '-mr-[16px]';

                  return (
                    <div
                      key={card.id}
                      style={{
                        transform: `translateY(${liftY}px) rotate(${angle}deg)`,
                        zIndex: playable ? 20 + idx : idx + 1,
                      }}
                      className={`shrink-0 transition-transform duration-150 ${overlapClass}`}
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
            </div>
          )}
        </section>

        {/* 5) شريط التحكم السفلي (المايك / الدردشة / التفاعلات) */}
        <footer className="z-20 flex shrink-0 items-center justify-center px-4 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-4 rounded-full border border-amber-300/35 bg-[#1f103d]/92 px-5 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <button
              type="button"
              data-testid="uno-dock-mic-btn"
              onClick={() => onToggleMic?.()}
              aria-label={isLocalMicMuted ? 'تشغيل المايك' : 'كتم المايك'}
              className={`flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-95 ${
                isLocalMicMuted
                  ? 'border-rose-400/50 bg-[#2f164d] text-rose-300'
                  : 'border-emerald-300/70 bg-emerald-600/30 text-emerald-200'
              }`}
            >
              {isLocalMicMuted ? (
                <MicOff className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Mic className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-testid="uno-dock-chat-btn"
              onClick={() => {
                setShowEmojis(false);
                setShowChat((v) => !v);
              }}
              aria-label="فتح الدردشة"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/50 bg-[#2f164d] text-amber-200 transition-transform active:scale-95"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="uno-dock-emoji-btn"
              onClick={() => {
                setShowChat(false);
                setShowEmojis((v) => !v);
              }}
              aria-label="تفاعلات سريعة"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-300/50 bg-[#2f164d] text-amber-200 transition-transform active:scale-95"
            >
              <Smile className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </footer>

        {/* شريط التفاعلات السريعة */}
        {showEmojis && (
          <div
            role="dialog"
            aria-label="اختر تفاعلاً"
            className="absolute bottom-[78px] left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-300/45 bg-[#1b0d38]/96 px-3 py-1.5 shadow-2xl backdrop-blur-md"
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
                        {isWin && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />}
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
