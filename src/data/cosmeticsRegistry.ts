import type { CosmeticCategory, CosmeticItem } from '../types';

function buildPackStickers(folder: 'power' | 'royal' | 'gold'): string[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return `/assets/stickers/${folder}/s${num}.webp`;
  });
}

export const AVATAR_FRAMES_CATALOG: CosmeticItem[] = [
  {
    id: 'frame_royal_gold',
    category: 'avatar_frame',
    name: 'الإطار الذهبي الملكي',
    description: 'حلقة ذهبية مصقولة بتوهج ملكي دافئ',
    price: 800,
    accentHex: '#F5C451',
    ringCss: 'linear-gradient(135deg, #fff3b0 0%, #eab308 42%, #b45309 100%)',
    glowCss: '0 0 14px rgba(245,196,81,0.65)',
  },
  {
    id: 'frame_violet_aurora',
    category: 'avatar_frame',
    name: 'هالة الشفق البنفسجي',
    description: 'تدرّج بنفسجي مضيء ولمسة ناعمة',
    price: 600,
    accentHex: '#C084FC',
    ringCss: 'linear-gradient(135deg, #f5d0fe 0%, #a855f7 50%, #4c1d95 100%)',
    glowCss: '0 0 14px rgba(168,85,247,0.65)',
  },
  {
    id: 'frame_emerald_crown',
    category: 'avatar_frame',
    name: 'تاج الزمرد الفاخر',
    description: 'زمرد متألق بلمسات ذهبية راقية',
    price: 1200,
    accentHex: '#34D399',
    ringCss: 'linear-gradient(135deg, #a7f3d0 0%, #10b981 48%, #f59e0b 100%)',
    glowCss: '0 0 15px rgba(16,185,129,0.6)',
  },
  {
    id: 'frame_phoenix_fire',
    category: 'avatar_frame',
    name: 'لهب العنقاء الذهبي',
    description: 'توهج ناري ذهبي فاخر للمتألقين',
    price: 1800,
    accentHex: '#FB923C',
    ringCss: 'linear-gradient(135deg, #fef08a 0%, #f97316 48%, #b91c1c 100%)',
    glowCss: '0 0 16px rgba(249,115,22,0.7)',
  },
  {
    id: 'frame_diamond_star',
    category: 'avatar_frame',
    name: 'إطار الألماس المضيء',
    description: 'لمعان ماسي بارد يبرز صورتك',
    price: 2500,
    accentHex: '#7DD3FC',
    ringCss: 'linear-gradient(135deg, #ffffff 0%, #38bdf8 46%, #818cf8 100%)',
    glowCss: '0 0 18px rgba(56,189,248,0.68)',
  },
  {
    id: 'frame_imperial_rose',
    category: 'avatar_frame',
    name: 'الياقوت الإمبراطوري',
    description: 'إطار قرمزي وذهبي بلمعة فخمة',
    price: 3200,
    accentHex: '#F472B6',
    ringCss: 'linear-gradient(135deg, #fde68a 0%, #be123c 45%, #7e22ce 100%)',
    glowCss: '0 0 18px rgba(225,29,72,0.65)',
  },
  {
    id: 'frame_anim_celestial_wings',
    category: 'avatar_frame',
    name: 'أجنحة السماء الذهبية',
    description: 'إطار متحرك بأجنحة ملائكية ذهبية وتاج سماوي مضيء',
    price: 4500,
    accentHex: '#FDE047',
    ringCss: 'linear-gradient(135deg, #fffbeb 0%, #fbbf24 45%, #92400e 100%)',
    glowCss: '0 0 22px rgba(251,191,36,0.78)',
    frameAnimation: 'wings',
    isAnimated: true,
  },
  {
    id: 'frame_anim_phoenix_orbit',
    category: 'avatar_frame',
    name: 'مدار لهب العنقاء',
    description: 'هالة نارية متحركة تدور بلهب ذهبي وقرمزي متقد',
    price: 4800,
    accentHex: '#FB923C',
    ringCss: 'linear-gradient(135deg, #fef08a 0%, #f97316 48%, #991b1b 100%)',
    glowCss: '0 0 24px rgba(249,115,22,0.82)',
    frameAnimation: 'flame',
    isAnimated: true,
  },
  {
    id: 'frame_anim_diamond_prism',
    category: 'avatar_frame',
    name: 'منشور الألماس الملكي',
    description: 'إطار كريستالي متحرك بأطراف ماسية متلألئة',
    price: 5500,
    accentHex: '#67E8F9',
    ringCss: 'linear-gradient(135deg, #ffffff 0%, #38bdf8 40%, #a855f7 100%)',
    glowCss: '0 0 24px rgba(56,189,248,0.82)',
    frameAnimation: 'prism',
    isAnimated: true,
  },
  {
    id: 'frame_anim_sovereign_sun',
    category: 'avatar_frame',
    name: 'هالة الشمس السيادية',
    description: 'شعاع شمسي ذهبي دوّار يمنح صورتك هيبة ملكية',
    price: 6000,
    accentHex: '#F59E0B',
    ringCss: 'linear-gradient(135deg, #fef9c3 0%, #f59e0b 45%, #78350f 100%)',
    glowCss: '0 0 26px rgba(245,158,11,0.88)',
    frameAnimation: 'celestial',
    isAnimated: true,
  },
  {
    id: 'frame_anim_nebula_vortex',
    category: 'avatar_frame',
    name: 'دوامة السديم الكوني',
    description: 'حلقات مجرة مزدوجة متحركة ببريق النجوم البنفسجية',
    price: 5200,
    accentHex: '#E879F9',
    ringCss: 'linear-gradient(135deg, #f5d0fe 0%, #9333ea 45%, #0ea5e9 100%)',
    glowCss: '0 0 24px rgba(192,132,252,0.8)',
    frameAnimation: 'aurora',
    isAnimated: true,
  },
  {
    id: 'frame_anim_emerald_dragon',
    category: 'avatar_frame',
    name: 'تاج الزمرد الدوّار',
    description: 'طوق زمردي متحرك بشظايا ذهبية تلف حول الصورة',
    price: 4900,
    accentHex: '#34D399',
    ringCss: 'linear-gradient(135deg, #a7f3d0 0%, #10b981 46%, #facc15 100%)',
    glowCss: '0 0 22px rgba(16,185,129,0.78)',
    frameAnimation: 'spin',
    isAnimated: true,
  },
  {
    id: 'frame_anim_imperial_throne',
    category: 'avatar_frame',
    name: 'إطار العرش الإمبراطوري',
    description: 'تاج ملكي مزدوج المرصع بالألماس وهالة أرجوانية ذهبية نابضة',
    price: 8500,
    accentHex: '#FDE047',
    ringCss: 'linear-gradient(135deg, #fffbeb 0%, #f59e0b 40%, #9333ea 100%)',
    glowCss: '0 0 28px rgba(253,224,71,0.9)',
    frameAnimation: 'imperial',
    isAnimated: true,
  },
  {
    id: 'frame_anim_golden_dragon',
    category: 'avatar_frame',
    name: 'إطار التنين الذهبي',
    description: 'قوسان متشابكان من اللهب والذهب الملكي يدوران حول الصورة',
    price: 9200,
    accentHex: '#FBBF24',
    ringCss: 'linear-gradient(135deg, #fef08a 0%, #f97316 45%, #b91c1c 100%)',
    glowCss: '0 0 28px rgba(251,191,36,0.9)',
    frameAnimation: 'dragon',
    isAnimated: true,
  },
  {
    id: 'frame_royal_purple_feather',
    category: 'avatar_frame',
    name: 'إطار الريش البنفسجي الملكي',
    description: 'ريش بنفسجي متلألئ وأحجار كريمة بإطار ذهبي فاخر',
    price: 3800,
    accentHex: '#C084FC',
    ringCss: 'linear-gradient(135deg, #fef3c7 0%, #a855f7 50%, #92400e 100%)',
    glowCss: '0 0 20px rgba(168,85,247,0.75)',
    frameImageUrl: '/assets/frames/frame_royal_purple_feather.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_royal_lions',
    category: 'avatar_frame',
    name: 'إطار الأسود الملكية',
    description: 'أسدان ذهبيان وتاج ملكي مرصع بالأحجار الأرجوانية',
    price: 6800,
    accentHex: '#FBBF24',
    ringCss: 'linear-gradient(135deg, #fffbeb 0%, #f59e0b 48%, #7e22ce 100%)',
    glowCss: '0 0 24px rgba(251,191,36,0.85)',
    frameImageUrl: '/assets/frames/frame_royal_lions.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_amethyst_diamond_crown',
    category: 'avatar_frame',
    name: 'إطار التاج والألماس البنفسجي',
    description: 'تاج فضي فاخر محاط بألماسات الجمشت المضيئة',
    price: 5900,
    accentHex: '#D8B4FE',
    ringCss: 'linear-gradient(135deg, #f8fafc 0%, #c084fc 48%, #6d28d9 100%)',
    glowCss: '0 0 22px rgba(192,132,252,0.8)',
    frameImageUrl: '/assets/frames/frame_amethyst_diamond_crown.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_crimson_roses_hearts',
    category: 'avatar_frame',
    name: 'إطار ورود القلوب الحمراء',
    description: 'باقة ورود حمراء مخملية محاطة بقلوب متوهجة',
    price: 4200,
    accentHex: '#FB7185',
    ringCss: 'linear-gradient(135deg, #fecdd3 0%, #e11d48 50%, #f59e0b 100%)',
    glowCss: '0 0 22px rgba(244,63,94,0.8)',
    frameImageUrl: '/assets/frames/frame_crimson_roses_hearts.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_angel_wings_gold',
    category: 'avatar_frame',
    name: 'إطار أجنحة الملاك الذهبية',
    description: 'أجنحة بيضاء ناعمة وهالة قلوب ذهبية مع تاج صغير',
    price: 5400,
    accentHex: '#FDE68A',
    ringCss: 'linear-gradient(135deg, #fffbeb 0%, #f59e0b 52%, #e9d5ff 100%)',
    glowCss: '0 0 22px rgba(253,230,138,0.8)',
    frameImageUrl: '/assets/frames/frame_angel_wings_gold.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_fire_dragon_crown',
    category: 'avatar_frame',
    name: 'إطار تنين النار الملكي',
    description: 'تنين أسطوري مشتعل باللهب الذهبي وتاج الإمبراطور',
    price: 7500,
    accentHex: '#FB923C',
    ringCss: 'linear-gradient(135deg, #fef08a 0%, #ea580c 48%, #7c2d12 100%)',
    glowCss: '0 0 26px rgba(249,115,22,0.88)',
    frameImageUrl: '/assets/frames/frame_fire_dragon_crown.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_purple_butterflies_roses',
    category: 'avatar_frame',
    name: 'إطار فراشات وورود بنفسجية',
    description: 'فراشات كريستالية وورود بنفسجية مع شريط ملكي وقلوب',
    price: 4600,
    accentHex: '#E879F9',
    ringCss: 'linear-gradient(135deg, #f5d0fe 0%, #9333ea 50%, #581c87 100%)',
    glowCss: '0 0 22px rgba(217,70,239,0.78)',
    frameImageUrl: '/assets/frames/frame_purple_butterflies_roses.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_obsidian_silk_crown',
    category: 'avatar_frame',
    name: 'إطار الحرير الأسود والتاج',
    description: 'أوشحة حرير سوداء وأوراق ذهب فاخرة مع تاج ملكي',
    price: 6400,
    accentHex: '#FCD34D',
    ringCss: 'linear-gradient(135deg, #fef3c7 0%, #d97706 46%, #18181b 100%)',
    glowCss: '0 0 22px rgba(251,191,36,0.78)',
    frameImageUrl: '/assets/frames/frame_obsidian_silk_crown.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_pink_hearts_clouds',
    category: 'avatar_frame',
    name: 'إطار قلوب الغيوم الوردية',
    description: 'قلوب وردية لامعة تستريح فوق غيوم حالمة مضيئة',
    price: 3900,
    accentHex: '#F472B6',
    ringCss: 'linear-gradient(135deg, #fce7f3 0%, #ec4899 50%, #9d174d 100%)',
    glowCss: '0 0 20px rgba(244,114,182,0.78)',
    frameImageUrl: '/assets/frames/frame_pink_hearts_clouds.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
  {
    id: 'frame_crescent_moon_clouds',
    category: 'avatar_frame',
    name: 'إطار هلال النجوم الملكي',
    description: 'هلال ذهبي متلألئ بنجوم متدلية وغيوم بنفسجية ساحرة',
    price: 5800,
    accentHex: '#FDE047',
    ringCss: 'linear-gradient(135deg, #fef9c3 0%, #eab308 46%, #6d28d9 100%)',
    glowCss: '0 0 24px rgba(250,204,21,0.82)',
    frameImageUrl: '/assets/frames/frame_crescent_moon_clouds.webp',
    frameFit: 'contain',
    isAnimated: true,
  },
];

export const VERIFY_BADGES_CATALOG: CosmeticItem[] = [
  {
    id: 'badge_verified_blue',
    category: 'verify_badge',
    name: 'توثيق أزرق ملكي',
    description: 'علامة توثيق زرقاء أنيقة أمام اسمك',
    price: 700,
    accentHex: '#38BDF8',
    badgeColor: '#ffffff',
    badgeBg: 'linear-gradient(135deg, #38bdf8 0%, #2563eb 100%)',
    badgeKind: 'check',
  },
  {
    id: 'badge_verified_gold',
    category: 'verify_badge',
    name: 'توثيق ذهبي فاخر',
    description: 'شارة توثيق ذهبية لامعة أمام اسمك',
    price: 900,
    accentHex: '#FBBF24',
    badgeColor: '#3b1d04',
    badgeBg: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 100%)',
    badgeKind: 'check',
  },
  {
    id: 'badge_emerald_trust',
    category: 'verify_badge',
    name: 'درع الثقة الزمردي',
    description: 'وسام درع أخضر يميز حضورك',
    price: 1100,
    accentHex: '#10B981',
    badgeColor: '#ecfdf5',
    badgeBg: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
    badgeKind: 'shield',
  },
  {
    id: 'badge_crown_star',
    category: 'verify_badge',
    name: 'تاج النجوم',
    description: 'تاج ذهبي صغير يسبق اسمك دائماً',
    price: 1400,
    accentHex: '#FDE047',
    badgeColor: '#451a03',
    badgeBg: 'linear-gradient(135deg, #fef9c3 0%, #eab308 100%)',
    badgeKind: 'crown',
  },
  {
    id: 'badge_diamond_vip',
    category: 'verify_badge',
    name: 'ماسة النخبة',
    description: 'شارة ماسية نادرة أمام الاسم',
    price: 2000,
    accentHex: '#A78BFA',
    badgeColor: '#ffffff',
    badgeBg: 'linear-gradient(135deg, #c084fc 0%, #38bdf8 100%)',
    badgeKind: 'diamond',
  },
  {
    id: 'badge_imperial_flame',
    category: 'verify_badge',
    name: 'وسام الأسطورة',
    description: 'شعلة ذهبية متقدة للمشتركين المميزين',
    price: 2800,
    accentHex: '#FB7185',
    badgeColor: '#fff7ed',
    badgeBg: 'linear-gradient(135deg, #fbbf24 0%, #e11d48 100%)',
    badgeKind: 'flame',
  },
  {
    id: 'badge_anim_royal_pulse',
    category: 'verify_badge',
    name: 'توثيق ملكي متحرك',
    description: 'علامة توثيق ذهبية نابضة بحلقة ضوئية متحركة',
    price: 3500,
    accentHex: '#FACC15',
    badgeColor: '#3b1d04',
    badgeBg: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
    badgeKind: 'check',
    isAnimated: true,
    badgeAnimation: 'pulse_ring',
  },
  {
    id: 'badge_anim_cyan_shimmer',
    category: 'verify_badge',
    name: 'توثيق أزرق متلألئ متحرك',
    description: 'شارة توثيق زرقاء متوهجة بلمعان مستمر',
    price: 3200,
    accentHex: '#38BDF8',
    badgeColor: '#ffffff',
    badgeBg: 'linear-gradient(135deg, #67e8f9 0%, #0284c7 60%, #1d4ed8 100%)',
    badgeKind: 'check',
    isAnimated: true,
    badgeAnimation: 'shimmer',
  },
  {
    id: 'badge_anim_rainbow_vip',
    category: 'verify_badge',
    name: 'توثيق طيفي متحرك VIP',
    description: 'حلقة طيفية متدرجة تدور باستمرار حول علامة التوثيق',
    price: 500,
    currency: 'gems',
    accentHex: '#C084FC',
    badgeColor: '#ffffff',
    badgeBg: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 50%, #06b6d4 100%)',
    badgeKind: 'diamond',
    isAnimated: true,
    badgeAnimation: 'rainbow',
  },
  {
    id: 'badge_anim_star_sparkle',
    category: 'verify_badge',
    name: 'توثيق نجمة النخبة المتحرك',
    description: 'نجمة ذهبية متلألئة بحركة بريق ناعمة أمام الاسم',
    price: 350,
    currency: 'gems',
    accentHex: '#FDE047',
    badgeColor: '#451a03',
    badgeBg: 'linear-gradient(135deg, #fef9c3 0%, #facc15 50%, #fb7185 100%)',
    badgeKind: 'star',
    isAnimated: true,
    badgeAnimation: 'sparkle',
  },
];

export const CHAT_FRAMES_CATALOG: CosmeticItem[] = [
  {
    id: 'chat_frame_gold',
    category: 'chat_frame',
    name: 'فقاعة ذهبية مصقولة',
    description: 'إطار ذهبي أنيق حول رسائلك داخل الدردشة',
    price: 700,
    accentHex: '#F5C451',
    bubbleBg: 'linear-gradient(135deg, rgba(64,34,12,0.92) 0%, rgba(36,18,52,0.95) 100%)',
    bubbleBorder: '1.5px solid rgba(245,196,81,0.78)',
    bubbleShadow: '0 0 14px rgba(245,196,81,0.22), inset 0 1px 0 rgba(255,243,190,0.28)',
  },
  {
    id: 'chat_frame_royal_purple',
    category: 'chat_frame',
    name: 'فقاعة المخمل البنفسجي',
    description: 'تصميم مخملي ملكي بحد لامع',
    price: 950,
    accentHex: '#C084FC',
    bubbleBg: 'linear-gradient(135deg, rgba(88,28,135,0.92) 0%, rgba(42,14,78,0.96) 100%)',
    bubbleBorder: '1.5px solid rgba(216,180,254,0.68)',
    bubbleShadow: '0 0 14px rgba(168,85,247,0.28), inset 0 1px 0 rgba(243,232,255,0.25)',
  },
  {
    id: 'chat_frame_emerald_silk',
    category: 'chat_frame',
    name: 'فقاعة الزمرد الحريري',
    description: 'حد زمردي راقٍ يبرز رسائلك بوضوح',
    price: 1200,
    accentHex: '#34D399',
    bubbleBg: 'linear-gradient(135deg, rgba(6,78,59,0.88) 0%, rgba(19,24,48,0.95) 100%)',
    bubbleBorder: '1.5px solid rgba(52,211,153,0.68)',
    bubbleShadow: '0 0 14px rgba(16,185,129,0.22), inset 0 1px 0 rgba(167,243,208,0.25)',
  },
  {
    id: 'chat_frame_crimson_vip',
    category: 'chat_frame',
    name: 'فقاعة الياقوت الملكي',
    description: 'عنابي ملكي مطرّز بحدود ذهبية',
    price: 1500,
    accentHex: '#F43F5E',
    bubbleBg: 'linear-gradient(135deg, rgba(112,15,58,0.93) 0%, rgba(42,10,56,0.96) 100%)',
    bubbleBorder: '1.5px solid rgba(251,191,36,0.75)',
    bubbleShadow: '0 0 18px rgba(225,29,72,0.26), inset 0 1px 0 rgba(253,230,138,0.28)',
  },
  {
    id: 'chat_frame_starlight',
    category: 'chat_frame',
    name: 'فقاعة ضوء النجوم',
    description: 'تدرّج سماوي ذهبي فاخر للنخبة',
    price: 2000,
    accentHex: '#7DD3FC',
    bubbleBg: 'linear-gradient(135deg, rgba(23,37,84,0.94) 0%, rgba(76,29,149,0.92) 100%)',
    bubbleBorder: '1.5px solid rgba(125,211,252,0.78)',
    bubbleShadow: '0 0 18px rgba(56,189,248,0.28), inset 0 1px 0 rgba(224,242,254,0.3)',
  },
];

export const CHAT_WALLPAPERS_CATALOG: CosmeticItem[] = [
  {
    id: 'chat_wp_royal_nebula',
    category: 'chat_wallpaper',
    name: 'سديم القصر البنفسجي',
    description: 'خلفية بنفسجية عميقة مع هالات ضوئية ناعمة',
    price: 600,
    accentHex: '#C084FC',
    wallpaperCss:
      'radial-gradient(circle at 20% 20%, rgba(168,85,247,0.28), transparent 45%), radial-gradient(circle at 80% 80%, rgba(245,196,81,0.18), transparent 48%), linear-gradient(180deg, rgba(32,12,64,0.88) 0%, rgba(16,6,34,0.94) 100%)',
  },
  {
    id: 'chat_wp_golden_velvet',
    category: 'chat_wallpaper',
    name: 'مخمل الليل الذهبي',
    description: 'دفء ذهبي مخملي يليق بالمحادثات الخاصة',
    price: 1000,
    accentHex: '#FBBF24',
    wallpaperCss:
      'radial-gradient(ellipse at 50% 10%, rgba(245,158,11,0.26), transparent 55%), radial-gradient(ellipse at 20% 90%, rgba(139,92,246,0.22), transparent 50%), linear-gradient(180deg, rgba(38,16,32,0.9) 0%, rgba(18,7,32,0.95) 100%)',
  },
  {
    id: 'chat_wp_lounge_night',
    category: 'chat_wallpaper',
    name: 'سهرة الأضواء الدافئة',
    description: 'صورة خلفية دافئة ومريحة لقراءة الدردشة',
    price: 1400,
    accentHex: '#FB923C',
    imageUrl: '/src/assets/images/room_cover_lounge_1796810341490.jpg',
  },
  {
    id: 'chat_wp_oud_royal',
    category: 'chat_wallpaper',
    name: 'ليالي العود الملكية',
    description: 'أجواء موسيقية فاخرة داخل شاشة المحادثة',
    price: 1400,
    accentHex: '#F5C451',
    imageUrl: '/src/assets/images/room_cover_music_1796807836224.jpg',
  },
  {
    id: 'chat_wp_imperial_palace',
    category: 'chat_wallpaper',
    name: 'القصر الإمبراطوري',
    description: 'صورة خلفية فخمة بتأثير قصر ملكي',
    price: 2200,
    accentHex: '#FDE047',
    imageUrl: '/src/assets/images/room_cover_podcast_1796810341888.jpg',
  },
];

export const STICKER_PACKS_CATALOG: CosmeticItem[] = [
  {
    id: 'sticker_power_purple',
    category: 'sticker_pack',
    name: 'باقة القوة البنفسجية',
    description: '12 ملصقاً حصرياً بشخصية النجم القوي بالنظارات الذهبية',
    price: 500,
    accentHex: '#A855F7',
    imageUrl: '/assets/stickers/power/s01.webp',
    stickers: buildPackStickers('power'),
  },
  {
    id: 'sticker_royal_crown',
    category: 'sticker_pack',
    name: 'باقة التاج الملكي',
    description: '12 ملصقاً ملكياً متوّجاً لتعابير الضحك والاحتفال',
    price: 800,
    accentHex: '#C084FC',
    imageUrl: '/assets/stickers/royal/s01.webp',
    stickers: buildPackStickers('royal'),
  },
  {
    id: 'sticker_golden_legend',
    category: 'sticker_pack',
    name: 'باقة الأسطورة الذهبية',
    description: '12 ملصقاً نارياً ذهبياً بتاج أسطوري وتعابير قوية',
    price: 1200,
    accentHex: '#F5C451',
    imageUrl: '/assets/stickers/gold/s01.webp',
    stickers: buildPackStickers('gold'),
  },
];

export const ENTRY_BANNERS_CATALOG: CosmeticItem[] = [
  {
    id: 'entry_phoenix_flame',
    category: 'entry_banner',
    name: 'لهب العنقاء المتقد',
    description: 'دخولية نارية متحركة بشرار ذهبي متطاير وهالة متقدة',
    price: 1500,
    accentHex: '#FB923C',
    entryStyle: 'phoenix_flame',
    isAnimated: true,
  },
  {
    id: 'entry_aurora_galaxy',
    category: 'entry_banner',
    name: 'شفق المجرة البنفسجي',
    description: 'موجات شفق سماوية ونجوم لامعة تنساب عند دخولك',
    price: 1800,
    accentHex: '#C084FC',
    entryStyle: 'aurora_galaxy',
    isAnimated: true,
  },
  {
    id: 'entry_sakura_bloom',
    category: 'entry_banner',
    name: 'نسيم الساكورا الذهبي',
    description: 'بتلات وردية ناعمة ولمعان دافئ يناسب شاشة الهاتف',
    price: 1600,
    accentHex: '#F472B6',
    entryStyle: 'sakura_bloom',
    isAnimated: true,
  },
  {
    id: 'entry_royal_lightning',
    category: 'entry_banner',
    name: 'برق العرش الملكي',
    description: 'وميض ذهبي وأرجواني سريع يبرز حضورك الملوكي',
    price: 2400,
    accentHex: '#FDE047',
    entryStyle: 'royal_lightning',
    isAnimated: true,
  },
  {
    id: 'entry_diamond_frost',
    category: 'entry_banner',
    name: 'جليد الألماس المتلألئ',
    description: 'انسياب كريستالي بارد ببريق ماسي متجدد',
    price: 2800,
    accentHex: '#7DD3FC',
    entryStyle: 'diamond_frost',
    isAnimated: true,
  },
  {
    id: 'entry_emerald_dragon',
    category: 'entry_banner',
    name: 'وهج التنين الزمردي',
    description: 'شريط زمردي ذهبي متحرك بطاقة متدفقة راقية',
    price: 3200,
    accentHex: '#34D399',
    entryStyle: 'emerald_dragon',
    isAnimated: true,
  },
];

export const DOMINO_BOARDS_CATALOG: CosmeticItem[] = [
  {
    id: 'domino_board_royal_emerald',
    category: 'domino_board',
    name: 'طاولة الزمرد الملكي',
    description: 'مخمل أخضر زمردي فاخر بزوايا ذهبية مصقولة · متناسق مع ظهر الزمرد',
    price: 2400,
    accentHex: '#10B981',
    imageUrl: '/src/assets/images/domino_board_royal_emerald_1798667066359.jpg',
    wallpaperCss:
      'radial-gradient(circle at 50% 45%, #0f6b47 0%, #073f29 58%, #042116 100%)',
  },
  {
    id: 'domino_board_velvet_sapphire',
    category: 'domino_board',
    name: 'طاولة الياقوت الأزرق',
    description: 'مخمل كحلي ملكي بإضاءة وسطية دافئة · متناسق مع ظهر النجم الأزرق',
    price: 2800,
    accentHex: '#38BDF8',
    imageUrl: '/src/assets/images/domino_board_velvet_sapphire_1798667068093.jpg',
    wallpaperCss:
      'radial-gradient(circle at 50% 45%, #163b78 0%, #0b2048 58%, #050f24 100%)',
  },
  {
    id: 'domino_board_imperial_mahogany',
    category: 'domino_board',
    name: 'طاولة الأوبسيديان والماهوجني',
    description: 'رخام داكن وخشب ماهوجني مطعّم بالذهب · مظهر كلاسيكي مهيب',
    price: 3600,
    accentHex: '#F5C451',
    imageUrl: '/src/assets/images/domino_board_imperial_mahogany_1798667067402.jpg',
    wallpaperCss:
      'radial-gradient(circle at 50% 45%, #4a2a1d 0%, #26140e 58%, #120805 100%)',
  },
  {
    id: 'domino_board_royal_amethyst',
    category: 'domino_board',
    name: 'طاولة المخمل البنفسجي الذهبي',
    description: 'بنفسجي ملكي عميق مع هالة ذهبية ناعمة · متناسق مع ظهر الذهب الملكي',
    price: 1800,
    accentHex: '#C084FC',
    wallpaperCss:
      'radial-gradient(circle at 50% 42%, #6333b5 0%, #311564 56%, #14062d 100%)',
  },
  {
    id: 'domino_board_crimson_velvet',
    category: 'domino_board',
    name: 'طاولة المخمل القرمزي',
    description: 'أحمر مخملي دافئ يبرز قطع الدومينو العاجية بأعلى وضوح',
    price: 2000,
    accentHex: '#F43F5E',
    wallpaperCss:
      'radial-gradient(circle at 50% 44%, #7a1830 0%, #440b1b 58%, #1d040c 100%)',
  },
];

export const DOMINO_BACKS_CATALOG: CosmeticItem[] = [
  {
    id: 'domino_back_royal_gold',
    category: 'domino_back',
    name: 'ظهر الزخرفة الملكية الذهبية',
    description: 'نقش أرابيسك ذهبي فاخر على مينا بنفسجي يظهر لمنافسيك',
    price: 1600,
    accentHex: '#F5C451',
    imageUrl: '/src/assets/images/domino_back_royal_gold_1798667067517.jpg',
    ringCss: 'linear-gradient(160deg, #5c279e 0%, #2e1058 56%, #170631 100%)',
  },
  {
    id: 'domino_back_emerald_crown',
    category: 'domino_back',
    name: 'ظهر شمس الزمرد الملكي',
    description: 'أخضر زمردي لامع بشعار شمس ذهبية · يبرز في يد المنافسين',
    price: 1900,
    accentHex: '#10B981',
    imageUrl: '/src/assets/images/domino_back_emerald_crown_1798667068256.jpg',
    ringCss: 'linear-gradient(160deg, #0d6a49 0%, #063d29 56%, #031e14 100%)',
  },
  {
    id: 'domino_back_sapphire_imperial',
    category: 'domino_back',
    name: 'ظهر بوصلة الياقوت الأزرق',
    description: 'أزرق ياقوتي ملكي بخطوط آرت ديكو ذهبية فاخرة',
    price: 2200,
    accentHex: '#38BDF8',
    imageUrl: '/src/assets/images/domino_back_sapphire_imperial_1798667069295.jpg',
    ringCss: 'linear-gradient(160deg, #173a75 0%, #0b1f46 56%, #040d21 100%)',
  },
  {
    id: 'domino_back_sultan_gold',
    category: 'domino_back',
    name: 'ظهر سبائك الذهب المصقول',
    description: 'درع ذهبي معدني لامع بحفر هندسي ناعم للمحترفين',
    price: 2500,
    accentHex: '#FBBF24',
    ringCss: 'linear-gradient(160deg, #e7bc55 0%, #a57116 55%, #5c3a06 100%)',
  },
  {
    id: 'domino_back_ruby_silk',
    category: 'domino_back',
    name: 'ظهر الياقوت القرمزي',
    description: 'قرمزي ملكي مع إطار ذهبي متوهج متناسق مع الطاولة القرمزية',
    price: 1500,
    accentHex: '#FB7185',
    ringCss: 'linear-gradient(160deg, #881a38 0%, #4e0c20 55%, #24040e 100%)',
  },
];

export const UNO_BOARDS_CATALOG: CosmeticItem[] = [
  {
    id: 'uno_board_royal_amethyst',
    category: 'uno_board',
    name: 'غلاف البنفسجي الملكي',
    description: 'مخمل أرجواني دمشقي بنقوش ذهبية ناعمة — الطابع الكلاسيكي الفاخر للأونو',
    price: 1800,
    accentHex: '#C084FC',
    imageUrl: '/src/assets/images/uno_table_felt_bg_1798770733411.jpg',
    wallpaperCss:
      'radial-gradient(ellipse 92% 76% at 50% 48%, #441e82 0%, #250d4d 60%, #160730 100%)',
  },
  {
    id: 'uno_board_royal_emerald',
    category: 'uno_board',
    name: 'غلاف الزمرد الملكي',
    description: 'مخمل أخضر زمردي فاخر بتطريز ذهبي دقيق يبرز ألوان الأوراق بوضوح',
    price: 2400,
    accentHex: '#10B981',
    imageUrl: '/src/assets/images/uno_board_emerald_royal_1798788082755.jpg',
    wallpaperCss:
      'radial-gradient(ellipse 92% 76% at 50% 48%, #0f6b47 0%, #073f29 60%, #042116 100%)',
  },
  {
    id: 'uno_board_sapphire_velvet',
    category: 'uno_board',
    name: 'غلاف الياقوت السماوي',
    description: 'مخمل أزرق ليلي بزخارف نجمية ذهبية مصقولة لهدوء وأناقة عالية',
    price: 2800,
    accentHex: '#38BDF8',
    imageUrl: '/src/assets/images/uno_board_sapphire_velvet_1798788082306.jpg',
    wallpaperCss:
      'radial-gradient(ellipse 92% 76% at 50% 48%, #163b78 0%, #0b2048 60%, #050f24 100%)',
  },
  {
    id: 'uno_board_crimson_gold',
    category: 'uno_board',
    name: 'غلاف المخمل القرمزي',
    description: 'عنابي قرمزي دافئ مع نقوش باروكية بلمسة ذهبية وردية فخمة',
    price: 2200,
    accentHex: '#F43F5E',
    imageUrl: '/src/assets/images/uno_board_crimson_gold_1798788084052.jpg',
    wallpaperCss:
      'radial-gradient(ellipse 92% 76% at 50% 48%, #6d142c 0%, #3d0919 60%, #1d040c 100%)',
  },
  {
    id: 'uno_board_obsidian_gold',
    category: 'uno_board',
    name: 'غلاف الأوبسيديان والذهب',
    description: 'شامواه أسود داكن بخطوط آرت ديكو ذهبية فاخرة لأقصى تباين للبطاقات',
    price: 3200,
    accentHex: '#FBBF24',
    imageUrl: '/src/assets/images/uno_board_obsidian_gold_1798788083826.jpg',
    wallpaperCss:
      'radial-gradient(ellipse 92% 76% at 50% 48%, #2a2433 0%, #16121d 60%, #0b090f 100%)',
  },
];

export const ALL_COSMETICS_CATALOG: CosmeticItem[] = [
  ...AVATAR_FRAMES_CATALOG,
  ...VERIFY_BADGES_CATALOG,
  ...CHAT_FRAMES_CATALOG,
  ...CHAT_WALLPAPERS_CATALOG,
  ...ENTRY_BANNERS_CATALOG,
  ...STICKER_PACKS_CATALOG,
  ...DOMINO_BOARDS_CATALOG,
  ...DOMINO_BACKS_CATALOG,
  ...UNO_BOARDS_CATALOG,
];

let liveCosmeticsCatalog: CosmeticItem[] = ALL_COSMETICS_CATALOG;

export function setLiveCosmeticsCatalog(items: CosmeticItem[]): void {
  if (Array.isArray(items) && items.length > 0) {
    liveCosmeticsCatalog = items;
  }
}

export function getLiveCosmeticsCatalog(): CosmeticItem[] {
  return liveCosmeticsCatalog;
}

export function findCosmeticItem(itemId?: string | null): CosmeticItem | undefined {
  if (!itemId) return undefined;
  return (
    liveCosmeticsCatalog.find((item) => item.id === itemId) ??
    ALL_COSMETICS_CATALOG.find((item) => item.id === itemId)
  );
}

export function getCosmeticsByCategory(category: CosmeticCategory): CosmeticItem[] {
  return liveCosmeticsCatalog.filter((item) => item.category === category && item.enabled !== false);
}

export function isValidStickerAssetUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (/^\/assets\/stickers\/(power|royal|gold)\/s(0[1-9]|1[0-2])\.webp$/.test(trimmed)) {
    return true;
  }
  if (/^\/assets\/stickers\/animated\/[a-z0-9_]{2,40}\.svg$/.test(trimmed)) {
    return true;
  }
  if (/^\/uploads\/(gifts|rooms|chat|store)\/[a-zA-Z0-9_.\-]+\.(png|jpg|jpeg|webp|gif)$/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function getUserOwnedStickerPacks(ownedCosmetics?: string[], isPrimaryOwner?: boolean): CosmeticItem[] {
  const packs = liveCosmeticsCatalog.filter(
    (item) => item.category === 'sticker_pack' && item.enabled !== false
  );
  if (isPrimaryOwner) return packs;
  const owned = new Set(ownedCosmetics ?? []);
  return packs.filter((pack) => owned.has(pack.id));
}

export const TEMP_GIFT_FRAME_DURATION_MS = 3 * 60 * 1000; // 3 minutes

export function resolveEffectiveAvatarFrame(
  subject?: {
    equippedAvatarFrame?: string;
    avatarFrame?: string;
    tempAvatarFrameId?: string;
    tempAvatarFrameExpiresAt?: number;
  } | null,
  now = Date.now()
): string | undefined {
  if (!subject) return undefined;
  if (
    subject.tempAvatarFrameId &&
    typeof subject.tempAvatarFrameExpiresAt === 'number' &&
    subject.tempAvatarFrameExpiresAt > now
  ) {
    return subject.tempAvatarFrameId;
  }
  return subject.equippedAvatarFrame ?? subject.avatarFrame ?? undefined;
}
