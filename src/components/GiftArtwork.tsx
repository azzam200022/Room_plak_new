import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import type { GiftItem, GiftPreferences } from '../types';
import type { ActiveComboBanner, ActiveVipShowcase } from '../utils/giftQueue';
import { scheduleGiftSfx } from '../utils/giftAudio';
import {
  computeGiftShowcaseFrame,
  detectGiftMediaOrientation,
  getGiftEdgeFeatherMaskStyle,
  getGiftShowcaseMaskStyle,
  getGiftStageBottomFadeMaskStyle,
  sanitizeDisplayMediaUrl,
} from '../utils/giftMediaLayout';

export function GiftSvg({
  giftId,
  imageUrl,
  alt,
  className = 'w-12 h-12',
  fillMode = 'cover',
}: {
  giftId: string;
  imageUrl?: string;
  alt?: string;
  className?: string;
  fillMode?: 'cover' | 'contain';
}) {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  useEffect(() => {
    if (!imageUrl || typeof window === 'undefined') return;
    const onRestored = () => setImgFailed(false);
    window.addEventListener('sawtna:media-restored', onRestored);
    return () => window.removeEventListener('sawtna:media-restored', onRestored);
  }, [imageUrl]);

  const safeImageUrl = sanitizeDisplayMediaUrl(imageUrl);
  if (safeImageUrl && !imgFailed) {
    return (
      <img
        src={safeImageUrl}
        alt={alt || giftId}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} ${fillMode === 'cover' ? 'object-cover' : 'object-contain'}`}
      />
    );
  }

  switch (giftId) {
    case 'rose':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="45%" r="50%">
              <stop offset="0%" stopColor="#FB7185" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-petal`} x1="20" y1="12" x2="58" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="45%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#9F1239" />
            </linearGradient>
            <linearGradient id={`${uid}-stem`} x1="40" y1="40" x2="40" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          <path d="M40 68V42" stroke={`url(#${uid}-stem)`} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M40 56C31 56 26 50 26 44C32 44 38 48 40 56Z" fill="#10B981" />
          <path d="M40 51C48 51 53 46 53 41C47 41 42 44 40 51Z" fill="#059669" />
          <path
            d="M40 13C29 13 22 21 23 31C24 40 31 45 40 45C49 45 56 40 57 31C58 21 51 13 40 13Z"
            fill={`url(#${uid}-petal)`}
          />
          <path
            d="M27 25C30 18 36 16 42 18C47 20 51 25 49 32C47 38 39 40 33 37C27 34 25 29 27 25Z"
            fill="#FB7185"
            fillOpacity="0.65"
          />
          <path
            d="M34 23C37 20 43 20 45 24C47 28 43 33 38 32C34 31 32 26 34 23Z"
            fill="#FFE4E6"
            fillOpacity="0.7"
          />
          <circle cx="31" cy="21" r="2" fill="#FFF1F2" fillOpacity="0.85" />
        </svg>
      );

    case 'coffee':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#D97706" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-brass`} x1="20" y1="20" x2="58" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="45%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          {/* Steam */}
          <path d="M52 25C52 21 55 19 54 15" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.75" />
          <path d="M58 26C58 22 60 20 60 17" stroke="#FCD34D" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.55" />
          {/* Arabic Dallah */}
          <path
            d="M28 24C28 20 35 20 35 24L38 35C41 39 42 48 39 56C36 62 24 62 21 56C18 48 19 39 22 35L28 24Z"
            fill={`url(#${uid}-brass)`}
            stroke="#FEF3C7"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          {/* Dallah Spout */}
          <path d="M37 36C44 33 48 26 49 21C46 27 42 30 36 32" fill={`url(#${uid}-brass)`} />
          {/* Dallah Handle */}
          <path d="M22 35C14 35 12 48 20 51" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          {/* Dallah Finial */}
          <path d="M31.5 14L34 20H29L31.5 14Z" fill="#FDE68A" />
          {/* Finjan Cup */}
          <path
            d="M46 46H64L61 58C60 61 50 61 49 58L46 46Z"
            fill="#1F2937"
            stroke="#FBBF24"
            strokeWidth="1.8"
          />
          <ellipse cx="55" cy="46" rx="9" ry="2.2" fill="#78350F" stroke="#FDE68A" strokeWidth="1" />
        </svg>
      );

    case 'oud':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#B45309" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-wood`} x1="16" y1="30" x2="54" y2="66" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="50%" stopColor="#92400E" />
              <stop offset="100%" stopColor="#451A03" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          {/* Neck & Pegbox */}
          <path d="M41 37L61 17" stroke="#78350F" strokeWidth="6" strokeLinecap="round" />
          <path d="M41 37L61 17" stroke="#FDE68A" strokeOpacity="0.4" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M58 14L67 20" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
          {/* Oud Body */}
          <ellipse
            cx="32"
            cy="49"
            rx="16"
            ry="19"
            transform="rotate(42 32 49)"
            fill={`url(#${uid}-wood)`}
            stroke="#FBBF24"
            strokeWidth="1.8"
          />
          {/* Sound Hole Rosette */}
          <circle cx="34" cy="47" r="6" fill="#111827" stroke="#FCD34D" strokeWidth="1.6" />
          <circle cx="34" cy="47" r="3" stroke="#F59E0B" strokeOpacity="0.65" strokeWidth="1" strokeDasharray="2 1.5" />
          {/* Bridge */}
          <path d="M21 53L28 60" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" />
          {/* Strings */}
          <path d="M24 56L60 17M25.5 57.5L61.5 18.5" stroke="#FEF3C7" strokeOpacity="0.8" strokeWidth="0.9" />
        </svg>
      );

    case 'mic_gold':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="45%" r="50%">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-gold`} x1="26" y1="12" x2="54" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="35%" stopColor="#FBBF24" />
              <stop offset="80%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          <rect x="30" y="14" width="20" height="33" rx="10" fill={`url(#${uid}-gold)`} stroke="#FEF3C7" strokeWidth="1.4" />
          {/* Grille pattern */}
          <path d="M33 22H47M32 27H48M33 32H47" stroke="#78350F" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
          {/* Specular highlight */}
          <rect x="34" y="18" width="3" height="18" rx="1.5" fill="#FFFBEB" fillOpacity="0.55" />
          {/* Cradle & Stand */}
          <path d="M23 36C23 45.3888 30.6112 53 40 53C49.3888 53 57 45.3888 57 36" stroke="#FCD34D" strokeWidth="3" strokeLinecap="round" />
          <path d="M40 53V64M29 64H51" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );

    case 'falcon':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#047857" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-wing`} x1="12" y1="16" x2="66" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="45%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
            <linearGradient id={`${uid}-crest`} x1="34" y1="18" x2="54" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          {/* Left & Right Swept Wings */}
          <path d="M10 26L33 24L40 36L20 42L10 26Z" fill={`url(#${uid}-wing)`} stroke="#A7F3D0" strokeWidth="1.2" />
          <path d="M70 20L46 24L41 38L62 40L70 20Z" fill={`url(#${uid}-wing)`} stroke="#A7F3D0" strokeWidth="1.2" />
          {/* Body & Tail */}
          <path d="M32 30L48 30L45 55L40 65L35 55L32 30Z" fill="#065F46" stroke="#6EE7B7" strokeWidth="1.3" />
          {/* Golden Falcon Head & Beak */}
          <path d="M34 25C34 18 46 18 46 25L43 34H37L34 25Z" fill={`url(#${uid}-crest)`} />
          <path d="M40 24L45 27L40 30Z" fill="#F59E0B" />
          <circle cx="38" cy="23.5" r="1.5" fill="#05060A" />
        </svg>
      );

    case 'crown':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#B45309" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-gold`} x1="16" y1="20" x2="64" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="30%" stopColor="#FCD34D" />
              <stop offset="70%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          {/* Inner velvet dome */}
          <path d="M22 50C24 34 32 28 40 28C48 28 56 34 58 50H22Z" fill="#7F1D1D" />
          {/* Sculpted Gold Crown */}
          <path
            d="M15 53L18 26L30 39L40 19L50 39L62 26L65 53H15Z"
            fill={`url(#${uid}-gold)`}
            stroke="#FEF3C7"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="15" y="55" width="50" height="7" rx="3.5" fill={`url(#${uid}-gold)`} stroke="#FEF3C7" strokeWidth="1.2" />
          {/* Jewels */}
          <circle cx="40" cy="17" r="3.2" fill="#FEF3C7" />
          <circle cx="18" cy="24" r="2.4" fill="#FDE68A" />
          <circle cx="62" cy="24" r="2.4" fill="#FDE68A" />
          <path d="M40 37L44 43L40 49L36 43L40 37Z" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <circle cx="27" cy="45" r="2.4" fill="#F43F5E" />
          <circle cx="53" cy="45" r="2.4" fill="#38BDF8" />
        </svg>
      );

    case 'supercar':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#0369A1" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-body`} x1="10" y1="30" x2="70" y2="55" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="40%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          {/* Ground shadow */}
          <ellipse cx="40" cy="57" rx="30" ry="4" fill="#020617" fillOpacity="0.7" />
          {/* Hypercar Chassis */}
          <path
            d="M10 47L17 37L32 29L51 30L64 38L71 45L68 51H12L10 47Z"
            fill={`url(#${uid}-body)`}
            stroke="#BAE6FD"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Canopy Glass */}
          <path d="M27 37L36 30.5H49L56 37H27Z" fill="#0F172A" stroke="#7DD3FC" strokeOpacity="0.6" strokeWidth="1" />
          {/* Headlight Glow */}
          <path d="M62 42L69 44" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M13 43L18 42" stroke="#F43F5E" strokeWidth="2.2" strokeLinecap="round" />
          {/* Alloy Wheels */}
          <circle cx="24" cy="50" r="7" fill="#090D16" stroke="#BAE6FD" strokeWidth="2" />
          <circle cx="24" cy="50" r="2.8" fill="#38BDF8" />
          <circle cx="56" cy="50" r="7" fill="#090D16" stroke="#BAE6FD" strokeWidth="2" />
          <circle cx="56" cy="50" r="2.8" fill="#38BDF8" />
        </svg>
      );

    case 'kiss':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#EC4899" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#BE185D" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-heart`} x1="16" y1="18" x2="62" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F9A8D4" />
              <stop offset="45%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#9D174D" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          <path
            d="M40 62C40 62 16 47 16 30C16 22 22 17 29 17C34 17 38 20 40 24C42 20 46 17 51 17C58 17 64 22 64 30C64 47 40 62 40 62Z"
            fill={`url(#${uid}-heart)`}
            stroke="#FCE7F3"
            strokeWidth="1.4"
          />
          <circle cx="28" cy="27" r="3.2" fill="#FFF1F2" fillOpacity="0.65" />
          <path d="M55 15L57 19L61 21L57 23L55 27L53 23L49 21L53 19L55 15Z" fill="#FDE68A" />
        </svg>
      );

    case 'star':
      return (
        <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#A855F7" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#6D28D9" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-star`} x1="16" y1="14" x2="64" y2="66" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#9333EA" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="36" fill={`url(#${uid}-bg)`} />
          <path
            d="M40 11L47.8 27.6L66 30.1L52.8 42.8L56 61L40 52.3L24 61L27.2 42.8L14 30.1L32.2 27.6L40 11Z"
            fill={`url(#${uid}-star)`}
            stroke="#FEF9C3"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M40 15L40 50M20 31L59 31" stroke="#FFFBEB" strokeOpacity="0.35" strokeWidth="1" />
        </svg>
      );

    case 'golden_yacht':
    case 'crystal_chariot':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="54%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#0369A1" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-hull`} x1="12" y1="42" x2="84" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="35%" stopColor="#FBBF24" />
              <stop offset="85%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
            <linearGradient id={`${uid}-glass`} x1="30" y1="26" x2="66" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="50" r="42" fill={`url(#${uid}-bg)`} />
          <path d="M10 68C26 63 70 63 86 68C72 74 24 74 10 68Z" fill="#0EA5E9" fillOpacity="0.35" />
          <path d="M16 72C34 69 62 69 80 72" stroke="#BAE6FD" strokeOpacity="0.65" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M28 40L36 28H58L66 40H28Z" fill={`url(#${uid}-glass)`} stroke="#FEF3C7" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M22 48L30 38H66L75 48H22Z" fill="#FFFBEB" fillOpacity="0.92" stroke="#FDE68A" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M11 50H84L74 65H21L11 50Z" fill={`url(#${uid}-hull)`} stroke="#FEF3C7" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M18 55H76" stroke="#FFFBEB" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="40" cy="43" r="1.8" fill="#0EA5E9" />
          <circle cx="48" cy="43" r="1.8" fill="#0EA5E9" />
          <circle cx="56" cy="43" r="1.8" fill="#0EA5E9" />
        </svg>
      );

    case 'private_jet':
    case 'space_shuttle':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="50%">
              <stop offset="0%" stopColor="#A855F7" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-jet`} x1="16" y1="20" x2="78" y2="76" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="45%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill={`url(#${uid}-bg)`} />
          <path d="M16 66L34 52" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.7" />
          <path d="M22 72L40 58" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.6" />
          <path d="M14 52L46 38L54 16L62 36L82 40L64 52L68 78L52 60L30 70L36 52L14 52Z" fill={`url(#${uid}-jet)`} stroke="#FEF3C7" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M46 38L74 22L58 46" fill="#0F172A" fillOpacity="0.85" stroke="#BAE6FD" strokeWidth="1.2" />
          <circle cx="62" cy="34" r="2.2" fill="#FDE68A" />
        </svg>
      );

    case 'helicopter_vip':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.36" />
              <stop offset="100%" stopColor="#78350F" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-body`} x1="24" y1="34" x2="72" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill={`url(#${uid}-bg)`} />
          <ellipse cx="52" cy="24" rx="34" ry="4.5" fill="#FDE68A" fillOpacity="0.25" stroke="#FEF3C7" strokeWidth="1.5" />
          <path d="M52 24V34" stroke="#FDE68A" strokeWidth="3" strokeLinecap="round" />
          <path d="M12 46L34 48L36 54L14 52L12 46Z" fill={`url(#${uid}-body)`} stroke="#FEF3C7" strokeWidth="1.2" />
          <circle cx="14" cy="46" r="5" stroke="#FDE68A" strokeWidth="1.4" fill="#F59E0B" fillOpacity="0.25" />
          <path d="M33 44C33 35 44 32 58 34C69 36 78 44 77 53C76 60 66 63 52 63C39 63 33 55 33 44Z" fill={`url(#${uid}-body)`} stroke="#FEF3C7" strokeWidth="1.5" />
          <path d="M53 36C64 36 73 42 74 50H53V36Z" fill="#0F172A" stroke="#7DD3FC" strokeWidth="1.2" />
          <path d="M38 71H74M46 63V71M64 63V71" stroke="#FCD34D" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'palace':
    case 'royal_castle':
    case 'sovereign_empire':
    case 'starlight_dome':
    case 'floating_island':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.44" />
              <stop offset="60%" stopColor="#A855F7" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#090D16" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-gold`} x1="18" y1="16" x2="78" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="38%" stopColor="#FBBF24" />
              <stop offset="85%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="44" fill={`url(#${uid}-bg)`} />
          <rect x="15" y="38" width="11" height="38" rx="1.5" fill="#78350F" stroke="#FDE68A" strokeWidth="1.2" />
          <path d="M14 38L20.5 24L27 38H14Z" fill={`url(#${uid}-gold)`} stroke="#FEF3C7" strokeWidth="1.1" />
          <rect x="70" y="38" width="11" height="38" rx="1.5" fill="#78350F" stroke="#FDE68A" strokeWidth="1.2" />
          <path d="M69 38L75.5 24L82 38H69Z" fill={`url(#${uid}-gold)`} stroke="#FEF3C7" strokeWidth="1.1" />
          <path d="M31 42C31 27 39 20 48 16C57 20 65 27 65 42H31Z" fill={`url(#${uid}-gold)`} stroke="#FFFBEB" strokeWidth="1.4" />
          <path d="M48 8V16" stroke="#FFFBEB" strokeWidth="2" strokeLinecap="round" />
          <circle cx="48" cy="8" r="2.5" fill="#FEF08A" />
          <rect x="26" y="42" width="44" height="34" rx="2" fill={`url(#${uid}-gold)`} stroke="#FEF3C7" strokeWidth="1.3" />
          <path d="M40 76V57C40 52.5817 43.5817 49 48 49C52.4183 49 56 52.5817 56 57V76H40Z" fill="#0B0D14" stroke="#FDE68A" strokeWidth="1.4" />
          <rect x="32" y="49" width="4" height="8" rx="2" fill="#FFFBEB" fillOpacity="0.8" />
          <rect x="60" y="49" width="4" height="8" rx="2" fill="#FFFBEB" fillOpacity="0.8" />
          <rect x="11" y="75" width="74" height="5" rx="2.5" fill="#FDE68A" stroke="#78350F" strokeWidth="1" />
        </svg>
      );

    case 'golden_dragon':
    case 'gold_phoenix':
    case 'diamond_phoenix':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#7F1D1D" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-fire`} x1="12" y1="14" x2="82" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="40%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="44" fill={`url(#${uid}-bg)`} />
          <path d="M10 26C24 22 36 28 44 40L24 52C14 44 10 35 10 26Z" fill={`url(#${uid}-fire)`} stroke="#FEF3C7" strokeWidth="1.3" />
          <path d="M86 26C72 22 60 28 52 40L72 52C82 44 86 35 86 26Z" fill={`url(#${uid}-fire)`} stroke="#FEF3C7" strokeWidth="1.3" />
          <path d="M40 30L48 12L56 30L52 68L48 84L44 68L40 30Z" fill={`url(#${uid}-fire)`} stroke="#FFFBEB" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M42 26L34 15L45 21M54 26L62 15L51 21" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="45" cy="28" r="1.8" fill="#FEF08A" />
          <circle cx="51" cy="28" r="1.8" fill="#FEF08A" />
        </svg>
      );

    case 'blue_diamond':
    case 'diamond_ring':
    case 'diamond_heart':
    case 'emerald_crest':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0369A1" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-gem`} x1="16" y1="16" x2="80" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F0F9FF" />
              <stop offset="35%" stopColor="#7DD3FC" />
              <stop offset="70%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill={`url(#${uid}-bg)`} />
          <path d="M26 22H70L84 40L48 80L12 40L26 22Z" fill={`url(#${uid}-gem)`} stroke="#E0F2FE" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 40H84M26 22L36 40L48 80L60 40L70 22M36 40L48 22L60 40" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M76 16L78 21L83 23L78 25L76 30L74 25L69 23L74 21L76 16Z" fill="#FFFBEB" />
        </svg>
      );

    case 'gold_trophy':
    case 'crystal_cup':
      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="45%" r="50%">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#92400E" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-cup`} x1="22" y1="16" x2="74" y2="76" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="35%" stopColor="#FCD34D" />
              <stop offset="80%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill={`url(#${uid}-bg)`} />
          <path d="M28 24C14 24 14 44 29 46M68 24C82 24 82 44 67 46" stroke="#FCD34D" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M28 18H68L63 48C61 57 55 62 48 62C41 62 35 57 33 48L28 18Z" fill={`url(#${uid}-cup)`} stroke="#FFFBEB" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M48 62V74M32 74H64L67 80H29L32 74Z" fill={`url(#${uid}-cup)`} stroke="#FEF3C7" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M48 28L51 35L58 36L53 41L54 48L48 44L42 48L43 41L38 36L45 35L48 28Z" fill="#FFFBEB" fillOpacity="0.85" />
        </svg>
      );

    default: {
      const MOTIF_CONFIG: Record<
        string,
        { primary: string; secondary: string; shape: 'gem' | 'cup' | 'orb' | 'wing' | 'vehicle' | 'crown' | 'music' | 'flame' | 'heart' | 'castle' }
      > = {
        tea_mint: { primary: '#34D399', secondary: '#065F46', shape: 'cup' },
        spark_heart: { primary: '#FB7185', secondary: '#9F1239', shape: 'heart' },
        clap_hands: { primary: '#FBBF24', secondary: '#B45309', shape: 'flame' },
        dates_bowl: { primary: '#D97706', secondary: '#78350F', shape: 'cup' },
        jasmine_garland: { primary: '#E879F9', secondary: '#86198F', shape: 'orb' },
        sweet_box: { primary: '#F59E0B', secondary: '#92400E', shape: 'gem' },
        lantern_small: { primary: '#FCD34D', secondary: '#B45309', shape: 'flame' },
        candy_cane: { primary: '#F472B6', secondary: '#9D174D', shape: 'heart' },
        blue_balloon: { primary: '#38BDF8', secondary: '#0369A1', shape: 'orb' },
        music_note: { primary: '#A78BFA', secondary: '#5B21B6', shape: 'music' },
        bouquet_spring: { primary: '#FB7185', secondary: '#BE123C', shape: 'heart' },
        incense_smoke: { primary: '#F59E0B', secondary: '#78350F', shape: 'flame' },
        butterfly_glow: { primary: '#2DD4BF', secondary: '#0F766E', shape: 'wing' },
        silver_ring: { primary: '#E2E8F0', secondary: '#475569', shape: 'gem' },
        perfume_oud: { primary: '#C084FC', secondary: '#6B21A8', shape: 'gem' },
        tambourine: { primary: '#FB923C', secondary: '#9A3412', shape: 'music' },
        headphones_pro: { primary: '#38BDF8', secondary: '#1E3A8A', shape: 'music' },
        velvet_rose: { primary: '#F43F5E', secondary: '#881337', shape: 'heart' },
        mabkhara: { primary: '#F59E0B', secondary: '#78350F', shape: 'cup' },
        violin_classic: { primary: '#A855F7', secondary: '#581C87', shape: 'music' },
        magic_lamp: { primary: '#FBBF24', secondary: '#92400E', shape: 'flame' },
        desert_moon: { primary: '#818CF8', secondary: '#312E81', shape: 'orb' },
        golden_key: { primary: '#F59E0B', secondary: '#92400E', shape: 'gem' },
        pearl_shell: { primary: '#67E8F9', secondary: '#155E75', shape: 'orb' },
        gold_watch: { primary: '#FBBF24', secondary: '#92400E', shape: 'orb' },
        gold_compass: { primary: '#F59E0B', secondary: '#78350F', shape: 'orb' },
        gold_crescent: { primary: '#FDE047', secondary: '#A16207', shape: 'crown' },
        arabian_horse: { primary: '#F59E0B', secondary: '#78350F', shape: 'wing' },
        gold_harp: { primary: '#FCD34D', secondary: '#B45309', shape: 'music' },
        gold_sword: { primary: '#FBBF24', secondary: '#78350F', shape: 'wing' },
        fireworks_gold: { primary: '#FB923C', secondary: '#9A3412', shape: 'flame' },
        gold_chest: { primary: '#FBBF24', secondary: '#78350F', shape: 'gem' },
        sun_medallion: { primary: '#FDE047', secondary: '#B45309', shape: 'orb' },
        sapphire_crown: { primary: '#818CF8', secondary: '#3730A3', shape: 'crown' },
        diamond_swan: { primary: '#E0F2FE', secondary: '#0284C7', shape: 'wing' },
        diamond_wings: { primary: '#67E8F9', secondary: '#0E7490', shape: 'wing' },
        neon_guitar: { primary: '#C084FC', secondary: '#6B21A8', shape: 'music' },
        royal_throne: { primary: '#A78BFA', secondary: '#4C1D95', shape: 'crown' },
        royal_train: { primary: '#D97706', secondary: '#78350F', shape: 'vehicle' },
        celestial_planet: { primary: '#38BDF8', secondary: '#312E81', shape: 'orb' },
        imperial_fleet: { primary: '#FBBF24', secondary: '#78350F', shape: 'vehicle' },
      };

      const cfg = MOTIF_CONFIG[giftId] ?? {
        primary: '#FBBF24',
        secondary: '#78350F',
        shape: 'castle',
      };

      return (
        <svg viewBox="0 0 96 96" fill="none" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor={cfg.primary} stopOpacity="0.42" />
              <stop offset="100%" stopColor={cfg.secondary} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-grad`} x1="16" y1="16" x2="80" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="35%" stopColor={cfg.primary} />
              <stop offset="100%" stopColor={cfg.secondary} />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="42" fill={`url(#${uid}-bg)`} />

          {cfg.shape === 'gem' && (
            <>
              <path
                d="M28 24H68L80 42L48 78L16 42L28 24Z"
                fill={`url(#${uid}-grad)`}
                stroke="#FFFBEB"
                strokeOpacity="0.8"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path d="M16 42H80M28 24L38 42L48 78L58 42L68 24M38 42L48 24L58 42" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" />
            </>
          )}

          {cfg.shape === 'cup' && (
            <>
              <path
                d="M26 30H70L63 64C60 70 36 70 33 64L26 30Z"
                fill={`url(#${uid}-grad)`}
                stroke="#FEF3C7"
                strokeWidth="1.6"
              />
              <path d="M68 38C78 38 78 54 65 55" stroke={cfg.primary} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M35 73H61" stroke="#FDE68A" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M43 22C43 17 47 15 45 11M53 22C53 17 57 15 55 11" stroke="#FEF3C7" strokeOpacity="0.8" strokeWidth="1.8" strokeLinecap="round" />
            </>
          )}

          {cfg.shape === 'heart' && (
            <>
              <path
                d="M48 76C48 76 18 57 18 35C18 24 26 18 35 18C41 18 46 22 48 28C50 22 55 18 61 18C70 18 78 24 78 35C78 57 48 76 48 76Z"
                fill={`url(#${uid}-grad)`}
                stroke="#FFF1F2"
                strokeWidth="1.6"
              />
              <circle cx="33" cy="32" r="4" fill="#FFFFFF" fillOpacity="0.7" />
              <path d="M66 14L68 18L72 20L68 22L66 26L64 22L60 20L64 18L66 14Z" fill="#FEF08A" />
            </>
          )}

          {cfg.shape === 'music' && (
            <>
              <circle cx="32" cy="65" r="11" fill={`url(#${uid}-grad)`} stroke="#FEF3C7" strokeWidth="1.5" />
              <circle cx="64" cy="58" r="11" fill={`url(#${uid}-grad)`} stroke="#FEF3C7" strokeWidth="1.5" />
              <path d="M41 62V26L73 19V55" stroke={cfg.primary} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M41 35L73 28" stroke="#FEF3C7" strokeOpacity="0.85" strokeWidth="2.8" />
            </>
          )}

          {cfg.shape === 'wing' && (
            <>
              <path d="M10 32L40 28L48 45L22 53L10 32Z" fill={`url(#${uid}-grad)`} stroke="#FFFBEB" strokeWidth="1.4" />
              <path d="M86 28L56 28L48 45L74 53L86 28Z" fill={`url(#${uid}-grad)`} stroke="#FFFBEB" strokeWidth="1.4" />
              <path d="M42 32L48 16L54 32L48 76L42 32Z" fill={cfg.primary} stroke="#FEF3C7" strokeWidth="1.4" />
            </>
          )}

          {cfg.shape === 'vehicle' && (
            <>
              <ellipse cx="48" cy="70" rx="34" ry="4.5" fill="#020617" fillOpacity="0.7" />
              <path
                d="M14 55L26 39L55 34L80 45L84 58L16 60L14 55Z"
                fill={`url(#${uid}-grad)`}
                stroke="#FFFBEB"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path d="M31 43L42 36H59L68 43H31Z" fill="#0F172A" stroke="#E0F2FE" strokeOpacity="0.8" strokeWidth="1.1" />
              <circle cx="30" cy="61" r="7.5" fill="#090D16" stroke="#FEF3C7" strokeWidth="2.2" />
              <circle cx="66" cy="61" r="7.5" fill="#090D16" stroke="#FEF3C7" strokeWidth="2.2" />
            </>
          )}

          {cfg.shape === 'crown' && (
            <>
              <path
                d="M18 64L23 30L37 46L48 21L59 46L73 30L78 64H18Z"
                fill={`url(#${uid}-grad)`}
                stroke="#FEF3C7"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <rect x="19" y="67" width="58" height="7" rx="3.5" fill={cfg.primary} stroke="#FEF3C7" strokeWidth="1.3" />
              <circle cx="48" cy="20" r="3.5" fill="#FFFBEB" />
            </>
          )}

          {cfg.shape === 'flame' && (
            <>
              <path
                d="M49 14C49 14 70 31 70 52C70 66 59 78 48 78C36 78 26 66 26 52C26 38 36 28 43 22C42 31 46 36 49 37C47 29 49 14 49 14Z"
                fill={`url(#${uid}-grad)`}
                stroke="#FEF3C7"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="48" cy="58" r="7.5" fill="#FFFBEB" fillOpacity="0.75" />
            </>
          )}

          {cfg.shape === 'orb' && (
            <>
              <circle cx="48" cy="48" r="25" fill={`url(#${uid}-grad)`} stroke="#FEF3C7" strokeWidth="1.6" />
              <ellipse cx="48" cy="48" rx="35" ry="10" transform="rotate(-18 48 48)" stroke="#FFFBEB" strokeOpacity="0.7" strokeWidth="2" />
              <circle cx="39" cy="39" r="5" fill="#FFFFFF" fillOpacity="0.65" />
            </>
          )}

          {cfg.shape === 'castle' && (
            <>
              <rect x="19" y="41" width="9" height="33" rx="1" fill={cfg.secondary} stroke="#FDE68A" strokeWidth="1.1" />
              <path d="M19 41L23.5 32L28 41H19Z" fill={cfg.primary} />
              <rect x="68" y="41" width="9" height="33" rx="1" fill={cfg.secondary} stroke="#FDE68A" strokeWidth="1.1" />
              <path d="M68 41L72.5 32L77 41H68Z" fill={cfg.primary} />
              <path d="M32 43C32 29 40 22 48 19C56 22 64 29 64 43H32Z" fill={`url(#${uid}-grad)`} stroke="#FEF3C7" strokeWidth="1.3" />
              <path d="M48 12V19" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" />
              <circle cx="48" cy="12" r="2" fill="#FEF3C7" />
              <rect x="27" y="43" width="42" height="31" rx="2" fill={`url(#${uid}-grad)`} stroke="#FEF3C7" strokeWidth="1.3" />
              <path d="M41 74V58C41 54.134 44.134 51 48 51C51.866 51 55 54.134 55 58V74H41Z" fill="#07080D" stroke="#FDE68A" strokeWidth="1.3" />
              <rect x="15" y="74" width="66" height="4" rx="2" fill="#FDE68A" fillOpacity="0.75" />
            </>
          )}
        </svg>
      );
    }
  }
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  rotation: number;
  vr: number;
  isRibbon: boolean;
}

function ComboBannerAudioEffect({
  banner,
  preferences,
}: {
  banner: ActiveComboBanner;
  preferences: GiftPreferences;
}) {
  useEffect(() => {
    return scheduleGiftSfx(
      banner.soundEffect,
      banner.soundPeakDelayMs,
      preferences,
      banner.comboCount
    );
  }, [
    banner.key,
    banner.comboTick,
    banner.soundEffect,
    banner.soundPeakDelayMs,
    banner.comboCount,
    preferences.sfxMuted,
    preferences.sfxVolume,
  ]);

  return null;
}

export function GiftCelebrationOverlay({
  activeVip,
  activeBanners,
  vipQueueCount = 0,
  preferences,
  drawerOpen: _drawerOpen = false,
  onSkipVip,
  onSyncVipDuration,
}: {
  activeVip: ActiveVipShowcase | null;
  activeBanners: ActiveComboBanner[];
  vipQueueCount?: number;
  preferences: GiftPreferences;
  drawerOpen?: boolean;
  onSkipVip?: () => void;
  onSyncVipDuration?: (startedAt: number, actualDurationMs: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerARef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number } | null>(null);
  const [videoDecodeFailed, setVideoDecodeFailed] = useState(false);
  const [imageDims, setImageDims] = useState<{ width: number; height: number } | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number }>(() => {
    if (typeof window === 'undefined') return { width: 430, height: 860 };
    return {
      width: Math.min(430, window.innerWidth),
      height: Math.min(860, window.innerHeight),
    };
  });

  useEffect(() => {
    const container = layerARef.current;
    if (!container) return;
    const updateBounds = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds((prev) =>
          Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: Math.round(rect.width), height: Math.round(rect.height) }
        );
      }
    };
    updateBounds();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateBounds);
      observer.observe(container);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateBounds);
    return () => window.removeEventListener('resize', updateBounds);
  }, []);

  useEffect(() => {
    setVideoDims(null);
    setVideoDecodeFailed(false);
    setImageDims(null);
    setImageFailed(false);
  }, [activeVip?.event.id, activeVip?.startedAt, activeVip?.videoUrl, activeVip?.event.gift.imageUrl]);

  useEffect(() => {
    if (!activeVip?.videoUrl || videoDims) return;
    const timer = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState >= 2 && el.videoWidth === 0 && (el.currentTime > 0.25 || el.ended)) {
        setVideoDecodeFailed(true);
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [activeVip?.videoUrl, activeVip?.startedAt, videoDims]);

  // Sync VIP video mute/volume, autoplay fallback & smooth video-frame canvas blitting
  useEffect(() => {
    const el = videoRef.current as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
          cancelVideoFrameCallback?: (handle: number) => void;
        })
      | null;
    if (!el || !activeVip?.videoUrl) return;
    el.muted = preferences.sfxMuted;
    el.volume = Math.max(0, Math.min(1, preferences.sfxVolume));
    const playPromise = el.play();
    if (playPromise) {
      playPromise.catch(() => {
        if (videoRef.current) {
          videoRef.current.muted = true;
          void videoRef.current.play().catch(() => {});
        }
      });
    }

    let cancelled = false;
    let rafId = 0;
    let vfcId = 0;
    let reportedDims = false;
    let lastDrawnTime = -1;
    let cachedCanvas: HTMLCanvasElement | null = null;
    let cachedCtx: CanvasRenderingContext2D | null = null;
    const hasVfc = typeof el.requestVideoFrameCallback === 'function';

    const drawFrame = (force = false) => {
      const targetCanvas = videoCanvasRef.current;
      if (!targetCanvas || el.readyState < 2 || el.videoWidth <= 0 || el.videoHeight <= 0) {
        return;
      }
      if (!reportedDims) {
        reportedDims = true;
        setVideoDims((prev) =>
          prev && prev.width === el.videoWidth && prev.height === el.videoHeight
            ? prev
            : { width: el.videoWidth, height: el.videoHeight }
        );
      }
      if (!force && lastDrawnTime === el.currentTime) {
        return;
      }
      lastDrawnTime = el.currentTime;

      const maxSide = 720;
      const scale = Math.min(1, maxSide / Math.max(el.videoWidth, el.videoHeight));
      const targetW = Math.max(2, Math.round(el.videoWidth * scale));
      const targetH = Math.max(2, Math.round(el.videoHeight * scale));
      if (targetCanvas.width !== targetW || targetCanvas.height !== targetH) {
        targetCanvas.width = targetW;
        targetCanvas.height = targetH;
        cachedCanvas = null;
        cachedCtx = null;
      }
      if (cachedCanvas !== targetCanvas || !cachedCtx) {
        cachedCanvas = targetCanvas;
        cachedCtx = targetCanvas.getContext('2d', { desynchronized: true });
      }
      if (cachedCtx) {
        cachedCtx.imageSmoothingEnabled = true;
        cachedCtx.imageSmoothingQuality = 'medium';
        cachedCtx.clearRect(0, 0, targetW, targetH);
        cachedCtx.drawImage(el, 0, 0, targetW, targetH);
      }
    };

    const scheduleNext = () => {
      if (cancelled || el.ended) return;
      if (hasVfc && el.requestVideoFrameCallback) {
        vfcId = el.requestVideoFrameCallback(() => {
          if (cancelled) return;
          drawFrame(true);
          scheduleNext();
        });
      } else {
        rafId = requestAnimationFrame(() => {
          if (cancelled) return;
          drawFrame(false);
          scheduleNext();
        });
      }
    };

    const handleCanPlay = () => {
      drawFrame(true);
    };
    el.addEventListener('loadeddata', handleCanPlay);
    drawFrame(true);
    scheduleNext();

    return () => {
      cancelled = true;
      el.removeEventListener('loadeddata', handleCanPlay);
      if (rafId) cancelAnimationFrame(rafId);
      if (vfcId && el.cancelVideoFrameCallback) {
        el.cancelVideoFrameCallback(vfcId);
      }
    };
  }, [
    activeVip?.event.id,
    activeVip?.startedAt,
    activeVip?.videoUrl,
    videoDecodeFailed,
    preferences.sfxMuted,
    preferences.sfxVolume,
  ]);

  // Sync VIP SFX to animation peak & render particles when effects are enabled
  useEffect(() => {
    if (!activeVip) return;

    const cancelSfx = activeVip.videoUrl
      ? () => {}
      : scheduleGiftSfx(
          activeVip.soundEffect,
          activeVip.soundPeakDelayMs,
          preferences,
          activeVip.event.quantity
        );

    const osReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const canvas = canvasRef.current;
    if (!canvas || activeVip.videoUrl || preferences.reducedEffects || osReducedMotion) {
      return cancelSfx;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return cancelSfx;

    const dpr = 1;
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = [
      activeVip.event.gift.accentHex,
      '#FDE68A',
      '#FBBF24',
      '#FFFFFF',
      activeVip.event.gift.tier === 'royal' || activeVip.event.gift.tier === 'luxury' ? '#38BDF8' : '#FB7185',
    ];

    const particles: Particle[] = [];
    const spawnBurst = (cx: number, cy: number, count: number, speedScale = 1) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = (2.4 + Math.random() * 6.8) * speedScale;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.4,
          size: 2.5 + Math.random() * 4.5,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          gravity: 0.085,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.2,
          isRibbon: Math.random() > 0.58,
        });
      }
    };

    const w = window.innerWidth;
    const h = window.innerHeight;
    const isTopTier = activeVip.event.gift.tier === 'royal' || activeVip.event.gift.tier === 'luxury';
    const baseCount = isTopTier ? 72 : 48;
    spawnBurst(w / 2, h * 0.42, baseCount, 1.15);

    const timer1 = window.setTimeout(() => spawnBurst(w * 0.34, h * 0.34, 38, 0.95), 420);
    const timer2 = isTopTier
      ? window.setTimeout(() => spawnBurst(w * 0.66, h * 0.34, 38, 0.95), 780)
      : undefined;

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.988;
        p.rotation += p.vr;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        if (p.isRibbon) {
          ctx.fillRect(-p.size * 1.1, -p.size * 0.35, p.size * 2.2, p.size * 0.7);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelSfx();
      cancelAnimationFrame(rafId);
      clearTimeout(timer1);
      if (timer2) clearTimeout(timer2);
      window.removeEventListener('resize', resize);
    };
  }, [
    activeVip?.event.id,
    activeVip?.startedAt,
    activeVip?.videoUrl,
    activeVip?.soundEffect,
    activeVip?.soundPeakDelayMs,
    activeVip?.event.quantity,
    activeVip?.event.gift.accentHex,
    activeVip?.event.gift.tier,
    preferences.reducedEffects,
    preferences.sfxMuted,
    preferences.sfxVolume,
  ]);

  const tierTitle =
    activeVip?.event.gift.tier === 'royal' ||
    activeVip?.event.gift.tier === 'luxury' ||
    activeVip?.event.gift.tier === 'diamond' ||
    activeVip?.event.gift.tier === 'vip'
      ? 'هدية ملكية فاخرة'
      : 'إهداء مميز';

  const getVipMedallionInitial = () => {
    if (!activeVip || preferences.reducedEffects) {
      return { scale: 0.9, opacity: 0 };
    }
    if (activeVip.motionType === 'soar_arc') {
      return { x: 180, y: 70, scale: 0.45, opacity: 0, rotate: 14 };
    }
    if (activeVip.motionType === 'royal_descend') {
      return { y: -110, scale: 0.4, opacity: 0, rotate: -6 };
    }
    return { scale: 0.3, y: 45, opacity: 0, rotate: -14 };
  };

  const videoOrientation = videoDims
    ? detectGiftMediaOrientation(videoDims.width, videoDims.height)
    : 'landscape';
  const videoFrame = videoDims
    ? computeGiftShowcaseFrame({
        mediaWidth: videoDims.width,
        mediaHeight: videoDims.height,
        viewportWidth: stageBounds.width,
        viewportHeight: stageBounds.height,
      })
    : null;

  const showVideoShowcase = Boolean(activeVip?.videoUrl && !videoDecodeFailed);
  const safeCustomImageUrl = showVideoShowcase
    ? null
    : sanitizeDisplayMediaUrl(activeVip?.event.gift.imageUrl);
  const showCustomImageShowcase = Boolean(safeCustomImageUrl && !imageFailed);
  const imageOrientation = imageDims
    ? detectGiftMediaOrientation(imageDims.width, imageDims.height)
    : 'landscape';
  const imageFrame = imageDims
    ? computeGiftShowcaseFrame({
        mediaWidth: imageDims.width,
        mediaHeight: imageDims.height,
        viewportWidth: stageBounds.width,
        viewportHeight: stageBounds.height,
      })
    : null;

  const edgeFeatherMaskStyle = getGiftEdgeFeatherMaskStyle();
  const stageBottomFadeMaskStyle = getGiftStageBottomFadeMaskStyle();
  const isMediaShowcase = Boolean(showVideoShowcase || showCustomImageShowcase);

  return (
    <>
      {/* Headless light-gift SFX cues (gifts render directly inside the room chat stream) */}
      {activeBanners.map((banner) => (
        <ComboBannerAudioEffect
          key={banner.key}
          banner={banner}
          preferences={preferences}
        />
      ))}

      {/* Layer A (z-[43]): Translucent gift & particles layered OVER mics (z-[40]) and chat (z-[42]) while remaining pointer-events-none */}
      <div
        ref={layerARef}
        className="pointer-events-none fixed inset-0 m-auto z-[43] h-full w-full max-w-[430px] overflow-hidden md:h-[min(860px,calc(100dvh-2rem))] md:rounded-[2.25rem]"
        style={edgeFeatherMaskStyle}
        data-testid="gift-stage-edge-wrapper"
        aria-hidden="true"
      >
        <AnimatePresence>
          {activeVip && (
            <motion.div
              key={`vip-media_${activeVip.event.id}_${activeVip.startedAt}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={isMediaShowcase ? undefined : stageBottomFadeMaskStyle}
              data-testid="gift-stage-bottom-fade"
              className="pointer-events-none absolute inset-0 overflow-hidden bg-transparent"
            >
              {/* Particle Canvas (disabled automatically for video gifts or reducedEffects mode) */}
              {!activeVip.videoUrl && !preferences.reducedEffects && (
                <canvas
                  ref={canvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                />
              )}

              {/* Subtle ambient radial illumination focused on center-lower stage */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 50% 54%, ${activeVip.event.gift.accentHex}24 0%, rgba(245,158,11,0.08) 38%, transparent 74%)`,
                }}
              />

              {showVideoShowcase && activeVip.videoUrl ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <canvas
                    ref={videoCanvasRef}
                    data-testid="vip-gift-video"
                    data-orientation={videoOrientation}
                    aria-hidden="true"
                    style={{
                      ...(videoFrame
                        ? { width: `${videoFrame.width}px`, height: `${videoFrame.height}px` }
                        : {}),
                      ...getGiftShowcaseMaskStyle(videoOrientation),
                    }}
                    className={
                      videoFrame
                        ? 'pointer-events-none block opacity-100 transition-opacity duration-200 saturate-[1.06] drop-shadow-[0_18px_48px_rgba(0,0,0,0.75)]'
                        : 'pointer-events-none max-h-full max-w-full w-auto h-auto opacity-0 object-contain saturate-[1.06] drop-shadow-[0_18px_48px_rgba(0,0,0,0.75)]'
                    }
                  />
                  <video
                    ref={videoRef}
                    key={`${activeVip.videoUrl}_${activeVip.startedAt}`}
                    src={activeVip.videoUrl}
                    autoPlay
                    playsInline
                    disablePictureInPicture
                    disableRemotePlayback
                    controls={false}
                    tabIndex={-1}
                    aria-hidden="true"
                    muted={preferences.sfxMuted}
                    preload="auto"
                    onLoadedMetadata={(e) => {
                      const el = e.currentTarget;
                      if (el.videoWidth > 0 && el.videoHeight > 0) {
                        setVideoDims({ width: el.videoWidth, height: el.videoHeight });
                      }
                      if (Number.isFinite(el.duration) && el.duration > 0 && activeVip) {
                        onSyncVipDuration?.(activeVip.startedAt, Math.ceil(el.duration * 1000));
                      }
                    }}
                    onDurationChange={(e) => {
                      const el = e.currentTarget;
                      if (Number.isFinite(el.duration) && el.duration > 0 && activeVip) {
                        onSyncVipDuration?.(activeVip.startedAt, Math.ceil(el.duration * 1000));
                      }
                    }}
                    onPlaying={(e) => {
                      const el = e.currentTarget;
                      if (el.videoWidth > 0 && el.videoHeight > 0) {
                        setVideoDims({ width: el.videoWidth, height: el.videoHeight });
                      }
                      if (Number.isFinite(el.duration) && el.duration > 0 && activeVip) {
                        const remainingMs = Math.ceil(
                          Math.max(1.5, el.duration - el.currentTime) * 1000
                        );
                        onSyncVipDuration?.(activeVip.startedAt, remainingMs);
                      }
                    }}
                    onError={() => setVideoDecodeFailed(true)}
                    onEnded={() => onSkipVip?.()}
                    className="pointer-events-none fixed bottom-0 right-0 h-12 w-12 opacity-[0.001]"
                  />
                </div>
              ) : showCustomImageShowcase && safeCustomImageUrl ? (
                /* Custom Uploaded Gift Image: transparent over mics at top and gradually transparent at bottom */
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <motion.img
                    src={safeCustomImageUrl}
                    alt={activeVip.event.gift.name}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    data-testid="vip-gift-image"
                    data-orientation={imageOrientation}
                    style={{
                      ...(imageFrame
                        ? { width: `${imageFrame.width}px`, height: `${imageFrame.height}px` }
                        : {}),
                      ...getGiftShowcaseMaskStyle(imageOrientation),
                    }}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setImageDims({ width: img.naturalWidth, height: img.naturalHeight });
                      }
                    }}
                    onError={() => setImageFailed(true)}
                    initial={preferences.reducedEffects ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className={
                      imageFrame
                        ? 'pointer-events-none block object-contain drop-shadow-[0_24px_56px_rgba(0,0,0,0.8)]'
                        : 'pointer-events-none max-h-full max-w-full w-auto h-auto object-contain drop-shadow-[0_24px_56px_rgba(0,0,0,0.8)]'
                    }
                  />
                </div>
              ) : (
                /* Sculpted High-Detail SVG Showcase: free-floating unboxed artwork safely between mics and skip/last-msg */
                <div className="pointer-events-none absolute inset-x-0 top-[252px] bottom-[214px] z-10 flex flex-col items-center justify-center px-4 text-center">
                  {/* Tier Ribbon */}
                  <motion.div
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08, duration: 0.3 }}
                    className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-[#0A0D16]/90 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-amber-300 shadow-lg backdrop-blur-md"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tierTitle}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-amber-400">
                      <span className="font-mono-num">
                        +{activeVip.event.totalCoins.toLocaleString('en-US')}
                      </span>{' '}
                      عملة
                    </span>
                  </motion.div>

                  {/* Expanding Shockwave + Unboxed High-Detail Gift Artwork */}
                  <div className="relative flex h-48 w-48 items-center justify-center">
                    {!preferences.reducedEffects && (
                      <>
                        <motion.div
                          initial={{ scale: 0.4, opacity: 0.85 }}
                          animate={{ scale: 1.55, opacity: 0 }}
                          transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute inset-2 rounded-full border-2"
                          style={{ borderColor: activeVip.event.gift.accentHex }}
                          aria-hidden="true"
                        />
                        <motion.div
                          initial={{ scale: 0.7, opacity: 0.65 }}
                          animate={{ scale: 1.38, opacity: 0 }}
                          transition={{ duration: 1.4, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute inset-6 rounded-full border border-amber-300/60"
                          aria-hidden="true"
                        />
                      </>
                    )}

                    <motion.div
                      initial={getVipMedallionInitial()}
                      animate={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
                      transition={{
                        type: 'spring',
                        stiffness: activeVip.motionType === 'soar_arc' ? 190 : 220,
                        damping: 18,
                      }}
                      className="relative flex items-center justify-center"
                    >
                      <GiftSvg
                        giftId={activeVip.event.gift.id}
                        imageUrl={activeVip.event.gift.imageUrl}
                        alt={activeVip.event.gift.name}
                        fillMode="contain"
                        className="h-44 w-44 drop-shadow-[0_24px_48px_rgba(245,158,11,0.45)]"
                      />
                    </motion.div>
                  </div>

                  {/* Gift Title & Multiplier */}
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.16, duration: 0.32 }}
                    className="mt-2 flex items-center justify-center gap-2.5"
                  >
                    <h2 className="font-display text-2xl font-extrabold text-white drop-shadow">
                      {activeVip.event.gift.name}
                    </h2>
                    {activeVip.event.quantity > 1 && (
                      <span className="font-mono-num rounded-xl border border-amber-400/40 bg-amber-500/25 px-2.5 py-0.5 text-base font-bold text-amber-300">
                        ×{activeVip.event.quantity}
                      </span>
                    )}
                  </motion.div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Layer B (z-[45]): Non-blocking Bottom Gift Title Badge & Skip Controls (above mics, below z-50 modals) */}
      <div
        className="pointer-events-none fixed inset-0 m-auto z-[45] h-full w-full max-w-[430px] overflow-hidden md:h-[min(860px,calc(100dvh-2rem))] md:rounded-[2.25rem]"
        aria-live="polite"
      >
        <AnimatePresence>
          {activeVip && (
            <motion.div
              key={`${activeVip.event.id}_${activeVip.startedAt}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              role="status"
              aria-live="polite"
              data-testid="gift-celebration-banner"
              className="pointer-events-none absolute inset-0 overflow-hidden bg-transparent"
            >
              {/* Gift Title Badge + Skip & Queue Controls (stacked cleanly above bottom chat bar & last message) */}
              <div className="pointer-events-none absolute inset-x-0 bottom-[174px] z-30 flex flex-col items-center gap-1.5 px-4">
                {(activeVip.videoUrl || showCustomImageShowcase) && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08, duration: 0.3 }}
                    data-testid="vip-gift-title-badge"
                    className="pointer-events-none inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-full border border-amber-300/40 bg-[#131029]/88 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-amber-200 shadow-lg backdrop-blur-md"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate">{activeVip.event.gift.name}</span>
                    {activeVip.event.quantity > 1 && (
                      <span className="font-mono-num text-white">×{activeVip.event.quantity}</span>
                    )}
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span className="text-amber-300">
                      <span className="font-mono-num">
                        +{activeVip.event.totalCoins.toLocaleString('en-US')}
                      </span>{' '}
                      عملة
                    </span>
                  </motion.div>
                )}

                <div className="flex items-center gap-2">
                  {vipQueueCount > 0 && (
                    <span className="rounded-xl border border-amber-300/40 bg-[#131029]/95 px-3 py-2 text-xs font-semibold text-amber-200 backdrop-blur-md shadow-lg">
                      <span className="font-mono-num">+{vipQueueCount}</span> في الطابور
                    </span>
                  )}
                  {onSkipVip && (
                    <button
                      type="button"
                      onClick={onSkipVip}
                      data-testid="skip-vip-gift-btn"
                      aria-label="تخطي العرض السينمائي"
                      className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-200/20 bg-[#161230]/92 px-3.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg backdrop-blur-md hover:bg-[#211C42]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تخطي العرض</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

export function GiftTierLabel(tier: GiftItem['tier']): string {
  if (tier === 'royal' || tier === 'luxury' || tier === 'diamond' || tier === 'vip') {
    return 'ملكية';
  }
  if (tier === 'featured' || tier === 'gold' || tier === '3d' || tier === 'medium' || tier === 'signature') {
    return 'مميزة';
  }
  return 'عادية';
}
