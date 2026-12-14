export type GiftMediaOrientation = 'portrait' | 'landscape' | 'square';

export interface GiftShowcaseFrameInput {
  mediaWidth: number;
  mediaHeight: number;
  viewportWidth: number;
  viewportHeight: number;
}

export interface GiftShowcaseFrame {
  orientation: GiftMediaOrientation;
  width: number;
  height: number;
  isFullHeight: boolean;
  isFullWidth: boolean;
}

/**
 * يحدد اتجاه وسائط الهدية (عامودية / عرضية / مربعة) استناداً إلى أبعادها الحقيقية
 */
export function detectGiftMediaOrientation(
  width: number,
  height: number
): GiftMediaOrientation {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'landscape';
  }
  if (height > width * 1.04) {
    return 'portrait';
  }
  if (width > height * 1.04) {
    return 'landscape';
  }
  return 'square';
}

/**
 * يحسب أبعاد عرض الهدية بدون قص أو حصر في إطار مربع:
 * - عامودية (portrait): تمتد على طول الشاشة مع الحفاظ على النسبة الطبيعية
 * - بالعرض (landscape): تمتد بعرض الشاشة الكامل فقط حسب ارتفاعها الطبيعي
 * - مربعة (square): تُعرض بحجم حر متوازن بدون إطار مربع
 */
export function computeGiftShowcaseFrame({
  mediaWidth,
  mediaHeight,
  viewportWidth,
  viewportHeight,
}: GiftShowcaseFrameInput): GiftShowcaseFrame {
  const safeVw = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 430);
  const safeVh = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : 860);
  const orientation = detectGiftMediaOrientation(mediaWidth, mediaHeight);

  if (!Number.isFinite(mediaWidth) || !Number.isFinite(mediaHeight) || mediaWidth <= 0 || mediaHeight <= 0) {
    const fallbackH = Math.min(safeVh, Math.round((safeVw * 9) / 16));
    return {
      orientation: 'landscape',
      width: safeVw,
      height: fallbackH,
      isFullHeight: false,
      isFullWidth: true,
    };
  }

  const ratio = mediaWidth / mediaHeight;

  if (orientation === 'portrait') {
    // عامودية: تستفيد من كامل طول الشاشة مع الحفاظ التام على النسبة الأصلية
    let height = safeVh;
    let width = Math.round(height * ratio);
    if (width > safeVw) {
      width = safeVw;
      height = Math.round(width / ratio);
    }
    return {
      orientation,
      width,
      height,
      isFullHeight: height >= safeVh * 0.85,
      isFullWidth: width >= safeVw - 1,
    };
  }

  if (orientation === 'landscape') {
    // بالعرض فقط: تمتد على كامل عرض الشاشة بارتفاعها العرضي الطبيعي
    let width = safeVw;
    let height = Math.round(width / ratio);
    if (height > safeVh) {
      height = safeVh;
      width = Math.round(height * ratio);
    }
    return {
      orientation,
      width,
      height,
      isFullHeight: false,
      isFullWidth: width >= safeVw - 1,
    };
  }

  // مربعة: عرض حر بارز بدون حصر داخل صندوق مربع صغير أو قص أي جزء
  const maxSquareSpan = Math.round(Math.min(safeVw * 0.96, safeVh * 0.85));
  return {
    orientation: 'square',
    width: maxSquareSpan,
    height: Math.round(maxSquareSpan / ratio),
    isFullHeight: false,
    isFullWidth: maxSquareSpan >= safeVw - 1,
  };
}

/**
 * ينقي روابط الوسائط المسموح عرضها (الرفع المحلي أو أصول التطبيق أو روابط HTTPS/HTTP الآمنة فقط)
 */
export function sanitizeDisplayMediaUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || /[\s\\]/.test(trimmed)) return null;
  if (/^\/(uploads|assets|src\/assets)\/[a-zA-Z0-9_.\-\/]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * قناع شفافية متدرج من الأعلى (شفافة فوق المايكات) ومن الأسفل (شفافة فوق الدردشة وآخر رسالة بوضوح) مع بقاء كامل تفاصيل الفيديو واضحة
 */
export function getGiftShowcaseMaskStyle(
  orientation: GiftMediaOrientation
): { maskImage: string; WebkitMaskImage: string } {
  if (orientation === 'portrait') {
    const mask =
      'linear-gradient(to bottom, rgba(0,0,0,0.24) 0%, rgba(0,0,0,0.48) 16%, rgba(0,0,0,0.78) 32%, black 40%, black 74%, rgba(0,0,0,0.78) 82%, rgba(0,0,0,0.48) 91%, rgba(0,0,0,0.26) 100%)';
    return { maskImage: mask, WebkitMaskImage: mask };
  }
  if (orientation === 'landscape') {
    const mask =
      'linear-gradient(to bottom, rgba(0,0,0,0.36) 0%, rgba(0,0,0,0.8) 5%, black 10%, black 84%, rgba(0,0,0,0.72) 92%, rgba(0,0,0,0.38) 100%)';
    return { maskImage: mask, WebkitMaskImage: mask };
  }
  const mask =
    'linear-gradient(to bottom, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.76) 5%, black 10%, black 82%, rgba(0,0,0,0.68) 91%, rgba(0,0,0,0.36) 100%)';
  return { maskImage: mask, WebkitMaskImage: mask };
}

/**
 * قناع تدرج جانبي طفيف وناعم جداً على الأطراف اليمنى واليسرى لتندمج الهدية في الشاشة دون اقتطاع حواف الفيديو
 */
export function getGiftEdgeFeatherMaskStyle(): {
  maskImage: string;
  WebkitMaskImage: string;
} {
  const mask =
    'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 1.2%, black 3.5%, black 96.5%, rgba(0,0,0,0.6) 98.8%, transparent 100%)';
  return { maskImage: mask, WebkitMaskImage: mask };
}

/**
 * قناع شفافية سفلي تدريجي لطبقة الرسوم والجزيئات لتنساب بشفافية فوق شريط الدردشة
 */
export function getGiftStageBottomFadeMaskStyle(): {
  maskImage: string;
  WebkitMaskImage: string;
} {
  const mask =
    'linear-gradient(to bottom, black 0%, black 72%, rgba(0,0,0,0.68) 81%, rgba(0,0,0,0.32) 90%, rgba(0,0,0,0.16) 100%)';
  return { maskImage: mask, WebkitMaskImage: mask };
}


