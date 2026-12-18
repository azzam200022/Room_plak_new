import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateCachedTexture(
  key: string,
  factory: () => THREE.CanvasTexture
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const tex = factory();
  tex.userData.cached = true;
  textureCache.set(key, tex);
  return tex;
}

export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const renderer = String(gl.getParameter(param) || '');
    return /swiftshader|llvmpipe|softpipe|software|basic render|virtualbox/i.test(renderer);
  } catch {
    return false;
  }
}

export function createWalnutWoodTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`walnut:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#2a170d');
    grad.addColorStop(0.5, '#3b2113');
    grad.addColorStop(1, '#1d0f07');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 160; i++) {
      const y = (i / 160) * 512;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(18, 9, 4, 0.25)' : 'rgba(145, 92, 52, 0.16)';
      ctx.lineWidth = 1 + (i % 4);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        170,
        y + Math.sin(i * 0.4) * 14,
        340,
        y - Math.cos(i * 0.35) * 14,
        512,
        y
      );
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createFeltTexture(
  baseHex = '#0f4c3a',
  highlightHex = '#15644d',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`felt:${baseHex}:${highlightHex}:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const rad = ctx.createRadialGradient(256, 256, 30, 256, 256, 320);
    rad.addColorStop(0, highlightHex);
    rad.addColorStop(1, baseHex);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 4200; i++) {
      const x = (i * 73) % 512;
      const y = (i * 197) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle luxury perimeter watermark line
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 472, 472);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createTabletopWoodTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`tabletop_desert:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Warm golden desert sandstone & sun-baked dune palette
    const baseGrad = ctx.createLinearGradient(0, 0, 512, 512);
    baseGrad.addColorStop(0, '#cfa672');
    baseGrad.addColorStop(0.5, '#c49862');
    baseGrad.addColorStop(1, '#b68953');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle wind-swept sandstone strata and warm desert grain bands
    for (let i = 0; i < 190; i++) {
      const y = (i / 190) * 512;
      ctx.strokeStyle =
        i % 3 === 0
          ? 'rgba(138, 95, 48, 0.14)'
          : i % 2 === 0
            ? 'rgba(244, 219, 178, 0.13)'
            : 'rgba(165, 118, 66, 0.09)';
      ctx.lineWidth = 1.1 + (i % 3) * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        170,
        y + Math.sin(i * 0.35) * 11,
        340,
        y - Math.cos(i * 0.28) * 11,
        512,
        y
      );
      ctx.stroke();
    }

    // Fine mineral sand speckles for tactile desert surface realism
    for (let i = 0; i < 3600; i++) {
      const x = (i * 97 + (i % 13) * 19) % 512;
      const y = (i * 193 + (i % 7) * 23) % 512;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(104, 68, 32, 0.09)' : 'rgba(255, 238, 206, 0.09)';
      ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1.5, i % 5 === 0 ? 2 : 1.5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createChessSquareTexture(
  variant: 'light' | 'dark',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`chess_sq_creamy:${variant}:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    if (variant === 'light') {
      // Warm creamy almond-ivory square (rich creamy tone, never chalk-white)
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#e5cfab');
      grad.addColorStop(0.55, '#d8bd91');
      grad.addColorStop(1, '#caa976');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Subtle warm maple / travertine veining
      for (let i = 0; i < 48; i++) {
        const y = (i / 48) * 256;
        ctx.strokeStyle =
          i % 3 === 0 ? 'rgba(145, 108, 62, 0.16)' : 'rgba(255, 242, 214, 0.13)';
        ctx.lineWidth = 1.5 + (i % 2);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          85,
          y + Math.sin(i * 0.6) * 8,
          170,
          y - Math.cos(i * 0.5) * 8,
          256,
          y
        );
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(98, 68, 34, 0.26)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 252);
    } else {
      // Deep dark smoked walnut/rosewood square
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#442616');
      grad.addColorStop(0.5, '#341c0f');
      grad.addColorStop(1, '#251309');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 56; i++) {
        const y = (i / 56) * 256;
        ctx.strokeStyle =
          i % 3 === 0 ? 'rgba(14, 6, 2, 0.34)' : 'rgba(115, 70, 42, 0.14)';
        ctx.lineWidth = 1.2 + (i % 3) * 0.8;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          90,
          y + Math.cos(i * 0.5) * 9,
          175,
          y - Math.sin(i * 0.4) * 9,
          256,
          y
        );
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(12, 6, 2, 0.42)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 252);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTexture('contact_shadow_v2', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.52, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createRectShadowTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTexture('rect_shadow_v2', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    // Multi-pass soft penumbra around a solid dark rectangular core (core at pad=28 -> ~78% of plane)
    const layers: Array<{ pad: number; radius: number; alpha: number }> = [
      { pad: 4, radius: 28, alpha: 0.08 },
      { pad: 10, radius: 25, alpha: 0.14 },
      { pad: 16, radius: 22, alpha: 0.22 },
      { pad: 22, radius: 19, alpha: 0.34 },
      { pad: 28, radius: 16, alpha: 0.68 },
    ];
    for (const layer of layers) {
      const size = 256 - layer.pad * 2;
      ctx.fillStyle = `rgba(20, 10, 2, ${layer.alpha})`;
      ctx.beginPath();
      ctx.roundRect(layer.pad, layer.pad, size, size, layer.radius);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createNameplateTexture(
  name: string,
  subtitle: string,
  accentHex = '#fbbf24',
  active = false,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = active ? 'rgba(30, 22, 56, 0.96)' : 'rgba(13, 11, 29, 0.88)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 376, 88, 22);
  ctx.fill();

  ctx.strokeStyle = active ? accentHex : 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = active ? 5 : 2;
  ctx.beginPath();
  ctx.roundRect(4, 4, 376, 88, 22);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cleanName = name.length > 16 ? `${name.slice(0, 15)}…` : name;
  ctx.fillText(cleanName, 192, 34);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(subtitle, 192, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.06,
  smoothness = 3
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const eps = 0.00001;
  const r = Math.min(radius, width / 2 - eps, depth / 2 - eps);
  const w = width / 2 - r;
  const d = depth / 2 - r;

  shape.moveTo(-w, -d - r);
  shape.lineTo(w, -d - r);
  shape.absarc(w, -d, r, -Math.PI / 2, 0, false);
  shape.lineTo(w + r, d);
  shape.absarc(w, d, r, 0, Math.PI / 2, false);
  shape.lineTo(-w, d + r);
  shape.absarc(-w, d, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-w - r, -d);
  shape.absarc(-w, -d, r, Math.PI, Math.PI * 1.5, false);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - r * 0.5),
    bevelEnabled: true,
    bevelSegments: smoothness,
    steps: 1,
    bevelSize: r * 0.35,
    bevelThickness: r * 0.35,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

export function createStageGlowTexture(
  innerRgba = 'rgba(251, 191, 36, 0.24)',
  midRgba = 'rgba(99, 102, 241, 0.14)'
): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`stage_glow:${innerRgba}:${midRgba}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 254);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.5, midRgba);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createDominoFaceTexture(
  leftVal: number,
  rightVal: number,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`domino_v3:${leftVal}:${rightVal}:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    // Warm creamy ivory face for instant legibility over royal purple velvet
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#fffdf7');
    grad.addColorStop(0.55, '#f6eedb');
    grad.addColorStop(1, '#e8d9bc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle warm gold inner pinstripe
    ctx.strokeStyle = 'rgba(202, 152, 52, 0.72)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 236, 18);
    ctx.stroke();

    // Inner specular bevel edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(15, 15, 482, 226, 15);
    ctx.stroke();

    // Metallic divider bar with dark bronze edges
    const barGrad = ctx.createLinearGradient(250, 24, 262, 232);
    barGrad.addColorStop(0, '#f5d061');
    barGrad.addColorStop(0.5, '#92671a');
    barGrad.addColorStop(1, '#6b470c');
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(251, 24, 10, 208, 5);
    ctx.fill();

    const drawHalfPips = (val: number, offsetX: number) => {
      const fill = '#111827';
      const cx = offsetX + 128;
      const cy = 128;
      const dx = 62;
      const dy = 58;

      const coordsByVal: Record<number, Array<[number, number]>> = {
        0: [],
        1: [[cx, cy]],
        2: [
          [cx - dx, cy - dy],
          [cx + dx, cy + dy],
        ],
        3: [
          [cx - dx, cy - dy],
          [cx, cy],
          [cx + dx, cy + dy],
        ],
        4: [
          [cx - dx, cy - dy],
          [cx + dx, cy - dy],
          [cx - dx, cy + dy],
          [cx + dx, cy + dy],
        ],
        5: [
          [cx - dx, cy - dy],
          [cx + dx, cy - dy],
          [cx, cy],
          [cx - dx, cy + dy],
          [cx + dx, cy + dy],
        ],
        6: [
          [cx - dx, cy - dy],
          [cx + dx, cy - dy],
          [cx - dx, cy],
          [cx + dx, cy],
          [cx - dx, cy + dy],
          [cx + dx, cy + dy],
        ],
      };

      for (const [px, py] of coordsByVal[val] ?? []) {
        // Subtle recessed pit shadow
        ctx.beginPath();
        ctx.arc(px, py + 1.5, 22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.fill();

        // High-contrast crisp obsidian black pip
        ctx.beginPath();
        ctx.arc(px, py, 20, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();

        // Subtle ivory edge rim highlight
        ctx.beginPath();
        ctx.arc(px - 5, py - 5, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fill();
      }
    };

    drawHalfPips(leftVal, 0);
    drawHalfPips(rightVal, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createDominoDropGuideTexture(
  targetPip: number | null,
  activeHighlight: boolean,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `domino_guide_v1:${targetPip ?? 'start'}:${activeHighlight ? '1' : '0'}:${maxAnisotropy}`;
  return getOrCreateCachedTexture(key, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 160);

    // Subtle warm golden glow fill inside dashed slot
    const fillGrad = ctx.createRadialGradient(128, 80, 12, 128, 80, 118);
    fillGrad.addColorStop(0, activeHighlight ? 'rgba(251, 191, 36, 0.42)' : 'rgba(251, 191, 36, 0.18)');
    fillGrad.addColorStop(1, activeHighlight ? 'rgba(217, 119, 6, 0.16)' : 'rgba(139, 92, 246, 0.06)');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(14, 14, 228, 132, 22);
    ctx.fill();

    // Dashed golden guide border
    ctx.save();
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = activeHighlight ? '#fef08a' : 'rgba(251, 191, 36, 0.8)';
    ctx.lineWidth = activeHighlight ? 6 : 4.5;
    ctx.beginPath();
    ctx.roundRect(14, 14, 228, 132, 22);
    ctx.stroke();
    ctx.restore();

    // Center gold pip/number pill badge
    const label = targetPip === null ? 'ابدأ' : String(targetPip);
    const pillW = targetPip === null ? 92 : 68;
    const pillH = 54;
    const px = 128 - pillW / 2;
    const py = 80 - pillH / 2;

    ctx.fillStyle = 'rgba(23, 7, 49, 0.94)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 16);
    ctx.fill();

    ctx.strokeStyle = activeHighlight ? '#fef08a' : '#f59e0b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 16);
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.font = targetPip === null ? 'bold 28px sans-serif' : 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 81);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createDieFaceTexture(val: number, maxAnisotropy = 4): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`die:${val}:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#fffdf7');
    grad.addColorStop(1, '#ede5d2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);

    const c = 128;
    const d = 58;
    const coords: Record<number, Array<[number, number]>> = {
      1: [[c, c]],
      2: [[c - d, c - d], [c + d, c + d]],
      3: [[c - d, c - d], [c, c], [c + d, c + d]],
      4: [[c - d, c - d], [c + d, c - d], [c - d, c + d], [c + d, c + d]],
      5: [[c - d, c - d], [c + d, c - d], [c, c], [c - d, c + d], [c + d, c + d]],
      6: [[c - d, c - d], [c + d, c - d], [c - d, c], [c + d, c], [c - d, c + d], [c + d, c + d]],
    };

    for (const [x, y] of coords[val] ?? coords[1]) {
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fillStyle = val === 1 ? '#be123c' : '#18181b';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 5, y - 5, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function createUnoCardTexture(
  color: 'red' | 'yellow' | 'green' | 'blue' | 'wild' | 'back',
  value: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  return getOrCreateCachedTexture(`uno_v2:${color}:${value}:${maxAnisotropy}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 384;
    const ctx = canvas.getContext('2d')!;

    if (color === 'back') {
      const bg = ctx.createLinearGradient(0, 0, 256, 384);
      bg.addColorStop(0, '#1e1b4b');
      bg.addColorStop(1, '#090d1f');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 384);

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.roundRect(10, 10, 236, 364, 22);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(22, 22, 212, 340, 14);
      ctx.stroke();

      ctx.save();
      ctx.translate(128, 192);
      ctx.rotate(-0.35);
      const oval = ctx.createLinearGradient(-90, -50, 90, 50);
      oval.addColorStop(0, '#ef4444');
      oval.addColorStop(1, '#b91c1c');
      ctx.fillStyle = oval;
      ctx.beginPath();
      ctx.ellipse(0, 0, 102, 64, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fde68a';
      ctx.stroke();
      ctx.restore();

      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#fde047';
      ctx.font = '900 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('UNO', 128, 192);
      ctx.shadowBlur = 0;

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;
      return tex;
    }

    const bgPalette: Record<string, [string, string]> = {
      red: ['#ef4444', '#b91c1c'],
      yellow: ['#facc15', '#ca8a04'],
      green: ['#22c55e', '#15803d'],
      blue: ['#3b82f6', '#1d4ed8'],
      wild: ['#312e81', '#0f172a'],
    };
    const [topCol, botCol] = bgPalette[color] ?? bgPalette.wild;
    const cardGrad = ctx.createLinearGradient(0, 0, 256, 384);
    cardGrad.addColorStop(0, topCol);
    cardGrad.addColorStop(1, botCol);
    ctx.fillStyle = cardGrad;
    ctx.fillRect(0, 0, 256, 384);

    // Subtle sheen highlight
    const sheen = ctx.createRadialGradient(54, 48, 8, 54, 48, 220);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 364, 22);
    ctx.stroke();

    ctx.save();
    ctx.translate(128, 192);
    ctx.rotate(-0.38);
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 96, 132, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.shadowBlur = 0;

    const label =
      value === 'skip'
        ? '⊘'
        : value === 'reverse'
          ? '⇄'
          : value === 'draw2'
            ? '+2'
            : value === 'wild4'
              ? '+4'
              : value === 'wild'
                ? '★'
                : value;

    if (color === 'wild') {
      const slices = ['#ef4444', '#3b82f6', '#facc15', '#22c55e'];
      slices.forEach((sc, i) => {
        ctx.beginPath();
        ctx.moveTo(128, 192);
        ctx.arc(128, 192, 68, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2);
        ctx.closePath();
        ctx.fillStyle = sc;
        ctx.fill();
      });
      ctx.beginPath();
      ctx.arc(128, 192, 42, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = botCol;
    }

    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.font = '900 88px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 194);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 28, 46);
    ctx.textAlign = 'right';
    ctx.fillText(label, 228, 342);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
}

export function disposeSceneObjects(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
        disposedGeos.add(mesh.geometry);
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || disposedMats.has(m)) continue;
        const std = m as THREE.MeshStandardMaterial;
        const texKeys = [
          std.map,
          std.roughnessMap,
          std.metalnessMap,
          std.normalMap,
          std.emissiveMap,
        ];
        for (const t of texKeys) {
          if (t && !t.userData?.cached && !disposedTextures.has(t)) {
            t.dispose();
            disposedTextures.add(t);
          }
        }
        m.dispose();
        disposedMats.add(m);
      }
    }
  });
}
