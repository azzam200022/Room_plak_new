/**
 * واجهة غرفة «أونو • صوتنا» (UNO • Sawtna Room)
 * تصميم ملكي دقيق بمقاس Portrait 9:16 بدون تمرير أفقي:
 *  1) الشريط العلوي (~8vh / ~72px): رصيد العملات (∞ للمالك فقط بشارة واضحة)، مؤقت الدور، أزرار الخروج والصوت والإعدادات.
 *  2) حاوية الطاولة: min(90vw, 360px) × clamp(340px, 47vh, 430px)، نسبة 4:4.4 بإطار ذهبي مصقول (rounded-[44%]).
 *  3) منصات الخصوم (54px × 54px) خارج الإطار الذهبي (Outside Rim) دون اقتطاع + مراوح البطاقات المصغرة (~34px, 2:3) داخل الحافة.
 *  4) وسط الطاولة: كومة السحب (~76px, 2:3) + كومة الرمي وحلقة الاتجاه (82px × 82px) + مؤشر اللون (~28px).
 *  5) منطقة اللاعب (~24vh): أفاتار «أنت» (54px) أسفل اليسار خارج الحافة + زرّي «أونو» و«سحب» + يد طافية (No Backdrop, ~150px) ببطاقات صلبة (76px × 115px, opacity: 1) وتغميق brightness(0.55) لغير القابل للعب.
 *  6) شريط الدردشة والصوت السفلي (~10vh / ~90px) بفصل واضح بين صف الردود السريعة/الإدخال وشريط الأيقونات وموجة الصوت.
 *
 * ملاحظة: منطق اللعبة بالكامل داخل src/game-engine/unoEngine.ts ونظام الصوتيات عبر src/audioManager.ts
 * بدون إرسال صوت اللعبة عبر Agora وبدون تعديل منطق المحرك.
 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Crown,
  Gift,
  Layers,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Music,
  RefreshCw,
  Send,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { GameChatMessage, PinnedThrowState, RoomGameState, RoomSeat, UserProfile } from '../types';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { AnimatedAvatarFrameOverlay, isEmojiOnlyReaction } from './CosmeticVisuals';
import { GamePlayerAvatarCard } from './GamePlayerAvatarCard';
import {
  arrangePlayersAroundUnoTable,
  canPlayCardInTurn,
  computeUnoTurnTimerState,
  findCatchableUnoOpponent,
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
import { GameStickerPicker } from './GameStickerPicker';
import { PinnedThrowBadge } from './ThrowableStageOverlay';
import unoTableFeltBg from '../assets/images/uno_table_felt_bg_1798770733411.jpg';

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
  pinnedThrowsByUid?: Record<string, PinnedThrowState>;
  boardCoverId?: string;
  onToggleMic?: () => void;
  onOpenGifts?: () => void;
  onSelectPlayer?: (player: RoomGameState['players'][number]) => void;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendMatchChat?: (
    gameId: string,
    text: string,
    stickerUrl?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPlayAgain?: (finishedGame: RoomGameState) => Promise<void> | void;
  onLeaveRoom: () => void;
}

const QUICK_EMOJIS = ['👏', '🔥', '😂', '👑', '🎉', '😮'];
const QUICK_PHRASES = ['كفو!', 'بالتوفيق!', 'أونو!'];

const UNO_UI_V4_DOCK = {
  chat: '/assets/uno/ui_v4/dock_chat_v4.png',
  micOff: '/assets/uno/ui_v4/dock_mic_off_v4.png',
  emoji: '/assets/uno/ui_v4/dock_emoji_v4.png',
} as const;

const UNO_COLOR_SORT_ORDER: Record<string, number> = {
  red: 0,
  blue: 1,
  yellow: 2,
  green: 3,
  wild: 4,
};

const UNO_VALUE_SORT_ORDER: Record<string, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14,
};

function sortUnoHand(cards: UnoCard[]): UnoCard[] {
  return [...cards].sort((a, b) => {
    const ca = UNO_COLOR_SORT_ORDER[a.color] ?? 9;
    const cb = UNO_COLOR_SORT_ORDER[b.color] ?? 9;
    if (ca !== cb) return ca - cb;
    const va = UNO_VALUE_SORT_ORDER[String(a.value)] ?? 99;
    const vb = UNO_VALUE_SORT_ORDER[String(b.value)] ?? 99;
    if (va !== vb) return va - vb;
    return a.id.localeCompare(b.id);
  });
}

interface FloatingReaction {
  id: string;
  emoji: string;
  stickerUrl?: string;
  senderName: string;
  offsetX: number;
}

interface FlyingDrawnCard {
  id: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  endRotate: number;
  isSelf: boolean;
  delayMs: number;
  phase: 'start' | 'end';
}

/**
 * ظهر بطاقة أونو كلاسيكي (إطار كريمي ذهبي + خلفية سوداء + بيضاوي أحمر + شعار UNO ذهبي)
 * مطابق تماماً للتصميم المرفق في مراوح الخصوم وكومة السحب.
 */
function ClassicUnoCardBack({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 150"
      aria-hidden="true"
      className={`select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="unoBackBorder" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3CE" />
          <stop offset="50%" stopColor="#EBC672" />
          <stop offset="100%" stopColor="#B98229" />
        </linearGradient>
        <linearGradient id="unoBackOval" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F02336" />
          <stop offset="55%" stopColor="#CF0E22" />
          <stop offset="100%" stopColor="#940818" />
        </linearGradient>
        <linearGradient id="unoBackText" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF59D" />
          <stop offset="48%" stopColor="#FFD21F" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="98"
        height="148"
        rx="11"
        fill="url(#unoBackBorder)"
        stroke="#7D5212"
        strokeWidth="1.2"
      />
      <rect x="6.5" y="6.5" width="87" height="137" rx="7.5" fill="#0B090E" />
      <g transform="translate(50 75) rotate(-25)">
        <ellipse cx="0" cy="0" rx="33" ry="52" fill="url(#unoBackOval)" />
        <ellipse
          cx="0"
          cy="0"
          rx="30.5"
          ry="49"
          fill="none"
          stroke="rgba(255,215,120,0.22)"
          strokeWidth="1.2"
        />
      </g>
      <g transform="translate(50 76) rotate(-18)">
        <text
          x="0"
          y="9"
          textAnchor="middle"
          fontFamily="Arial Black, Impact, sans-serif"
          fontWeight="900"
          fontSize="30"
          letterSpacing="-1.5"
          fill="#0B090E"
          stroke="#0B090E"
          strokeWidth="8"
          strokeLinejoin="round"
        >
          UNO
        </text>
        <text
          x="0"
          y="9"
          textAnchor="middle"
          fontFamily="Arial Black, Impact, sans-serif"
          fontWeight="900"
          fontSize="30"
          letterSpacing="-1.5"
          fill="url(#unoBackText)"
        >
          UNO
        </text>
      </g>
    </svg>
  );
}

/**
 * زخرفة ذهبية أنيقة في زوايا الإطار المستطيل الملكي للطاولة.
 */
function RoyalCornerFlourish({
  position,
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
}) {
  const transform =
    position === 'tr'
      ? 'scaleX(-1)'
      : position === 'bl'
        ? 'scaleY(-1)'
        : position === 'br'
          ? 'scale(-1, -1)'
          : undefined;
  const posClass =
    position === 'tl'
      ? 'top-[5px] left-[5px]'
      : position === 'tr'
        ? 'top-[5px] right-[5px]'
        : position === 'bl'
          ? 'bottom-[5px] left-[5px]'
          : 'bottom-[5px] right-[5px]';

  return (
    <svg
      viewBox="0 0 42 42"
      aria-hidden="true"
      style={{ transform }}
      className={`pointer-events-none absolute z-10 h-9 w-9 text-[#F2C95D]/85 ${posClass}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M3 38V14C3 7.5 7.5 3 14 3H38"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M7 28C7 18 10 12 16 10C21 8.5 23 11.5 20.5 14C18.5 16 15 14.5 14 12"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M11 7C17 7 22 9 27 7C30 5.8 31 3.8 29 3"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M3 23C5.5 19 8 18 10 20C11.5 21.5 10.5 24 8.5 24.5"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <circle cx="9.5" cy="9.5" r="1.6" fill="currentColor" />
    </svg>
  );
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
 * - صلبة دائماً 100% (opacity: 1) لمنع التداخل الشفاف بين البطاقات المتراكبة
 * - البطاقات غير القابلة للعب في يد اللاعب تُغمّق فقط بـ brightness(0.55) بدون opacity < 1 وبدون grayscale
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
  const isDimmedHandCard = size === 'hand' && isMyTurn && !playable;

  const dims =
    size === 'pile'
      ? 'h-[76px] w-[52px]'
      : 'h-[112px] w-[74px]';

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
        opacity: 1,
        filter: isDimmedHandCard ? 'brightness(0.55)' : 'none',
      }}
      className={[
        'relative shrink-0 select-none overflow-hidden rounded-[10px] bg-[#16082c] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300',
        dims,
        size === 'hand' && playable
          ? 'cursor-pointer ring-2 ring-[#FFE58F] shadow-[0_0_20px_rgba(255,212,96,0.78),0_10px_20px_rgba(0,0,0,0.68)] hover:-translate-y-1.5 active:scale-95'
          : size === 'hand'
            ? 'cursor-not-allowed ring-[1.5px] ring-[#F3D98B]/70 shadow-[0_8px_16px_rgba(0,0,0,0.68)]'
            : 'ring-[2px] ring-[#F6E2A5] shadow-[0_10px_22px_rgba(0,0,0,0.82)]',
      ].join(' ')}
    >
      {!imgFailed ? (
        <img
          src={spec.baseImage}
          alt={spec.labelAr}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="pointer-events-none h-full w-full object-fill"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center rounded-[10px] border-2 border-amber-300/80 bg-gradient-to-br ${fallbackBg}`}
        >
          <span className={`font-display font-black text-amber-200 ${size === 'pile' ? 'text-lg' : 'text-2xl'}`}>
            {spec.centerText}
          </span>
        </div>
      )}

      {!imgFailed && spec.needsOverlay && (
        <div className="pointer-events-none absolute inset-0">
          <span
            dir="ltr"
            style={glyphStyle}
            className={`absolute top-[6%] left-[10%] font-display font-black leading-none ${
              size === 'pile'
                ? spec.cornerText.length > 1
                  ? 'text-[7px]'
                  : 'text-[9px]'
                : spec.cornerText.length > 1
                  ? 'text-[11px]'
                  : 'text-[14px]'
            }`}
          >
            {spec.cornerText}
          </span>

          <span
            dir="ltr"
            style={glyphStyle}
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display font-black leading-none ${
              size === 'pile'
                ? spec.symbolType === 'number'
                  ? 'text-[22px]'
                  : 'text-[18px]'
                : spec.symbolType === 'number'
                  ? 'text-[40px]'
                  : spec.symbolType === 'draw2'
                    ? 'text-[28px]'
                    : 'text-[34px]'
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
              size === 'pile'
                ? spec.cornerText.length > 1
                  ? 'text-[6.5px]'
                  : 'text-[8px]'
                : spec.cornerText.length > 1
                  ? 'text-[10px]'
                  : 'text-[12.5px]'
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
 * مروحة بطاقات الخصم المقلوبة (Classic black/red/yellow UNO card backs)
 * موضوعة مباشرة أسفل صورة كل خصم وخلف شارة الاسم داخل الصف العلوي للطاولة المستطيلة.
 */
function OpponentMiniFan({ count }: { count: number }) {
  if (count <= 0) return <div className="h-[28px]" aria-hidden="true" />;
  const visibleCount = Math.min(count, 4);
  const cards = Array.from({ length: visibleCount });
  const mid = (visibleCount - 1) / 2;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative -mt-2.5 flex h-[44px] w-[86px] items-end justify-center"
    >
      {cards.map((_, idx) => {
        const rel = idx - mid;
        const angle = rel * 10;
        const tx = rel * 14;
        const ty = Math.abs(rel) * 2.5;
        return (
          <div
            key={idx}
            style={{
              transform: `translate(${tx}px, ${ty}px) rotate(${angle}deg)`,
              zIndex: idx + 1,
              transformOrigin: 'center bottom',
            }}
            className="absolute bottom-0 w-[29px] drop-shadow-[0_4px_7px_rgba(0,0,0,0.75)]"
          >
            <ClassicUnoCardBack className="aspect-[2/3] w-full rounded-[4px]" />
          </div>
        );
      })}
    </div>
  );
}

/**
 * بطاقة الخصم الملكية داخل الصف العلوي للطاولة المستطيلة:
 * - صورة دائرية متساوية داخل إطار ذهبي متوّج (أو الإطار المشتري المجهّز)
 * - درع عدد الأوراق (بنفسجي/ذهبي) في الأعلى يميناً + شارة المايك في الأسفل يميناً
 * - مروحة أوراق كلاسيكية أسفل الصورة + شارة الاسم بحد ذهبي أسفلها
 */
function OpponentPortrait({
  player,
  cardCount,
  isActiveTurn,
  unoCalled,
  isSpeaking,
  isMuted,
  isAuto = false,
  isForfeited,
  testId,
  timerSeconds,
  timerProgress,
  slotIndex,
  pinnedThrow,
  onSelect,
}: {
  player: RoomGameState['players'][number];
  cardCount: number;
  isActiveTurn: boolean;
  unoCalled: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isAuto?: boolean;
  isForfeited: boolean;
  testId: string;
  timerSeconds: number;
  timerProgress: number;
  slotIndex: number;
  pinnedThrow?: PinnedThrowState | null;
  onSelect?: () => void;
}) {
  const cardOverlay = (
    <>
      <PinnedThrowBadge
        pinned={pinnedThrow}
        size="sm"
        className="-left-2.5 top-1/2 -translate-y-1/2"
      />

      {/* درع عدد البطاقات (أعلى يمين) */}
      <div className="pointer-events-none absolute -right-2 -top-1 z-30 flex h-[24px] w-[22px] items-center justify-center">
        <img
          src={UNO_UI_V3_ASSETS.badgeShield}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain drop-shadow-md"
        />
        <span className="font-mono-num absolute inset-0 flex items-center justify-center pb-0.5 text-[9.5px] font-black text-white drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)]">
          {cardCount}
        </span>
      </div>

      {/* مؤشر المايك (أسفل يمين) */}
      <span
        aria-label={isSpeaking ? 'يتحدث الآن' : isMuted ? 'المايك مكتوم' : 'المايك مفتوح'}
        className="pointer-events-none absolute -bottom-1 -right-0.5 z-30 flex h-[19px] w-[19px] items-center justify-center rounded-full"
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

      {/* شارة أونو */}
      {unoCalled && (
        <span className="pointer-events-none absolute -left-2 -top-1 z-30 rounded-full border border-amber-200 bg-gradient-to-l from-rose-600 to-amber-500 px-1.5 py-0.5 text-[8px] font-black text-white shadow-lg">
          أونو!
        </span>
      )}
    </>
  );

  return (
    <GamePlayerAvatarCard
      uid={player.uid}
      displayName={player.displayName}
      avatarUrl={player.avatarUrl}
      avatarFrameId={player.avatarFrame}
      isTurn={isActiveTurn}
      turnProgress={isActiveTurn && !isAuto ? timerProgress : 1}
      isAuto={isAuto}
      isForfeited={isForfeited}
      isSpeaking={isSpeaking}
      size="sm"
      testId={testId}
      ariaLabel={`${player.displayName} — ${cardCount} بطاقات`}
      onClick={onSelect}
      avatarOverlay={cardOverlay}
      nameMaxWidthClass="max-w-[78px]"
      belowContent={
        <div className="flex flex-col items-center">
          <div className="-mt-1 scale-[0.82] origin-top">
            <OpponentMiniFan count={cardCount} />
          </div>
          {isForfeited && (
            <span className="-mt-2 text-[8.5px] font-bold text-rose-300">منسحب</span>
          )}
        </div>
      }
    />
  );
}

/**
 * الإطار المتوّج الخاص باللاعب (أنت) — متداخل بنعومة مع الزاوية السفلية اليسرى للإطار الذهبي للطاولة
 */
function SelfCrownPortrait({
  player,
  isActiveTurn,
  isSpeaking,
  isMuted,
  isAuto = false,
  unoCalled,
  timerSeconds,
  timerProgress,
  avatarFrameId,
  strictFrame = false,
  pinnedThrow,
  onSelect,
}: {
  player: RoomGameState['players'][number] | null;
  isActiveTurn: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isAuto?: boolean;
  unoCalled: boolean;
  timerSeconds: number;
  timerProgress: number;
  avatarFrameId?: string;
  strictFrame?: boolean;
  pinnedThrow?: PinnedThrowState | null;
  onSelect?: () => void;
}) {
  const name = player?.displayName || 'أنت';
  const resolvedFrameId = strictFrame ? avatarFrameId : avatarFrameId || player?.avatarFrame;

  return (
    <GamePlayerAvatarCard
      uid={player?.uid || 'self'}
      displayName={name}
      avatarUrl={player?.avatarUrl}
      avatarFrameId={resolvedFrameId}
      isSelf
      isTurn={isActiveTurn}
      turnProgress={isActiveTurn && !isAuto ? timerProgress : 1}
      isAuto={isAuto}
      isSpeaking={isSpeaking}
      size="md"
      testId="uno-podium-bottom"
      ariaLabel="عرض ملفك الشخصي"
      onClick={onSelect}
      nameMaxWidthClass="max-w-[82px]"
      avatarOverlay={
        <>
          <PinnedThrowBadge
            pinned={pinnedThrow}
            size="md"
            className="-right-2.5 top-1/2 -translate-y-1/2"
          />

          <span
            aria-label={isMuted ? 'المايك مكتوم' : 'المايك مفتوح'}
            className="pointer-events-none absolute -bottom-1 -right-0.5 z-30 flex h-[21px] w-[21px] items-center justify-center"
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
            <span className="pointer-events-none absolute -left-2 -top-1 z-30 rounded-full border border-amber-200 bg-gradient-to-l from-rose-600 to-amber-500 px-1.5 py-0.5 text-[8.5px] font-black text-white shadow-lg">
              أونو!
            </span>
          )}
        </>
      }
    />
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
  pinnedThrowsByUid = {},
  boardCoverId,
  onToggleMic,
  onOpenGifts,
  onSelectPlayer,
  onPerformAction,
  onSendMatchChat,
  onPlayAgain,
  onLeaveRoom,
}: UnoRoomProps) {
  const unoState = game.state as unknown as UnoMatchState;
  const activeBoardCover = useMemo(
    () => (boardCoverId ? findCosmeticItem(boardCoverId) : undefined),
    [boardCoverId]
  );
  const activeBoardImg =
    activeBoardCover?.category === 'uno_board' && activeBoardCover.imageUrl
      ? activeBoardCover.imageUrl
      : unoTableFeltBg;
  const activeBoardGradient =
    activeBoardCover?.category === 'uno_board' && activeBoardCover.wallpaperCss
      ? activeBoardCover.wallpaperCss
      : 'radial-gradient(ellipse 92% 76% at 50% 48%, #441e82 0%, #250d4d 60%, #160730 100%)';
  const isViewerForfeited = Boolean(game.forfeitedUids?.includes(currentUser.uid));
  const showResultModal = game.status === 'finished' || isViewerForfeited;
  const isTeamMatch = game.teamMode === 'teams';
  const winnerPlayerObj = game.winnerUid
    ? game.players.find((p) => p.uid === game.winnerUid) ?? null
    : null;
  const winningTeam =
    isTeamMatch && typeof winnerPlayerObj?.team === 'number' ? winnerPlayerObj.team : null;
  const viewerOutcomeObj = useMemo(() => {
    const src = isViewerForfeited && game.status !== 'finished'
      ? game.forfeitResults?.[currentUser.uid]
      : game.matchResult;
    return src?.outcomes?.find((o) => o.uid === currentUser.uid) ?? null;
  }, [isViewerForfeited, game.status, game.forfeitResults, game.matchResult, currentUser.uid]);
  const iWonUno =
    game.status === 'finished' &&
    (winningTeam !== null
      ? game.players.find((p) => p.uid === currentUser.uid)?.team === winningTeam
      : game.winnerUid === currentUser.uid);
  const myHand = useMemo(
    () => sortUnoHand(unoState.hands?.[currentUser.uid] ?? []),
    [unoState.hands, currentUser.uid]
  );
  const activeColor: UnoColor = unoState.activeColor ?? 'blue';
  const colorMeta = UNO_COLOR_META[activeColor];
  const direction: 1 | -1 = unoState.direction === -1 ? -1 : 1;
  const amInGame = !isSpectating && game.players.some((p) => p.uid === currentUser.uid);
  const isMyAuto = Boolean(amInGame && unoState.autoPlayByUid?.[currentUser.uid]);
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
  const [emojiPanelTab, setEmojiPanelTab] = useState<'emojis' | 'stickers'>('stickers');
  const [showChatStickers, setShowChatStickers] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [latestChatPreview, setLatestChatPreview] = useState<GameChatMessage | null>(null);
  const [flyingCards, setFlyingCards] = useState<FlyingDrawnCard[]>([]);
  const [newlyDrawnCardIds, setNewlyDrawnCardIds] = useState<Record<string, true>>({});
  const [drawPilePulse, setDrawPilePulse] = useState(false);
  const [drawPulseCount, setDrawPulseCount] = useState<{ id: number; count: number; isSelf: boolean } | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(
    game.status === 'playing' ? UNO_TURN_DURATION_SECONDS : 0
  );
  const [turnProgress, setTurnProgress] = useState(game.status === 'playing' ? 1 : 0);

  const drawPileRef = useRef<HTMLButtonElement | null>(null);
  const handFanRef = useRef<HTMLElement | null>(null);
  const podiumRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevGameIdRef = useRef<string | null>(null);
  const prevHandIdsRef = useRef<Set<string> | null>(null);
  const prevOpponentCountsRef = useRef<Record<string, number> | null>(null);
  const drawAnimTimersRef = useRef<number[]>([]);
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const chatInitGameRef = useRef<string | null>(null);
  const latestChatTimerRef = useRef<number | null>(null);
  const localEchoQueueRef = useRef<Array<{ key: string; at: number }>>([]);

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

  // اشتراك مع مدير الصوتيات المحلي + تشغيل موسيقى الغرفة بلطف بعد رسم الطاولة والأوراق
  useEffect(() => {
    const unsubscribe = unoAudioManager.subscribe(setAudioSnap);
    const startTimer = window.setTimeout(() => {
      unoAudioManager.preloadAll();
      if (game.status !== 'finished') {
        unoAudioManager.startBgm();
      }
    }, 200);
    return () => {
      window.clearTimeout(startTimer);
      unsubscribe();
      unoAudioManager.stopBgm();
      reactionTimersRef.current.forEach((t) => window.clearTimeout(t));
      reactionTimersRef.current = [];
      drawAnimTimersRef.current.forEach((t) => window.clearTimeout(t));
      drawAnimTimersRef.current = [];
      if (latestChatTimerRef.current) {
        window.clearTimeout(latestChatTimerRef.current);
        latestChatTimerRef.current = null;
      }
    };
  }, []);

  // مزامنة الملصقات والإيموجي على شاشة جميع اللاعبين + عرض آخر رسالة فقط فوق زر الدردشة
  useEffect(() => {
    if (chatInitGameRef.current !== game.id) {
      chatInitGameRef.current = game.id;
      seenChatIdsRef.current.clear();
      localEchoQueueRef.current = [];
      for (const m of matchChatMessages) {
        seenChatIdsRef.current.add(m.id);
      }
      setLatestChatPreview(null);
      return;
    }

    const now = Date.now();
    localEchoQueueRef.current = localEchoQueueRef.current.filter((e) => now - e.at < 8000);

    let newestMsg: GameChatMessage | null = null;
    for (const msg of matchChatMessages) {
      if (seenChatIdsRef.current.has(msg.id)) continue;
      seenChatIdsRef.current.add(msg.id);
      newestMsg = msg;

      const isSticker = Boolean(msg.stickerUrl);
      const isEmoji = !isSticker && isEmojiOnlyReaction(msg.text);
      if (isSticker || isEmoji) {
        const echoKey = isSticker ? `s:${msg.stickerUrl}` : `e:${msg.text.trim()}`;
        const echoIdx =
          msg.senderUid === currentUser.uid
            ? localEchoQueueRef.current.findIndex((e) => e.key === echoKey)
            : -1;
        if (echoIdx >= 0) {
          localEchoQueueRef.current.splice(echoIdx, 1);
        } else {
          const id = `rx_srv_${msg.id}`;
          const offsetX = Math.round((Math.random() - 0.5) * 140);
          setReactions((prev) => [
            ...prev.slice(-8),
            {
              id,
              emoji: isSticker ? 'ملصق' : msg.text.trim(),
              stickerUrl: msg.stickerUrl,
              senderName: msg.senderName,
              offsetX,
            },
          ]);
          const timer = window.setTimeout(() => {
            setReactions((prev) => prev.filter((r) => r.id !== id));
          }, isSticker ? 2400 : 1900);
          reactionTimersRef.current.push(timer);
        }
      }
    }

    if (newestMsg && !showChat) {
      setLatestChatPreview(newestMsg);
      if (latestChatTimerRef.current) window.clearTimeout(latestChatTimerRef.current);
      latestChatTimerRef.current = window.setTimeout(() => {
        setLatestChatPreview(null);
        latestChatTimerRef.current = null;
      }, 5000);
    }
  }, [matchChatMessages, game.id, currentUser.uid, showChat]);

  useEffect(() => {
    if (showChat) {
      setLatestChatPreview(null);
      if (latestChatTimerRef.current) {
        window.clearTimeout(latestChatTimerRef.current);
        latestChatTimerRef.current = null;
      }
    }
  }, [showChat]);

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
        game.currentTurnUid === currentUser.uid &&
        !isMyAuto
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
    localEchoQueueRef.current.push({ key: `e:${emoji.trim()}`, at: Date.now() });
    const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 140);
    setReactions((prev) => [
      ...prev.slice(-8),
      { id, emoji, senderName: currentUser.displayName, offsetX },
    ]);
    const timer = window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 1900);
    reactionTimersRef.current.push(timer);
    if (onSendMatchChat) {
      void onSendMatchChat(game.id, emoji);
    }
  };

  const handleSendSticker = (stickerUrl: string) => {
    setShowEmojis(false);
    setShowChatStickers(false);
    localEchoQueueRef.current.push({ key: `s:${stickerUrl}`, at: Date.now() });
    const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const offsetX = Math.round((Math.random() - 0.5) * 120);
    setReactions((prev) => [
      ...prev.slice(-8),
      { id, emoji: 'ملصق', stickerUrl, senderName: currentUser.displayName, offsetX },
    ]);
    const timer = window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2400);
    reactionTimersRef.current.push(timer);
    if (onSendMatchChat) {
      void onSendMatchChat(game.id, '', stickerUrl);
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

  // حركة طيران واضحة للأوراق المسحوبة من «كومة السحب» نحو يد اللاعب أو صورة الخصم
  useEffect(() => {
    const currentHandIds = new Set(myHand.map((c) => c.id));
    const currentOpponentCounts: Record<string, number> = {};
    for (const entry of opponentsList) {
      const uid = entry.player.uid;
      currentOpponentCounts[uid] =
        unoState.handCounts?.[uid] ?? unoState.hands?.[uid]?.length ?? 0;
    }

    // تهيئة أولية بدون تشغيل حركة على التوزيع الافتتاحي عند بدء الجولة
    if (prevGameIdRef.current !== game.id || !prevHandIdsRef.current || !prevOpponentCountsRef.current) {
      prevGameIdRef.current = game.id;
      prevHandIdsRef.current = currentHandIds;
      prevOpponentCountsRef.current = currentOpponentCounts;
      setFlyingCards([]);
      setNewlyDrawnCardIds({});
      return;
    }

    const prevHandIds = prevHandIdsRef.current;
    const prevOppCounts = prevOpponentCountsRef.current;
    prevHandIdsRef.current = currentHandIds;
    prevOpponentCountsRef.current = currentOpponentCounts;

    if (game.status !== 'playing') return;

    const addedCards = myHand.filter((c) => !prevHandIds.has(c.id));
    const isInitialBulkDeal = prevHandIds.size === 0 && addedCards.length >= 5;
    const selfDrawn = isInitialBulkDeal ? [] : addedCards.slice(0, 6);

    const oppDraws: Array<{ slot: 'left' | 'top' | 'right'; count: number }> = [];
    for (const entry of opponentsList) {
      const uid = entry.player.uid;
      const prevCount = prevOppCounts[uid] ?? 0;
      const nextCount = currentOpponentCounts[uid] ?? 0;
      const diff = nextCount - prevCount;
      if (prevCount > 0 && diff > 0 && diff <= 6) {
        oppDraws.push({ slot: entry.slot, count: Math.min(diff, 4) });
      }
    }

    if (selfDrawn.length === 0 && oppDraws.length === 0) return;

    const drawRect = drawPileRef.current?.getBoundingClientRect();
    if (!drawRect) return;
    const startX = drawRect.left + drawRect.width / 2;
    const startY = drawRect.top + drawRect.height * 0.42;

    const batch: FlyingDrawnCard[] = [];
    const nowStamp = Date.now();

    if (selfDrawn.length > 0) {
      const handRect = handFanRef.current?.getBoundingClientRect();
      const targetBaseX = handRect ? handRect.left + handRect.width / 2 : window.innerWidth / 2;
      const targetBaseY = handRect ? handRect.top + handRect.height * 0.44 : startY + 185;

      selfDrawn.forEach((card, i) => {
        const spread = (i - (selfDrawn.length - 1) / 2) * 32;
        batch.push({
          id: `fly_self_${card.id}_${nowStamp}_${i}`,
          startX,
          startY,
          dx: targetBaseX + spread - startX,
          dy: targetBaseY - startY,
          endRotate: (i - (selfDrawn.length - 1) / 2) * 7 - 3,
          isSelf: true,
          delayMs: i * 140,
          phase: 'start',
        });
      });

      setDrawPulseCount({ id: nowStamp, count: selfDrawn.length, isSelf: true });
      const badgeClearTimer = window.setTimeout(() => {
        setDrawPulseCount((prev) => (prev?.id === nowStamp ? null : prev));
      }, 980);
      drawAnimTimersRef.current.push(badgeClearTimer);

      // تمييز الأوراق الجديدة عند وصولها إلى اليد لفترة أوضح
      setNewlyDrawnCardIds((prev) => {
        const next = { ...prev };
        for (const c of selfDrawn) next[c.id] = true;
        return next;
      });
      const highlightClearTimer = window.setTimeout(() => {
        setNewlyDrawnCardIds((prev) => {
          const next = { ...prev };
          for (const c of selfDrawn) delete next[c.id];
          return next;
        });
      }, 1900 + selfDrawn.length * 140);
      drawAnimTimersRef.current.push(highlightClearTimer);
    }

    oppDraws.forEach(({ slot, count }) => {
      const podRect = podiumRefs.current[slot]?.getBoundingClientRect();
      if (!podRect) return;
      const targetX = podRect.left + podRect.width / 2;
      const targetY = podRect.top + podRect.height * 0.42;
      for (let i = 0; i < count; i++) {
        batch.push({
          id: `fly_opp_${slot}_${nowStamp}_${i}`,
          startX,
          startY,
          dx: targetX - startX + (i - (count - 1) / 2) * 12,
          dy: targetY - startY,
          endRotate: (i - (count - 1) / 2) * 14,
          isSelf: false,
          delayMs: i * 120,
          phase: 'start',
        });
      }
      if (selfDrawn.length === 0) {
        setDrawPulseCount({ id: nowStamp, count, isSelf: false });
        const oppBadgeTimer = window.setTimeout(() => {
          setDrawPulseCount((prev) => (prev?.id === nowStamp ? null : prev));
        }, 900);
        drawAnimTimersRef.current.push(oppBadgeTimer);
      }
    });

    if (batch.length === 0) return;

    setDrawPilePulse(true);
    const pulseTimer = window.setTimeout(() => setDrawPilePulse(false), 580);
    drawAnimTimersRef.current.push(pulseTimer);

    const spawnedIds = new Set(batch.map((b) => b.id));
    setFlyingCards((prev) => [...prev.slice(-10), ...batch]);

    const maxCleanupMs =
      Math.max(...batch.map((b) => b.delayMs + (b.isSelf ? 880 : 740))) + 140;
    const cleanupTimer = window.setTimeout(() => {
      setFlyingCards((prev) => prev.filter((fc) => !spawnedIds.has(fc.id)));
    }, maxCleanupMs);
    drawAnimTimersRef.current.push(cleanupTimer);
  }, [game.id, game.status, myHand, opponentsList, unoState.handCounts, unoState.hands]);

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
  const allGameAudioMuted = audioSnap.sfxMuted && audioSnap.bgmMuted;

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
      onClick={() => {
        if (isMyAuto && amInGame && !game.forfeitedUids?.includes(currentUser.uid)) {
          void runAction({ type: 'toggle_auto', enabled: false });
        }
      }}
      className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#0e051d] text-[#FFF8E7]"
    >
      {/* إطار الموبايل العمودي (Portrait 9:16 بدون تمرير أفقي) */}
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden overflow-x-hidden bg-[radial-gradient(ellipse_95%_65%_at_50%_40%,#3d1d73_0%,#1c0a3a_58%,#0f0420_100%)] shadow-[0_0_80px_rgba(124,58,237,0.32)]">
        {/* خلفية أونو الملكية المخملية */}
        <img
          src={activeBoardImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_70%_at_50%_42%,rgba(44,16,88,0.22)_0%,rgba(14,5,29,0.72)_100%)]"
        />
        {/* إضاءة محيطية ملكية ناعمة */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-10 h-80 bg-[radial-gradient(ellipse_78%_55%_at_50%_48%,rgba(251,191,36,0.14),transparent_72%)]"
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
            1) المحتوى الرئيسي: طاولة كاملة تأخذ المساحة العلوية + الإعدادات فوقها
               + المنافسون أعلى ويمين ويسار + كومة السحب في الزاوية
            ═══════════════════════════════════════════════════════════ */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-visible pt-[max(0.4rem,env(safe-area-inset-top))]">
          {/* التفاعلات الطائرة */}
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden">
            {reactions.map((rx) => (
              <div
                key={rx.id}
                style={{ transform: `translateX(${rx.offsetX}px)` }}
                className="animate-float-reaction absolute bottom-1/3 flex flex-col items-center"
              >
                {rx.stickerUrl ? (
                  <img
                    src={rx.stickerUrl}
                    alt="ملصق"
                    decoding="async"
                    className="h-20 w-20 object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)]"
                  />
                ) : (
                  <span className="text-4xl drop-shadow-lg">{rx.emoji}</span>
                )}
                <span className="rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  {rx.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* ═══ اللوحة المستطيلة تملأ كامل المساحة العلوية المتبقية ═══ */}
          <div
            data-testid="uno-board-surface"
            data-uno-cover={activeBoardCover?.id || 'default'}
            style={{ background: activeBoardGradient }}
            className="relative mx-2 flex min-h-0 flex-1 flex-col overflow-visible rounded-[20px] border-[2.5px] border-[#E7B74A] shadow-[0_0_26px_rgba(244,190,68,0.22),0_20px_42px_rgba(0,0,0,0.78)]"
          >
            {/* نسيج خلفية طاولة أونو المخملي مقصوص بنعومة داخل الإطار الذهبي */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[17px]">
              <img
                src={activeBoardImg}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                draggable={false}
                className="h-full w-full object-cover opacity-90"
              />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_85%_72%_at_50%_46%,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.48)_100%)]" />
            </div>
            {/* خط الإطار الذهبي الداخلي + الزخارف الملكية بالزوايا الأربع */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[4px] rounded-[15px] border border-[#F5CF6B]/45"
            />
            <RoyalCornerFlourish position="tl" />
            <RoyalCornerFlourish position="tr" />
            <RoyalCornerFlourish position="bl" />
            <RoyalCornerFlourish position="br" />

            {/* توهج قوسي خفيف في خلفية اللوحة */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-[34%] h-48 rounded-full bg-[radial-gradient(ellipse_65%_50%_at_50%_50%,rgba(244,190,68,0.14),transparent_72%)]"
            />

            {/* زر الإعدادات عائم مباشرة فوق الطاولة (أعلى اليسار) */}
            <button
              type="button"
              data-testid="uno-settings-btn"
              onClick={(e) => {
                e.stopPropagation();
                setShowSettings(true);
              }}
              aria-label="إعدادات الصوت واللعبة"
              className="absolute top-2.5 left-2.5 z-40 h-9 w-9 shrink-0 transition-transform active:scale-95 hover:brightness-110"
            >
              <img
                src={UNO_UI_V3_ASSETS.iconSettings}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
              />
            </button>

            {/* مقاعد المنافسين حول الطاولة: أعلى — يسار — يمين */}
            <section
              aria-label="الخصوم على الطاولة"
              data-testid="uno-opponents-arc"
              dir="ltr"
              className="pointer-events-none absolute inset-0 z-20"
            >
              {(() => {
                const topEntry = opponentsList.find((o) => o.slot === 'top');
                const leftEntry = opponentsList.find((o) => o.slot === 'left');
                const rightEntry = opponentsList.find((o) => o.slot === 'right');
                const isOneVsOne = opponentsList.length === 1;

                return (
                  <>
                    {/* المنافس العلوي (في الوسط بالأعلى) */}
                    {topEntry && (
                      <div
                        data-testid={isOneVsOne ? 'uno-seat-top-right' : 'uno-seat-top'}
                        ref={(el) => {
                          podiumRefs.current.top = el;
                        }}
                        className="pointer-events-auto absolute top-2 left-1/2 -translate-x-1/2"
                      >
                        <OpponentPortrait
                          player={topEntry.player}
                          cardCount={getPlayerCount(topEntry.player.uid)}
                          isActiveTurn={
                            game.currentTurnUid === topEntry.player.uid &&
                            game.status === 'playing'
                          }
                          unoCalled={Boolean(unoState.unoCalledBy?.[topEntry.player.uid])}
                          isSpeaking={isPlayerSpeaking(topEntry.player.uid)}
                          isMuted={isOpponentMuted(topEntry.player.uid)}
                          isAuto={Boolean(unoState.autoPlayByUid?.[topEntry.player.uid])}
                          isForfeited={Boolean(game.forfeitedUids?.includes(topEntry.player.uid))}
                          testId="uno-podium-top"
                          timerSeconds={turnSecondsLeft}
                          timerProgress={turnProgress}
                          slotIndex={1}
                          pinnedThrow={pinnedThrowsByUid[topEntry.player.uid] ?? null}
                          onSelect={
                            onSelectPlayer ? () => onSelectPlayer(topEntry.player) : undefined
                          }
                        />
                        {isTeamMatch && typeof topEntry.player.team === 'number' && (
                          <span
                            className={`pointer-events-none absolute -top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[8.5px] font-black shadow ${
                              topEntry.player.team === 1
                                ? 'border-amber-300/75 bg-amber-500/90 text-[#1d0b02]'
                                : 'border-sky-300/75 bg-sky-500/90 text-[#051829]'
                            }`}
                          >
                            فريق {topEntry.player.team}
                          </span>
                        )}
                      </div>
                    )}

                    {/* المنافس الأيسر */}
                    {leftEntry && (
                      <div
                        data-testid="uno-seat-left"
                        ref={(el) => {
                          podiumRefs.current.left = el;
                        }}
                        className="pointer-events-auto absolute left-1.5 top-[42%] -translate-y-1/2"
                      >
                        <OpponentPortrait
                          player={leftEntry.player}
                          cardCount={getPlayerCount(leftEntry.player.uid)}
                          isActiveTurn={
                            game.currentTurnUid === leftEntry.player.uid &&
                            game.status === 'playing'
                          }
                          unoCalled={Boolean(unoState.unoCalledBy?.[leftEntry.player.uid])}
                          isSpeaking={isPlayerSpeaking(leftEntry.player.uid)}
                          isMuted={isOpponentMuted(leftEntry.player.uid)}
                          isAuto={Boolean(unoState.autoPlayByUid?.[leftEntry.player.uid])}
                          isForfeited={Boolean(game.forfeitedUids?.includes(leftEntry.player.uid))}
                          testId="uno-podium-left"
                          timerSeconds={turnSecondsLeft}
                          timerProgress={turnProgress}
                          slotIndex={0}
                          pinnedThrow={pinnedThrowsByUid[leftEntry.player.uid] ?? null}
                          onSelect={
                            onSelectPlayer ? () => onSelectPlayer(leftEntry.player) : undefined
                          }
                        />
                        {isTeamMatch && typeof leftEntry.player.team === 'number' && (
                          <span
                            className={`pointer-events-none absolute -top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[8.5px] font-black shadow ${
                              leftEntry.player.team === 1
                                ? 'border-amber-300/75 bg-amber-500/90 text-[#1d0b02]'
                                : 'border-sky-300/75 bg-sky-500/90 text-[#051829]'
                            }`}
                          >
                            فريق {leftEntry.player.team}
                          </span>
                        )}
                      </div>
                    )}

                    {/* المنافس الأيمن */}
                    {rightEntry && (
                      <div
                        data-testid="uno-seat-right"
                        ref={(el) => {
                          podiumRefs.current.right = el;
                        }}
                        className="pointer-events-auto absolute right-1.5 top-[42%] -translate-y-1/2"
                      >
                        <OpponentPortrait
                          player={rightEntry.player}
                          cardCount={getPlayerCount(rightEntry.player.uid)}
                          isActiveTurn={
                            game.currentTurnUid === rightEntry.player.uid &&
                            game.status === 'playing'
                          }
                          unoCalled={Boolean(unoState.unoCalledBy?.[rightEntry.player.uid])}
                          isSpeaking={isPlayerSpeaking(rightEntry.player.uid)}
                          isMuted={isOpponentMuted(rightEntry.player.uid)}
                          isAuto={Boolean(unoState.autoPlayByUid?.[rightEntry.player.uid])}
                          isForfeited={Boolean(game.forfeitedUids?.includes(rightEntry.player.uid))}
                          testId="uno-podium-right"
                          timerSeconds={turnSecondsLeft}
                          timerProgress={turnProgress}
                          slotIndex={2}
                          pinnedThrow={pinnedThrowsByUid[rightEntry.player.uid] ?? null}
                          onSelect={
                            onSelectPlayer ? () => onSelectPlayer(rightEntry.player) : undefined
                          }
                        />
                        {isTeamMatch && typeof rightEntry.player.team === 'number' && (
                          <span
                            className={`pointer-events-none absolute -top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[8.5px] font-black shadow ${
                              rightEntry.player.team === 1
                                ? 'border-amber-300/75 bg-amber-500/90 text-[#1d0b02]'
                                : 'border-sky-300/75 bg-sky-500/90 text-[#051829]'
                            }`}
                          >
                            فريق {rightEntry.player.team}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </section>

            {/* وسط اللوحة: حلقة البوصلة والرمي + مؤشر اللون النشط */}
            <section
              aria-label="وسط الطاولة"
              data-testid="uno-center-arena"
              className="relative z-10 flex flex-1 flex-col items-center justify-center pt-10 pb-6"
            >
              <div className="relative flex h-[126px] w-[126px] shrink-0 items-center justify-center">
                {/* هالة اللون النشط */}
                <span
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(circle, ${colorMeta.glowRgba} 0%, transparent 72%)`,
                  }}
                  className="pointer-events-none absolute -inset-6 rounded-full opacity-95 blur-lg transition-colors duration-300"
                />

                {/* سهم الاتجاه العلوي */}
                <img
                  src={UNO_UI_V3_ASSETS.arrowRight}
                  alt={
                    direction === 1
                      ? 'اتجاه اللعب مع عقارب الساعة'
                      : 'اتجاه اللعب عكس عقارب الساعة'
                  }
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{
                    transform: direction === -1 ? 'scaleX(-1)' : 'scaleX(1)',
                  }}
                  className="pointer-events-none absolute -top-[18px] left-1/2 h-[22px] w-[104px] -translate-x-1/2 object-contain drop-shadow-[0_0_10px_rgba(255,214,102,0.82)] transition-transform duration-500"
                />

                {/* سهم الاتجاه السفلي */}
                <img
                  src={UNO_UI_V3_ASSETS.arrowLeft}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{
                    transform: direction === -1 ? 'scaleX(-1)' : 'scaleX(1)',
                  }}
                  className="pointer-events-none absolute -bottom-[18px] left-1/2 h-[22px] w-[104px] -translate-x-1/2 object-contain drop-shadow-[0_0_10px_rgba(255,214,102,0.82)] transition-transform duration-500"
                />

                {/* حلقة الألوان الرباعية / البوصلة */}
                <img
                  src={UNO_UI_V3_ASSETS.colorRing}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="pointer-events-none relative h-[118px] w-[118px] object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.72)]"
                />

                {/* البطاقة العليا داخل الحلقة */}
                <div className="absolute flex items-center justify-center">
                  {unoState.topCard ? (
                    <RoyalUnoCard
                      card={unoState.topCard}
                      playable={false}
                      isMyTurn={false}
                      size="pile"
                      disabled
                    />
                  ) : (
                    <div className="h-[76px] w-[52px] overflow-hidden rounded-[8px] shadow-xl">
                      <ClassicUnoCardBack className="h-full w-full" />
                    </div>
                  )}
                </div>
              </div>

              {/* مؤشر اللون النشط أسفل الوسط */}
              <div
                data-testid="uno-active-color-indicator"
                className="mt-6 flex h-[30px] items-center gap-2 rounded-full border border-[#E7B74A]/45 bg-[#120624]/92 px-5 shadow-lg backdrop-blur-md"
                style={{ boxShadow: `0 0 14px ${colorMeta.glowRgba}` }}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: colorMeta.hex, borderColor: colorMeta.borderHex }}
                  className="h-3 w-3 rounded-full border"
                />
                <span className="text-[11.5px] font-extrabold text-amber-50 whitespace-nowrap">
                  اللون: {colorMeta.labelAr}
                </span>
              </div>
            </section>

            {/* كومة السحب في الزاوية السفلية اليمنى للطاولة */}
            <div className="pointer-events-auto absolute bottom-3 right-3 z-30 flex flex-col items-center">
              {drawPulseCount && (
                <span
                  key={drawPulseCount.id}
                  aria-hidden="true"
                  className="anim-uno-draw-badge pointer-events-none absolute -top-2 left-1/2 z-40 rounded-full border border-[#FFF1BD] bg-gradient-to-b from-[#FFE685] to-[#D98A14] px-2.5 py-0.5 font-mono-num text-[12px] font-black text-[#2a1201] shadow-[0_0_18px_rgba(255,212,96,0.95)] whitespace-nowrap"
                >
                  +{drawPulseCount.count}
                </span>
              )}

              <button
                ref={drawPileRef}
                type="button"
                data-testid="uno-draw-pile-btn"
                disabled={!isMyTurn || busy || unoState.phase === 'drawn_playable'}
                onClick={() => void runAction({ type: 'draw_card' })}
                aria-label={`سحب بطاقة (${unoState.drawPileCount ?? 0} متبقية)`}
                className={`group relative flex shrink-0 flex-col items-center transition-transform duration-200 ${
                  drawPilePulse
                    ? 'scale-105 -translate-y-1 drop-shadow-[0_0_24px_rgba(255,215,90,0.95)]'
                    : isMyTurn && unoState.phase !== 'drawn_playable'
                      ? 'cursor-pointer hover:scale-105 active:scale-95'
                      : 'cursor-default'
                }`}
              >
                <div className="relative h-[94px] w-[62px]">
                  {isMyTurn && unoState.phase !== 'drawn_playable' && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2 rounded-2xl bg-amber-300/24 blur-md"
                    />
                  )}
                  {drawPilePulse && (
                    <span
                      aria-hidden="true"
                      className="anim-uno-draw-ring pointer-events-none absolute -inset-1 rounded-[12px] border-2 border-[#FFE58F] shadow-[0_0_20px_rgba(255,215,90,0.9)]"
                    />
                  )}
                  {/* حواف الورق المكدس ثلاثي الأبعاد */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-[2px] bottom-0 top-[11px] rounded-[7px] border border-[#b99b70] bg-gradient-to-b from-[#efe7d9] via-[#d7cbb9] to-[#a79782] shadow-[0_10px_18px_rgba(0,0,0,0.82)]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-[1px] bottom-[3.5px] top-[7.5px] rounded-[7px] border border-[#ccbca2] bg-gradient-to-b from-[#f6efe4] to-[#cec1ae]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-[0.5px] bottom-[6.5px] top-[3.5px] rounded-[7px] border border-[#dfd2bc] bg-gradient-to-b from-[#fbf7ef] to-[#dcd0bd]"
                  />
                  {/* الورقة العلوية */}
                  <div className="absolute inset-x-0 top-0 bottom-[9px] overflow-hidden rounded-[7px] shadow-[0_4px_10px_rgba(0,0,0,0.65)]">
                    <ClassicUnoCardBack className="h-full w-full" />
                  </div>
                  {/* شارة العدد المتبقي */}
                  <span className="font-mono-num absolute -bottom-1 left-1/2 z-10 min-w-[30px] -translate-x-1/2 rounded-full border border-[#E7B74A]/85 bg-[#120624]/96 px-1.5 py-0.5 text-center text-[10px] font-black text-amber-50 shadow-lg">
                    {unoState.drawPileCount ?? 0}
                  </span>
                </div>
                <span className="mt-1.5 rounded-full border border-[#E7B74A]/55 bg-[#120624]/92 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-100 shadow-sm whitespace-nowrap">
                  سحب
                </span>
              </button>
            </div>
          </div>

          {/* رسالة الخطأ الموقتة */}
          {feedbackError && (
            <div
              role="alert"
              className="pointer-events-none absolute top-[54%] left-1/2 z-50 -translate-x-1/2 rounded-full border border-rose-400/50 bg-rose-950/94 px-3.5 py-1 text-[11px] font-bold text-rose-100 shadow-lg whitespace-nowrap"
            >
              {feedbackError}
            </div>
          )}

          {/* ═══ صف اللاعب (أنت) + أزرار الدردشة والمايك والإيموجي + زرّي أونو وسحب ═══ */}
          <div
            dir="ltr"
            onClick={(e) => e.stopPropagation()}
            className="relative z-30 -mt-3 flex shrink-0 items-center justify-between gap-1.5 px-2"
          >
            <div className="flex shrink-0 items-center gap-1.5">
              <SelfCrownPortrait
                player={seats.bottom}
                isActiveTurn={Boolean(
                  seats.bottom &&
                    game.currentTurnUid === seats.bottom.uid &&
                    game.status === 'playing'
                )}
                isSpeaking={isPlayerSpeaking(seats.bottom?.uid)}
                isMuted={isLocalMicMuted}
                isAuto={isMyAuto}
                unoCalled={Boolean(seats.bottom && unoState.unoCalledBy?.[seats.bottom.uid])}
                timerSeconds={turnSecondsLeft}
                timerProgress={turnProgress}
                avatarFrameId={currentUser.equippedAvatarFrame}
                strictFrame
                pinnedThrow={
                  seats.bottom?.uid ? pinnedThrowsByUid[seats.bottom.uid] ?? null : null
                }
                onSelect={
                  onSelectPlayer && seats.bottom
                    ? () => onSelectPlayer(seats.bottom!)
                    : undefined
                }
              />

              {/* أزرار الدردشة والمايك والإيموجي بجانب صورة اللاعب */}
              <div dir="ltr" className="flex items-center gap-1 pt-2">
                <div className="relative">
                  {latestChatPreview && !showChat && (
                    <div
                      key={latestChatPreview.id}
                      data-testid="uno-latest-chat-pill"
                      dir="rtl"
                      className="anim-chat-pill-in pointer-events-none absolute bottom-[44px] left-0 z-40 flex max-w-[190px] items-center gap-1.5 rounded-xl border border-amber-300/60 bg-[#1a0a36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.78)]"
                    >
                      <span className="shrink-0 text-amber-300">{latestChatPreview.senderName}:</span>
                      {latestChatPreview.stickerUrl ? (
                        <img
                          src={latestChatPreview.stickerUrl}
                          alt="ملصق"
                          className="h-5 w-5 shrink-0 object-contain"
                        />
                      ) : (
                        <span className="truncate">{latestChatPreview.text}</span>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="uno-dock-chat-btn"
                    onClick={() => {
                      setShowEmojis(false);
                      setShowChat((v) => !v);
                    }}
                    aria-label="فتح الدردشة والهدايا"
                    className="flex h-[38px] w-[38px] shrink-0 items-center justify-center transition-transform active:scale-95 hover:brightness-110"
                  >
                    <img
                      src={UNO_UI_V4_DOCK.chat}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
                    />
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="uno-dock-mic-btn"
                  onClick={() => onToggleMic?.()}
                  aria-label={isLocalMicMuted ? 'تشغيل المايك' : 'كتم المايك'}
                  className="relative flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 hover:brightness-110"
                >
                  {isLocalMicMuted ? (
                    <img
                      src={UNO_UI_V4_DOCK.micOff}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
                    />
                  ) : (
                    <span className="flex h-[35px] w-[35px] items-center justify-center rounded-full border-[2.5px] border-[#F2C34E] bg-gradient-to-b from-[#6d28d9] via-[#4c1d95] to-[#2e1065] shadow-[0_0_16px_rgba(52,211,153,0.75),0_6px_12px_rgba(0,0,0,0.72)]">
                      <Mic className="h-4 w-4 text-emerald-300 drop-shadow" aria-hidden="true" />
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="uno-dock-emoji-btn"
                  onClick={() => {
                    setShowChat(false);
                    setShowEmojis((v) => !v);
                  }}
                  aria-label="تفاعلات سريعة"
                  className="flex h-[38px] w-[38px] shrink-0 items-center justify-center transition-transform active:scale-95 hover:brightness-110"
                >
                  <img
                    src={UNO_UI_V4_DOCK.emoji}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
                  />
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-end gap-1.5 pt-2">
              {catchableOpponent ? (
                <button
                  type="button"
                  data-testid="uno-catch-btn"
                  disabled={busy}
                  onClick={() =>
                    void runAction({ type: 'catch_uno', targetUid: catchableOpponent.uid })
                  }
                  className="flex h-[40px] flex-1 max-w-[128px] items-center justify-center rounded-[12px] border-2 border-rose-200 bg-gradient-to-b from-rose-500 to-red-700 px-2 text-[11px] font-black text-white shadow-[0_0_20px_rgba(244,63,94,0.65)] transition-transform active:scale-95"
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
                  className={`relative flex h-[40px] flex-1 max-w-[82px] min-w-[54px] items-center justify-center rounded-[12px] border-[2px] border-[#FFF1BD] bg-gradient-to-b from-[#FFE685] via-[#F2BA3B] to-[#C88414] px-2 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75),0_6px_14px_rgba(0,0,0,0.55)] transition-all active:scale-95 ${
                    canCallUno
                      ? 'cursor-pointer brightness-110 shadow-[0_0_20px_rgba(255,212,96,0.85),0_6px_14px_rgba(0,0,0,0.55)]'
                      : 'cursor-not-allowed brightness-95'
                  }`}
                >
                  <span className="font-display text-[14.5px] font-black text-[#2a1201] drop-shadow-[0_1px_0_rgba(255,248,210,0.5)] whitespace-nowrap">
                    أونو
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
                className={`relative flex h-[40px] flex-1 max-w-[86px] min-w-[58px] items-center justify-center gap-1 rounded-[12px] border-[2px] border-[#FFF1BD] bg-gradient-to-b from-[#FFE685] via-[#F2BA3B] to-[#C88414] px-2 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.75),0_6px_14px_rgba(0,0,0,0.55)] transition-all active:scale-95 ${
                  isMyTurn
                    ? 'cursor-pointer hover:brightness-105'
                    : 'cursor-not-allowed brightness-80'
                }`}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#2a1201]" aria-hidden="true" />
                ) : (
                  <>
                    <Layers className="h-3.5 w-3.5 shrink-0 text-[#5c3008]" aria-hidden="true" />
                    <span className="font-display text-[14px] font-black text-[#2a1201] drop-shadow-[0_1px_0_rgba(255,248,210,0.5)] whitespace-nowrap">
                      {unoState.phase === 'drawn_playable' ? 'مرّر' : 'سحب'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ═══ يد اللاعب الطافية فوق أرضية بنفسجية عاكسة ناعمة ═══ */}
          <section
            ref={handFanRef}
            aria-label="أوراقك في اليد"
            data-testid="uno-hand-fan"
            dir="rtl"
            className="relative z-20 mt-auto flex h-[142px] w-full shrink-0 items-end justify-center overflow-visible px-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            {/* انعكاس أرضية الطاولة البنفسجية أسفل البطاقات */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[72px] bg-[radial-gradient(ellipse_90%_80%_at_50%_100%,rgba(168,85,247,0.34),rgba(59,17,112,0.42)_48%,transparent_80%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-[18px] h-[2px] rounded-full bg-gradient-to-r from-transparent via-fuchsia-300/35 to-transparent"
            />

            {myHand.length === 0 ? (
              <div className="relative z-10 flex h-full items-center justify-center text-xs font-semibold text-purple-200/75">
                {isSpectating ? 'أنت تشاهد هذه المباراة الآن' : 'لا توجد أوراق في يدك'}
              </div>
            ) : (
              <div className="relative z-10 mx-auto flex h-full w-full items-end justify-center pb-1">
                {myHand.map((card, idx) => {
                  const total = myHand.length;
                  const mid = (total - 1) / 2;
                  const rel = idx - mid;
                  const angle =
                    total <= 1
                      ? 0
                      : Math.max(-13, Math.min(13, -rel * (total > 7 ? 2.1 : 3.2)));
                  const arcDropY = Math.abs(rel) * (total > 7 ? 1.6 : 2.4);
                  const playable = canPlayCardInTurn(card, unoState, isMyTurn);
                  const isNewlyDrawn = Boolean(newlyDrawnCardIds[card.id]);
                  const playableLiftY = isNewlyDrawn ? -26 : playable ? -14 : 0;
                  const stepPx =
                    total <= 1
                      ? 74
                      : Math.max(20, Math.min(54, Math.floor((340 - 74) / (total - 1))));
                  const overlapPx = idx === 0 ? 0 : stepPx - 74;

                  return (
                    <div
                      key={card.id}
                      data-newly-drawn={isNewlyDrawn ? 'true' : undefined}
                      style={{
                        marginInlineStart: `${overlapPx}px`,
                        transform: `translateY(${arcDropY + playableLiftY}px) rotate(${angle}deg) scale(${isNewlyDrawn ? 1.07 : 1})`,
                        zIndex: isNewlyDrawn ? 45 : idx + 1,
                        transformOrigin: 'center bottom',
                      }}
                      className={`shrink-0 transition-transform duration-300 ${
                        isNewlyDrawn
                          ? 'rounded-[12px] shadow-[0_0_26px_rgba(255,220,102,0.95)] ring-2 ring-[#FFE58F]'
                          : ''
                      }`}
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
        </main>

        {/* لوحة التفاعلات والملصقات المملوكة فوق أزرار الصورة */}
        {showEmojis && (
          <div
            role="dialog"
            aria-label="اختر تفاعلاً أو ملصقاً"
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-[198px] left-2.5 z-40 w-[min(92vw,300px)] rounded-2xl border border-[#E7B74A]/60 bg-[#1b0d38]/98 p-2 shadow-2xl"
          >
            <div className="mb-2 flex items-center gap-1 rounded-xl bg-black/35 p-1">
              <button
                type="button"
                onClick={() => setEmojiPanelTab('stickers')}
                className={`flex-1 rounded-lg py-1 text-[11px] font-bold transition-colors ${
                  emojiPanelTab === 'stickers'
                    ? 'bg-amber-400 text-[#1a0d2e]'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                ملصقاتي
              </button>
              <button
                type="button"
                onClick={() => setEmojiPanelTab('emojis')}
                className={`flex-1 rounded-lg py-1 text-[11px] font-bold transition-colors ${
                  emojiPanelTab === 'emojis'
                    ? 'bg-amber-400 text-[#1a0d2e]'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                إيموجي
              </button>
            </div>
            {emojiPanelTab === 'emojis' ? (
              <div className="flex items-center justify-around py-1">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleSendReaction(em)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-xl transition-transform hover:scale-110 active:scale-95"
                  >
                    {em}
                  </button>
                ))}
              </div>
            ) : (
              <GameStickerPicker
                currentUser={currentUser}
                onSelectSticker={handleSendSticker}
              />
            )}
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
                  aria-checked={!allGameAudioMuted}
                  data-testid="uno-settings-mute-all"
                  onClick={handleQuickSoundToggle}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 py-2.5 text-right"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    {allGameAudioMuted ? (
                      <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    )}
                    <span>كتم جميع أصوات اللعبة</span>
                  </span>
                  <span
                    className={`text-xs font-extrabold ${
                      allGameAudioMuted ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {allGameAudioMuted ? 'مكتوم' : 'مفعّل'}
                  </span>
                </button>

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

              <button
                type="button"
                data-testid="uno-settings-leave-btn"
                onClick={() => {
                  setShowSettings(false);
                  onLeaveRoom();
                }}
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/50 bg-gradient-to-b from-rose-600/90 to-rose-800/95 px-4 text-xs font-black text-white shadow-lg transition-transform active:scale-95"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>مغادرة اللعبة</span>
              </button>

              <p className="mt-3 rounded-xl border border-amber-300/20 bg-[#1a0d36] p-2.5 text-[10.5px] leading-relaxed text-purple-200/85">
                تنخفض الموسيقى الخلفية تلقائياً أثناء تحدث أي لاعب عبر قناة Agora، وتعمل المؤثرات الصوتية محلياً دون استهلاك شبكة الصوت.
              </p>
            </div>
          </div>
        )}

        {/* درج الدردشة والردود السريعة والهدايا داخل الغرفة */}
        {showChat && (
          <div
            role="dialog"
            aria-label="دردشة المباراة"
            className="absolute inset-x-0 bottom-0 z-50 flex max-h-[60dvh] flex-col rounded-t-3xl border-t border-amber-300/45 bg-[#170b33]/98 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="font-display text-xs font-extrabold text-amber-200">دردشة أونو</h2>
              <div className="flex items-center gap-2">
                {onOpenGifts && (
                  <button
                    type="button"
                    data-testid="uno-dock-gift-btn"
                    onClick={() => {
                      setShowChat(false);
                      onOpenGifts();
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-amber-300/45 bg-amber-500/20 px-2.5 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/30"
                  >
                    <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>هدية</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="إغلاق الدردشة"
                  onClick={() => setShowChat(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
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
                    {msg.stickerUrl ? (
                      <img
                        src={msg.stickerUrl}
                        alt="ملصق"
                        loading="lazy"
                        decoding="async"
                        className="mt-1 h-20 w-20 object-contain"
                      />
                    ) : (
                      <span>{msg.text}</span>
                    )}
                  </div>
                ))
              )}
            </div>
            {/* صف الردود السريعة */}
            <div className="flex items-center gap-2 border-t border-white/10 px-3 pt-2">
              {QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handleQuickPhrase(phrase)}
                  className="rounded-full border border-amber-300/30 bg-white/[0.06] px-3 py-1 text-[10.5px] font-extrabold text-amber-200 hover:bg-amber-400/20 whitespace-nowrap"
                >
                  {phrase}
                </button>
              ))}
            </div>
            {showChatStickers && (
              <div className="px-3 pt-2">
                <GameStickerPicker
                  currentUser={currentUser}
                  onSelectSticker={handleSendSticker}
                />
              </div>
            )}
            {onSendMatchChat && (
              <form
                onSubmit={handleChatSubmit}
                className="flex items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              >
                <button
                  type="button"
                  onClick={() => setShowChatStickers((prev) => !prev)}
                  aria-label="ملصقاتي"
                  data-testid="uno-chat-stickers-toggle"
                  className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border text-base transition-colors ${
                    showChatStickers
                      ? 'border-amber-400 bg-amber-400/25 text-amber-200'
                      : 'border-amber-300/25 bg-[#0c051c] text-amber-200 hover:bg-white/10'
                  }`}
                >
                  😊
                </button>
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

        {/* شاشة الفوز والترتيب والانسحاب الملكية */}
        {showResultModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="نتيجة مباراة أونو"
            data-testid="uno-victory-modal"
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-[360px] rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#331964] via-[#1c0c3b] to-[#0f0622] p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
              <div
                className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border shadow-[0_0_24px_rgba(251,191,36,0.45)] ${
                  isViewerForfeited && !iWonUno
                    ? 'border-rose-300/60 bg-rose-500/20 text-rose-300'
                    : iWonUno
                      ? 'border-amber-200/60 bg-amber-400/20 text-amber-300'
                      : 'border-violet-300/50 bg-violet-500/20 text-violet-200'
                }`}
              >
                <Trophy className="h-8 w-8" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-lg font-extrabold text-amber-200">
                {isViewerForfeited && !iWonUno
                  ? 'انسحبت من الجولة (خسارة)'
                  : iWonUno
                    ? winningTeam !== null
                      ? `مبروك! فاز فريقك (فريق ${winningTeam})`
                      : 'مبروك! فزت بالمباراة'
                    : game.status === 'finished'
                      ? winningTeam !== null
                        ? `انتهت الجولة — فاز فريق ${winningTeam}`
                        : 'حظاً أوفر في الجولة القادمة'
                      : 'انتهت جولتك'}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-purple-200/90">
                {game.status === 'finished' ? (
                  <>
                    الفائز: <strong className="text-amber-300">{game.winnerName || '—'}</strong>
                    {winningTeam !== null && (
                      <span className="mr-1 text-sky-200">(فريق {winningTeam})</span>
                    )}
                  </>
                ) : (
                  'يستمر باقي اللاعبين في إكمال هذه الجولة.'
                )}
              </p>
              {viewerOutcomeObj && (
                <p className="mt-1.5 rounded-xl border border-amber-300/25 bg-black/25 px-3 py-1 text-[11px] font-bold text-amber-200">
                  {viewerOutcomeObj.coinsDelta > 0
                    ? `المكافأة: +${viewerOutcomeObj.coinsDelta.toLocaleString('en-US')} ${viewerOutcomeObj.currency === 'gems' ? 'جوهرة' : 'ذهب'}`
                    : viewerOutcomeObj.message}
                </p>
              )}

              {isTeamMatch ? (() => {
                const team1 = rankedForVictory.filter((p) => (p.team ?? ((game.players.indexOf(p) % 2) + 1)) === 1);
                const team2 = rankedForVictory.filter((p) => (p.team ?? ((game.players.indexOf(p) % 2) + 1)) === 2);
                const team1Won = game.status === 'finished' && winningTeam === 1;
                const team2Won = game.status === 'finished' && winningTeam === 2;
                const renderTeamCard = (teamNum: 1 | 2, members: typeof rankedForVictory, isWinnerTeam: boolean) => {
                  const isDecided = game.status === 'finished' && winningTeam !== null;
                  const isLoserTeam = isDecided && !isWinnerTeam;
                  return (
                    <div
                      key={`team-${teamNum}`}
                      data-testid={`uno-team-${teamNum}-result`}
                      className={`relative flex min-w-0 flex-1 flex-col items-center rounded-2xl border p-2.5 text-center transition-all ${
                        isWinnerTeam
                          ? 'border-amber-300/80 bg-gradient-to-b from-amber-500/25 via-emerald-900/35 to-[#160a2f] shadow-[0_0_24px_rgba(251,191,36,0.3)] ring-1 ring-amber-300/40'
                          : isLoserTeam
                            ? 'border-rose-400/35 bg-gradient-to-b from-rose-950/45 via-[#180a2b] to-[#0f061f] opacity-85'
                            : teamNum === 1
                              ? 'border-amber-300/40 bg-amber-500/10'
                              : 'border-sky-300/40 bg-sky-500/10'
                      }`}
                    >
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                          isWinnerTeam
                            ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-[#281302] shadow'
                            : isLoserTeam
                              ? 'bg-rose-500/25 text-rose-200 border border-rose-400/35'
                              : teamNum === 1
                                ? 'bg-amber-400/20 text-amber-200'
                                : 'bg-sky-400/20 text-sky-200'
                        }`}
                      >
                        {isWinnerTeam && <Crown className="h-3 w-3" aria-hidden="true" />}
                        {isWinnerTeam ? 'الفريق الفائز' : isLoserTeam ? 'الفريق الخاسر' : `فريق ${teamNum}`}
                      </span>
                      <p className="mt-1 text-[10px] font-bold text-white/75">فريق {teamNum}</p>
                      <div className="mt-2 flex w-full flex-col gap-1.5">
                        {members.map((p) => {
                          const isForf = Boolean(game.forfeitedUids?.includes(p.uid));
                          const count = getPlayerCount(p.uid);
                          return (
                            <div
                              key={p.uid}
                              className="flex flex-col items-center rounded-xl border border-white/10 bg-black/25 px-1.5 py-1.5"
                            >
                              <div className="relative">
                                <img
                                  src={p.avatarUrl || '/assets/games-hub/ui/logo_sawtna.webp'}
                                  alt={p.displayName}
                                  className={`h-9 w-9 rounded-full border-2 object-cover ${
                                    isWinnerTeam
                                      ? 'border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.5)]'
                                      : isLoserTeam
                                        ? 'border-rose-400/45 grayscale-[30%]'
                                        : 'border-white/30'
                                  }`}
                                />
                                {isWinnerTeam && (
                                  <Crown
                                    className="absolute -top-2.5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 text-amber-300 drop-shadow"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <span className="mt-1 w-full truncate text-[10.5px] font-extrabold text-white">
                                {p.displayName}
                              </span>
                              <span className="font-mono-num text-[9px] text-purple-200/90">
                                {isForf ? 'منسحب' : isWinnerTeam ? 'فائز ✓' : `${count} بطاقة`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                };

                return (
                  <div
                    data-testid="uno-team-vs-result"
                    className="relative mt-4 flex items-stretch gap-2"
                  >
                    {renderTeamCard(1, team1, team1Won)}
                    <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-b from-[#3b156e] via-[#220a45] to-[#120429] shadow-[0_0_24px_rgba(251,191,36,0.65)]">
                      <Swords className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <span className="font-mono-num -mt-0.5 text-[9px] font-black tracking-tight text-amber-200">
                        VS
                      </span>
                    </div>
                    {renderTeamCard(2, team2, team2Won)}
                  </div>
                );
              })() : (
                <div className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#120729]/80">
                  {rankedForVictory.map((p, idx) => {
                    const isForf = Boolean(game.forfeitedUids?.includes(p.uid));
                    const isWin =
                      game.status === 'finished' &&
                      (winningTeam !== null ? p.team === winningTeam : game.winnerUid === p.uid);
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
                          {isForf ? 'منسحب' : isWin ? 'فائز ✓' : `${count} بطاقة`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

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
        {/* طبقة الأوراق الطائرة بقوس واضح ومضيء من كومة السحب إلى اليد أو الخصم */}
        {flyingCards.length > 0 && (
          <div
            aria-hidden="true"
            data-testid="uno-flying-cards-layer"
            className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
          >
            {flyingCards.map((fc) => (
              <div
                key={fc.id}
                style={{
                  left: `${fc.startX}px`,
                  top: `${fc.startY}px`,
                  ['--uno-dx' as string]: `${fc.dx}px`,
                  ['--uno-dy' as string]: `${fc.dy}px`,
                  ['--uno-rot' as string]: `${fc.endRotate}deg`,
                  animationDelay: `${fc.delayMs}ms`,
                }}
                className={`fixed opacity-0 ${
                  fc.isSelf ? 'anim-uno-draw-self' : 'anim-uno-draw-opp'
                }`}
              >
                <div
                  className={
                    fc.isSelf
                      ? 'relative h-[96px] w-[64px] rounded-[9px] ring-2 ring-[#FFE58F] shadow-[0_0_28px_rgba(255,214,96,0.95),0_18px_32px_rgba(0,0,0,0.85)]'
                      : 'relative h-[62px] w-[42px] rounded-[6px] ring-1 ring-[#FFE58F]/90 shadow-[0_0_20px_rgba(255,214,96,0.85),0_10px_20px_rgba(0,0,0,0.78)]'
                  }
                >
                  <ClassicUnoCardBack className="h-full w-full" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
