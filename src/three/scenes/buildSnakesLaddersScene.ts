import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createContactShadowTexture,
  createRectShadowTexture,
  createRoundedBoxGeometry,
} from '../proceduralAssets';
import type { GameSceneHandle } from './buildChessScene';

interface SnakesSceneState {
  positions: Record<string, number>;
  ladders: Record<number, number>;
  snakes: Record<number, number>;
  lastRoll: number | null;
  lastMove?: {
    uid: string;
    roll: number;
    from: number;
    landed: number;
    finalPos: number;
    transitionType: 'normal' | 'ladder' | 'snake' | 'overshoot';
    timestamp: number;
  } | null;
  autoPlayByUid?: Record<string, boolean>;
  turnStartsAt?: number;
  turnDurationMs?: number;
  turnDeadlineAt?: number;
}

const TOKEN_COLORS: Record<string, number> = {
  red: 0xef4444,
  green: 0x22c55e,
  yellow: 0xfacc15,
  blue: 0x3b82f6,
};

const START_DOCK_CENTER_X = -3.48;
const START_DOCK_CENTER_Z = 5.66;
const START_DOCK_SLOT_OFFSETS: Array<[number, number]> = [
  [-0.92, 0.2],
  [-0.31, 0.2],
  [0.31, 0.2],
  [0.92, 0.2],
];

function startDockSlotXY(slotIndex: number): [number, number] {
  const [dx, dz] = START_DOCK_SLOT_OFFSETS[slotIndex % START_DOCK_SLOT_OFFSETS.length];
  return [START_DOCK_CENTER_X + dx, START_DOCK_CENTER_Z + dz];
}

function squareToBoardXY(sq: number, slotIndex = 0): [number, number] {
  if (sq <= 0) return startDockSlotXY(slotIndex);
  const clamped = Math.min(100, Math.max(1, sq));
  const idx = clamped - 1;
  const rowFromBottom = Math.floor(idx / 10);
  const colInRow = idx % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const x = (col - 4.5) * 0.9;
  const z = (4.5 - rowFromBottom) * 0.9;
  return [x, z];
}

const boardTexCache = new Map<string, THREE.CanvasTexture>();

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawTrophy(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;

  // Cup bowl
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy - 16);
  ctx.lineTo(cx + 17, cy - 16);
  ctx.quadraticCurveTo(cx + 15, cy + 4, cx, cy + 8);
  ctx.quadraticCurveTo(cx - 15, cy + 4, cx - 17, cy - 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Handles
  ctx.beginPath();
  ctx.arc(cx - 17, cy - 8, 6, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 17, cy - 8, 6, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();

  // Stem & base
  ctx.fillRect(cx - 3, cy + 7, 6, 8);
  ctx.beginPath();
  ctx.roundRect(cx - 11, cy + 14, 22, 6, 3);
  ctx.fill();
  ctx.restore();
}

function drawCloudAccent(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1) {
  ctx.save();
  ctx.fillStyle = 'rgba(186, 200, 255, 0.22)';
  ctx.beginPath();
  ctx.arc(cx - 9 * scale, cy + 2 * scale, 8 * scale, 0, Math.PI * 2);
  ctx.arc(cx, cy - 3 * scale, 10 * scale, 0, Math.PI * 2);
  ctx.arc(cx + 10 * scale, cy + 2 * scale, 8 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function createBoardTexture(
  ladders: Record<number, number>,
  snakes: Record<number, number>,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const key = `snl_royal_violet_gold_v4:${JSON.stringify(ladders)}:${JSON.stringify(snakes)}:${maxAnisotropy}`;
  const cached = boardTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const tileSize = 102.4;

  // Deep royal plum-violet gutter beneath beveled tiles
  ctx.fillStyle = '#14082b';
  ctx.fillRect(0, 0, 1024, 1024);

  for (let sq = 1; sq <= 100; sq++) {
    const idx = sq - 1;
    const rowFromBottom = Math.floor(idx / 10);
    const colInRow = idx % 10;
    const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
    const visualRow = 9 - rowFromBottom;

    const px = col * tileSize;
    const py = visualRow * tileSize;
    const pad = 3.2;
    const cellW = tileSize - pad * 2;

    const isLadderStart = Boolean(ladders[sq]);
    const isSnakeStart = Boolean(snakes[sq]);
    const isAlt = (rowFromBottom + col) % 2 === 0;

    // Rich royal purple & twilight indigo checkerboard contrast
    const grad = ctx.createLinearGradient(px, py, px, py + tileSize);
    if (sq === 100 || sq === 1) {
      grad.addColorStop(0, '#4c2585');
      grad.addColorStop(1, '#2a1252');
    } else if (isAlt) {
      grad.addColorStop(0, isLadderStart ? '#452882' : isSnakeStart ? '#3f1e6b' : '#402275');
      grad.addColorStop(1, isLadderStart ? '#2d1859' : isSnakeStart ? '#29124a' : '#2b1554');
    } else {
      grad.addColorStop(0, isLadderStart ? '#2f195e' : isSnakeStart ? '#2b134e' : '#27124c');
      grad.addColorStop(1, isLadderStart ? '#1d0d3d' : isSnakeStart ? '#1b0b34' : '#190a36');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(px + pad, py + pad, cellW, cellW, 12);
    ctx.fill();

    // Inner specular top highlight for 3D cushioned tile feel
    ctx.strokeStyle =
      sq === 100 || sq === 1
        ? '#fbbf24'
        : isAlt
          ? 'rgba(216, 180, 254, 0.34)'
          : 'rgba(167, 139, 250, 0.18)';
    ctx.lineWidth = sq === 100 || sq === 1 ? 4.5 : 1.6;
    ctx.beginPath();
    ctx.roundRect(px + pad, py + pad, cellW, cellW, 12);
    ctx.stroke();

    // Subtle decorative corner accents
    if (isSnakeStart || sq === 93 || sq === 61 || sq === 4) {
      drawCloudAccent(ctx, px + tileSize * 0.72, py + tileSize * 0.28, 0.78);
    } else if (isLadderStart || sq === 31 || sq === 71 || sq === 28) {
      drawStar(ctx, px + tileSize * 0.8, py + tileSize * 0.26, 6.2, 2.8, 'rgba(251, 191, 36, 0.82)');
    }

    if (sq === 100) {
      drawTrophy(ctx, px + tileSize * 0.5, py + tileSize * 0.4);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 20px "Cairo", "IBM Plex Sans Arabic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('النهاية', px + tileSize * 0.5, py + tileSize * 0.78);
    } else if (sq === 1) {
      drawStar(ctx, px + tileSize * 0.5, py + tileSize * 0.4, 17, 8, '#fbbf24');
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 20px "Cairo", "IBM Plex Sans Arabic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('البداية', px + tileSize * 0.5, py + tileSize * 0.78);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.userData.cached = true;
  boardTexCache.set(key, tex);
  return tex;
}

function createBoardNumbersOverlayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const key = `snl_numbers_corner_overlay_v1:${maxAnisotropy}`;
  const cached = boardTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const tileSize = 102.4;

  ctx.clearRect(0, 0, 1024, 1024);

  for (let sq = 2; sq <= 99; sq++) {
    const idx = sq - 1;
    const rowFromBottom = Math.floor(idx / 10);
    const colInRow = idx % 10;
    const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
    const visualRow = 9 - rowFromBottom;

    const px = col * tileSize;
    const py = visualRow * tileSize;

    // Place each number cleanly in the top-left corner so center stays clear for snakes/ladders/pawns
    const tx = px + 11;
    const ty = py + 9;

    ctx.save();
    ctx.font = '900 24px "Cairo", "IBM Plex Sans Arabic", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    // Dark drop shadow + crisp dark stroke so numbers stay 100% readable over bright snakes & ladders
    ctx.shadowColor = 'rgba(4, 6, 20, 0.95)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = 'rgba(7, 10, 28, 0.96)';
    ctx.strokeText(String(sq), tx, ty);

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(String(sq), tx, ty);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.userData.cached = true;
  boardTexCache.set(key, tex);
  return tex;
}

function createStartDockTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const key = `snl_royal_start_dock_v2:${maxAnisotropy}`;
  const cached = boardTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#361968');
  grad.addColorStop(1, '#1a0a38');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 240, 28);
  ctx.fill();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 240, 28);
  ctx.stroke();

  // Inner header strip for "الانطلاق"
  ctx.fillStyle = 'rgba(18, 7, 38, 0.82)';
  ctx.beginPath();
  ctx.roundRect(22, 18, 468, 56, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(22, 18, 468, 56, 16);
  ctx.stroke();

  drawStar(ctx, 162, 46, 11, 5, '#fbbf24');
  drawStar(ctx, 350, 46, 11, 5, '#fbbf24');

  ctx.fillStyle = '#fde68a';
  ctx.font = '900 32px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('الانطلاق', 256, 48);

  // 4 neat circular pawn bay slots
  const slotXPositions = [88, 200, 312, 424];
  for (const sx of slotXPositions) {
    ctx.fillStyle = 'rgba(16, 6, 36, 0.65)';
    ctx.beginPath();
    ctx.arc(sx, 162, 40, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.38)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, 162, 40, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.userData.cached = true;
  boardTexCache.set(key, tex);
  return tex;
}

function createSnakeScaleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const key = `snl_snake_scales_v1:${maxAnisotropy}`;
  const cached = boardTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle alternating bands + diamond dorsal markings modulated by bodyColor
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.fillRect(x, 0, 12, 128);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.moveTo(x + 22, 18);
    ctx.lineTo(x + 30, 64);
    ctx.lineTo(x + 22, 110);
    ctx.lineTo(x + 14, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 1);
  tex.anisotropy = maxAnisotropy;
  tex.userData.cached = true;
  boardTexCache.set(key, tex);
  return tex;
}

function build3DLadder(
  fromSq: number,
  toSq: number,
  railMat: THREE.Material,
  rungMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const [x1, z1] = squareToBoardXY(fromSq);
  const [x2, z2] = squareToBoardXY(toSq);
  const p1 = new THREE.Vector3(x1, 0.14, z1);
  const p2 = new THREE.Vector3(x2, 0.19, z2);
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.185);

  const railGeo = new THREE.CylinderGeometry(0.05, 0.05, len, 12);
  const capGeo = new THREE.SphereGeometry(0.052, 10, 10);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize()
  );

  for (const sign of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.copy(mid).addScaledVector(perp, sign);
    rail.quaternion.copy(quat);
    rail.castShadow = true;
    g.add(rail);

    for (const endPt of [p1, p2]) {
      const cap = new THREE.Mesh(capGeo, railMat);
      cap.position.copy(endPt).addScaledVector(perp, sign);
      g.add(cap);
    }
  }

  const rungCount = Math.max(4, Math.floor(len / 0.36));
  const rungGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.38, 10);
  const rungQuat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    perp.clone().normalize()
  );
  for (let i = 1; i < rungCount; i++) {
    const t = i / rungCount;
    const rungPos = new THREE.Vector3().lerpVectors(p1, p2, t);
    const rung = new THREE.Mesh(rungGeo, rungMat);
    rung.position.copy(rungPos);
    rung.quaternion.copy(rungQuat);
    rung.castShadow = true;
    g.add(rung);
  }

  return g;
}

function build3DSnake(
  headSq: number,
  tailSq: number,
  bodyColor: number,
  bellyAccent: number,
  headColor: number,
  scaleTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  const [x1, z1] = squareToBoardXY(headSq);
  const [x2, z2] = squareToBoardXY(tailSq);

  const pts: THREE.Vector3[] = [];
  const segs = 10;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const perpX = -dz;
  const perpZ = dx;
  const perpLen = Math.hypot(perpX, perpZ) || 1;
  const nx = perpX / perpLen;
  const nz = perpZ / perpLen;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const wave = Math.sin(t * Math.PI * 3.1) * 0.38 * Math.sin(t * Math.PI);
    const lift = 0.16 + Math.sin(t * Math.PI) * 0.25;
    pts.push(new THREE.Vector3(x1 + dx * t + nx * wave, lift, z1 + dz * t + nz * wave));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const bodyGeo = new THREE.TubeGeometry(curve, 44, 0.098, 14, false);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    map: scaleTex,
    roughness: 0.24,
    metalness: 0.08,
    clearcoat: 0.58,
    clearcoatRoughness: 0.18,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  g.add(body);

  // Tapered tail tip + glossy spine bands
  const bandMat = new THREE.MeshPhysicalMaterial({
    color: bellyAccent,
    roughness: 0.26,
    metalness: 0.12,
    clearcoat: 0.48,
  });
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const pt = curve.getPoint(t);
    const radius = 0.114 * (1 - t * 0.34);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 12), bandMat);
    spot.scale.set(1.08, 0.85, 1.08);
    spot.position.copy(pt);
    g.add(spot);
  }
  const tailCap = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 12), bodyMat);
  const tailEnd = pts[pts.length - 1];
  const prevTail = pts[pts.length - 2];
  tailCap.position.copy(tailEnd);
  tailCap.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3().subVectors(tailEnd, prevTail).normalize()
  );
  g.add(tailCap);

  // Expressive sculpted friendly snake head + prominent sclera, pupils & eye catchlights
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 20, 18),
    new THREE.MeshPhysicalMaterial({
      color: headColor,
      roughness: 0.2,
      metalness: 0.1,
      clearcoat: 0.65,
    })
  );
  head.scale.set(1.18, 0.82, 1.32);
  head.position.copy(pts[0]).setY(0.25);
  head.lookAt(pts[1]);
  head.castShadow = true;
  g.add(head);

  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.02,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x090d1a,
    roughness: 0.1,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), scleraMat);
    sclera.position.set(side * 0.095, 0.088, -0.052);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), pupilMat);
    pupil.position.set(side * 0.105, 0.098, -0.098);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), glintMat);
    glint.position.set(side * 0.092, 0.114, -0.116);
    head.add(sclera, pupil, glint);
  }

  const tongueMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.16), tongueMat);
  tongue.position.set(0, -0.025, -0.2);
  head.add(tongue);

  return g;
}

export function buildSnakesLaddersScene(
  game: RoomGameState,
  options: {
    maxAnisotropy: number;
    onAnimationComplete?: () => void;
    onPawnHop?: () => void;
    onSpecialTransition?: (kind: 'ladder' | 'snake') => void;
    skipMoveAnimation?: boolean;
  }
): GameSceneHandle {
  const group = new THREE.Group();
  const clickables: THREE.Object3D[] = [];

  const st = game.state as unknown as SnakesSceneState;
  const ladders = st.ladders ?? {};
  const snakes = st.snakes ?? {};

  const shadowTex = createContactShadowTexture();
  const rectShadowTex = createRectShadowTexture();

  // Deep dark contact + cast shadow on the dark surface beneath the board cabinet
  const boardShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.8, 11.8),
    new THREE.MeshBasicMaterial({
      map: rectShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    })
  );
  boardShadow.rotation.x = -Math.PI / 2;
  boardShadow.position.set(0.15, -0.44, 0.2);
  group.add(boardShadow);

  // Burnished luxury golden outer frame + royal violet inner bezel
  const frame = new THREE.Mesh(
    createRoundedBoxGeometry(9.86, 0.44, 9.86, 0.34, 4),
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.24,
      metalness: 0.78,
      envMapIntensity: 0.95,
    })
  );
  frame.position.y = -0.21;
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  // Royal purple inner trim bevel framing the 10x10 playing surface
  const innerTrim = new THREE.Mesh(
    createRoundedBoxGeometry(9.32, 0.12, 9.32, 0.18, 3),
    new THREE.MeshStandardMaterial({
      color: 0x381966,
      roughness: 0.3,
      metalness: 0.38,
      emissive: 0x1b0938,
      emissiveIntensity: 0.4,
    })
  );
  innerTrim.position.y = 0.01;
  group.add(innerTrim);

  const boardTex = createBoardTexture(ladders, snakes, options.maxAnisotropy);
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(9.0, 0.08, 9.0),
    new THREE.MeshStandardMaterial({
      map: boardTex,
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.45,
    })
  );
  boardMesh.position.y = 0.05;
  boardMesh.receiveShadow = true;
  boardMesh.renderOrder = 0;
  group.add(boardMesh);

  // Brushed bright gold corner finials & subtle rim inlay
  const brassCornerMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.2,
    metalness: 0.88,
  });
  for (const cx of [-4.65, 4.65]) {
    for (const cz of [-4.65, 4.65]) {
      const cap = new THREE.Mesh(
        createRoundedBoxGeometry(0.54, 0.09, 0.54, 0.09, 2),
        brassCornerMat
      );
      cap.position.set(cx, 0.045, cz);
      cap.castShadow = true;
      group.add(cap);
    }
  }

  // Miniature 3D Golden Trophy perched subtly in top-right corner of Square 100 ("النهاية")
  const [sq100x, sq100z] = squareToBoardXY(100);
  const miniTrophy = new THREE.Group();
  const cupBody = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.08, 0),
        new THREE.Vector2(0.08, 0.03),
        new THREE.Vector2(0.03, 0.06),
        new THREE.Vector2(0.03, 0.14),
        new THREE.Vector2(0.1, 0.2),
        new THREE.Vector2(0.12, 0.31),
        new THREE.Vector2(0.085, 0.31),
        new THREE.Vector2(0.065, 0.22),
        new THREE.Vector2(0, 0.22),
      ],
      18
    ),
    brassCornerMat
  );
  cupBody.castShadow = true;
  miniTrophy.add(cupBody);
  miniTrophy.position.set(sq100x + 0.26, 0.095, sq100z - 0.24);
  group.add(miniTrophy);

  // Dedicated "الانطلاق" starting dock beside Square 1 ("البداية")
  const startDockShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 1.8),
    new THREE.MeshBasicMaterial({
      map: rectShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  startDockShadow.rotation.x = -Math.PI / 2;
  startDockShadow.position.set(START_DOCK_CENTER_X, -0.438, START_DOCK_CENTER_Z + 0.05);
  group.add(startDockShadow);

  const startDockBase = new THREE.Mesh(
    createRoundedBoxGeometry(2.85, 0.44, 1.32, 0.24, 4),
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.26,
      metalness: 0.72,
      envMapIntensity: 0.85,
    })
  );
  startDockBase.position.set(START_DOCK_CENTER_X, -0.21, START_DOCK_CENTER_Z);
  startDockBase.castShadow = true;
  startDockBase.receiveShadow = true;
  group.add(startDockBase);

  const startDockTex = createStartDockTexture(options.maxAnisotropy);
  const startDockTop = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 1.18),
    new THREE.MeshStandardMaterial({
      map: startDockTex,
      roughness: 0.36,
      metalness: 0.1,
      envMapIntensity: 0.5,
    })
  );
  startDockTop.rotation.x = -Math.PI / 2;
  startDockTop.position.set(START_DOCK_CENTER_X, 0.038, START_DOCK_CENTER_Z);
  startDockTop.receiveShadow = true;
  startDockTop.renderOrder = 2;
  group.add(startDockTop);

  // Warm golden-amber royal ladders
  const ladderRailMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.22,
    metalness: 0.42,
  });
  const ladderRungMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.26,
    metalness: 0.24,
  });
  for (const [fromStr, toSq] of Object.entries(ladders)) {
    group.add(build3DLadder(Number(fromStr), toSq, ladderRailMat, ladderRungMat));
  }

  // Vibrant glossy patterned snakes matching royal showcase palette (blue, green, crimson, violet)
  const snakeScaleTex = createSnakeScaleTexture(options.maxAnisotropy);
  const snakePalette: Array<[number, number, number]> = [
    [0x38bdf8, 0x93c5fd, 0x0284c7], // Sky cyan-blue
    [0x22c55e, 0x86efac, 0x16a34a], // Emerald-lime green
    [0xef4444, 0xfca5a5, 0xdc2626], // Crimson-coral red
    [0xa855f7, 0xe9d5ff, 0x7e22ce], // Royal bright violet
  ];
  Object.entries(snakes).forEach(([headStr, tailSq], idx) => {
    const [bodyCol, bellyCol, headCol] = snakePalette[idx % snakePalette.length];
    group.add(build3DSnake(Number(headStr), tailSq, bodyCol, bellyCol, headCol, snakeScaleTex));
  });

  // Elevated transparent corner-numbers layer rendered strictly ABOVE snakes & ladders, below pawns
  const numbersOverlayTex = createBoardNumbersOverlayTexture(options.maxAnisotropy);
  const numbersOverlayMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(9.0, 9.0),
    new THREE.MeshBasicMaterial({
      map: numbersOverlayTex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
  );
  numbersOverlayMesh.rotation.x = -Math.PI / 2;
  numbersOverlayMesh.position.y = 0.095;
  numbersOverlayMesh.renderOrder = 10;
  group.add(numbersOverlayMesh);

  // Player Pawn Tokens + smooth movement tracking
  const positions = st.positions ?? {};
  const squareCounts = new Map<number, number>();
  const playerTokens: THREE.Group[] = [];
  interface WalkSegment {
    from: THREE.Vector3;
    to: THREE.Vector3;
    duration: number;
    arcHeight: number;
    specialKind?: 'ladder' | 'snake';
  }
  let animatedPawn: {
    token: THREE.Group;
    segments: WalkSegment[];
    delayRemaining: number;
    segIndex: number;
    segElapsed: number;
  } | null = null;

  game.players.forEach((p, idx) => {
    const sq = positions[p.uid] ?? 0;
    const seenAtSq = squareCounts.get(sq) ?? 0;
    squareCounts.set(sq, seenAtSq + 1);

    const [bx, bz] = squareToBoardXY(sq, idx);
    const offsetAngle = (seenAtSq * Math.PI) / 2;
    const offsetDist = sq === 0 || (seenAtSq === 0 && sq > 0) ? 0 : 0.23;
    const px = bx + Math.cos(offsetAngle) * offsetDist;
    const pz = bz + Math.sin(offsetAngle) * offsetDist;

    const colorHex = TOKEN_COLORS[p.color ?? 'red'] ?? TOKEN_COLORS.red;
    const token = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.2,
      metalness: 0.18,
      clearcoat: 0.65,
      clearcoatRoughness: 0.15,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.22,
      metalness: 0.85,
    });

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.72),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.56,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    shadow.renderOrder = 8;

    // Lathe-turned sculpted luxury pawn silhouette + gold collar + faceted crown
    const pawnBodyGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0.01),
        new THREE.Vector2(0.26, 0.01),
        new THREE.Vector2(0.26, 0.07),
        new THREE.Vector2(0.21, 0.12),
        new THREE.Vector2(0.22, 0.155),
        new THREE.Vector2(0.11, 0.26),
        new THREE.Vector2(0.09, 0.44),
        new THREE.Vector2(0.155, 0.48),
        new THREE.Vector2(0.1, 0.52),
        new THREE.Vector2(0, 0.52),
      ],
      24
    );
    const bodyMesh = new THREE.Mesh(pawnBodyGeo, mat);
    bodyMesh.castShadow = true;
    bodyMesh.renderOrder = 20;

    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.024, 10, 24), goldMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.125;
    baseRing.renderOrder = 20;

    const waistCollar = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.02, 10, 24), goldMat);
    waistCollar.rotation.x = Math.PI / 2;
    waistCollar.position.y = 0.48;
    waistCollar.renderOrder = 20;

    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.142, 20, 18), mat);
    crown.position.y = 0.61;
    crown.castShadow = true;
    crown.renderOrder = 20;

    token.add(shadow, bodyMesh, baseRing, waistCollar, crown);

    if (p.uid === game.currentTurnUid && game.status === 'playing') {
      token.userData.isActiveTurn = true;
      const turnAura = new THREE.Mesh(
        new THREE.RingGeometry(0.3, 0.38, 28),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      turnAura.rotation.x = -Math.PI / 2;
      turnAura.position.y = 0.012;
      turnAura.renderOrder = 15;
      turnAura.name = 'activeTurnAura';
      token.add(turnAura);
    }

    const targetY = sq === 0 ? 0.042 : 0.095;
    token.position.set(px, targetY, pz);
    token.userData.baseY = targetY;
    token.userData.seatIndex = idx;
    group.add(token);
    playerTokens.push(token);

    if (!options.skipMoveAnimation && st.lastMove && st.lastMove.uid === p.uid) {
      const fromSq = st.lastMove.from;
      const landedSq = st.lastMove.landed;
      const finalSq = st.lastMove.finalPos;
      const [fx, fz] = squareToBoardXY(fromSq, idx);
      const fromPos = new THREE.Vector3(fx, fromSq === 0 ? 0.042 : 0.095, fz);
      const toPos = new THREE.Vector3(px, targetY, pz);
      const segments: WalkSegment[] = [];

      if (fromSq === 0 && finalSq === 1) {
        segments.push({
          from: fromPos.clone(),
          to: toPos.clone(),
          duration: 0.48,
          arcHeight: 0.42,
        });
      } else if (landedSq > fromSq) {
        let curPos = fromPos.clone();
        for (let stepSq = fromSq + 1; stepSq <= landedSq; stepSq++) {
          const isFinalTarget = stepSq === landedSq && landedSq === finalSq;
          const [sx, sz] = squareToBoardXY(stepSq, idx);
          const nextPos = isFinalTarget ? toPos.clone() : new THREE.Vector3(sx, 0.095, sz);
          segments.push({
            from: curPos,
            to: nextPos,
            duration: 0.36,
            arcHeight: 0.28,
          });
          curPos = nextPos;
        }
        if (landedSq !== finalSq) {
          const specialKind =
            st.lastMove.transitionType === 'ladder' || st.lastMove.transitionType === 'snake'
              ? st.lastMove.transitionType
              : undefined;
          segments.push({
            from: curPos.clone(),
            to: curPos.clone(),
            duration: 0.22,
            arcHeight: 0,
            specialKind,
          });
          segments.push({
            from: curPos.clone(),
            to: toPos.clone(),
            duration: 0.92,
            arcHeight: st.lastMove.transitionType === 'ladder' ? 0.34 : 0.42,
          });
        }
      } else if (st.lastMove.transitionType === 'overshoot') {
        segments.push({
          from: toPos.clone(),
          to: toPos.clone(),
          duration: 0.42,
          arcHeight: 0.26,
        });
      }

      if (segments.length > 0) {
        token.position.copy(fromPos);
        animatedPawn = {
          token,
          segments,
          delayRemaining: 0.15,
          segIndex: 0,
          segElapsed: 0,
        };
      }
    }
  });

  // Phase 1 pause while bottom HUD die finishes spinning before pawn steps
  const hasAnimatedMove = Boolean(!options.skipMoveAnimation && st.lastMove);
  let preMoveSpinRemaining = hasAnimatedMove ? 1.15 : 0;
  let animDoneNotified = !hasAnimatedMove;

  return {
    group,
    clickables,
    update: (dt, elapsed) => {
      // Phase 1: Wait until the bottom die spin settles before any pawn moves
      if (preMoveSpinRemaining > 0) {
        preMoveSpinRemaining = Math.max(0, preMoveSpinRemaining - dt);
        return;
      }

      // Phase 2: Step pawn square-by-square (+ ladder/snake slide)
      if (animatedPawn && animatedPawn.segIndex < animatedPawn.segments.length) {
        if (animatedPawn.delayRemaining > 0) {
          animatedPawn.delayRemaining = Math.max(0, animatedPawn.delayRemaining - dt);
        } else {
          let remainingDt = dt;
          while (remainingDt > 0 && animatedPawn.segIndex < animatedPawn.segments.length) {
            const seg = animatedPawn.segments[animatedPawn.segIndex];
            animatedPawn.segElapsed += remainingDt;
            if (animatedPawn.segElapsed >= seg.duration) {
              remainingDt = animatedPawn.segElapsed - seg.duration;
              animatedPawn.token.position.copy(seg.to);
              if (seg.specialKind) {
                options.onSpecialTransition?.(seg.specialKind);
              } else if (seg.arcHeight > 0.05 && seg.arcHeight <= 0.44) {
                options.onPawnHop?.();
              }
              animatedPawn.segIndex += 1;
              animatedPawn.segElapsed = 0;
            } else {
              const rawU = animatedPawn.segElapsed / seg.duration;
              const u = rawU * rawU * (3 - 2 * rawU);
              animatedPawn.token.position.lerpVectors(seg.from, seg.to, u);
              animatedPawn.token.position.y += Math.sin(rawU * Math.PI) * seg.arcHeight;
              remainingDt = 0;
            }
          }
        }
      } else {
        if (!animDoneNotified) {
          animDoneNotified = true;
          options.onAnimationComplete?.();
        }
        for (const tok of playerTokens) {
          if (tok.userData.isActiveTurn) {
            const baseY = Number(tok.userData.baseY ?? 0.095);
            const hop = Math.abs(Math.sin(elapsed * 4.0)) * 0.12;
            tok.position.y = baseY + hop;
            const aura = tok.getObjectByName('activeTurnAura');
            if (aura) {
              const auraScale = 1 + Math.sin(elapsed * 4.5) * 0.12;
              aura.scale.set(auraScale, auraScale, 1);
              aura.position.y = 0.014 - hop;
            }
          }
        }
      }
    },
  };
}

