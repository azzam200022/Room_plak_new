import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createContactShadowTexture,
  createDieFaceTexture,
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

function squareToBoardXY(sq: number): [number, number] {
  if (sq <= 0) return [-3.75, 5.55];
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
  const key = `snl_indigo_v2:${JSON.stringify(ladders)}:${JSON.stringify(snakes)}:${maxAnisotropy}`;
  const cached = boardTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const tileSize = 102.4;

  // Deep nocturnal board gutter background
  ctx.fillStyle = '#111632';
  ctx.fillRect(0, 0, 1024, 1024);

  for (let sq = 1; sq <= 100; sq++) {
    const idx = sq - 1;
    const rowFromBottom = Math.floor(idx / 10);
    const colInRow = idx % 10;
    const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
    const visualRow = 9 - rowFromBottom;

    const px = col * tileSize;
    const py = visualRow * tileSize;
    const pad = 4;
    const cellW = tileSize - pad * 2;

    const isLadderStart = Boolean(ladders[sq]);
    const isSnakeStart = Boolean(snakes[sq]);
    const isAlt = (rowFromBottom + col) % 2 === 0;

    // Rounded indigo tile card
    const grad = ctx.createLinearGradient(px, py, px, py + tileSize);
    if (sq === 100 || sq === 1) {
      grad.addColorStop(0, '#2c295c');
      grad.addColorStop(1, '#1c1d45');
    } else if (isLadderStart) {
      grad.addColorStop(0, '#263468');
      grad.addColorStop(1, '#1b244b');
    } else if (isSnakeStart) {
      grad.addColorStop(0, '#2b2458');
      grad.addColorStop(1, '#1d1b42');
    } else if (isAlt) {
      grad.addColorStop(0, '#242c5c');
      grad.addColorStop(1, '#1b2249');
    } else {
      grad.addColorStop(0, '#1e2550');
      grad.addColorStop(1, '#161c3d');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(px + pad, py + pad, cellW, cellW, 12);
    ctx.fill();

    // Soft bevel highlight border (or glowing gold border on Start / Finish)
    if (sq === 100 || sq === 1) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
    } else {
      ctx.strokeStyle = 'rgba(148, 163, 255, 0.22)';
      ctx.lineWidth = 1.6;
    }
    ctx.beginPath();
    ctx.roundRect(px + pad, py + pad, cellW, cellW, 12);
    ctx.stroke();

    // Subtle decorative corner cloud/stars matching reference aesthetic
    if (isSnakeStart || sq === 93 || sq === 61 || sq === 4) {
      drawCloudAccent(ctx, px + tileSize * 0.72, py + tileSize * 0.24, 0.9);
      drawCloudAccent(ctx, px + tileSize * 0.28, py + tileSize * 0.8, 0.75);
    } else if (isLadderStart || sq === 31 || sq === 71 || sq === 28) {
      drawStar(ctx, px + tileSize * 0.82, py + tileSize * 0.22, 7, 3.2, 'rgba(251, 191, 36, 0.85)');
      drawStar(ctx, px + tileSize * 0.22, py + tileSize * 0.78, 5, 2.3, 'rgba(251, 191, 36, 0.55)');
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
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(4, 7, 22, 0.75)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 31px "Cairo", "IBM Plex Sans Arabic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(sq), px + tileSize * 0.5, py + tileSize * 0.5);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  headColor: number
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
  const bodyGeo = new THREE.TubeGeometry(curve, 44, 0.095, 14, false);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.24,
    metalness: 0.08,
    clearcoat: 0.58,
    clearcoatRoughness: 0.18,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  g.add(body);

  // Tapered tail tip + glossy spine spots
  const bandMat = new THREE.MeshPhysicalMaterial({
    color: bellyAccent,
    roughness: 0.28,
    metalness: 0.1,
    clearcoat: 0.45,
  });
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    const pt = curve.getPoint(t);
    const radius = 0.112 * (1 - t * 0.32);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 12), bandMat);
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

  // Expressive sculpted friendly snake head + white sclera & dark pupils + tongue
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.185, 18, 16),
    new THREE.MeshPhysicalMaterial({
      color: headColor,
      roughness: 0.2,
      metalness: 0.1,
      clearcoat: 0.65,
    })
  );
  head.scale.set(1.16, 0.78, 1.32);
  head.position.copy(pts[0]).setY(0.24);
  head.lookAt(pts[1]);
  head.castShadow = true;
  g.add(head);

  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.02,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
  });
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), scleraMat);
    sclera.position.set(side * 0.085, 0.075, -0.055);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.029, 8, 8), pupilMat);
    pupil.position.set(side * 0.095, 0.082, -0.092);
    head.add(sclera, pupil);
  }

  const tongueMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.15), tongueMat);
  tongue.position.set(0, -0.025, -0.19);
  head.add(tongue);

  return g;
}

export function buildSnakesLaddersScene(
  game: RoomGameState,
  options: {
    maxAnisotropy: number;
    onAnimationComplete?: () => void;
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

  // Midnight royal-indigo beveled board cabinet matching app .studio-panel palette
  const frame = new THREE.Mesh(
    createRoundedBoxGeometry(9.85, 0.44, 9.85, 0.34, 4),
    new THREE.MeshStandardMaterial({
      color: 0x1a2048,
      roughness: 0.36,
      metalness: 0.26,
      envMapIntensity: 0.7,
    })
  );
  frame.position.y = -0.21;
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  // Subtle gold-tinted bevel inner trim framing the 10x10 playing surface
  const innerTrim = new THREE.Mesh(
    createRoundedBoxGeometry(9.28, 0.12, 9.28, 0.18, 3),
    new THREE.MeshStandardMaterial({
      color: 0x3b3578,
      roughness: 0.32,
      metalness: 0.42,
      emissive: 0x18153b,
      emissiveIntensity: 0.35,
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
  group.add(boardMesh);

  // Warm golden-honey wooden ladders
  const ladderRailMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.28,
    metalness: 0.25,
  });
  const ladderRungMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    roughness: 0.32,
    metalness: 0.14,
  });
  for (const [fromStr, toSq] of Object.entries(ladders)) {
    group.add(build3DLadder(Number(fromStr), toSq, ladderRailMat, ladderRungMat));
  }

  // Vibrant glossy colorful snakes matching reference palette
  const snakePalette: Array<[number, number, number]> = [
    [0xef4444, 0xf97316, 0xe11d48], // Coral-red & tangerine
    [0x22c55e, 0x86efac, 0x16a34a], // Emerald-lime green
    [0xa855f7, 0xd8b4fe, 0x7e22ce], // Royal violet
    [0x38bdf8, 0x7dd3fc, 0x0284c7], // Sky cyan-blue
  ];
  Object.entries(snakes).forEach(([headStr, tailSq], idx) => {
    const [bodyCol, bellyCol, headCol] = snakePalette[idx % snakePalette.length];
    group.add(build3DSnake(Number(headStr), tailSq, bodyCol, bellyCol, headCol));
  });

  // Player Pawn Tokens + smooth movement tracking
  const positions = st.positions ?? {};
  const squareCounts = new Map<number, number>();
  const playerTokens: THREE.Group[] = [];
  interface WalkSegment {
    from: THREE.Vector3;
    to: THREE.Vector3;
    duration: number;
    arcHeight: number;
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

    const [bx, bz] = squareToBoardXY(sq);
    const offsetAngle = (seenAtSq * Math.PI) / 2;
    const offsetDist = seenAtSq === 0 && sq > 0 ? 0 : 0.23;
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
      new THREE.PlaneGeometry(0.68, 0.68),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 22), goldMat);
    base.position.y = 0.07;
    base.castShadow = true;
    const pillar = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 22), mat);
    pillar.position.y = 0.34;
    pillar.castShadow = true;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 16), mat);
    crown.position.y = 0.58;
    crown.castShadow = true;

    token.add(shadow, base, pillar, crown);
    const targetY = sq === 0 ? -0.44 : 0.095;
    token.position.set(px, targetY, pz);

    if (p.uid === game.currentTurnUid && game.status === 'playing') {
      token.userData.isActiveTurn = true;
    }
    token.userData.baseY = targetY;
    token.userData.seatIndex = idx;
    group.add(token);
    playerTokens.push(token);

    if (!options.skipMoveAnimation && st.lastMove && st.lastMove.uid === p.uid) {
      const fromSq = st.lastMove.from;
      const landedSq = st.lastMove.landed;
      const finalSq = st.lastMove.finalPos;
      const [fx, fz] = squareToBoardXY(fromSq);
      const fromPos = new THREE.Vector3(fx, fromSq === 0 ? -0.44 : 0.095, fz);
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
          const [sx, sz] = squareToBoardXY(stepSq);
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
          segments.push({
            from: curPos.clone(),
            to: curPos.clone(),
            duration: 0.22,
            arcHeight: 0,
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

  // Interactive 3D Die on a centered pedestal directly below the board + slow smooth tumble
  const dieX = 0;
  const dieZ = 5.75;

  const dieShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  dieShadow.rotation.x = -Math.PI / 2;
  dieShadow.position.set(dieX, -0.442, dieZ);
  group.add(dieShadow);

  const diePad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.02, 0.08, 32),
    new THREE.MeshStandardMaterial({
      color: 0x161b3d,
      roughness: 0.34,
      metalness: 0.32,
    })
  );
  diePad.position.set(dieX, -0.41, dieZ);
  diePad.receiveShadow = true;
  diePad.userData.gameAction = { kind: 'snakes_roll' };
  group.add(diePad);
  clickables.push(diePad);

  const diePadTrack = new THREE.Mesh(
    new THREE.TorusGeometry(0.91, 0.032, 12, 64),
    new THREE.MeshStandardMaterial({
      color: 0x1b234a,
      roughness: 0.44,
      metalness: 0.36,
    })
  );
  diePadTrack.rotation.x = Math.PI / 2;
  diePadTrack.position.set(dieX, -0.372, dieZ);
  group.add(diePadTrack);

  const countdownUniforms = {
    uProgress: { value: 1.0 },
    uTime: { value: 0.0 },
    uIsAuto: { value: 0.0 },
  };
  const countdownMat = new THREE.ShaderMaterial({
    uniforms: countdownUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform float uTime;
      uniform float uIsAuto;
      varying vec2 vUv;
      varying vec3 vWorldNormal;

      void main() {
        if (uProgress <= 0.002) {
          discard;
        }
        float angle01 = fract(vUv.x + 0.25);
        float startEdge = 1.0 - clamp(uProgress, 0.0, 1.0);
        if (angle01 < startEdge) {
          discard;
        }
        float light = 0.68 + 0.32 * max(vWorldNormal.y, 0.2);
        vec3 baseGreen = uIsAuto > 0.5
          ? vec3(0.10, 0.88, 0.62)
          : vec3(0.13, 0.86, 0.42);
        vec3 highlightGreen = vec3(0.55, 1.0, 0.72);
        float pulse = (uProgress < 0.28 && uIsAuto < 0.5)
          ? 0.84 + 0.16 * sin(uTime * 10.0)
          : 1.0;
        vec3 col = mix(baseGreen, highlightGreen, 0.28 * max(vWorldNormal.y, 0.0)) * light * pulse;
        float tip = (uProgress > 0.02 && uProgress < 0.99)
          ? (1.0 - smoothstep(startEdge, startEdge + 0.028, angle01))
          : 0.0;
        col = mix(col, vec3(0.88, 1.0, 0.92), tip * 0.65);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const diePadCountdown = new THREE.Mesh(
    new THREE.TorusGeometry(0.91, 0.044, 16, 80),
    countdownMat
  );
  diePadCountdown.rotation.x = Math.PI / 2;
  diePadCountdown.position.set(dieX, -0.367, dieZ);
  group.add(diePadCountdown);

  const dieMats = [1, 2, 3, 4, 5, 6].map(
    (v) =>
      new THREE.MeshStandardMaterial({
        map: createDieFaceTexture(v, options.maxAnisotropy),
        roughness: 0.22,
        metalness: 0.08,
      })
  );
  const dieMesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.96, 0.96), dieMats);
  const dieRestY = 0.12;
  dieMesh.position.set(dieX, dieRestY, dieZ);
  dieMesh.castShadow = true;
  dieMesh.userData.gameAction = { kind: 'snakes_roll' };
  group.add(dieMesh);
  clickables.push(dieMesh);

  const rollRotations: Record<number, [number, number, number]> = {
    1: [0, 0, Math.PI / 2],
    2: [0, 0, -Math.PI / 2],
    3: [0, 0, 0],
    4: [Math.PI, 0, 0],
    5: [-Math.PI / 2, 0, 0],
    6: [Math.PI / 2, 0, 0],
  };
  const targetRot = rollRotations[st.lastRoll ?? 6] ?? [0.25, 0.4, 0];
  const hasAnimatedMove = Boolean(!options.skipMoveAnimation && st.lastMove);
  let dieTumbleProgress = hasAnimatedMove ? 0 : 1;
  let animDoneNotified = !hasAnimatedMove;

  if (dieTumbleProgress === 1) {
    dieMesh.rotation.set(targetRot[0], targetRot[1], targetRot[2]);
  }

  let liveStatus = game.status;
  let localTurnStartPerf = performance.now();
  let localTurnDeadlinePerf = performance.now();
  let liveTurnDurationMs = 15000;
  let liveIsAuto = false;

  const syncTimerFromGame = (targetGame: RoomGameState) => {
    liveStatus = targetGame.status;
    const tSt = targetGame.state as unknown as SnakesSceneState;
    const syncPerf = performance.now();
    const refServerNow = targetGame.updatedAt || Date.now();
    const turnStartsAt = tSt.turnStartsAt ?? refServerNow;
    const turnDurationMs = Math.max(250, tSt.turnDurationMs ?? 15000);
    const turnDeadlineAt = tSt.turnDeadlineAt ?? (turnStartsAt + turnDurationMs);
    localTurnStartPerf = syncPerf + Math.max(0, turnStartsAt - refServerNow);
    localTurnDeadlinePerf = syncPerf + Math.max(0, turnDeadlineAt - refServerNow);
    liveTurnDurationMs = turnDurationMs;
    liveIsAuto =
      targetGame.currentTurnUid.startsWith('bot_practice_') ||
      Boolean(tSt.autoPlayByUid?.[targetGame.currentTurnUid]);
  };
  syncTimerFromGame(game);

  const updateRingProgress = (elapsed: number) => {
    countdownUniforms.uTime.value = elapsed;
    countdownUniforms.uIsAuto.value = liveIsAuto ? 1.0 : 0.0;
    if (liveStatus !== 'playing') {
      countdownUniforms.uProgress.value = 1.0;
      return;
    }
    const perfNow = performance.now();
    if (perfNow < localTurnStartPerf) {
      countdownUniforms.uProgress.value = 1.0;
      return;
    }
    const remaining = Math.max(0, localTurnDeadlinePerf - perfNow);
    countdownUniforms.uProgress.value = Math.min(1, remaining / liveTurnDurationMs);
  };

  return {
    group,
    clickables,
    updateTimerState: (updatedGame) => {
      syncTimerFromGame(updatedGame);
    },
    update: (dt, elapsed) => {
      updateRingProgress(elapsed);

      // Phase 1: Spin & settle the 3D die completely before any pawn moves
      if (dieTumbleProgress < 1) {
        dieTumbleProgress = Math.min(1, dieTumbleProgress + dt * 0.62);
        const ease = 1 - Math.pow(1 - dieTumbleProgress, 3);
        const rem = 1 - ease;
        dieMesh.rotation.set(
          targetRot[0] + rem * Math.PI * 2.4,
          targetRot[1] + rem * Math.PI * 3.0,
          targetRot[2] + rem * Math.PI * 1.6
        );
        dieMesh.position.y = dieRestY + Math.sin(dieTumbleProgress * Math.PI) * 1.15;
        if (dieTumbleProgress >= 1) {
          dieMesh.rotation.set(targetRot[0], targetRot[1], targetRot[2]);
          dieMesh.position.y = dieRestY;
        }
        return;
      }

      if (liveStatus === 'playing') {
        dieMesh.position.y = dieRestY + Math.sin(elapsed * 1.8) * 0.04;
      }

      // Phase 2: Only after die stops, step pawn square-by-square (+ ladder/snake slide)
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
            tok.position.y = baseY + Math.abs(Math.sin(elapsed * 4.0)) * 0.13;
          }
        }
      }
    },
  };
}

