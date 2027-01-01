/**
 * محرك لعبة «أونو • صوتنا» (UNO • Sawtna Game Engine)
 * طبقة منطق مستقلة بالكامل عن واجهة المستخدم وعن طبقة الصوتيات.
 * تحتوي على قواعد المطابقة، الأدوار، البطاقات الخاصة (+2 / +4 / تخطي / عكس / جوكر)،
 * اختيار اللون، وعقوبة نسيان قول «أونو!».
 */

export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';
export type UnoValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoValue | string;
}

export interface UnoMatchState {
  hands?: Record<string, UnoCard[]>;
  handCounts?: Record<string, number>;
  drawPileCount?: number;
  topCard?: UnoCard | null;
  activeColor?: UnoColor;
  direction?: 1 | -1;
  phase?: 'play_or_draw' | 'drawn_playable';
  drawnCardId?: string | null;
  unoCalledBy?: Record<string, boolean>;
  autoPlayByUid?: Record<string, boolean>;
  lastEvent?: string;
  turnStartsAt?: number;
  turnDurationMs?: number;
  turnDeadlineAt?: number;
}

export interface UnoPlayerSummary {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  seat: number;
  isMuted?: boolean;
  isSpeaking?: boolean;
  isBot?: boolean;
  isForfeited?: boolean;
}

export const UNO_COLORS: readonly UnoColor[] = ['red', 'yellow', 'green', 'blue'] as const;

export const UNO_TURN_DURATION_SECONDS = 25;

/**
 * يحسب القيم الزمنية الموحّدة لمؤقت الدور بالاعتماد على توقيت السيرفر (أو مدة احتياطية آمنة
 * عند بدء الجولة قبل وصول أول تحديث زمني حتى لا يعلق العدّاد أبداً عند 0 ث).
 */
export function computeUnoTurnTimerState(params: {
  status: string;
  turnStartsAt?: number;
  turnDurationMs?: number;
  turnDeadlineAt?: number;
  serverRefNow?: number;
  elapsedLocalMs: number;
}): { secondsLeft: number; progress: number } {
  if (params.status !== 'playing') {
    return { secondsLeft: 0, progress: 0 };
  }
  const fallbackMs = UNO_TURN_DURATION_SECONDS * 1000;
  const durationMs =
    params.turnDurationMs && params.turnDurationMs >= 1000
      ? params.turnDurationMs
      : fallbackMs;

  if (params.turnDeadlineAt && params.serverRefNow && params.turnDeadlineAt > params.serverRefNow) {
    const initialRemaining = Math.min(
      durationMs,
      Math.max(1000, params.turnDeadlineAt - params.serverRefNow)
    );
    const remMs = Math.max(0, initialRemaining - Math.max(0, params.elapsedLocalMs));
    return {
      secondsLeft: Math.ceil(remMs / 1000),
      progress: Math.max(0, Math.min(1, remMs / durationMs)),
    };
  }

  const remMs = Math.max(0, durationMs - Math.max(0, params.elapsedLocalMs));
  return {
    secondsLeft: Math.ceil(remMs / 1000),
    progress: Math.max(0, Math.min(1, remMs / durationMs)),
  };
}

export const UNO_COLOR_META: Record<
  UnoColor,
  { labelAr: string; hex: string; borderHex: string; glowRgba: string; textHex: string }
> = {
  red: {
    labelAr: 'أحمر',
    hex: '#DC2626',
    borderHex: '#FCA5A5',
    glowRgba: 'rgba(239, 68, 68, 0.55)',
    textHex: '#FEF2F2',
  },
  blue: {
    labelAr: 'أزرق',
    hex: '#2563EB',
    borderHex: '#93C5FD',
    glowRgba: 'rgba(59, 130, 246, 0.55)',
    textHex: '#EFF6FF',
  },
  yellow: {
    labelAr: 'أصفر',
    hex: '#EAB308',
    borderHex: '#FEF08A',
    glowRgba: 'rgba(250, 204, 21, 0.55)',
    textHex: '#1F1600',
  },
  green: {
    labelAr: 'أخضر',
    hex: '#16A34A',
    borderHex: '#86EFAC',
    glowRgba: 'rgba(34, 197, 94, 0.55)',
    textHex: '#F0FDF4',
  },
};

/**
 * خريطة مسارات أصول واجهة أونو المقطعة داخل public/assets/uno/ui/
 */
export const UNO_UI_ASSETS = {
  titleBanner: '/assets/uno/ui/title_banner.png',
  crown: '/assets/uno/ui/crown.png',
  settingsIcon: '/assets/uno/ui/settings_icon.png',
  micIcon: '/assets/uno/ui/mic_icon.png',
  leaveBtn: '/assets/uno/ui/leave_btn.png',
  amphitheaterRing: '/assets/uno/ui/amphitheater_ring.png',
  podiumNormal: '/assets/uno/ui/podium_normal.png',
  podiumActiveCrown: '/assets/uno/ui/podium_active_crown.png',
  directionArrows: '/assets/uno/ui/direction_arrows.png',
  centerTableRing: '/assets/uno/ui/center_table_ring.png',
  drawPile: '/assets/uno/ui/draw_pile.png',
  discardPile: '/assets/uno/ui/discard_pile.png',
  colorWheel: '/assets/uno/ui/color_wheel.png',
  btnGold: '/assets/uno/ui/btn_gold.png',
  btnPurpleCards: '/assets/uno/ui/btn_purple_cards.png',
  bottomDock: '/assets/uno/ui/bottom_dock.png',
  btnChat: '/assets/uno/ui/btn_chat.png',
  btnEmoji: '/assets/uno/ui/btn_emoji.png',
} as const;

/**
 * خريطة مسارات أصول واجهة «أونو • صوتنا» المحدّثة (التصميم الرباعي النظيف Portrait 9:16)
 * داخل public/assets/uno/ui_v2/
 */
export const UNO_UI_V2_ASSETS = {
  iconSettings: '/assets/uno/ui_v2/icon_settings_v2.png',
  iconSound: '/assets/uno/ui_v2/icon_sound_v2.png',
  iconLeave: '/assets/uno/ui_v2/icon_leave_v2.png',
  iconTimer: '/assets/uno/ui_v2/icon_timer_v2.png',
  crown: '/assets/uno/ui_v2/crown_v2.png',
  frameNormal: '/assets/uno/ui_v2/frame_normal_v2.png',
  frameCrown: '/assets/uno/ui_v2/frame_crown_v2.png',
  micOn: '/assets/uno/ui_v2/mic_on_v2.png',
  micOff: '/assets/uno/ui_v2/mic_off_v2.png',
  arrows: '/assets/uno/ui_v2/arrows_v2.png',
  colorRing: '/assets/uno/ui_v2/color_ring_v2.png',
  discardRing: '/assets/uno/ui_v2/discard_ring_v2.png',
  deckStack: '/assets/uno/ui_v2/deck_stack_v2.png',
  cardsBadge: '/assets/uno/ui_v2/cards_badge_v2.png',
  cardBack: '/assets/uno/ui_v2/card_back_v2.png',
  btnUnoGold: '/assets/uno/ui_v2/btn_uno_gold_v2.png',
  btnDrawGold: '/assets/uno/ui_v2/btn_draw_gold_v2.png',
  iconChat: '/assets/uno/ui_v2/icon_chat_v2.png',
  iconEmoji: '/assets/uno/ui_v2/icon_emoji_v2.png',
  iconGift: '/assets/uno/ui_v2/icon_gift_v2.png',
} as const;

/**
 * خريطة مسارات أصول واجهة «أونو • صوتنا» المطابقة تماماً للتصميم الملكي المرفوع
 * (الطاولة البنفسجية ثلاثية الأبعاد + لوحة الأيقونات والإطارات والأزرار) داخل public/assets/uno/ui_v3/
 */
export const UNO_UI_V3_ASSETS = {
  tableRoyal: '/assets/uno/ui_v3/table_royal_v3.webp',
  iconSettings: '/assets/uno/ui_v3/icon_settings_v3.png',
  iconSound: '/assets/uno/ui_v3/icon_sound_v3.png',
  iconLeave: '/assets/uno/ui_v3/icon_leave_v3.png',
  barCoins: '/assets/uno/ui_v3/bar_coins_v3.png',
  barGems: '/assets/uno/ui_v3/bar_gems_v3.png',
  iconTimer: '/assets/uno/ui_v3/icon_timer_v3.png',
  frameNormal: '/assets/uno/ui_v3/frame_normal_v3.png',
  frameCrown: '/assets/uno/ui_v3/frame_crown_v3.png',
  badgeShield: '/assets/uno/ui_v3/badge_shield_v3.png',
  micOn: '/assets/uno/ui_v3/mic_on_v3.png',
  micOff: '/assets/uno/ui_v3/mic_off_v3.png',
  voiceWave: '/assets/uno/ui_v3/voice_wave_v3.png',
  arrowRight: '/assets/uno/ui_v3/arrow_right_v3.png',
  arrowLeft: '/assets/uno/ui_v3/arrow_left_v3.png',
  colorRing: '/assets/uno/ui_v3/color_ring_v3.png',
  deckStack: '/assets/uno/ui_v3/deck_stack_v3.png',
  btnUno: '/assets/uno/ui_v3/btn_uno_v3.png',
  btnDraw: '/assets/uno/ui_v3/btn_draw_v3.png',
  dockMic: '/assets/uno/ui_v3/dock_mic_v3.png',
  dockHeadphone: '/assets/uno/ui_v3/dock_headphone_v3.png',
  dockWave: '/assets/uno/ui_v3/dock_wave_v3.png',
  dockChat: '/assets/uno/ui_v3/dock_chat_v3.png',
  dockGift: '/assets/uno/ui_v3/dock_gift_v3.png',
  dockCards: '/assets/uno/ui_v3/dock_cards_v3.png',
} as const;

/**
 * مسارات قوالب البطاقات الملكية المقطعة داخل public/assets/uno/cards/
 * نستخدم القوالب النظيفة الخالية من أخطاء الأرقام للبطاقات الرقمية مع طباعة ذهبية دقيقة،
 * ونستخدم البطاقات الجاهزة المطابقة تماماً للبطاقات الخاصة (wild / wild4 / red_skip / إلخ).
 */
export const UNO_CARD_ASSETS = {
  back: '/assets/uno/cards/card_back.png',
  blankRed: '/assets/uno/cards/blank_red.png',
  blankBlue: '/assets/uno/cards/blank_blue.png',
  blankYellow: '/assets/uno/cards/blank_yellow.png',
  blankGreen: '/assets/uno/cards/blank_green.png',
  redSkip: '/assets/uno/cards/red_skip.png',
  redReverse: '/assets/uno/cards/red_reverse.png',
  yellowReverse: '/assets/uno/cards/yellow_reverse.png',
  greenDraw2: '/assets/uno/cards/green_draw2.png',
  wild: '/assets/uno/cards/wild.png',
  wild4: '/assets/uno/cards/wild4.png',
} as const;

export interface UnoCardRenderSpec {
  baseImage: string;
  needsOverlay: boolean;
  cornerText: string;
  centerText: string;
  symbolType: 'number' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';
  labelAr: string;
}

/**
 * يحدد ملف الصورة الملكية المناسب وهل يحتاج إلى طباعة رقم/رمز ذهبي بارز دقيق.
 */
export function resolveUnoCardRenderSpec(card: UnoCard): UnoCardRenderSpec {
  const colorLabel = card.color === 'wild' ? 'جوكر' : UNO_COLOR_META[card.color].labelAr;

  if (card.value === 'wild4') {
    return {
      baseImage: UNO_CARD_ASSETS.wild4,
      needsOverlay: false,
      cornerText: '+4',
      centerText: '+4',
      symbolType: 'wild4',
      labelAr: 'جوكر +4 وتغيير اللون',
    };
  }
  if (card.value === 'wild') {
    return {
      baseImage: UNO_CARD_ASSETS.wild,
      needsOverlay: false,
      cornerText: '★',
      centerText: '★',
      symbolType: 'wild',
      labelAr: 'جوكر تغيير اللون',
    };
  }

  // البطاقات الخاصة المقطوعة والمطابقة 100% من اللوحة المرفوعة
  if (card.color === 'red' && card.value === 'skip') {
    return {
      baseImage: UNO_CARD_ASSETS.redSkip,
      needsOverlay: false,
      cornerText: '⊘',
      centerText: '⊘',
      symbolType: 'skip',
      labelAr: `تخطي ${colorLabel}`,
    };
  }
  if (card.color === 'red' && card.value === 'reverse') {
    return {
      baseImage: UNO_CARD_ASSETS.redReverse,
      needsOverlay: false,
      cornerText: '⇄',
      centerText: '⇄',
      symbolType: 'reverse',
      labelAr: `عكس ${colorLabel}`,
    };
  }
  if (card.color === 'yellow' && card.value === 'reverse') {
    return {
      baseImage: UNO_CARD_ASSETS.yellowReverse,
      needsOverlay: false,
      cornerText: '⇄',
      centerText: '⇄',
      symbolType: 'reverse',
      labelAr: `عكس ${colorLabel}`,
    };
  }
  if (card.color === 'green' && card.value === 'draw2') {
    return {
      baseImage: UNO_CARD_ASSETS.greenDraw2,
      needsOverlay: false,
      cornerText: '+2',
      centerText: '+2',
      symbolType: 'draw2',
      labelAr: `سحب +2 ${colorLabel}`,
    };
  }

  // القالب النظيف حسب اللون لباقي البطاقات مع طباعة ذهبية دقيقة بدون أخطاء أرقام
  const blankMap: Record<UnoColor, string> = {
    red: UNO_CARD_ASSETS.blankRed,
    blue: UNO_CARD_ASSETS.blankBlue,
    yellow: UNO_CARD_ASSETS.blankYellow,
    green: UNO_CARD_ASSETS.blankGreen,
  };
  const baseImage = blankMap[card.color === 'wild' ? 'red' : card.color];

  if (card.value === 'skip') {
    return {
      baseImage,
      needsOverlay: true,
      cornerText: '⊘',
      centerText: '⊘',
      symbolType: 'skip',
      labelAr: `تخطي ${colorLabel}`,
    };
  }
  if (card.value === 'reverse') {
    return {
      baseImage,
      needsOverlay: true,
      cornerText: '⇄',
      centerText: '⇄',
      symbolType: 'reverse',
      labelAr: `عكس ${colorLabel}`,
    };
  }
  if (card.value === 'draw2') {
    return {
      baseImage,
      needsOverlay: true,
      cornerText: '+2',
      centerText: '+2',
      symbolType: 'draw2',
      labelAr: `سحب +2 ${colorLabel}`,
    };
  }

  return {
    baseImage,
    needsOverlay: true,
    cornerText: String(card.value),
    centerText: String(card.value),
    symbolType: 'number',
    labelAr: `${colorLabel} ${card.value}`,
  };
}

/**
 * قاعدة مطابقة بطاقة أونو مع البطاقة العلوية واللون النشط
 */
export function isUnoCardPlayable(
  card: UnoCard,
  topCard: UnoCard | null | undefined,
  activeColor: UnoColor | undefined
): boolean {
  if (card.color === 'wild') return true;
  if (activeColor && card.color === activeColor) return true;
  if (topCard && card.value === topCard.value) return true;
  return false;
}

/**
 * التحقق مما إذا كانت البطاقة قابلة للعب الآن من قِبل اللاعب صاحب الدور
 * مع مراعاة حالة ما بعد السحب (drawn_playable).
 */
export function canPlayCardInTurn(
  card: UnoCard,
  state: UnoMatchState,
  isMyTurn: boolean
): boolean {
  if (!isMyTurn) return false;
  if (state.phase === 'drawn_playable' && state.drawnCardId && card.id !== state.drawnCardId) {
    return false;
  }
  return isUnoCardPlayable(card, state.topCard, state.activeColor);
}

/**
 * حساب شفافية البطاقة حسب المتطلب الصريح:
 * البطاقات غير القابلة للعب تبقى على opacity: 0.45 بدون تحويلها إلى رمادي (no grayscale).
 */
export function getUnoCardVisualOpacity(playable: boolean, isMyTurn: boolean): number {
  if (!isMyTurn) return 0.88;
  return playable ? 1 : 0.45;
}

/**
 * إنشاء مجموعة أوراق أونو كاملة (108 بطاقة) للاستخدام المحلي والاختبارات.
 */
export function createStandardUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let seq = 1;
  for (const color of UNO_COLORS) {
    deck.push({ id: `u_${seq++}`, color, value: '0' });
    for (const num of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
      deck.push({ id: `u_${seq++}`, color, value: num });
      deck.push({ id: `u_${seq++}`, color, value: num });
    }
    for (const action of ['skip', 'reverse', 'draw2'] as const) {
      deck.push({ id: `u_${seq++}`, color, value: action });
      deck.push({ id: `u_${seq++}`, color, value: action });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u_${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `u_${seq++}`, color: 'wild', value: 'wild4' });
  }
  return deck;
}

/**
 * حساب مؤشر اللاعب التالي مع مراعاة الاتجاه وتخطي المنسحبين.
 */
export function computeNextUnoPlayerIndex(
  players: Array<{ uid: string }>,
  currentIndex: number,
  direction: 1 | -1,
  steps: number,
  forfeitedUids: string[] = []
): number {
  const count = players.length;
  if (count === 0) return 0;
  let idx = currentIndex;
  let remaining = Math.max(1, steps);
  let guard = 0;
  while (remaining > 0 && guard < count * 4) {
    idx = (idx + direction + count) % count;
    if (!forfeitedUids.includes(players[idx].uid)) {
      remaining -= 1;
    }
    guard += 1;
  }
  return idx;
}

/**
 * تحديد ما إذا كان هناك منافس يملك بطاقة واحدة ولم يضغط «أونو!» (لإظهار زر العقوبة +2).
 */
export function findCatchableUnoOpponent<T extends { uid: string; displayName: string }>(
  players: T[],
  selfUid: string,
  state: UnoMatchState,
  forfeitedUids: string[] = []
): T | null {
  for (const player of players) {
    if (player.uid === selfUid) continue;
    if (forfeitedUids.includes(player.uid)) continue;
    const count = state.handCounts?.[player.uid] ?? state.hands?.[player.uid]?.length ?? 0;
    if (count === 1 && !state.unoCalledBy?.[player.uid]) {
      return player;
    }
  }
  return null;
}

/**
 * حساب تأثير البطاقة الملعوبة (يُستخدم للأحداث الصوتية والمؤثرات والاختبارات).
 */
export function classifyUnoCardEffect(card: UnoCard): {
  soundKey:
    | 'sfx_card_play'
    | 'sfx_skip'
    | 'sfx_reverse'
    | 'sfx_draw_penalty'
    | 'sfx_wild_color';
  skipNext: boolean;
  drawCount: number;
  reversesDirection: boolean;
  requiresColorChoice: boolean;
} {
  if (card.value === 'wild4') {
    return {
      soundKey: 'sfx_draw_penalty',
      skipNext: true,
      drawCount: 4,
      reversesDirection: false,
      requiresColorChoice: true,
    };
  }
  if (card.value === 'wild') {
    return {
      soundKey: 'sfx_wild_color',
      skipNext: false,
      drawCount: 0,
      reversesDirection: false,
      requiresColorChoice: true,
    };
  }
  if (card.value === 'draw2') {
    return {
      soundKey: 'sfx_draw_penalty',
      skipNext: true,
      drawCount: 2,
      reversesDirection: false,
      requiresColorChoice: false,
    };
  }
  if (card.value === 'skip') {
    return {
      soundKey: 'sfx_skip',
      skipNext: true,
      drawCount: 0,
      reversesDirection: false,
      requiresColorChoice: false,
    };
  }
  if (card.value === 'reverse') {
    return {
      soundKey: 'sfx_reverse',
      skipNext: false,
      drawCount: 0,
      reversesDirection: true,
      requiresColorChoice: false,
    };
  }
  return {
    soundKey: 'sfx_card_play',
    skipNext: false,
    drawCount: 0,
    reversesDirection: false,
    requiresColorChoice: false,
  };
}

export type UnoEngineSfxKey =
  | 'sfx_shuffle'
  | 'sfx_card_play'
  | 'sfx_card_draw'
  | 'sfx_skip'
  | 'sfx_reverse'
  | 'sfx_draw_penalty'
  | 'sfx_wild_color'
  | 'sfx_uno_call'
  | 'sfx_uno_penalty'
  | 'sfx_victory';

export interface UnoSoundSnapshot {
  status: string;
  topCardId: string | null;
  topCardValue: string | null;
  activeColor: UnoColor | null;
  direction: 1 | -1;
  drawPileCount: number;
  unoCalledCount: number;
  lastEvent: string;
}

/**
 * يربط أحداث محرك اللعبة (تغيّرات الحالة المعتمدة فقط) بمفاتيح المؤثرات الصوتية
 * لتفادي تشغيل أي صوت عند اللمس الخام أو عند رفض بطاقة غير صالحة.
 */
export function resolveUnoTransitionSounds(
  prev: UnoSoundSnapshot,
  next: UnoSoundSnapshot
): UnoEngineSfxKey[] {
  const keys: UnoEngineSfxKey[] = [];

  if (prev.status !== 'finished' && next.status === 'finished') {
    return ['sfx_victory'];
  }

  // إعادة خلط كومة السحب عند زيادتها بشكل ملحوظ
  if (next.drawPileCount > prev.drawPileCount + 3) {
    keys.push('sfx_shuffle');
  }

  if (next.topCardId && next.topCardId !== prev.topCardId) {
    const fx = classifyUnoCardEffect({
      id: next.topCardId,
      color: next.topCardValue === 'wild' || next.topCardValue === 'wild4' ? 'wild' : (next.activeColor ?? 'red'),
      value: next.topCardValue ?? '0',
    });
    keys.push(fx.soundKey);
  } else if (next.direction !== prev.direction) {
    keys.push('sfx_reverse');
  } else if (
    next.topCardValue === 'wild' &&
    next.activeColor &&
    next.activeColor !== prev.activeColor
  ) {
    keys.push('sfx_wild_color');
  }

  if (next.unoCalledCount > prev.unoCalledCount) {
    keys.push('sfx_uno_call');
  }

  if (next.lastEvent !== prev.lastEvent && next.lastEvent) {
    if (
      next.lastEvent.includes('عقوبة') ||
      next.lastEvent.includes('نسي أونو') ||
      next.lastEvent.includes('كشف')
    ) {
      keys.push('sfx_uno_penalty');
    } else if (
      next.lastEvent.includes('سحب') &&
      !next.lastEvent.includes('+2') &&
      !next.lastEvent.includes('+4')
    ) {
      keys.push('sfx_card_draw');
    }
  }

  return keys;
}

/**
 * ترتيب المقاعد بصرياً في المدرج الدائري (4 لاعبين) بحيث يكون اللاعب الحالي دائماً في الأسفل.
 * يعيد مواضع: bottom (أنت), left (منافس 2), top (منافس 1), right (منافس 3).
 */
export function arrangePlayersAroundUnoTable<T extends { uid: string; seat: number }>(
  players: T[],
  selfUid: string
): {
  bottom: T | null;
  top: T | null;
  left: T | null;
  right: T | null;
} {
  if (players.length === 0) {
    return { bottom: null, top: null, left: null, right: null };
  }
  const sorted = [...players].sort((a, b) => a.seat - b.seat);
  const selfIdx = sorted.findIndex((p) => p.uid === selfUid);
  const rotated =
    selfIdx >= 0
      ? [...sorted.slice(selfIdx), ...sorted.slice(0, selfIdx)]
      : sorted;

  if (rotated.length === 1) {
    return { bottom: rotated[0], top: null, left: null, right: null };
  }
  if (rotated.length === 2) {
    return { bottom: rotated[0], top: rotated[1], left: null, right: null };
  }
  if (rotated.length === 3) {
    return { bottom: rotated[0], top: rotated[1], left: rotated[2], right: null };
  }
  return {
    bottom: rotated[0],
    left: rotated[1],
    top: rotated[2],
    right: rotated[3],
  };
}
