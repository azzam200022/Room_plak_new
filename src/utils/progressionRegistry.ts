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
  description: string;
  metric: ProgressMetricKey;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  tier: 'bronze' | 'silver' | 'gold' | 'royal';
  icon: 'mic' | 'chat' | 'camera' | 'sparkles' | 'heart' | 'gift' | 'crown' | 'gamepad' | 'star' | 'trophy';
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
    title: 'زيارة غرفة صوتية',
    description: 'انضم إلى أي غرفة صوتية نشطة اليوم.',
    metric: 'room_visit',
    target: 1,
    rewardCoins: 120,
    rewardXp: 80,
    icon: 'mic',
  },
  {
    id: 'daily_chat',
    title: 'المشاركة في الدردشة',
    description: 'أرسل 5 رسائل في دردشة الغرف الصوتية اليوم.',
    metric: 'chat',
    target: 5,
    rewardCoins: 180,
    rewardXp: 120,
    icon: 'chat',
  },
  {
    id: 'daily_feed_post',
    title: 'مشاركة لحظة أو ريلز',
    description: 'انشر صورة أو فيديو أو ريلز أو ستوري اليوم.',
    metric: 'feed_post',
    target: 1,
    rewardCoins: 220,
    rewardXp: 160,
    icon: 'camera',
  },
  {
    id: 'daily_feed_interact',
    title: 'التفاعل مع اللحظات',
    description: 'أعجب بـ 3 منشورات أو علّق عليها اليوم.',
    metric: 'feed_interact',
    target: 3,
    rewardCoins: 160,
    rewardXp: 110,
    icon: 'heart',
  },
  {
    id: 'daily_gift',
    title: 'إرسال هدية',
    description: 'أرسل هدية واحدة على الأقل داخل غرفة أو على منشور اليوم.',
    metric: 'gift_sent',
    target: 1,
    rewardCoins: 250,
    rewardXp: 180,
    icon: 'gift',
  },
  {
    id: 'daily_game',
    title: 'خوض لعبة',
    description: 'شارك في جولة لعبة واحدة داخل الغرف الصوتية اليوم.',
    metric: 'game_played',
    target: 1,
    rewardCoins: 200,
    rewardXp: 150,
    icon: 'gamepad',
  },
];

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'ach_first_room',
    title: 'أول دخول صوتي',
    description: 'انضم إلى غرفة صوتية للمرة الأولى.',
    metric: 'room_visit',
    target: 1,
    rewardCoins: 200,
    rewardXp: 150,
    tier: 'bronze',
    icon: 'mic',
  },
  {
    id: 'ach_chat_50',
    title: 'متحدث نشط',
    description: 'أرسل 50 رسالة في الغرف الصوتية.',
    metric: 'chat',
    target: 50,
    rewardCoins: 600,
    rewardXp: 450,
    tier: 'silver',
    icon: 'chat',
  },
  {
    id: 'ach_creator_1',
    title: 'صانع محتوى صاعد',
    description: 'انشر أول لحظة أو ريلز لك في المنصة.',
    metric: 'feed_post',
    target: 1,
    rewardCoins: 350,
    rewardXp: 250,
    tier: 'bronze',
    icon: 'camera',
  },
  {
    id: 'ach_creator_10',
    title: 'نجم اللحظات',
    description: 'انشر 10 منشورات أو ريلزات أو ستوريات.',
    metric: 'feed_post',
    target: 10,
    rewardCoins: 1500,
    rewardXp: 900,
    tier: 'gold',
    icon: 'sparkles',
  },
  {
    id: 'ach_likes_25',
    title: 'داعم المجتمع',
    description: 'تفاعل بـ 25 إعجاب أو تعليق على منشورات الأعضاء.',
    metric: 'feed_interact',
    target: 25,
    rewardCoins: 500,
    rewardXp: 350,
    tier: 'silver',
    icon: 'heart',
  },
  {
    id: 'ach_gift_1000',
    title: 'قلب كريم',
    description: 'أرسل هدايا بقيمة إجمالية 1,000 عملة.',
    metric: 'gift_coins',
    target: 1000,
    rewardCoins: 400,
    rewardXp: 300,
    tier: 'bronze',
    icon: 'gift',
  },
  {
    id: 'ach_gift_25000',
    title: 'داعم ملكي',
    description: 'أرسل هدايا بقيمة إجمالية 25,000 عملة.',
    metric: 'gift_coins',
    target: 25000,
    rewardCoins: 2500,
    rewardXp: 1500,
    tier: 'royal',
    icon: 'crown',
  },
  {
    id: 'ach_games_5',
    title: 'بطل التحديات',
    description: 'شارك في 5 جولات ألعاب داخل الغرف.',
    metric: 'game_played',
    target: 5,
    rewardCoins: 500,
    rewardXp: 350,
    tier: 'silver',
    icon: 'gamepad',
  },
  {
    id: 'ach_level_5',
    title: 'عضو متميز',
    description: 'اوصل بمستواك الشخصي إلى المستوى 5.',
    metric: 'user_level',
    target: 5,
    rewardCoins: 800,
    rewardXp: 500,
    tier: 'gold',
    icon: 'star',
  },
  {
    id: 'ach_level_15',
    title: 'أسطورة متألقة',
    description: 'اوصل بمستواك الشخصي إلى المستوى 15.',
    metric: 'user_level',
    target: 15,
    rewardCoins: 3500,
    rewardXp: 2000,
    tier: 'royal',
    icon: 'trophy',
  },
];

export function getUtcDayKey(timestamp: number = Date.now()): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}
