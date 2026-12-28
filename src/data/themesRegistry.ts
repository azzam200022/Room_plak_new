import type { RoomThemeItem, VipPackage } from '../types';

export const ROOM_THEMES_CATALOG: RoomThemeItem[] = [
  {
    id: 'theme_royal_spotlight',
    name: 'العرش الملكي الذهبي',
    category: 'gallery',
    price: 0,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(245,158,11,0.34), rgba(124,58,237,0.22) 48%, #070512 95%)',
    imageUrl: '/src/assets/images/hero_voice_lounge_1796807836054.jpg',
    accentHex: '#F59E0B',
  },
  {
    id: 'theme_velvet_oud',
    name: 'ليالي العود والطرب',
    category: 'gallery',
    price: 0,
    gradientCss:
      'radial-gradient(ellipse 80% 50% at 50% 8%, rgba(217,119,6,0.32), rgba(88,28,135,0.26) 52%, #070512 95%)',
    imageUrl: '/src/assets/images/room_cover_music_1796807836224.jpg',
    accentHex: '#FBBF24',
  },
  {
    id: 'theme_violet_aurora',
    name: 'الشفق البنفسجي',
    category: 'gallery',
    price: 0,
    gradientCss:
      'radial-gradient(ellipse 80% 50% at 50% 10%, rgba(168,85,247,0.36), rgba(30,27,75,0.28) 54%, #060410 95%)',
    imageUrl: '/src/assets/images/room_cover_creative_1796810342333.jpg',
    accentHex: '#A855F7',
  },
  {
    id: 'theme_golden_falcon',
    name: 'صقر الصحراء الملكي',
    category: 'premium',
    price: 2500,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(245,158,11,0.42), rgba(147,51,234,0.28) 50%, #090614 96%)',
    imageUrl: '/src/assets/images/room_cover_poetry_1796810341142.jpg',
    accentHex: '#F59E0B',
  },
  {
    id: 'theme_supercar_crimson',
    name: 'حلبة الأضواء الملكية',
    category: 'premium',
    price: 4500,
    gradientCss:
      'radial-gradient(ellipse 85% 52% at 50% 5%, rgba(251,146,60,0.38), rgba(190,18,60,0.26) 46%, #070512 95%)',
    imageUrl: '/src/assets/images/room_cover_lounge_1796810341490.jpg',
    accentHex: '#FB923C',
  },
  {
    id: 'theme_cosmic_studio',
    name: 'استوديو المجرة الصوتي',
    category: 'premium',
    price: 6000,
    gradientCss:
      'radial-gradient(ellipse 85% 52% at 50% 6%, rgba(56,189,248,0.3), rgba(124,58,237,0.34) 50%, #050411 96%)',
    imageUrl: '/src/assets/images/room_cover_tech_1796807836292.jpg',
    accentHex: '#38BDF8',
  },
  {
    id: 'theme_imperial_palace',
    name: 'القصر الإمبراطوري',
    category: 'customize',
    price: 15000,
    gradientCss:
      'radial-gradient(ellipse 90% 55% at 50% 0%, rgba(253,224,71,0.42), rgba(109,40,217,0.34) 48%, #070412 96%)',
    imageUrl: '/src/assets/images/room_cover_podcast_1796810341888.jpg',
    accentHex: '#FDE047',
  },
  {
    id: 'theme_obsidian_emerald',
    name: 'زمرد الليل الفاخر',
    category: 'customize',
    price: 9000,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(16,185,129,0.32), rgba(124,58,237,0.26) 50%, #050811 96%)',
    accentHex: '#10B981',
  },
  // Animated Fantasy Room Backgrounds
  {
    id: 'theme_anim_aurora_palace',
    name: 'قصر الشفق الخيالي ✨',
    category: 'gallery',
    price: 0,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(168,85,247,0.36), rgba(250,204,21,0.18) 45%, #070316 96%)',
    accentHex: '#FDE047',
    isAnimated: true,
    animatedVariant: 'aurora_palace',
  },
  {
    id: 'theme_anim_starlight_cosmos',
    name: 'مجرة النجوم والشهب',
    category: 'premium',
    price: 3800,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 10%, rgba(99,102,241,0.38), rgba(236,72,153,0.22) 52%, #040312 96%)',
    accentHex: '#818CF8',
    isAnimated: true,
    animatedVariant: 'starlight_cosmos',
  },
  {
    id: 'theme_anim_golden_ember',
    name: 'لهب الذهب الملكي',
    category: 'premium',
    price: 5200,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 80%, rgba(245,158,11,0.42), rgba(190,18,60,0.22) 52%, #0d050b 96%)',
    accentHex: '#F59E0B',
    isAnimated: true,
    animatedVariant: 'golden_ember',
  },
  {
    id: 'theme_anim_crystal_lagoon',
    name: 'بحيرة الكريستال الساحرة',
    category: 'premium',
    price: 4200,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 40% 20%, rgba(56,189,248,0.36), rgba(45,212,191,0.24) 55%, #041022 96%)',
    accentHex: '#38BDF8',
    isAnimated: true,
    animatedVariant: 'crystal_lagoon',
  },
  {
    id: 'theme_anim_royal_sakura',
    name: 'بستان الساكورا الملكي',
    category: 'customize',
    price: 6800,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 30% 18%, rgba(244,114,182,0.36), rgba(192,132,252,0.24) 52%, #13051e 96%)',
    accentHex: '#F472B6',
    isAnimated: true,
    animatedVariant: 'royal_sakura',
  },
  {
    id: 'theme_anim_emerald_mist',
    name: 'غابة الزمرد المضيئة',
    category: 'customize',
    price: 7500,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 35% 24%, rgba(16,185,129,0.38), rgba(250,204,21,0.2) 54%, #041414 96%)',
    accentHex: '#34D399',
    isAnimated: true,
    animatedVariant: 'emerald_mist',
  },
  // Fantasy Animal Wallpapers (usable in both voice rooms and chats)
  {
    id: 'theme_fantasy_phoenix',
    name: 'عنقاء النجوم الذهبية',
    category: 'gallery',
    price: 0,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 15%, rgba(245,158,11,0.36), rgba(109,40,217,0.28) 52%, #070412 96%)',
    imageUrl: '/src/assets/images/fantasy_phoenix_night_1798227507421.jpg',
    accentHex: '#FBBF24',
  },
  {
    id: 'theme_fantasy_moon_wolf',
    name: 'ذئب القمر الفضي',
    category: 'premium',
    price: 2200,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 12%, rgba(167,139,250,0.34), rgba(30,27,75,0.34) 55%, #060412 96%)',
    imageUrl: '/src/assets/images/fantasy_moon_wolf_1798227506561.jpg',
    accentHex: '#C4B5FD',
  },
  {
    id: 'theme_fantasy_peacock',
    name: 'طاووس الزمرد الملكي',
    category: 'premium',
    price: 3000,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 10%, rgba(45,212,191,0.30), rgba(59,130,246,0.26) 52%, #040914 96%)',
    imageUrl: '/src/assets/images/fantasy_royal_peacock_1798227506517.jpg',
    accentHex: '#2DD4BF',
  },
  {
    id: 'theme_fantasy_dragon',
    name: 'تنين المجرة البنفسجي',
    category: 'customize',
    price: 4500,
    gradientCss:
      'radial-gradient(ellipse 85% 55% at 50% 10%, rgba(192,132,252,0.36), rgba(245,158,11,0.20) 52%, #070312 96%)',
    imageUrl: '/src/assets/images/fantasy_cosmic_dragon_1798227508667.jpg',
    accentHex: '#E879F9',
  },
];

export const VIP_PACKAGES: VipPackage[] = [
  {
    id: 'vip_silver',
    tier: 'silver',
    name: 'VIP الفضية',
    priceCoins: 1500,
    currency: 'coins',
    badgeColor: '#CBD5E1',
    perks: [
      'إشعار دخول حصري (المستوى 1 — الإطار البرونزي الأنيق)',
      'إطار فضي لامع على المايك',
      'شارة VIP في الدردشة وإيموجي حصرية',
    ],
  },
  {
    id: 'vip_gold',
    tier: 'gold',
    name: 'VIP الذهبية',
    priceCoins: 4500,
    currency: 'coins',
    badgeColor: '#FBBF24',
    perks: [
      'إشعار دخول متوّج (المستوى 2 — بنفسجي فاخر بإطار ذهبي وتاج)',
      'إطار ذهبي متوهج على المنصة',
      'دخول الغرف المكتظة بأولوية وخصم تلقائي للخلفيات',
    ],
  },
  {
    id: 'vip_royal',
    tier: 'royal',
    name: 'VIP الملكية',
    priceCoins: 12000,
    currency: 'coins',
    badgeColor: '#C084FC',
    perks: [
      'إشعار دخول إمبراطوري (المستوى 3 — أجنحة ذهبية وتاج ملكي مرصّع)',
      'تاج ملكي خاص وهالة بنفسجية ذهبية',
      'صلاحية تخصيص خلفيات فاخرة مجاناً',
    ],
  },
];

let liveRoomThemesCatalog: RoomThemeItem[] = ROOM_THEMES_CATALOG;

export function setLiveRoomThemesCatalog(items: RoomThemeItem[]): void {
  if (Array.isArray(items) && items.length > 0) {
    liveRoomThemesCatalog = items;
  }
}

export function getLiveRoomThemesCatalog(): RoomThemeItem[] {
  return liveRoomThemesCatalog;
}

let liveVipPackagesCatalog: VipPackage[] = VIP_PACKAGES;

export function setLiveVipPackagesCatalog(items: VipPackage[]): void {
  if (Array.isArray(items) && items.length > 0) {
    liveVipPackagesCatalog = items;
  }
}

export function getLiveVipPackagesCatalog(): VipPackage[] {
  return liveVipPackagesCatalog;
}

export function resolveRoomTheme(backgroundId?: string): RoomThemeItem {
  return (
    liveRoomThemesCatalog.find((t) => t.id === backgroundId) ??
    ROOM_THEMES_CATALOG.find((t) => t.id === backgroundId) ??
    liveRoomThemesCatalog[0] ??
    ROOM_THEMES_CATALOG[0]
  );
}
