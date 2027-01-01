export const LONG_VIDEO_MAX_SECONDS = 60;
export const LONG_VIDEO_INSPECT_MAX_BYTES = 200 * 1024 * 1024;

export function formatVideoDuration(rawSeconds: number): string {
  const total = Math.max(0, Math.round(Number(rawSeconds) || 0));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function buildDefaultVideoSummaryCaption(durationSec: number): string {
  return `ملخص تلقائي لفيديو طويل (المدة الأصلية: ${formatVideoDuration(durationSec)}) — تم منع نشر الفيديو الكامل والاكتفاء بنشر أبرز اللقطات.`;
}

export function probeVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !file.type.startsWith('video/')) {
      resolve(null);
      return;
    }

    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };

    const timer = window.setTimeout(() => finish(null), 8000);

    video.onloadedmetadata = () => {
      const dur = video.duration;
      if (Number.isFinite(dur) && dur > 0) {
        finish(dur);
      } else {
        finish(null);
      }
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

function waitForSeek(video: HTMLVideoElement, timeSec: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onseeked = null;
      video.onerror = null;
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), 4500);
    video.onseeked = () => finish(true);
    video.onerror = () => finish(false);

    try {
      video.currentTime = Math.max(0.1, timeSec);
    } catch {
      finish(false);
    }
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const vw = video.videoWidth || 16;
  const vh = video.videoHeight || 9;
  const targetRatio = dw / dh;
  const videoRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateVideoSummaryCard(
  file: File,
  durationSec: number
): Promise<File> {
  const width = 720;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر إنشاء ملخص الفيديو على هذا الجهاز.');
  }

  // Royal-indigo background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#1f0b42');
  bg.addColorStop(0.55, '#13062b');
  bg.addColorStop(1, '#0b031a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Header strip
  const headerH = 68;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fillRect(0, 0, width, headerH);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, headerH);
  ctx.lineTo(width, headerH);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('ملخص فيديو طويل', width - 24, headerH / 2);

  ctx.fillStyle = '#e9d5ff';
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`المدة الأصلية: ${formatVideoDuration(durationSec)}`, 24, headerH / 2);

  // 2x2 storyboard grid
  const pad = 20;
  const gap = 14;
  const gridTop = headerH + pad;
  const cellW = (width - pad * 2 - gap) / 2;
  const cellH = (height - gridTop - pad - gap) / 2;

  const fractions = [0.1, 0.35, 0.65, 0.9];
  const sampleTimes = fractions.map((f) =>
    Math.min(Math.max(0.2, durationSec - 0.5), Math.max(0.2, durationSec * f))
  );

  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  const loadReady = await new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), 7000);
    video.onloadeddata = () => finish(true);
    video.onerror = () => finish(false);
  });

  try {
    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = pad + col * (cellW + gap);
      const y = gridTop + row * (cellH + gap);

      ctx.save();
      drawRoundedRect(ctx, x, y, cellW, cellH, 16);
      ctx.clip();

      let drewFrame = false;
      if (loadReady) {
        const seekOk = await waitForSeek(video, sampleTimes[i]);
        if (seekOk && video.videoWidth > 0 && video.videoHeight > 0) {
          drawCoverImage(ctx, video, x, y, cellW, cellH);
          drewFrame = true;
        }
      }

      if (!drewFrame) {
        const fallbackGrad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
        fallbackGrad.addColorStop(0, '#2e125c');
        fallbackGrad.addColorStop(1, '#180834');
        ctx.fillStyle = fallbackGrad;
        ctx.fillRect(x, y, cellW, cellH);
        ctx.fillStyle = 'rgba(253, 230, 138, 0.75)';
        ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`لقطة ${i + 1}`, x + cellW / 2, y + cellH / 2);
      }

      // Dark gradient at bottom of each frame for crisp timestamp legibility
      const scrim = ctx.createLinearGradient(0, y + cellH - 46, 0, y + cellH);
      scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      scrim.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
      ctx.fillStyle = scrim;
      ctx.fillRect(x, y + cellH - 46, cellW, 46);

      ctx.direction = 'ltr';
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 16px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatVideoDuration(sampleTimes[i]), x + 12, y + cellH - 18);

      ctx.restore();

      // Subtle gold frame border
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, x, y, cellW, cellH, 16);
      ctx.stroke();
    }
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('تعذر تصدير صورة ملخص الفيديو.'));
      },
      'image/jpeg',
      0.86
    );
  });

  return new File([blob], `video_summary_${Date.now()}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
}
