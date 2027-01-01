import { MAX_USER_LEVEL } from './userLevels.ts';

export type ProgressMetricKey =
  | 'checkin'
  | 'room_visit'
  | 'room_created'
  | 'chat'
  | 'feed_post'
  | 'feed_interact'
  | 'friend_added'
  | 'gift_sent'
  | 'gift_received'
  | 'gift_coins'
  | 'game_played'
  | 'game_won'
  | 'domino_won'
  | 'uno_won'
  | 'chess_won'
  | 'snakes_won'
  | 'user_level';

export interface DailyTaskDefinition {
  id: string;
  title: string;
  description: string;
  metric: Exclude<ProgressMetricKey, 'gift_coins' | 'user_level'>;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  icon: 'checkin' | 'mic' | 'chat' | 'camera' | 'heart' | 'gift' | 'gamepad';
}

export interface AchievementDefinition {
  id: string;
  title: string;
  descriptionTemplate: string; // uses {target}
  metric: ProgressMetricKey;
  baseTarget: number;
  maxTarget?: number;
  progressionMode: 'multiply' | 'add';
  stepValue: number; // e.g., 2 for doubling (20k -> 40k -> 80k), or 5 for additive (5 -> 10 -> 15)
  baseRewardCoins: number;
  stageBonusCoins?: number;
  maxRewardCoins?: number;
  baseRewardXp: number;
  stageBonusXp?: number;
  maxRewardXp?: number;
  rewardCurrency?: 'coins' | 'gems';
  rewardCoinMultiplier?: number;
  rewardXpMultiplier?: number;
  icon: 'mic' | 'chat' | 'camera' | 'sparkles' | 'heart' | 'gift' | 'crown' | 'gamepad' | 'star' | 'trophy';
}

export interface ResolvedAchievementStage {
  stage: number;
  target: number;
  nextTarget?: number;
  maxReached: boolean;
  rewardCoins: number;
  rewardXp: number;
  rewardCurrency: 'coins' | 'gems';
  tier: 'bronze' | 'silver' | 'gold' | 'royal';
  description: string;
}

export function computeAchievementTarget(def: AchievementDefinition, stage: number): number {
  const safeStage = Math.max(1, Math.floor(stage));
  const raw =
    def.progressionMode === 'multiply'
      ? Math.round(def.baseTarget * Math.pow(def.stepValue, safeStage - 1))
      : Math.round(def.baseTarget + def.stepValue * (safeStage - 1));
  if (typeof def.maxTarget === 'number' && Number.isFinite(def.maxTarget) && def.maxTarget > 0) {
    return Math.min(Math.floor(def.maxTarget), raw);
  }
  return raw;
}

export function resolveAchievementStage(
  def: AchievementDefinition,
  stage: number
): ResolvedAchievementStage {
  const safeStage = Math.max(1, Math.floor(stage));
  const rawTarget =
    def.progressionMode === 'multiply'
      ? Math.round(def.baseTarget * Math.pow(def.stepValue, safeStage - 1))
      : Math.round(def.baseTarget + def.stepValue * (safeStage - 1));
  const hasMaxTarget =
    typeof def.maxTarget === 'number' && Number.isFinite(def.maxTarget) && def.maxTarget > 0;
  const maxTarget = hasMaxTarget ? Math.floor(def.maxTarget!) : null;
  const maxReached = maxTarget !== null && rawTarget > maxTarget;
  const target = maxTarget !== null ? Math.min(maxTarget, rawTarget) : rawTarget;

  const nextTarget =
    maxTarget !== null && target >= maxTarget
      ? undefined
      : computeAchievementTarget(def, safeStage + 1);

  const rewardCurrency: 'coins' | 'gems' = def.rewardCurrency === 'gems' ? 'gems' : 'coins';
  const baseCoins = Math.max(0, Math.floor(Number.isFinite(def.baseRewardCoins) ? def.baseRewardCoins : 0));
  const stepCoins =
    typeof def.stageBonusCoins === 'number' && Number.isFinite(def.stageBonusCoins)
      ? Math.max(0, Math.floor(def.stageBonusCoins))
      : 0;
  const capCoins =
    typeof def.maxRewardCoins === 'number' && Number.isFinite(def.maxRewardCoins)
      ? Math.max(baseCoins, Math.floor(def.maxRewardCoins))
      : Math.max(baseCoins, 20000);
  const rewardCoins = Math.min(capCoins, Math.max(0, baseCoins + stepCoins * (safeStage - 1)));

  const baseXp = Math.max(0, Math.floor(Number.isFinite(def.baseRewardXp) ? def.baseRewardXp : 0));
  const stepXp =
    typeof def.stageBonusXp === 'number' && Number.isFinite(def.stageBonusXp)
      ? Math.max(0, Math.floor(def.stageBonusXp))
      : 0;
  const capXp =
    typeof def.maxRewardXp === 'number' && Number.isFinite(def.maxRewardXp)
      ? Math.max(baseXp, Math.floor(def.maxRewardXp))
      : Math.max(baseXp, 10000);
  const rewardXp = Math.min(capXp, Math.max(0, baseXp + stepXp * (safeStage - 1)));

  const tier: ResolvedAchievementStage['tier'] =
    safeStage >= 4 ? 'royal' : safeStage === 3 ? 'gold' : safeStage === 2 ? 'silver' : 'bronze';

  return {
    stage: safeStage,
    target,
    nextTarget,
    maxReached,
    rewardCoins,
    rewardXp,
    rewardCurrency,
    tier,
    description: def.descriptionTemplate.replace('{target}', target.toLocaleString('en-US')),
  };
}

export const DAILY_TASKS_CATALOG: DailyTaskDefinition[] = [
  {
    id: 'daily_checkin',
    title: 'تسجيل الحضور اليومي',
    description: 'سجّل حضورك اليوم داخل التطبيق لاستلام مكافأتك اليومية.',
    metric: 'checkin',
    target: 1,
    rewardCoins: 150,
    rewardXp: 100,
    icon: 'checkin',
  },
  {
    id: 'daily_room_visit',
    title: 'زيارة 3 غرف صوتية',
    description: 'انضم إلى 3 غرف صوتية نشطة اليوم.',
    metric: 'room_visit',
    target: 3,
    rewardCoins: 220,
    rewardXp: 150,
    icon: 'mic',
  },
  {
    id: 'daily_chat',
    title: 'المشاركة الفعّالة في الدردشة',
    description: 'أرسل 15 رسالة في دردشة الغرف الصوتية اليوم.',
    metric: 'chat',
    target: 15,
    rewardCoins: 300,
    rewardXp: 200,
    icon: 'chat',
  },
  {
    id: 'daily_feed_post',
    title: 'مشاركة لحظتين أو ريلز',
    description: 'انشر صورتين أو فيديوهين أو ريلز أو ستوري اليوم.',
    metric: 'feed_post',
    target: 2,
    rewardCoins: 350,
    rewardXp: 240,
    icon: 'camera',
  },
  {
    id: 'daily_feed_interact',
    title: 'التفاعل مع اللحظات',
    description: 'أعجب بـ 8 منشورات أو علّق عليها اليوم.',
    metric: 'feed_interact',
    target: 8,
    rewardCoins: 260,
    rewardXp: 180,
    icon: 'heart',
  },
  {
    id: 'daily_gift',
    title: 'إرسال 3 هدايا',
    description: 'أرسل 3 هدايا على الأقل داخل الغرف أو على المنشورات اليوم.',
    metric: 'gift_sent',
    target: 3,
    rewardCoins: 400,
    rewardXp: 260,
    icon: 'gift',
  },
  {
    id: 'daily_game',
    title: 'خوض 3 جولات ألعاب',
    description: 'شارك في 3 جولات ألعاب داخل الغرف أو الأونلاين اليوم.',
    metric: 'game_played',
    target: 3,
    rewardCoins: 340,
    rewardXp: 230,
    icon: 'gamepad',
  },
];

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'ach_gift_chain',
    title: 'داعم سخي',
    descriptionTemplate: 'أرسل هدايا بقيمة إجمالية {target} ذهب (يتضاعف الهدف تلقائياً في المرحلة التالية).',
    metric: 'gift_coins',
    baseTarget: 20000,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 1500,
    stageBonusCoins: 500,
    maxRewardCoins: 15000,
    baseRewardXp: 900,
    stageBonusXp: 250,
    maxRewardXp: 5000,
    rewardCurrency: 'coins',
    icon: 'crown',
  },
  {
    id: 'ach_gift_count_chain',
    title: 'سفير الهدايا',
    descriptionTemplate: 'أرسل إجمالي {target} هدية للأعضاء في الغرف أو المنشورات.',
    metric: 'gift_sent',
    baseTarget: 10,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 500,
    stageBonusCoins: 200,
    maxRewardCoins: 5000,
    baseRewardXp: 350,
    stageBonusXp: 100,
    maxRewardXp: 2500,
    rewardCurrency: 'coins',
    icon: 'gift',
  },
  {
    id: 'ach_room_chain',
    title: 'مرتاد الغرف',
    descriptionTemplate: 'انضم إلى إجمالي {target} غرفة صوتية.',
    metric: 'room_visit',
    baseTarget: 5,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 300,
    stageBonusCoins: 150,
    maxRewardCoins: 4000,
    baseRewardXp: 225,
    stageBonusXp: 75,
    maxRewardXp: 2000,
    rewardCurrency: 'coins',
    icon: 'mic',
  },
  {
    id: 'ach_chat_chain',
    title: 'متحدث نشط',
    descriptionTemplate: 'أرسل إجمالي {target} رسالة في دردشة الغرف الصوتية.',
    metric: 'chat',
    baseTarget: 50,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 600,
    stageBonusCoins: 200,
    maxRewardCoins: 6000,
    baseRewardXp: 425,
    stageBonusXp: 100,
    maxRewardXp: 3000,
    rewardCurrency: 'coins',
    icon: 'chat',
  },
  {
    id: 'ach_creator_chain',
    title: 'نجم اللحظات والريلز',
    descriptionTemplate: 'انشر إجمالي {target} منشور أو ريلز أو ستوري.',
    metric: 'feed_post',
    baseTarget: 5,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 650,
    stageBonusCoins: 200,
    maxRewardCoins: 6000,
    baseRewardXp: 450,
    stageBonusXp: 100,
    maxRewardXp: 3000,
    rewardCurrency: 'coins',
    icon: 'sparkles',
  },
  {
    id: 'ach_likes_chain',
    title: 'داعم المجتمع',
    descriptionTemplate: 'تفاعل بـ {target} إعجاب أو تعليق على منشورات الأعضاء.',
    metric: 'feed_interact',
    baseTarget: 25,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 450,
    stageBonusCoins: 150,
    maxRewardCoins: 4500,
    baseRewardXp: 325,
    stageBonusXp: 75,
    maxRewardXp: 2200,
    rewardCurrency: 'coins',
    icon: 'heart',
  },
  {
    id: 'ach_games_chain',
    title: 'بطل التحديات',
    descriptionTemplate: 'شارك في إجمالي {target} جولة لعبة داخل الغرف أو الأونلاين.',
    metric: 'game_played',
    baseTarget: 5,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 550,
    stageBonusCoins: 200,
    maxRewardCoins: 5500,
    baseRewardXp: 400,
    stageBonusXp: 100,
    maxRewardXp: 2800,
    rewardCurrency: 'coins',
    icon: 'gamepad',
  },
  {
    id: 'ach_level_chain',
    title: 'أسطورة المستوى',
    descriptionTemplate: 'اوصل بمستواك الشخصي إلى المستوى {target}.',
    metric: 'user_level',
    baseTarget: 5,
    maxTarget: MAX_USER_LEVEL,
    progressionMode: 'add',
    stepValue: 5,
    baseRewardCoins: 900,
    stageBonusCoins: 200,
    maxRewardCoins: 5000,
    baseRewardXp: 550,
    stageBonusXp: 125,
    maxRewardXp: 3000,
    rewardCurrency: 'coins',
    icon: 'trophy',
  },
  {
    id: 'ach_gift_received_chain',
    title: 'محبوب الجماهير',
    descriptionTemplate: 'استلم إجمالي {target} هدية من الأعضاء.',
    metric: 'gift_received',
    baseTarget: 5,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 450,
    stageBonusCoins: 180,
    maxRewardCoins: 4500,
    baseRewardXp: 320,
    stageBonusXp: 90,
    maxRewardXp: 2200,
    rewardCurrency: 'coins',
    icon: 'gift',
  },
  {
    id: 'ach_friends_chain',
    title: 'صديق الجميع',
    descriptionTemplate: 'أضف إجمالي {target} صديق مقبول في صوتنا.',
    metric: 'friend_added',
    baseTarget: 3,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 350,
    stageBonusCoins: 140,
    maxRewardCoins: 3500,
    baseRewardXp: 250,
    stageBonusXp: 80,
    maxRewardXp: 2000,
    rewardCurrency: 'coins',
    icon: 'heart',
  },
  {
    id: 'ach_room_host_chain',
    title: 'مضيف ملكي',
    descriptionTemplate: 'أنشئ غرفتك الصوتية الخاصة ({target} غرفة).',
    metric: 'room_created',
    baseTarget: 1,
    maxTarget: 1,
    progressionMode: 'add',
    stepValue: 1,
    baseRewardCoins: 400,
    stageBonusCoins: 0,
    maxRewardCoins: 400,
    baseRewardXp: 300,
    stageBonusXp: 0,
    maxRewardXp: 300,
    rewardCurrency: 'coins',
    icon: 'crown',
  },
  {
    id: 'ach_checkin_chain',
    title: 'وفي صوتنا',
    descriptionTemplate: 'سجّل حضورك اليومي لمدة {target} يوم إجمالاً.',
    metric: 'checkin',
    baseTarget: 7,
    progressionMode: 'add',
    stepValue: 7,
    baseRewardCoins: 500,
    stageBonusCoins: 200,
    maxRewardCoins: 5000,
    baseRewardXp: 350,
    stageBonusXp: 100,
    maxRewardXp: 2500,
    rewardCurrency: 'coins',
    icon: 'star',
  },
  {
    id: 'ach_wins_chain',
    title: 'سيد الانتصارات',
    descriptionTemplate: 'حقّق الفوز في {target} مباراة عبر أي لعبة.',
    metric: 'game_won',
    baseTarget: 3,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 600,
    stageBonusCoins: 220,
    maxRewardCoins: 6000,
    baseRewardXp: 420,
    stageBonusXp: 110,
    maxRewardXp: 3000,
    rewardCurrency: 'coins',
    icon: 'trophy',
  },
  {
    id: 'ach_domino_king',
    title: 'مايسترو الدومينو',
    descriptionTemplate: 'فُز في {target} مباراة دومينو.',
    metric: 'domino_won',
    baseTarget: 3,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 450,
    stageBonusCoins: 180,
    maxRewardCoins: 4500,
    baseRewardXp: 320,
    stageBonusXp: 90,
    maxRewardXp: 2400,
    rewardCurrency: 'coins',
    icon: 'gamepad',
  },
  {
    id: 'ach_uno_king',
    title: 'ملك الأونو',
    descriptionTemplate: 'فُز في {target} مباراة أونو.',
    metric: 'uno_won',
    baseTarget: 3,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 450,
    stageBonusCoins: 180,
    maxRewardCoins: 4500,
    baseRewardXp: 320,
    stageBonusXp: 90,
    maxRewardXp: 2400,
    rewardCurrency: 'coins',
    icon: 'sparkles',
  },
  {
    id: 'ach_chess_king',
    title: 'أستاذ الشطرنج',
    descriptionTemplate: 'فُز في {target} مباراة شطرنج.',
    metric: 'chess_won',
    baseTarget: 3,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 500,
    stageBonusCoins: 200,
    maxRewardCoins: 5000,
    baseRewardXp: 360,
    stageBonusXp: 100,
    maxRewardXp: 2600,
    rewardCurrency: 'coins',
    icon: 'crown',
  },
  {
    id: 'ach_snakes_king',
    title: 'بطل السلم والثعبان',
    descriptionTemplate: 'فُز في {target} مباراة الحية والدرج.',
    metric: 'snakes_won',
    baseTarget: 3,
    progressionMode: 'multiply',
    stepValue: 2,
    baseRewardCoins: 400,
    stageBonusCoins: 160,
    maxRewardCoins: 4000,
    baseRewardXp: 280,
    stageBonusXp: 85,
    maxRewardXp: 2200,
    rewardCurrency: 'coins',
    icon: 'star',
  },
];

export function getUtcDayKey(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getNextMidnightTimestamp(timestamp: number = Date.now()): number {
  const d = new Date(timestamp);
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}
