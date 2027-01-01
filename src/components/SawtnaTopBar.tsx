import React from 'react';
import type { UserProfile } from '../types';
import { isUserPrimaryOwner, hasUserUnlimitedCoins } from '../utils/ownerPrivileges';

export interface SawtnaTopBarProps {
  currentUser: UserProfile;
  activeTab: string;
  unclaimedQuestsCount: number;
  unreadNotificationsCount: number;
  onLogoClick: () => void;
  onOpenGems: () => void;
  onOpenCoins: () => void;
  onOpenQuests: () => void;
  onOpenStore: () => void;
  onOpenNotifications: () => void;
}

function formatCompactNum(raw: number): string {
  const n = Math.max(0, Math.floor(Number(raw) || 0));
  if (n >= 1_000_000) {
    const val = (n / 1_000_000).toFixed(n % 1_000_000 >= 100_000 ? 1 : 0);
    return `${val.replace(/\.0$/, '')}M`;
  }
  if (n >= 1_000) {
    const val = (n / 1_000).toFixed(n % 1_000 >= 100 ? 1 : 0);
    return `${val.replace(/\.0$/, '')}K`;
  }
  return n.toLocaleString('en-US');
}

function SawtnaShieldLogoSvg() {
  return (
    <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0 drop-shadow-[0_3px_8px_rgba(240,181,61,0.45)]" aria-hidden="true">
      <defs>
        <linearGradient id="stbGold" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#fff4c4" />
          <stop offset="45%" stopColor="#f0b53d" />
          <stop offset="100%" stopColor="#a86a12" />
        </linearGradient>
        <linearGradient id="stbShieldBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#42206b" />
          <stop offset="100%" stopColor="#1b0b33" />
        </linearGradient>
      </defs>
      {/* Crown on top */}
      <path
        d="M21 18 L24 9 L32 14 L40 9 L43 18 Z"
        fill="url(#stbGold)"
        stroke="#fff3c4"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="8.5" r="1.5" fill="#fff4c4" />
      <circle cx="32" cy="11.5" r="1.7" fill="#fff4c4" />
      <circle cx="40" cy="8.5" r="1.5" fill="#fff4c4" />
      {/* Winged outer accents */}
      <path d="M12 28 L6 25 L8 31 L5 33 L11 35" fill="none" stroke="url(#stbGold)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M52 28 L58 25 L56 31 L59 33 L53 35" fill="none" stroke="url(#stbGold)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Ornate Shield */}
      <path
        d="M32 19 L49 25 V37 C49 48 41.5 55 32 59 C22.5 55 15 48 15 37 V25 Z"
        fill="url(#stbShieldBg)"
        stroke="url(#stbGold)"
        strokeWidth="2.8"
      />
      <path
        d="M32 22.5 L45.5 27.3 V37 C45.5 45.8 39.6 51.6 32 55 C24.4 51.6 18.5 45.8 18.5 37 V27.3 Z"
        fill="none"
        stroke="#ffe599"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      {/* 5 Soundwave Bars */}
      <rect x="22" y="34.5" width="2.6" height="8" rx="1.3" fill="url(#stbGold)" />
      <rect x="26.5" y="29" width="2.8" height="19" rx="1.4" fill="url(#stbGold)" />
      <rect x="30.8" y="25.5" width="3" height="26" rx="1.5" fill="url(#stbGold)" />
      <rect x="35.3" y="29" width="2.8" height="19" rx="1.4" fill="url(#stbGold)" />
      <rect x="39.8" y="34.5" width="2.6" height="8" rx="1.3" fill="url(#stbGold)" />
    </svg>
  );
}

function Coin3DSvg() {
  return (
    <svg viewBox="0 0 36 36" className="h-[22px] w-[22px] shrink-0 drop-shadow-[0_2px_5px_rgba(240,181,61,0.5)]" aria-hidden="true">
      <defs>
        <radialGradient id="stbCoinRim" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fff5cc" />
          <stop offset="55%" stopColor="#f0b53d" />
          <stop offset="100%" stopColor="#9c610d" />
        </radialGradient>
        <radialGradient id="stbCoinInner" cx="40%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#f8cf65" />
          <stop offset="100%" stopColor="#ba7b18" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="16" fill="url(#stbCoinRim)" stroke="#fff4c4" strokeWidth="1" />
      <circle cx="18" cy="18" r="12" fill="url(#stbCoinInner)" stroke="#8c5408" strokeOpacity="0.45" strokeWidth="1" />
      <rect x="13" y="15" width="1.9" height="6" rx="0.95" fill="#fff5cc" />
      <rect x="16.2" y="11.5" width="2" height="13" rx="1" fill="#fff5cc" />
      <rect x="19.5" y="13.5" width="2" height="9" rx="1" fill="#fff5cc" />
      <rect x="22.7" y="15.5" width="1.9" height="5" rx="0.95" fill="#fff5cc" />
    </svg>
  );
}

function Diamond3DSvg() {
  return (
    <svg viewBox="0 0 36 36" className="h-[22px] w-[22px] shrink-0 drop-shadow-[0_2px_6px_rgba(72,198,239,0.65)]" aria-hidden="true">
      <defs>
        <linearGradient id="stbDiaTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d8f6ff" />
          <stop offset="50%" stopColor="#48c6ef" />
          <stop offset="100%" stopColor="#167eb8" />
        </linearGradient>
        <linearGradient id="stbDiaLeft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7de2ff" />
          <stop offset="100%" stopColor="#0f5f96" />
        </linearGradient>
        <linearGradient id="stbDiaRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#48c6ef" />
          <stop offset="100%" stopColor="#0c4673" />
        </linearGradient>
      </defs>
      <polygon points="9,7 27,7 33,15 18,31 3,15" fill="url(#stbDiaTop)" stroke="#e4f9ff" strokeWidth="0.9" strokeLinejoin="round" />
      <polygon points="3,15 12,15 18,31" fill="url(#stbDiaLeft)" />
      <polygon points="12,15 24,15 18,31" fill="#35b9ea" />
      <polygon points="24,15 33,15 18,31" fill="url(#stbDiaRight)" />
      <polygon points="12,15 18,7 24,15" fill="#c7f2ff" fillOpacity="0.85" />
      <polygon points="9,7 18,7 12,15 3,15" fill="#ffffff" fillOpacity="0.28" />
    </svg>
  );
}

function Store3DSvg() {
  return (
    <svg viewBox="0 0 40 40" className="h-[24px] w-[24px] drop-shadow-[0_3px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
      <defs>
        <linearGradient id="stbStoreWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8553c7" />
          <stop offset="100%" stopColor="#3c1d69" />
        </linearGradient>
        <linearGradient id="stbStoreGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff0a6" />
          <stop offset="100%" stopColor="#d99722" />
        </linearGradient>
      </defs>
      <rect x="6" y="18" width="28" height="16" rx="3" fill="url(#stbStoreWall)" stroke="#f0b53d" strokeWidth="1.2" />
      <rect x="15" y="23" width="10" height="11" rx="1.5" fill="#230e42" stroke="#f0b53d" strokeWidth="0.9" />
      <rect x="9" y="23" width="4.5" height="5" rx="1" fill="#ffe694" />
      <rect x="26.5" y="23" width="4.5" height="5" rx="1" fill="#ffe694" />
      <path d="M5 18 L8 8 H32 L35 18 Z" fill="url(#stbStoreGold)" stroke="#fff3c4" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M12.5 8 L11 18 H15.5 L16.2 8 Z" fill="#6b34ad" />
      <path d="M23.8 8 L24.5 18 H29 L27.5 8 Z" fill="#6b34ad" />
      <circle cx="8" cy="18.5" r="3" fill="#f0b53d" />
      <circle cx="14" cy="18.5" r="3" fill="#6b34ad" />
      <circle cx="20" cy="18.5" r="3" fill="#f0b53d" />
      <circle cx="26" cy="18.5" r="3" fill="#6b34ad" />
      <circle cx="32" cy="18.5" r="3" fill="#f0b53d" />
    </svg>
  );
}

function Tasks3DSvg() {
  return (
    <svg viewBox="0 0 40 40" className="h-[24px] w-[24px] drop-shadow-[0_3px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
      <defs>
        <linearGradient id="stbBoardGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde694" />
          <stop offset="100%" stopColor="#b97b18" />
        </linearGradient>
        <linearGradient id="stbPaper" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="100%" stopColor="#dfd5c7" />
        </linearGradient>
      </defs>
      <rect x="7" y="9" width="22" height="26" rx="3.5" fill="url(#stbBoardGold)" stroke="#fff4c4" strokeWidth="0.9" />
      <rect x="10" y="13" width="16" height="19" rx="2" fill="url(#stbPaper)" />
      <rect x="13.5" y="6" width="9" height="5" rx="2" fill="url(#stbBoardGold)" stroke="#fff4c4" strokeWidth="0.8" />
      <path d="M12.5 18.5 L14 20 L16.8 17" fill="none" stroke="#16a34a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18.5" y="18" width="5.5" height="1.8" rx="0.9" fill="#9c8aa8" />
      <path d="M12.5 23.5 L14 25 L16.8 22" fill="none" stroke="#16a34a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18.5" y="23" width="5.5" height="1.8" rx="0.9" fill="#9c8aa8" />
      <rect x="12.5" y="28" width="11.5" height="1.8" rx="0.9" fill="#cbbad6" />
      {/* Gold pencil */}
      <g transform="rotate(-38 29 24)">
        <rect x="27" y="14" width="4.2" height="16" rx="1.2" fill="#f0b53d" stroke="#fff3c4" strokeWidth="0.6" />
        <polygon points="27,30 31.2,30 29.1,34" fill="#ffe6b3" />
      </g>
    </svg>
  );
}

function Bell3DSvg() {
  return (
    <svg viewBox="0 0 40 40" className="h-[25px] w-[25px] drop-shadow-[0_3px_7px_rgba(240,181,61,0.5)]" aria-hidden="true">
      <defs>
        <linearGradient id="stbBell" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#fff7cc" />
          <stop offset="35%" stopColor="#f8c84e" />
          <stop offset="78%" stopColor="#cf8c1d" />
          <stop offset="100%" stopColor="#8c5308" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="7.5" r="2.6" fill="url(#stbBell)" />
      <path
        d="M20 9 C13 9 10.5 14 10.5 21 V26 L7 30 H33 L29.5 26 V21 C29.5 14 27 9 20 9 Z"
        fill="url(#stbBell)"
        stroke="#fff3c4"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <ellipse cx="16.2" cy="18.5" rx="1.8" ry="6" fill="#ffffff" fillOpacity="0.4" transform="rotate(-12 16.2 18.5)" />
      <path d="M16 30.5 A4 4 0 0 0 24 30.5 Z" fill="#b37010" />
    </svg>
  );
}

export const SawtnaTopBar: React.FC<SawtnaTopBarProps> = ({
  currentUser,
  activeTab,
  unclaimedQuestsCount,
  unreadNotificationsCount,
  onLogoClick,
  onOpenGems,
  onOpenCoins,
  onOpenQuests,
  onOpenStore,
  onOpenNotifications,
}) => {
  const unlimitedCoins = isUserPrimaryOwner(currentUser) || hasUserUnlimitedCoins(currentUser);
  const coinsText = unlimitedCoins ? '∞' : formatCompactNum(currentUser.coins ?? 0);
  const gemsText = formatCompactNum(currentUser.gems ?? 0);

  return (
    <header
      dir="rtl"
      data-testid="sawtna-top-bar"
      className="sticky top-0 z-30 w-full shrink-0 overflow-hidden bg-[#1B0B33] shadow-[0_8px_24px_rgba(6,2,16,0.75)]"
    >
      <div className="relative flex h-[56px] w-full items-center justify-between gap-1.5 px-2.5 sm:px-3.5">
        {/* Subtle inner royal sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_140%_at_80%_0%,rgba(147,51,234,0.22)_0%,transparent_70%),radial-gradient(ellipse_50%_120%_at_20%_100%,rgba(72,198,239,0.12)_0%,transparent_70%)]"
        />

        {/* RIGHT (RTL Start): 3D Shield Crowned Logo + Gold Wordmark */}
        <button
          type="button"
          onClick={onLogoClick}
          className="relative z-10 flex shrink-0 items-center gap-1 rounded-xl whitespace-nowrap transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#F0B53D]"
        >
          <SawtnaShieldLogoSvg />
          <span
            className="font-display text-[17px] font-black leading-none tracking-tight sm:text-[19px]"
            style={{
              background: 'linear-gradient(180deg, #fff6cf 0%, #f0b53d 55%, #b57714 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.65))',
            }}
          >
            صوتنا
          </span>
        </button>

        {/* CENTER: 3D Translucent Currency Capsules (Coins + Gems) */}
        <div className="relative z-10 flex min-w-0 shrink items-center justify-center gap-1.5 sm:gap-2">
          {/* Coins Capsule (#F0B53D) */}
          <button
            type="button"
            onClick={onOpenCoins}
            aria-label="رصيد الذهب والمتجر"
            className="inline-flex h-[32px] min-w-0 shrink items-center gap-1 rounded-full border border-[#F0B53D]/60 bg-[linear-gradient(180deg,rgba(82,58,28,0.88)_0%,rgba(42,27,18,0.92)_100%)] pl-1 pr-1.5 shadow-[inset_0_1px_0_rgba(255,244,196,0.35),0_4px_12px_rgba(0,0,0,0.5)] transition-transform active:scale-95 whitespace-nowrap"
          >
            <Coin3DSvg />
            <span
              data-testid="topbar-coins-balance"
              className="min-w-0 truncate font-mono-num text-[11.5px] font-black tracking-tight text-[#fff2c2] tabular-nums sm:text-xs"
            >
              {coinsText}
            </span>
            <span
              aria-hidden="true"
              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-[#fff2bd]/70 bg-[linear-gradient(180deg,#fce588_0%,#d49422_100%)] text-[12px] font-black leading-none text-[#2c1502] shadow-inner"
            >
              +
            </span>
          </button>

          {/* Gems Capsule (#48C6EF) */}
          <button
            type="button"
            data-testid="topbar-gems-btn"
            onClick={onOpenGems}
            aria-label="رصيد الجواهر وشحن الوكلاء"
            className="inline-flex h-[32px] min-w-0 shrink items-center gap-1 rounded-full border border-[#48C6EF]/60 bg-[linear-gradient(180deg,rgba(32,58,92,0.88)_0%,rgba(19,29,56,0.92)_100%)] pl-1 pr-1.5 shadow-[inset_0_1px_0_rgba(186,238,255,0.38),0_4px_12px_rgba(0,0,0,0.5)] transition-transform active:scale-95 whitespace-nowrap"
          >
            <Diamond3DSvg />
            <span
              data-testid="topbar-gems-balance"
              className="min-w-0 truncate font-mono-num text-[11.5px] font-black tracking-tight text-[#e6f8ff] tabular-nums sm:text-xs"
            >
              {gemsText}
            </span>
            <span
              aria-hidden="true"
              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-[#c7f2ff]/60 bg-[linear-gradient(180deg,#645f7a_0%,#332e4a_100%)] text-[12px] font-black leading-none text-white shadow-inner"
            >
              +
            </span>
          </button>
        </div>

        {/* LEFT (RTL End): 3 Glossy 3D Action Icons with #FF3B30 Badges */}
        <div className="relative z-10 flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            data-testid="open-notifications-btn"
            onClick={onOpenNotifications}
            aria-label="الإشعارات"
            title="الإشعارات"
            className="relative flex h-[34px] w-[32px] shrink-0 items-center justify-center rounded-xl transition-transform hover:scale-105 active:scale-95"
          >
            <Bell3DSvg />
            {unreadNotificationsCount > 0 && (
              <span className="font-mono-num absolute -top-0.5 right-0 flex h-[15px] min-w-[15px] items-center justify-center rounded-full border border-[#1B0B33] bg-[#FF3B30] px-1 text-[8.5px] font-black leading-none text-white shadow">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="topbar-quests-btn"
            onClick={onOpenQuests}
            aria-label="المهام والإنجازات"
            title="المهام والإنجازات"
            className="relative flex h-[34px] w-[32px] shrink-0 items-center justify-center rounded-xl transition-transform hover:scale-105 active:scale-95"
          >
            <Tasks3DSvg />
            {unclaimedQuestsCount > 0 && (
              <span className="font-mono-num absolute -top-0.5 right-0 flex h-[15px] min-w-[15px] items-center justify-center rounded-full border border-[#1B0B33] bg-[#FF3B30] px-1 text-[8.5px] font-black leading-none text-white shadow">
                {unclaimedQuestsCount > 99 ? '99+' : unclaimedQuestsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="topbar-store-btn"
            onClick={onOpenStore}
            aria-label="المتجر"
            title="المتجر"
            className={`relative flex h-[34px] w-[32px] shrink-0 items-center justify-center rounded-xl transition-transform hover:scale-105 active:scale-95 ${
              activeTab === 'store' ? 'drop-shadow-[0_0_10px_rgba(240,181,61,0.75)]' : ''
            }`}
          >
            <Store3DSvg />
          </button>
        </div>
      </div>

      {/* Glowing Gold Hairline Divider */}
      <div
        aria-hidden="true"
        className="h-[1.5px] w-full bg-gradient-to-r from-transparent via-[#F0B53D] to-transparent opacity-90"
      />
    </header>
  );
};
