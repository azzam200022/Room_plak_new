export type ProgressMetricKey =
  | 'checkin'
  | 'room_visit'
  | 'chat'
  | 'feed_post'
  | 'feed_interact'
  | 'gift_sent'
  | 'gift_coins'
  | 'game_played'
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
  progressionMode: 'multiply' | 'add';
  stepValue: number; // e.g., 2 for doubling (20k -> 40k -> 80k), or 5 for additive (5 -> 10 -> 15)
  baseRewardCoins: number;
  baseRewardXp: number;
  rewardCoinMultiplier: number;
  rewardXpMultiplier: number;
  icon: 'mic' | 'chat' | 'camera' | 'sparkles' | 'heart' | 'gift' | 'crown' | 'gamepad' | 'star' | 'trophy';
}

export interface ResolvedAchievementStage {
  stage: number;
  target: number;
  nextTarget: number;
  rewardCoins: number;
  rewardXp: number;
  tier: 'bronze' | 'silver' | 'gold' | 'royal';
  description: string;
}

export function resolveAchievementStage(
  def: AchievementDefinition,
  stage: number
): ResolvedAchievementStage {
  const safeStage = Math.max(1, Math.floor(stage));
  const computeTarget = (s: number): number => {
    if (def.progressionMode === 'multiply') {
      return Math.round(def.baseTarget * Math.pow(def.stepValue, s - 1));
    }
    return Math.round(def.baseTarget + def.stepValue * (s - 1));
  };

  const target = computeTarget(safeStage);
  const nextTarget = computeTarget(safeStage + 1);
  const rewardCoins = Math.round(
    (def.baseRewardCoins * Math.pow(def.rewardCoinMultiplier, safeStage - 1)) / 50
  ) * 50;
  const rewardXp = Math.round(
    (def.baseRewardXp * Math.pow(def.rewardXpMultiplier, safeStage - 1)) / 25
  ) * 25;

  const tier: ResolvedAchievementStage['tier'] =
    safeStage >= 4 ? 'royal' : safeStage === 3 ? 'gold' : safeStage === 2 ? 'silver' : 'bronze';

  return {
    stage: safeStage,
    target,
    nextTarget,
    rewardCoins: Math.max(50, rewardCoins),
    rewardXp: Math.max(25, rewardXp),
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
    baseRewardXp: 900,
    rewardCoinMultiplier: 1.5,
    rewardXpMultiplier: 1.4,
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
    baseRewardXp: 350,
    rewardCoinMultiplier: 1.5,
    rewardXpMultiplier: 1.35,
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
    baseRewardXp: 225,
    rewardCoinMultiplier: 1.45,
    rewardXpMultiplier: 1.35,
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
    baseRewardXp: 425,
    rewardCoinMultiplier: 1.45,
    rewardXpMultiplier: 1.35,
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
    baseRewardXp: 450,
    rewardCoinMultiplier: 1.5,
    rewardXpMultiplier: 1.35,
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
    baseRewardXp: 325,
    rewardCoinMultiplier: 1.45,
    rewardXpMultiplier: 1.35,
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
    baseRewardXp: 400,
    rewardCoinMultiplier: 1.5,
    rewardXpMultiplier: 1.35,
    icon: 'gamepad',
  },
  {
    id: 'ach_level_chain',
    title: 'أسطورة المستوى',
    descriptionTemplate: 'اوصل بمستواك الشخصي إلى المستوى {target}.',
    metric: 'user_level',
    baseTarget: 5,
    progressionMode: 'add',
    stepValue: 5,
    baseRewardCoins: 900,
    baseRewardXp: 550,
    rewardCoinMultiplier: 1.6,
    rewardXpMultiplier: 1.4,
    icon: 'trophy',
  },
];

export function getUtcDayKey(timestamp: number = Date.now()): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}
