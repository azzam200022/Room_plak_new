import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Pause,
  Play,
  Volume2,
  VolumeX,
  LogOut,
  Eye,
  Crosshair,
} from 'lucide-react';
import type {
  RoomGameState,
  TukTukColor,
  TukTukShoveState,
} from '../types';
import {
  TUKTUK_COLOR_HEX,
  TUKTUK_CONSTANTS,
  getTukTukColorForSeat,
  getTukTukSpawnPosition,
} from '../game-engine/tukTukEngine';
import { tukTukSound } from '../utils/tukTukSound';

interface TukTukShoveArenaProps {
  game: RoomGameState;
  currentUid: string;
  spectatorCount?: number;
  onLaunch: (dx: number, dy: number, power: number) => void;
  onLeave: () => void;
}

interface VisualEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  fallAnim: number;
  fallTime: number;
  fallVx: number;
  fallVy: number;
  fallStartX: number;
  fallStartY: number;
  fallSplashed: boolean;
  color: TukTukColor;
  team?: number;
  kos: number;
  facingLeft: boolean;
  tilt: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  kind:
    | 'dust'
    | 'spark_sprite'
    | 'splash_sprite'
    | 'skid'
    | 'ripple'
    | 'speed_line'
    | 'foam_ring'
    | 'bubble'
    | 'shockwave'
    | 'flash'
    | 'motion_streak';
  angle: number;
  alpha: number;
}

interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const COLLISION_CALLOUTS = ['دفرة!', 'بوم!', 'كفو!', 'طاخ!'] as const;
const SPLASH_CALLOUTS = ['غطس!', 'يا ساتر!', 'بلبلة!'] as const;

const WATER_GLINT_SEEDS: ReadonlyArray<{ u: number; v: number; phase: number; speed: number; w: number }> = [
  { u: 0.14, v: 0.16, phase: 0.2, speed: 1.7, w: 12 },
  { u: 0.31, v: 0.28, phase: 1.4, speed: 1.9, w: 15 },
  { u: 0.48, v: 0.12, phase: 2.3, speed: 2.1, w: 18 },
  { u: 0.67, v: 0.22, phase: 3.1, speed: 1.6, w: 14 },
  { u: 0.84, v: 0.32, phase: 0.8, speed: 2.0, w: 16 },
  { u: 0.22, v: 0.68, phase: 2.6, speed: 1.5, w: 13 },
  { u: 0.78, v: 0.72, phase: 1.9, speed: 1.8, w: 14 },
  { u: 0.38, v: 0.86, phase: 4.1, speed: 1.4, w: 12 },
  { u: 0.61, v: 0.89, phase: 5.0, speed: 1.6, w: 15 },
];

interface FallingStone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  airSec: number;
  dropPx: number;
  size: number;
  rot: number;
  spin: number;
  shade: string;
  topShade: string;
  vertices: Array<{ x: number; y: number }>;
  splashed: boolean;
  isFront: boolean;
}

const STONE_SHADES: ReadonlyArray<{ body: string; top: string }> = [
  { body: '#d9ba8a', top: '#f0d7ac' },
  { body: '#c7a26d', top: '#e4c490' },
  { body: '#b08955', top: '#d2ad79' },
  { body: '#9a7445', top: '#bd9663' },
];

function createStoneVertices(size: number): Array<{ x: number; y: number }> {
  const count = 5 + Math.floor(Math.random() * 2);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const rad = size * (0.68 + Math.random() * 0.36);
    pts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.78 });
  }
  return pts;
}

function drawFallingStoneChunk(
  ctx: CanvasRenderingContext2D,
  stone: FallingStone,
  sx: number,
  sy: number,
  scale: number
): void {
  const p = Math.min(1, stone.t / stone.airSec);
  const dropY = p * p * stone.dropPx;
  const alpha = stone.t < stone.airSec ? 1 : Math.max(0, 1 - (stone.t - stone.airSec) / 0.28);
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Water-plane shadow shrinking/fading slightly as stone nears the river
  if (!stone.splashed) {
    ctx.fillStyle = `rgba(18, 62, 84, ${(0.18 + p * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(
      sx,
      sy + stone.dropPx,
      stone.size * (0.55 + p * 0.3) * scale,
      stone.size * (0.3 + p * 0.16) * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Tumbling sandstone chunk
  ctx.translate(sx, sy + dropY);
  ctx.rotate(stone.rot);
  ctx.scale(scale * (1 - p * 0.12), scale * (1 - p * 0.12));

  const verts = stone.vertices;
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < verts.length; i++) {
    ctx.lineTo(verts[i].x, verts[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = stone.shade;
  ctx.fill();
  ctx.strokeStyle = '#5c401f';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Warm sunlit top highlight facet matching bridge.webp cartoon look
  ctx.beginPath();
  ctx.moveTo(verts[0].x * 0.85, verts[0].y * 0.85);
  ctx.lineTo(verts[1].x * 0.85, verts[1].y * 0.85);
  ctx.lineTo(verts[2].x * 0.5, verts[2].y * 0.5);
  ctx.closePath();
  ctx.fillStyle = stone.topShade;
  ctx.fill();

  ctx.restore();
}

const ASSET_URLS = {
  yellow: '/assets/tuktuk/tuktuk_yellow.webp',
  red: '/assets/tuktuk/tuktuk_red.webp',
  green: '/assets/tuktuk/tuktuk_green.webp',
  blue: '/assets/tuktuk/tuktuk_blue.webp',
  bridge: '/assets/tuktuk/bridge.webp',
  flagYou: '/assets/tuktuk/flag_you.webp',
  splash: '/assets/tuktuk/splash.webp',
  spark: '/assets/tuktuk/spark.webp',
  // User-supplied Baghdad skyline, landmarks, bridge, banks & Tigris water assets
  skylineLeft: '/assets/tuktuk/skyline_left.webp',
  skylineRight: '/assets/tuktuk/skyline_right.webp',
  distantBridge: '/assets/tuktuk/distant_bridge.webp',
  bankLeft: '/assets/tuktuk/bank_left.webp',
  bankRight: '/assets/tuktuk/bank_right.webp',
  landmarkDome: '/assets/tuktuk/landmark_dome.webp',
  landmarkClock: '/assets/tuktuk/landmark_clock.webp',
  palmSingle: '/assets/tuktuk/palm_single.webp',
  palmCluster: '/assets/tuktuk/palm_cluster.webp',
  waterTex: '/assets/tuktuk/water_tex.webp',
  waterFlow: '/assets/tuktuk/water_flow.webp',
  rippleRing: '/assets/tuktuk/ripple_ring.webp',
  foamRing: '/assets/tuktuk/foam_ring.webp',
  whirlpool: '/assets/tuktuk/whirlpool.webp',
} as const;

// Vertical isometric squash matching bridge.webp inner circular deck proportions
const ISO_Y = 0.64;

// Slingshot drag distance limits (px): short pull = gentle slow launch, long pull = fast capped launch
const MIN_PULL_PX = 14;
const MAX_PULL_PX = 136;

function computePullPower(rawDistPx: number): { power: number; clampedPx: number; isMaxed: boolean } {
  const clampedPx = Math.min(MAX_PULL_PX, Math.max(0, rawDistPx));
  if (clampedPx < MIN_PULL_PX) {
    return { power: 0, clampedPx, isMaxed: false };
  }
  const norm = (clampedPx - MIN_PULL_PX) / (MAX_PULL_PX - MIN_PULL_PX);
  const power = Math.max(0.05, Math.min(1, 0.05 + norm * 0.95));
  return { power, clampedPx, isMaxed: rawDistPx >= MAX_PULL_PX };
}

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getModeLabel(game: RoomGameState): string {
  const isClassic =
    game.tukTukMode === 'classic' ||
    (game.state as unknown as TukTukShoveState)?.mode === 'classic';
  const modeTag = isClassic ? 'كلاسيكي' : 'سريع';
  if (game.teamMode === 'teams') return `${modeTag} • 2 ضد 2`;
  if ((game.maxPlayers ?? game.players.length) <= 2) return `${modeTag} • 1 ضد 1`;
  return `${modeTag} • 4 فردي`;
}

function rotatePoint(x: number, y: number, rad: number): { x: number; y: number } {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Pre-render static sky, sun halo, Baghdad skylines, landmarks, and base Tigris river gradient onto an offscreen canvas */
function renderStaticBackdropBack(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  imgs: Partial<Record<keyof typeof ASSET_URLS, HTMLImageElement>>
) {
  const horizonY = Math.max(108, h * 0.185);
  ctx.clearRect(0, 0, w, h);

  // 1. Warm sunlit daytime sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
  skyGrad.addColorStop(0, '#9bd2e8');
  skyGrad.addColorStop(0.55, '#d8eadf');
  skyGrad.addColorStop(1, '#f6e7c2');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 16);

  // Soft sunlit halo behind the distant bridge
  const sunGlow = ctx.createRadialGradient(w * 0.5, horizonY * 0.78, 8, w * 0.5, horizonY * 0.78, Math.min(w, h) * 0.3);
  sunGlow.addColorStop(0, 'rgba(255, 250, 220, 0.72)');
  sunGlow.addColorStop(1, 'rgba(255, 250, 220, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, horizonY + 12);

  // 2. Distant Baghdad skyline sprites (left & right)
  const skyL = imgs.skylineLeft;
  const skyR = imgs.skylineRight;
  if (skyL) {
    const sw = w * 0.56;
    const sh = sw * (skyL.naturalHeight / Math.max(1, skyL.naturalWidth));
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.drawImage(skyL, -w * 0.04, horizonY - sh + 6, sw, sh);
    ctx.restore();
  }
  if (skyR) {
    const sw = w * 0.56;
    const sh = sw * (skyR.naturalHeight / Math.max(1, skyR.naturalWidth));
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.drawImage(skyR, w - sw + w * 0.04, horizonY - sh + 6, sw, sh);
    ctx.restore();
  }

  // Iconic Iraqi landmark accents peeking over left & right horizons
  const clockImg = imgs.landmarkClock;
  if (clockImg) {
    const ch = Math.max(46, h * 0.072);
    const cw = ch * (clockImg.naturalWidth / Math.max(1, clockImg.naturalHeight));
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.drawImage(clockImg, w * 0.16, horizonY - ch + 8, cw, ch);
    ctx.restore();
  }
  const domeImg = imgs.landmarkDome;
  if (domeImg) {
    const dh = Math.max(44, h * 0.068);
    const dw = dh * (domeImg.naturalWidth / Math.max(1, domeImg.naturalHeight));
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.drawImage(domeImg, w * 0.84 - dw, horizonY - dh + 8, dw, dh);
    ctx.restore();
  }

  // 3. Base turquoise Tigris River gradient
  const riverGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  riverGrad.addColorStop(0, '#6dc2d0');
  riverGrad.addColorStop(0.22, '#4baec6');
  riverGrad.addColorStop(0.62, '#3c97b5');
  riverGrad.addColorStop(1, '#287a9c');
  ctx.fillStyle = riverGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);
}

/** Pre-render static horizon shimmer, distant arched bridge, river banks & bottom depth vignette */
function renderStaticBackdropFront(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  imgs: Partial<Record<keyof typeof ASSET_URLS, HTMLImageElement>>
) {
  const horizonY = Math.max(108, h * 0.185);
  ctx.clearRect(0, 0, w, h);

  // Warm sun shimmer vertical reflection down center of river
  const sunRefl = ctx.createRadialGradient(
    w * 0.5,
    horizonY + h * 0.08,
    10,
    w * 0.5,
    horizonY + h * 0.16,
    w * 0.34
  );
  sunRefl.addColorStop(0, 'rgba(255, 250, 220, 0.32)');
  sunRefl.addColorStop(1, 'rgba(255, 250, 220, 0)');
  ctx.fillStyle = sunRefl;
  ctx.fillRect(0, horizonY, w, h * 0.35);

  // Distant arched Baghdad stone bridge spanning the Tigris horizon
  const dBridge = imgs.distantBridge;
  if (dBridge) {
    const bw = Math.min(w * 0.86, 760);
    const bh = bw * (dBridge.naturalHeight / Math.max(1, dBridge.naturalWidth));
    const bx = (w - bw) * 0.5;
    const by = horizonY - bh * 0.42;
    ctx.drawImage(dBridge, bx, by, bw, bh);
  }

  // Illustrated river bank walls framing left & right edges
  const bankL = imgs.bankLeft;
  if (bankL) {
    const lw = Math.min(w * 0.38, 300);
    const lh = lw * (bankL.naturalHeight / Math.max(1, bankL.naturalWidth));
    ctx.drawImage(bankL, -8, horizonY - lh * 0.48, lw, lh);
  }
  const bankR = imgs.bankRight;
  if (bankR) {
    const rw = Math.min(w * 0.38, 300);
    const rh = rw * (bankR.naturalHeight / Math.max(1, bankR.naturalWidth));
    ctx.drawImage(bankR, w - rw + 8, horizonY - rh * 0.48, rw, rh);
  }

  // Soft depth vignette on the very bottom of the Tigris water
  const botGrad = ctx.createLinearGradient(0, h * 0.84, 0, h);
  botGrad.addColorStop(0, 'rgba(20, 74, 98, 0)');
  botGrad.addColorStop(1, 'rgba(18, 66, 88, 0.28)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);
}

/** Fast per-frame backdrop blit using cached offscreen layers + lightweight scrolling water & swaying palms */
function drawBaghdadTigrisBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  imgs: Partial<Record<keyof typeof ASSET_URLS, HTMLImageElement>>,
  backCache: HTMLCanvasElement | null,
  frontCache: HTMLCanvasElement | null
) {
  const horizonY = Math.max(108, h * 0.185);

  if (backCache) {
    ctx.drawImage(backCache, 0, 0, w, h);
  }

  // Live animated water surface texture layer (lightweight normal alpha — no expensive screen blend mode)
  const wTex = imgs.waterTex;
  const wFlow = imgs.waterFlow;
  if (wTex || wFlow) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, w, h - horizonY);
    ctx.clip();

    if (wTex) {
      const tileW = Math.max(220, w * 0.54);
      const tileH = tileW * (wTex.naturalHeight / Math.max(1, wTex.naturalWidth));
      const scrollX = (tSec * 14) % tileW;
      const scrollY = (tSec * 10) % tileH;
      ctx.globalAlpha = 0.5;
      for (let y = horizonY - tileH + scrollY; y < h + tileH; y += tileH - 2) {
        for (let x = -tileW + scrollX; x < w + tileW; x += tileW - 2) {
          ctx.drawImage(wTex, x, y, tileW, tileH);
        }
      }
    }

    if (wFlow) {
      const tileW = Math.max(260, w * 0.65);
      const tileH = tileW * (wFlow.naturalHeight / Math.max(1, wFlow.naturalWidth));
      const scrollY = (tSec * 22) % tileH;
      ctx.globalAlpha = 0.18;
      for (let y = horizonY - tileH + scrollY; y < h + tileH; y += tileH) {
        for (let x = 0; x < w + tileW; x += tileW) {
          ctx.drawImage(wFlow, x, y, tileW, tileH);
        }
      }
    }
    ctx.restore();
  }

  if (frontCache) {
    ctx.drawImage(frontCache, 0, 0, w, h);
  }

  // Subtle drifting golden-white sky clouds above Baghdad skyline
  ctx.save();
  ctx.fillStyle = 'rgba(255, 252, 240, 0.56)';
  for (let i = 0; i < 3; i++) {
    const speed = 7 + i * 3.5;
    const span = w + 180;
    const cx = ((tSec * speed + i * (span / 3)) % span) - 90;
    const cy = 26 + i * 18;
    const s = 0.85 + (i % 2) * 0.28;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 22 * s, cy + 4 * s, 20 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 22 * s, cy + 4 * s, 22 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Animated sunlit shimmer glints across the Tigris water surface
  ctx.save();
  const riverH = h - horizonY;
  for (const g of WATER_GLINT_SEEDS) {
    const twinkle = Math.max(0, Math.sin(tSec * g.speed + g.phase));
    if (twinkle < 0.25) continue;
    const gx = g.u * w + Math.sin(tSec * 0.6 + g.phase) * 6;
    const gy = horizonY + g.v * riverH;
    const len = g.w * (0.55 + twinkle * 0.7);
    ctx.globalAlpha = (twinkle - 0.25) * 0.68;
    ctx.fillStyle = '#fff9df';
    ctx.beginPath();
    ctx.ellipse(gx, gy, len, 1.8 + twinkle * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Gently swaying foreground edge palms
  const palmL = imgs.palmCluster;
  const palmS = imgs.palmSingle;
  const sway = Math.sin(tSec * 1.4) * 0.025;
  if (palmL) {
    const ph = Math.max(76, h * 0.115);
    const pw = ph * (palmL.naturalWidth / Math.max(1, palmL.naturalHeight));
    ctx.save();
    ctx.translate(pw * 0.15, horizonY + ph * 0.42);
    ctx.rotate(sway);
    ctx.drawImage(palmL, -pw * 0.4, -ph, pw, ph);
    ctx.restore();
  }
  if (palmS) {
    const ph = Math.max(72, h * 0.105);
    const pw = ph * (palmS.naturalWidth / Math.max(1, palmS.naturalHeight));
    ctx.save();
    ctx.translate(w - pw * 0.18, horizonY + ph * 0.42);
    ctx.rotate(-sway * 1.1);
    ctx.drawImage(palmS, -pw * 0.6, -ph, pw, ph);
    ctx.restore();
  }
}

export const TukTukShoveArena: React.FC<TukTukShoveArenaProps> = ({
  game,
  currentUid,
  spectatorCount = 0,
  onLaunch,
  onLeave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<RoomGameState>(game);
  gameRef.current = game;

  const [muted, setMuted] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [hasLaunchedOnce, setHasLaunchedOnce] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());

  const imagesRef = useRef<Partial<Record<keyof typeof ASSET_URLS, HTMLImageElement>>>({});
  const bgVersionRef = useRef<number>(0);
  const staticBackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticFrontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderEntitiesRef = useRef<Record<string, VisualEntity>>({});
  const lastServerSnapRef = useRef<Record<string, { x: number; y: number; vx: number; vy: number; lastLaunchAt: number }>>({});
  const localPredictedAtRef = useRef<number>(0);
  const lastLocalCooldownAtRef = useRef<number>(0);
  const renderBridgeRadiusRef = useRef<number>(TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS);
  const particlesRef = useRef<Particle[]>([]);
  const calloutsRef = useRef<FloatingCallout[]>([]);
  const fallingStonesRef = useRef<FallingStone[]>([]);
  const lastEventSeqRef = useRef<number>(0);
  const shakeRef = useRef<number>(0);
  const playedEndSoundRef = useRef<boolean>(false);

  const pushCallout = (x: number, y: number, text: string, color: string) => {
    const arr = calloutsRef.current;
    arr.push({ x, y, text, color, life: 0, maxLife: 0.78 });
    if (arr.length > 6) {
      arr.splice(0, arr.length - 6);
    }
  };

  const pushParticle = (pt: Particle) => {
    const arr = particlesRef.current;
    arr.push(pt);
    if (arr.length > 110) {
      arr.splice(0, arr.length - 110);
    }
  };

  const spawnCrumbleStone = (worldRadius: number, angle: number, burst = false) => {
    const shadePair = STONE_SHADES[Math.floor(Math.random() * STONE_SHADES.length)];
    const r = worldRadius + (Math.random() - 0.15) * (burst ? 7 : 3);
    const outSpeed = (burst ? 16 : 9) + Math.random() * (burst ? 22 : 12);
    const size = (burst ? 7.5 : 5) + Math.random() * (burst ? 7.5 : 5);
    const rotWorld = angle + viewRotationRef.current;
    fallingStonesRef.current.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      vx: Math.cos(angle) * outSpeed,
      vy: Math.sin(angle) * outSpeed,
      t: 0,
      airSec: 0.48 + Math.random() * 0.28,
      dropPx: 42 + Math.random() * 28,
      size,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 9.5,
      shade: shadePair.body,
      topShade: shadePair.top,
      vertices: createStoneVertices(size),
      splashed: false,
      isFront: Math.sin(rotWorld) >= -0.08,
    });
    if (fallingStonesRef.current.length > 90) {
      fallingStonesRef.current.splice(0, fallingStonesRef.current.length - 90);
    }
  };

  // Camera rotation so the local player's Tuk-Tuk ALWAYS spawns at the bottom foreground right in front of them!
  const myPlayer = useMemo(
    () => game.players.find((p) => p.uid === currentUid) ?? null,
    [game.players, currentUid]
  );
  const viewRotation = useMemo(() => {
    if (!myPlayer) return 0;
    const spawn = getTukTukSpawnPosition(myPlayer.seat, game.players.length);
    const spawnAngle = Math.atan2(spawn.y, spawn.x);
    return Math.PI / 2 - spawnAngle;
  }, [myPlayer, game.players.length]);
  const viewRotationRef = useRef<number>(viewRotation);
  viewRotationRef.current = viewRotation;

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    currX: 0,
    currY: 0,
  });

  const st = game.state as unknown as TukTukShoveState;
  const isClassicMode = (st?.mode ?? game.tukTukMode) === 'classic';
  const targetFalls = st?.targetFalls ?? 10;
  const isParticipant = Boolean(myPlayer);
  const myEntity = st?.entities?.[currentUid];
  const aliveCount = useMemo(
    () => Object.values(st?.entities ?? {}).filter((e) => e.alive).length,
    [st?.entities]
  );
  const opponentPlayer = useMemo(
    () => game.players.find((p) => p.uid !== currentUid) ?? null,
    [game.players, currentUid]
  );

  // Order player cards like the reference mockup: YOU first on top-left, then rest split left/right
  const { leftPlayers, rightPlayers } = useMemo(() => {
    const sorted = [...game.players].sort((a, b) => {
      if (a.uid === currentUid) return -1;
      if (b.uid === currentUid) return 1;
      return a.seat - b.seat;
    });
    if (sorted.length <= 2) {
      return {
        leftPlayers: sorted.slice(0, 1),
        rightPlayers: sorted.slice(1, 2),
      };
    }
    return {
      leftPlayers: sorted.slice(0, 2),
      rightPlayers: sorted.slice(2, 4),
    };
  }, [game.players, currentUid]);

  // Load sprites once & invalidate offscreen backdrop cache when backdrop art finishes loading
  useEffect(() => {
    const backdropKeys = new Set<keyof typeof ASSET_URLS>([
      'skylineLeft',
      'skylineRight',
      'distantBridge',
      'bankLeft',
      'bankRight',
      'landmarkDome',
      'landmarkClock',
    ]);
    (Object.entries(ASSET_URLS) as Array<[keyof typeof ASSET_URLS, string]>).forEach(([key, url]) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      img.onload = () => {
        imagesRef.current[key] = img;
        if (backdropKeys.has(key)) {
          bgVersionRef.current += 1;
        }
      };
    });
  }, []);

  useEffect(() => {
    tukTukSound.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  // End sounds
  useEffect(() => {
    if (game.status === 'finished' && !playedEndSoundRef.current) {
      playedEndSoundRef.current = true;
      const myOutcome = game.matchResult?.outcomes.find((o) => o.uid === currentUid);
      if (myOutcome?.result === 'winner') tukTukSound.playWin();
      else if (myOutcome?.result === 'loser') tukTukSound.playLose();
    }
    if (game.status === 'playing') playedEndSoundRef.current = false;
  }, [game.status, game.matchResult, currentUid]);

  // Authoritative VFX events
  useEffect(() => {
    const events = st?.events;
    if (!events || events.length === 0) return;
    let maxSeq = lastEventSeqRef.current;
    const nowWall = Date.now();
    for (const evt of events) {
      if (evt.seq <= lastEventSeqRef.current) continue;
      if (evt.seq > maxSeq) maxSeq = evt.seq;
      if (evt.type === 'launch') {
        const isEchoedLocal =
          evt.uid === currentUid && nowWall - localPredictedAtRef.current < 650;
        if (isEchoedLocal) continue;
        tukTukSound.playLaunch(evt.intensity);
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 14 + Math.random() * 24;
          pushParticle({
            x: evt.x + (Math.random() - 0.5) * 6,
            y: evt.y + (Math.random() - 0.5) * 6,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0,
            maxLife: 0.48 + Math.random() * 0.22,
            size: 7 + Math.random() * 6,
            kind: 'dust',
            angle: a,
            alpha: 0.85,
          });
        }
      } else if (evt.type === 'collision') {
        // Clear local launch prediction immediately on impact so bounce knockback responds cleanly
        localPredictedAtRef.current = 0;
        tukTukSound.playCollision(evt.intensity);
        shakeRef.current = Math.min(11, shakeRef.current + evt.intensity * 7.2);
        pushParticle({
          x: evt.x,
          y: evt.y,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 0.34,
          size: 36 + evt.intensity * 24,
          kind: 'spark_sprite',
          angle: Math.random() * Math.PI * 2,
          alpha: 1,
        });
        pushParticle({
          x: evt.x,
          y: evt.y,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 0.36,
          size: 20 + evt.intensity * 30,
          kind: 'shockwave',
          angle: 0,
          alpha: 0.92,
        });
        pushParticle({
          x: evt.x,
          y: evt.y,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 0.14,
          size: 26 + evt.intensity * 22,
          kind: 'flash',
          angle: 0,
          alpha: 0.9,
        });
        if (evt.intensity > 0.42) {
          const phrase = COLLISION_CALLOUTS[Math.floor(Math.random() * COLLISION_CALLOUTS.length)];
          pushCallout(evt.x, evt.y, phrase, '#FFE47A');
        }
      } else if (evt.type === 'splash') {
        // Whoosh right as the Tuk-Tuk tips off the stone bridge; the deep plunge/splash plays right at river impact!
        tukTukSound.playFallWhoosh();
        const phrase = SPLASH_CALLOUTS[Math.floor(Math.random() * SPLASH_CALLOUTS.length)];
        pushCallout(evt.x, evt.y, phrase, '#8CE8FF');
      } else if (evt.type === 'shrink_warn') {
        tukTukSound.playShrinkWarning();
      } else if (evt.type === 'shrink') {
        tukTukSound.playShrinkCrumble();
        shakeRef.current = Math.min(9.5, shakeRef.current + 6.5);
        // Break a dramatic ring of outer bridge stones + warm dust clouds into the Tigris!
        const crumbleRadius = Math.max(
          TUKTUK_CONSTANTS.MIN_BRIDGE_RADIUS,
          renderBridgeRadiusRef.current + 2
        );
        const stoneCount = 32;
        for (let s = 0; s < stoneCount; s++) {
          const theta = (s / stoneCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
          spawnCrumbleStone(crumbleRadius, theta, true);
          if (s % 2 === 0) {
            pushParticle({
              x: Math.cos(theta) * (crumbleRadius - 1),
              y: Math.sin(theta) * (crumbleRadius - 1),
              vx: Math.cos(theta) * (8 + Math.random() * 14),
              vy: Math.sin(theta) * (8 + Math.random() * 14),
              life: 0,
              maxLife: 0.65 + Math.random() * 0.35,
              size: 10 + Math.random() * 9,
              kind: 'dust',
              angle: theta,
              alpha: 0.72,
            });
          }
        }
      }
    }
    lastEventSeqRef.current = maxSeq;
  }, [st?.eventSeq, st?.events, currentUid]);

  // Main 60fps HTML5 Canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let width = 1;
    let height = 1;
    let dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    let cachedBgVersion = -1;

    const rebuildBackdropCaches = () => {
      if (!staticBackCanvasRef.current) {
        staticBackCanvasRef.current = document.createElement('canvas');
      }
      if (!staticFrontCanvasRef.current) {
        staticFrontCanvasRef.current = document.createElement('canvas');
      }
      const cw = Math.max(1, Math.round(width * dpr));
      const ch = Math.max(1, Math.round(height * dpr));

      const backC = staticBackCanvasRef.current;
      backC.width = cw;
      backC.height = ch;
      const bCtx = backC.getContext('2d');
      if (bCtx) {
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bCtx.imageSmoothingEnabled = true;
        bCtx.imageSmoothingQuality = 'high';
        renderStaticBackdropBack(bCtx, width, height, imagesRef.current);
      }

      const frontC = staticFrontCanvasRef.current;
      frontC.width = cw;
      frontC.height = ch;
      const fCtx = frontC.getContext('2d');
      if (fCtx) {
        fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fCtx.imageSmoothingEnabled = true;
        fCtx.imageSmoothingQuality = 'high';
        renderStaticBackdropFront(fCtx, width, height, imagesRef.current);
      }

      cachedBgVersion = bgVersionRef.current;
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      rebuildBackdropCaches();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const draw = (nowPerf: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (nowPerf - lastTime) / 1000));
      lastTime = nowPerf;
      const nowWall = Date.now();

      if (cachedBgVersion !== bgVersionRef.current) {
        rebuildBackdropCaches();
      }

      const curGame = gameRef.current;
      const curState = curGame.state as unknown as TukTukShoveState;
      const rot = viewRotationRef.current;
      const tSec = nowPerf * 0.001;

      // Fit bridge generously in center-lower viewport matching reference mockup
      const maxRxByW = width * 0.39;
      const maxRxByH = (height * 0.37) / ISO_Y;
      const bridgeRxScale = Math.min(maxRxByW, maxRxByH) / TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS;
      const centerX = width * 0.5;
      const centerY = height * 0.565;

      const toScreen = (wx: number, wy: number) => {
        const r = rotatePoint(wx, wy, rot);
        return {
          sx: centerX + r.x * bridgeRxScale,
          sy: centerY + r.y * bridgeRxScale * ISO_Y,
          rx: r.x,
          ry: r.y,
        };
      };

      // Screen shake decay
      let shakeX = 0;
      let shakeY = 0;
      if (shakeRef.current > 0.1) {
        shakeX = (Math.random() - 0.5) * shakeRef.current * 2;
        shakeY = (Math.random() - 0.5) * shakeRef.current * 2;
        shakeRef.current *= Math.pow(0.015, dt);
      } else {
        shakeRef.current = 0;
      }

      const targetR = curState?.bridgeRadius ?? TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS;
      const isActivelyShrinking = renderBridgeRadiusRef.current > targetR + 0.18;
      const isWarn = Boolean(
        curState &&
          curState.warningActive &&
          curState.shrinkLevel < curState.maxShrinkLevels
      );
      renderBridgeRadiusRef.current += (targetR - renderBridgeRadiusRef.current) * Math.min(1, dt * 8);

      // Visible stone rim matches the exact playable circle boundary (plus slight rim thickness so wheels tip cleanly off)
      const visualEdgeWorldR = renderBridgeRadiusRef.current + 1.5;
      const drawBridgeRx = visualEdgeWorldR * bridgeRxScale;
      const drawBridgeRy = drawBridgeRx * ISO_Y;

      // Continuously shed crumbling stones & dust around the receding rim while shrinking
      if (isActivelyShrinking && Math.random() < 0.72) {
        const theta = Math.random() * Math.PI * 2;
        spawnCrumbleStone(visualEdgeWorldR + 2, theta, false);
        pushParticle({
          x: Math.cos(theta) * visualEdgeWorldR,
          y: Math.sin(theta) * visualEdgeWorldR,
          vx: Math.cos(theta) * 10,
          vy: Math.sin(theta) * 10,
          life: 0,
          maxLife: 0.55,
          size: 8 + Math.random() * 6,
          kind: 'dust',
          angle: theta,
          alpha: 0.58,
        });
      } else if (isWarn && Math.random() < 0.28) {
        // Subtle cracking dust puffs & occasional loose pebble before shrink (no red circle!)
        const theta = Math.random() * Math.PI * 2;
        pushParticle({
          x: Math.cos(theta) * (visualEdgeWorldR - 1),
          y: Math.sin(theta) * (visualEdgeWorldR - 1),
          vx: Math.cos(theta) * 5,
          vy: Math.sin(theta) * 5,
          life: 0,
          maxLife: 0.5,
          size: 5 + Math.random() * 5,
          kind: 'dust',
          angle: theta,
          alpha: 0.52,
        });
        if (Math.random() < 0.25) {
          spawnCrumbleStone(visualEdgeWorldR + 1, theta, false);
        }
      }

      // Advance falling stones physics & trigger Tigris water splash on impact!
      const fallingStones = fallingStonesRef.current;
      const stoneScale = Math.max(0.65, bridgeRxScale * 0.45);
      for (let i = fallingStones.length - 1; i >= 0; i--) {
        const stn = fallingStones[i];
        stn.t += dt;
        stn.x += stn.vx * dt;
        stn.y += stn.vy * dt;
        stn.rot += stn.spin * dt;
        stn.isFront = Math.sin(Math.atan2(stn.y, stn.x) + rot) >= -0.08;
        if (!stn.splashed && stn.t >= stn.airSec) {
          stn.splashed = true;
          const impactY = stn.y + stn.dropPx / Math.max(0.5, bridgeRxScale * ISO_Y);
          pushParticle({
            x: stn.x,
            y: impactY,
            vx: 0,
            vy: 0,
            life: 0,
            maxLife: 0.52,
            size: stn.size * 2.1,
            kind: 'splash_sprite',
            angle: 0,
            alpha: 0.85,
          });
          pushParticle({
            x: stn.x,
            y: impactY,
            vx: 0,
            vy: 0,
            life: 0,
            maxLife: 0.9,
            size: stn.size * 1.9,
            kind: 'ripple',
            angle: 0,
            alpha: 0.72,
          });
          if (Math.random() < 0.5) {
            pushParticle({
              x: stn.x,
              y: impactY,
              vx: 0,
              vy: 0,
              life: 0,
              maxLife: 0.72,
              size: stn.size * 2.3,
              kind: 'foam_ring',
              angle: 0,
              alpha: 0.75,
            });
          }
        }
        if (stn.t > stn.airSec + 0.28) {
          fallingStones.splice(i, 1);
        }
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. Cached sunlit Baghdad-on-the-Tigris backdrop + lightweight live water scrolling
      drawBaghdadTigrisBackdrop(
        ctx,
        width,
        height,
        tSec,
        imagesRef.current,
        staticBackCanvasRef.current,
        staticFrontCanvasRef.current
      );

      // Concentric ripple & foam halo around the bridge foundation
      const foamPulse = (Math.sin(tSec * 2.1) + 1) * 0.5;
      const baseRipple = imagesRef.current.rippleRing;
      ctx.save();
      ctx.fillStyle = 'rgba(20, 78, 102, 0.34)';
      ctx.beginPath();
      ctx.ellipse(centerX, centerY + drawBridgeRy * 1.18, drawBridgeRx * 1.12, drawBridgeRy * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      if (baseRipple) {
        ctx.globalAlpha = 0.42 - foamPulse * 0.14;
        const rrW = drawBridgeRx * (2.62 + foamPulse * 0.08);
        const rrH = drawBridgeRy * (2.26 + foamPulse * 0.08);
        ctx.drawImage(baseRipple, centerX - rrW * 0.5, centerY + drawBridgeRy * 0.62 - rrH * 0.5, rrW, rrH);
      } else {
        ctx.strokeStyle = `rgba(235, 252, 255, ${0.42 - foamPulse * 0.16})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(
          centerX,
          centerY + drawBridgeRy * 0.92,
          drawBridgeRx * (1.16 + foamPulse * 0.03),
          drawBridgeRy * (1.02 + foamPulse * 0.03),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();

      // 2a. Rear crumbling bridge stones dropping behind the bridge edge
      for (const stn of fallingStones) {
        if (stn.isFront) continue;
        const pos = toScreen(stn.x, stn.y);
        drawFallingStoneChunk(ctx, stn, pos.sx, pos.sy, stoneScale);
      }

      // 2b. Circular Iraqi Stone Bridge Sprite — its stone rim IS the exact circle boundary!
      const bridgeTrembleX = isWarn ? Math.sin(tSec * 42) * 1.6 : isActivelyShrinking ? (Math.random() - 0.5) * 2.4 : 0;
      const bridgeTrembleY = isWarn ? Math.cos(tSec * 37) * 0.8 : isActivelyShrinking ? (Math.random() - 0.5) * 1.5 : 0;
      const bridgeImg = imagesRef.current.bridge;
      if (bridgeImg) {
        const imgW = drawBridgeRx / 0.395;
        ctx.drawImage(
          bridgeImg,
          centerX - imgW * 0.5 + bridgeTrembleX,
          centerY - imgW * 0.435 + bridgeTrembleY,
          imgW,
          imgW
        );
      } else {
        ctx.save();
        ctx.fillStyle = '#e5cba0';
        ctx.strokeStyle = '#9c7344';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.ellipse(centerX + bridgeTrembleX, centerY + bridgeTrembleY, drawBridgeRx, drawBridgeRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2c. Front crumbling bridge stones breaking off and plunging straight into the Tigris
      for (const stn of fallingStones) {
        if (!stn.isFront) continue;
        const pos = toScreen(stn.x, stn.y);
        drawFallingStoneChunk(ctx, stn, pos.sx, pos.sy, stoneScale);
      }

      // 4. Particles behind Tuk-Tuks (tire skid tracks, warm launch dust, water ripples)
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const ratio = pt.life / pt.maxLife;
        const { sx, sy } = toScreen(pt.x, pt.y);

        if (pt.kind === 'skid') {
          ctx.save();
          ctx.fillStyle = `rgba(92, 72, 46, ${(1 - ratio) * 0.24})`;
          ctx.beginPath();
          ctx.ellipse(sx, sy, pt.size * bridgeRxScale * 0.28, pt.size * bridgeRxScale * 0.28 * ISO_Y, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (pt.kind === 'dust') {
          ctx.save();
          ctx.fillStyle = `rgba(244, 228, 196, ${(1 - ratio) * pt.alpha})`;
          ctx.beginPath();
          ctx.arc(sx, sy, (pt.size + ratio * 12) * (bridgeRxScale * 0.24), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (pt.kind === 'ripple') {
          const rImg = imagesRef.current.rippleRing;
          const rw = (pt.size + ratio * 74) * (bridgeRxScale * 0.55);
          const rh = rw * ISO_Y;
          ctx.save();
          ctx.globalAlpha = (1 - ratio) * pt.alpha;
          if (rImg) {
            ctx.drawImage(rImg, sx - rw * 0.5, sy - rh * 0.5, rw, rh);
          } else {
            ctx.strokeStyle = 'rgba(230, 251, 255, 0.9)';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.ellipse(sx, sy, rw * 0.5, rh * 0.5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        } else if (pt.kind === 'speed_line') {
          // Swirling whirlpool vortex where a Tuk-Tuk sinks into the Tigris
          const wpImg = imagesRef.current.whirlpool;
          if (wpImg) {
            const ws = pt.size * (0.7 + ratio * 0.45) * (bridgeRxScale * 0.56);
            ctx.save();
            ctx.translate(sx, sy);
            ctx.scale(1, ISO_Y);
            ctx.rotate(pt.angle + ratio * 4.5);
            ctx.globalAlpha = (1 - Math.pow(ratio, 1.5)) * pt.alpha;
            ctx.drawImage(wpImg, -ws * 0.5, -ws * 0.5, ws, ws);
            ctx.restore();
          }
        } else if (pt.kind === 'foam_ring') {
          const frImg = imagesRef.current.foamRing;
          const rw = (pt.size + ratio * 44) * (bridgeRxScale * 0.56);
          const rh = rw * ISO_Y;
          ctx.save();
          ctx.globalAlpha = (1 - Math.pow(ratio, 1.3)) * pt.alpha;
          if (frImg) {
            ctx.drawImage(frImg, sx - rw * 0.5, sy - rh * 0.5, rw, rh);
          }
          ctx.restore();
        } else if (pt.kind === 'bubble') {
          const riseY = sy - ratio * 44;
          const wobbleX = sx + Math.sin(ratio * 10 + pt.angle) * 5;
          const br = (pt.size * (0.6 + ratio * 0.55)) * (bridgeRxScale * 0.25);
          ctx.save();
          ctx.globalAlpha = (1 - ratio) * pt.alpha;
          ctx.fillStyle = 'rgba(218, 249, 255, 0.72)';
          ctx.strokeStyle = 'rgba(42, 128, 162, 0.75)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(wobbleX, riseY, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(wobbleX - br * 0.3, riseY - br * 0.3, br * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (pt.kind === 'motion_streak') {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(pt.angle);
          ctx.globalAlpha = (1 - ratio) * pt.alpha;
          ctx.strokeStyle = 'rgba(255, 250, 232, 0.85)';
          ctx.lineWidth = Math.max(1.5, 3.2 * (1 - ratio));
          ctx.lineCap = 'round';
          const len = pt.size * (0.6 + ratio * 0.55);
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.lineTo(len * 0.5, 0);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Smooth 60 FPS velocity dead-reckoning + snapshot reconciliation + free-fall plunge sequence
      const FALL_AIR_SEC = 0.54;
      const FALL_TOTAL_SEC = 1.48;
      const dragFactor = Math.pow(TUKTUK_CONSTANTS.DRAG_PER_SEC, dt);
      const serverEntities = curState?.entities ?? {};
      const visMap = renderEntitiesRef.current;
      const snapMap = lastServerSnapRef.current;
      for (const player of curGame.players) {
        const sEnt = serverEntities[player.uid];
        if (!sEnt) continue;
        let vis = visMap[player.uid];
        const prevSnap = snapMap[player.uid];
        const hasFreshSnap =
          !prevSnap ||
          prevSnap.x !== sEnt.x ||
          prevSnap.y !== sEnt.y ||
          prevSnap.vx !== sEnt.vx ||
          prevSnap.vy !== sEnt.vy ||
          prevSnap.lastLaunchAt !== sEnt.lastLaunchAt;

        if (!vis) {
          const rotVel = rotatePoint(sEnt.vx, sEnt.vy, rot);
          vis = {
            x: sEnt.x,
            y: sEnt.y,
            vx: sEnt.vx,
            vy: sEnt.vy,
            angle: sEnt.angle,
            alive: sEnt.alive,
            fallAnim: sEnt.alive ? 0 : 1,
            fallTime: sEnt.alive ? 0 : FALL_TOTAL_SEC,
            fallVx: sEnt.vx,
            fallVy: sEnt.vy,
            fallStartX: sEnt.x,
            fallStartY: sEnt.y,
            fallSplashed: !sEnt.alive,
            color: sEnt.color ?? getTukTukColorForSeat(player.seat),
            team: sEnt.team ?? player.team,
            kos: sEnt.kos,
            facingLeft: rotVel.x < -1 ? true : rotVel.x > 1 ? false : player.seat % 2 === 1,
            tilt: 0,
          };
          visMap[player.uid] = vis;
        } else {
          // Detect exact frame entity leaves the stone bridge edge
          if (vis.alive && !sEnt.alive) {
            vis.fallTime = 0;
            vis.fallStartX = vis.x;
            vis.fallStartY = vis.y;
            const outDir = Math.hypot(vis.x, vis.y) || 1;
            const speedOut = Math.max(26, Math.hypot(vis.vx, vis.vy));
            vis.fallVx = vis.vx * 0.45 + (vis.x / outDir) * Math.min(48, speedOut * 0.55);
            vis.fallVy = vis.vy * 0.45 + (vis.y / outDir) * Math.min(48, speedOut * 0.55);
            vis.fallSplashed = false;
          }

          const respawned = !vis.alive && sEnt.alive;
          vis.alive = sEnt.alive;
          vis.kos = sEnt.kos;
          vis.color = sEnt.color;
          vis.team = sEnt.team;

          if (sEnt.alive) {
            const isLocalPredicting =
              player.uid === currentUid &&
              localPredictedAtRef.current > 0 &&
              nowWall - localPredictedAtRef.current < 190 &&
              (!prevSnap || sEnt.lastLaunchAt <= prevSnap.lastLaunchAt);

            // Extrapolate smoothly every 60fps frame using identical drag physics as server
            vis.x += vis.vx * dt;
            vis.y += vis.vy * dt;
            vis.vx *= dragFactor;
            vis.vy *= dragFactor;
            if (Math.hypot(vis.vx, vis.vy) < 0.35) {
              vis.vx = 0;
              vis.vy = 0;
            }

            if (respawned) {
              vis.x = sEnt.x;
              vis.y = sEnt.y;
              vis.vx = sEnt.vx;
              vis.vy = sEnt.vy;
            } else if (!isLocalPredicting) {
              const drift = Math.hypot(sEnt.x - vis.x, sEnt.y - vis.y);
              if (drift > 26) {
                vis.x = sEnt.x;
                vis.y = sEnt.y;
                vis.vx = sEnt.vx;
                vis.vy = sEnt.vy;
              } else {
                const posGain = Math.min(1, dt * (drift > 6 ? 12 : 7));
                vis.x += (sEnt.x - vis.x) * posGain;
                vis.y += (sEnt.y - vis.y) * posGain;
                if (hasFreshSnap) {
                  const velGain = Math.min(1, dt * 14 + 0.35);
                  vis.vx += (sEnt.vx - vis.vx) * velGain;
                  vis.vy += (sEnt.vy - vis.vy) * velGain;
                  if (player.uid === currentUid && sEnt.lastLaunchAt >= localPredictedAtRef.current - 50) {
                    localPredictedAtRef.current = 0;
                  }
                }
              }
            }

            vis.angle = sEnt.angle;
            vis.fallTime = 0;
            vis.fallAnim = 0;
            vis.fallSplashed = false;

            const rotVel = rotatePoint(vis.vx, vis.vy, rot);
            if (Math.abs(rotVel.x) > 5.5) {
              vis.facingLeft = rotVel.x < 0;
            }
            const targetTilt = Math.max(-0.18, Math.min(0.18, rotVel.y * 0.0016));
            vis.tilt += (targetTilt - vis.tilt) * Math.min(1, dt * 12);
          } else {
            vis.fallTime = Math.min(FALL_TOTAL_SEC, vis.fallTime + dt);
            vis.fallAnim = vis.fallTime / FALL_TOTAL_SEC;
            // Drift outward during airborne phase, then settle in place while sinking beneath the water
            const driftT = Math.min(FALL_AIR_SEC, vis.fallTime);
            vis.x = vis.fallStartX + vis.fallVx * driftT;
            vis.y = vis.fallStartY + vis.fallVy * driftT;

            // Fire exact river impact splash + whirlpool + foam + bubbles + plunge sound!
            if (!vis.fallSplashed && vis.fallTime >= FALL_AIR_SEC) {
              vis.fallSplashed = true;
              tukTukSound.playPlunge();
              shakeRef.current = Math.min(13, shakeRef.current + 9.5);
              const impactWorldY = vis.y + 18 / Math.max(0.5, bridgeRxScale * ISO_Y);
              pushParticle({
                x: vis.x,
                y: impactWorldY,
                vx: 0,
                vy: 0,
                life: 0,
                maxLife: 0.92,
                size: 74,
                kind: 'splash_sprite',
                angle: 0,
                alpha: 1,
              });
              pushParticle({
                x: vis.x,
                y: impactWorldY,
                vx: 0,
                vy: 0,
                life: 0,
                maxLife: 1.05,
                size: 46,
                kind: 'foam_ring',
                angle: 0,
                alpha: 0.95,
              });
              pushParticle({
                x: vis.x,
                y: impactWorldY,
                vx: 0,
                vy: 0,
                life: 0,
                maxLife: 1.55,
                size: 32,
                kind: 'ripple',
                angle: 0,
                alpha: 0.92,
              });
              pushParticle({
                x: vis.x,
                y: impactWorldY,
                vx: 0,
                vy: 0,
                life: 0,
                maxLife: 2.1,
                size: 52,
                kind: 'speed_line',
                angle: Math.random() * Math.PI * 2,
                alpha: 0.94,
              });
              for (let b = 0; b < 7; b++) {
                pushParticle({
                  x: vis.x + (Math.random() - 0.5) * 18,
                  y: impactWorldY + (Math.random() - 0.5) * 10,
                  vx: (Math.random() - 0.5) * 8,
                  vy: (Math.random() - 0.5) * 4,
                  life: 0,
                  maxLife: 0.75 + Math.random() * 0.65,
                  size: 7 + Math.random() * 8,
                  kind: 'bubble',
                  angle: Math.random() * Math.PI * 2,
                  alpha: 0.9,
                });
              }
            }
          }
        }

        if (hasFreshSnap) {
          snapMap[player.uid] = {
            x: sEnt.x,
            y: sEnt.y,
            vx: sEnt.vx,
            vy: sEnt.vy,
            lastLaunchAt: sEnt.lastLaunchAt,
          };
        }

        const speed = Math.hypot(vis.vx, vis.vy);
        if (vis.alive && speed > 42 && Math.random() < 0.42) {
          pushParticle({
            x: vis.x,
            y: vis.y,
            vx: 0,
            vy: 0,
            life: 0,
            maxLife: 0.45,
            size: 11,
            kind: 'skid',
            angle: vis.angle,
            alpha: 0.35,
          });
        }
      }

      // 6. Slingshot Aiming Arrow with capped max pull limit & speed feedback (ONLY visible while dragging!)
      const drag = dragRef.current;
      const localVis = visMap[currentUid];
      if (drag.active && localVis && localVis.alive && curGame.status === 'playing') {
        const pullX = drag.startX - drag.currX;
        const pullY = drag.startY - drag.currY;
        const pullDist = Math.hypot(pullX, pullY);
        if (pullDist > 8) {
          const { power, isMaxed } = computePullPower(pullDist);
          const nx = pullX / pullDist;
          const ny = pullY / pullDist;
          const { sx, sy } = toScreen(localVis.x, localVis.y);
          const maxArrowLen = 122;
          const arrowLen = 28 + power * (maxArrowLen - 28);
          const ex = sx + nx * arrowLen;
          const ey = sy + ny * arrowLen;
          const ang = Math.atan2(ny, nx);

          // Speed color ramp: soft green (slow) -> warm gold (medium) -> fiery orange-red (fast/max)
          const arrowColor =
            power < 0.36 ? '#4ADE80' : power < 0.78 ? '#F6C244' : '#FF5A36';
          const ringAlpha = isMaxed ? 0.95 : 0.78;

          ctx.save();
          // Subtle dashed max-pull boundary circle centered on player Tuk-Tuk
          ctx.strokeStyle = isMaxed
            ? 'rgba(255, 90, 54, 0.55)'
            : 'rgba(255, 255, 255, 0.32)';
          ctx.lineWidth = isMaxed ? 2.5 : 1.8;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(sx, sy, maxArrowLen, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Base glow ring beneath player Tuk-Tuk matching current pull power
          ctx.strokeStyle = arrowColor;
          ctx.globalAlpha = ringAlpha;
          ctx.lineWidth = isMaxed ? 4.2 : 3.2;
          ctx.beginPath();
          ctx.ellipse(
            sx,
            sy + 10,
            TUKTUK_CONSTANTS.TUKTUK_RADIUS * bridgeRxScale * 1.48 + power * 10,
            TUKTUK_CONSTANTS.TUKTUK_RADIUS * bridgeRxScale * 1.48 * ISO_Y + power * 6,
            0,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Dark-outlined slingshot arrow shaft (strictly capped at maxArrowLen!)
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#3b2608';
          ctx.lineWidth = 10 + power * 3;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = arrowColor;
          ctx.lineWidth = 5.5 + power * 2.5;
          ctx.setLineDash([12, 8]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);

          // Bold arrowhead scaled slightly with power
          const headSize = 13 + power * 5;
          ctx.fillStyle = arrowColor;
          ctx.strokeStyle = '#3b2608';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(ex + Math.cos(ang) * headSize, ey + Math.sin(ang) * headSize);
          ctx.lineTo(ex + Math.cos(ang + 2.4) * headSize, ey + Math.sin(ang + 2.4) * headSize);
          ctx.lineTo(ex + Math.cos(ang - 2.4) * headSize, ey + Math.sin(ang - 2.4) * headSize);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Compact percentage / max badge near arrow tip
          if (pullDist >= MIN_PULL_PX) {
            const pct = Math.round(power * 100);
            const label = isMaxed ? '100% أقصى' : `${pct}%`;
            const bx = ex + Math.cos(ang) * 26;
            const by = ey + Math.sin(ang) * 26;
            const bw = isMaxed ? 62 : 40;
            const bh = 18;
            ctx.fillStyle = 'rgba(24, 39, 52, 0.88)';
            ctx.strokeStyle = arrowColor;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(bx - bw * 0.5, by - bh * 0.5, bw, bh, 9);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, bx, by + 0.5);
          }

          ctx.restore();
        }
      }

      // 7. Render Tuk-Tuks sorted by screen Y (your foreground Tuk-Tuk always layers crisply in front!)
      const renderedList = Object.keys(visMap).map((uid) => {
        const vis = visMap[uid];
        const pos = toScreen(vis.x, vis.y);
        return { uid, vis, ...pos };
      });
      renderedList.sort((a, b) => a.sy - b.sy);

      const tuktukDrawSize = TUKTUK_CONSTANTS.TUKTUK_RADIUS * bridgeRxScale * 2.58;
      const myTeamForFlag = curGame.players.find((pl) => pl.uid === currentUid)?.team;

      for (const { uid, vis, sx, sy } of renderedList) {
        if (!vis.alive && vis.fallAnim >= 1) continue;
        const isMe = uid === currentUid;

        ctx.save();
        ctx.translate(sx, sy);

        if (vis.alive) {
          // Grounded cartoon shadow ellipse
          ctx.fillStyle = 'rgba(54, 40, 22, 0.34)';
          ctx.beginPath();
          ctx.ellipse(0, tuktukDrawSize * 0.24, tuktukDrawSize * 0.34, tuktukDrawSize * 0.14, 0, 0, Math.PI * 2);
          ctx.fill();

          if (curGame.teamMode === 'teams' && vis.team) {
            ctx.strokeStyle = vis.team === 1 ? '#F0B53D' : '#48C6EF';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.ellipse(0, tuktukDrawSize * 0.24, tuktukDrawSize * 0.42, tuktukDrawSize * 0.18, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (isMe) {
            ctx.strokeStyle = 'rgba(246, 194, 68, 0.92)';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.ellipse(0, tuktukDrawSize * 0.24, tuktukDrawSize * 0.43, tuktukDrawSize * 0.19, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Glowing spawn protection bubble halo after respawning in Classic mode
          const serverEntForShield = curState?.entities?.[uid];
          if (serverEntForShield?.spawnShieldUntil && nowWall < serverEntForShield.spawnShieldUntil) {
            const pulse = 0.55 + Math.sin(nowWall * 0.018) * 0.35;
            ctx.save();
            ctx.strokeStyle = `rgba(98, 224, 255, ${pulse.toFixed(2)})`;
            ctx.fillStyle = `rgba(98, 224, 255, ${(pulse * 0.22).toFixed(2)})`;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(0, -tuktukDrawSize * 0.06, tuktukDrawSize * 0.52, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Launch cooldown radial indicator (responsive immediately via local cooldown timestamp)
          if (isMe && curState?.entities?.[uid]) {
            const lastAt = Math.max(curState.entities[uid].lastLaunchAt, lastLocalCooldownAtRef.current);
            const elapsed = nowWall - lastAt;
            if (elapsed < curState.launchCooldownMs) {
              const frac = Math.min(1, elapsed / curState.launchCooldownMs);
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(0, 0, tuktukDrawSize * 0.44, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
              ctx.stroke();
            }
          }
        }

        // Tuk-Tuk Sprite: lively engine suspension bounce + crisp contact shading + free-fall plunge
        if (vis.alive) {
          const liveSpeed = Math.hypot(vis.vx, vis.vy);
          const bounceAmp = Math.min(2.2, 0.35 + liveSpeed * 0.015);
          const bounceY = -Math.abs(Math.sin(tSec * (liveSpeed > 35 ? 24 : 9))) * bounceAmp;
          const squashX = 1 + (liveSpeed > 65 ? 0.045 : 0);
          const squashY = 1 - (liveSpeed > 65 ? 0.04 : 0);

          if (liveSpeed > 65 && Math.random() < 0.34) {
            const rotDir = rotatePoint(vis.vx, vis.vy, rot);
            pushParticle({
              x: vis.x + (Math.random() - 0.5) * 6,
              y: vis.y + (Math.random() - 0.5) * 4,
              vx: -vis.vx * 0.08,
              vy: -vis.vy * 0.08,
              life: 0,
              maxLife: 0.22,
              size: 16 + Math.min(18, liveSpeed * 0.14),
              kind: 'motion_streak',
              angle: Math.atan2(rotDir.y * ISO_Y, rotDir.x),
              alpha: 0.58,
            });
          }

          ctx.save();
          ctx.translate(0, bounceY);
          ctx.rotate(vis.tilt);
          ctx.scale((vis.facingLeft ? 1 : -1) * squashX, squashY);
          const sprite = imagesRef.current[vis.color];
          if (sprite) {
            ctx.drawImage(
              sprite,
              -tuktukDrawSize * 0.5,
              -tuktukDrawSize * 0.56,
              tuktukDrawSize,
              tuktukDrawSize
            );
          } else {
            ctx.fillStyle = TUKTUK_COLOR_HEX[vis.color];
            ctx.beginPath();
            ctx.arc(0, 0, TUKTUK_CONSTANTS.TUKTUK_RADIUS * bridgeRxScale, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else {
          const airRatio = Math.min(1, vis.fallTime / FALL_AIR_SEC);
          const submergeRatio =
            vis.fallTime <= FALL_AIR_SEC
              ? 0
              : Math.min(1, (vis.fallTime - FALL_AIR_SEC) / (FALL_TOTAL_SEC - FALL_AIR_SEC));
          const maxDropPx = Math.max(58, tuktukDrawSize * 1.15);
          // True quadratic gravity free-fall drop from bridge height down to river surface
          const airDropPx = airRatio * airRatio * maxDropPx;
          // Target river waterline sits below bridge edge
          const waterLineY = maxDropPx * 0.34;
          const spriteY =
            vis.fallTime <= FALL_AIR_SEC
              ? airDropPx - maxDropPx * 0.66
              : waterLineY + submergeRatio * tuktukDrawSize * 0.92;
          const tumbleAngle =
            vis.fallTime <= FALL_AIR_SEC
              ? airRatio * airRatio * 2.85 * (vis.facingLeft ? -1 : 1)
              : (2.85 + submergeRatio * 0.45) * (vis.facingLeft ? -1 : 1);

          // Shrinking shadow directly on river surface below the falling Tuk-Tuk
          if (vis.fallTime <= FALL_AIR_SEC) {
            ctx.save();
            ctx.fillStyle = `rgba(18, 66, 88, ${0.18 + airRatio * 0.32})`;
            ctx.beginPath();
            ctx.ellipse(
              0,
              waterLineY + 12,
              tuktukDrawSize * (0.22 + airRatio * 0.2),
              tuktukDrawSize * (0.09 + airRatio * 0.08),
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
            ctx.restore();

            // Subtle falling motion wind streaks above tumbling Tuk-Tuk
            ctx.save();
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * (1 - airRatio * 0.4)})`;
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            for (const ox of [-tuktukDrawSize * 0.22, 0, tuktukDrawSize * 0.22]) {
              ctx.beginPath();
              ctx.moveTo(ox, spriteY - tuktukDrawSize * 0.62);
              ctx.lineTo(ox - (vis.facingLeft ? -4 : 4), spriteY - tuktukDrawSize * 0.2);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Clip the Tuk-Tuk at the water surface line so it physically sinks & gets covered by water!
          ctx.save();
          if (submergeRatio > 0) {
            ctx.beginPath();
            ctx.rect(-tuktukDrawSize * 1.4, -tuktukDrawSize * 2.2, tuktukDrawSize * 2.8, waterLineY + tuktukDrawSize * 2.22);
            ctx.clip();
          }

          ctx.translate(0, spriteY);
          ctx.rotate(tumbleAngle);
          const sScale = vis.fallTime <= FALL_AIR_SEC ? 1 + airRatio * 0.08 : Math.max(0.75, 1.08 - submergeRatio * 0.25);
          ctx.scale(sScale * (vis.facingLeft ? 1 : -1), sScale);
          ctx.globalAlpha = Math.max(0, 1 - submergeRatio * 0.85);
          const sprite = imagesRef.current[vis.color];
          if (sprite) {
            ctx.drawImage(
              sprite,
              -tuktukDrawSize * 0.5,
              -tuktukDrawSize * 0.56,
              tuktukDrawSize,
              tuktukDrawSize
            );
          }
          ctx.restore();

          // Turquoise water surface wash & white bubbly foam covering the Tuk-Tuk as it plunges beneath!
          if (submergeRatio > 0 && submergeRatio < 0.96) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.85, (1 - submergeRatio * 0.65) * 0.88);
            const coverGrad = ctx.createLinearGradient(0, waterLineY - 6, 0, waterLineY + tuktukDrawSize * 0.35);
            coverGrad.addColorStop(0, 'rgba(130, 224, 244, 0.72)');
            coverGrad.addColorStop(0.55, 'rgba(54, 152, 186, 0.88)');
            coverGrad.addColorStop(1, 'rgba(40, 122, 156, 0)');
            ctx.fillStyle = coverGrad;
            ctx.beginPath();
            ctx.ellipse(0, waterLineY + 6, tuktukDrawSize * 0.56, tuktukDrawSize * 0.22, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'rgba(232, 252, 255, 0.94)';
            for (let k = -2; k <= 2; k++) {
              ctx.beginPath();
              ctx.ellipse(
                k * tuktukDrawSize * 0.12,
                waterLineY + 1 + Math.sin(tSec * 14 + k) * 2.2,
                tuktukDrawSize * (0.14 - Math.abs(k) * 0.018),
                tuktukDrawSize * 0.068,
                0,
                0,
                Math.PI * 2
              );
              ctx.fill();
            }
            ctx.restore();
          }
        }

        // Floating golden «أنت» flag pennant planted above local player's Tuk-Tuk
        const isTeammate =
          !isMe &&
          curGame.teamMode === 'teams' &&
          myTeamForFlag !== undefined &&
          vis.team === myTeamForFlag;

        if (isMe && vis.alive) {
          const bob = Math.sin(tSec * 4.2) * 3.5;
          const flagImg = imagesRef.current.flagYou;
          if (flagImg) {
            const fw = Math.max(40, tuktukDrawSize * 0.6);
            const fh = fw * (236 / 256);
            ctx.drawImage(flagImg, -fw * 0.22, -tuktukDrawSize * 0.96 + bob, fw, fh);
          } else {
            ctx.fillStyle = '#F0B53D';
            ctx.strokeStyle = '#3b2608';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-22, -tuktukDrawSize * 0.8 + bob, 44, 20, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#2d1c04';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('أنت', 0, -tuktukDrawSize * 0.8 + bob + 14);
          }
        } else if (isTeammate && vis.alive) {
          // Matching floating cartoon flag pennant planted above teammate's Tuk-Tuk so your ally is instantly visible!
          const bob = Math.sin(tSec * 4.2 + 1.1) * 3.5;
          const poleX = -8;
          const topY = -tuktukDrawSize * 0.9 + bob;
          const poleBottomY = -tuktukDrawSize * 0.38 + bob;
          const flagW = Math.max(46, tuktukDrawSize * 0.56);
          const flagH = 22;

          // Flagpole with dark outline & golden finial
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#3b2608';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(poleX, poleBottomY);
          ctx.lineTo(poleX, topY);
          ctx.stroke();
          ctx.strokeStyle = '#d9b56a';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(poleX, poleBottomY);
          ctx.lineTo(poleX, topY);
          ctx.stroke();

          ctx.fillStyle = '#F0B53D';
          ctx.strokeStyle = '#3b2608';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(poleX, topY - 2, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Pennant banner matching golden cartoon aesthetic with subtle green ally trim
          const wave = Math.sin(tSec * 6.5) * 1.8;
          ctx.beginPath();
          ctx.moveTo(poleX + 1, topY + 1);
          ctx.quadraticCurveTo(poleX + flagW * 0.5, topY - 1.5 + wave, poleX + flagW, topY + 2.5 - wave);
          ctx.lineTo(poleX + flagW - 7, topY + flagH * 0.5);
          ctx.lineTo(poleX + flagW, topY + flagH - 1.5 + wave);
          ctx.quadraticCurveTo(poleX + flagW * 0.5, topY + flagH + 1.5 - wave, poleX + 1, topY + flagH);
          ctx.closePath();

          const grad = ctx.createLinearGradient(poleX, topY, poleX, topY + flagH);
          grad.addColorStop(0, '#ffe17a');
          grad.addColorStop(0.55, '#f0b53d');
          grad.addColorStop(1, '#d9931f');
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = '#3b2608';
          ctx.lineWidth = 2.1;
          ctx.stroke();

          // Subtle emerald accent bar next to pole indicating ally/friend
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(poleX + 2.5, topY + 2.5, 4.5, flagH - 4.5);

          ctx.fillStyle = '#2d1c04';
          ctx.font = 'bold 10.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('فريقك', poleX + flagW * 0.48, topY + flagH * 0.54);
          ctx.restore();
        }

        ctx.restore();
      }

      // 8. Foreground VFX sprites (metallic sparks & big Tigris water splashes)
      for (const pt of particles) {
        const ratio = pt.life / pt.maxLife;
        const { sx, sy } = toScreen(pt.x, pt.y);
        if (pt.kind === 'spark_sprite') {
          const img = imagesRef.current.spark;
          const drawS = pt.size * (0.72 + ratio * 0.88) * (bridgeRxScale * 0.44);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(pt.angle);
          ctx.globalAlpha = 1 - ratio;
          if (img) {
            ctx.drawImage(img, -drawS * 0.5, -drawS * 0.5, drawS, drawS);
          } else {
            ctx.fillStyle = '#FFE066';
            ctx.beginPath();
            ctx.arc(0, 0, drawS * 0.35, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else if (pt.kind === 'splash_sprite') {
          const img = imagesRef.current.splash;
          const drawS = pt.size * (0.7 + ratio * 0.72) * (bridgeRxScale * 0.52);
          ctx.save();
          ctx.translate(sx, sy - ratio * 10);
          ctx.globalAlpha = 1 - Math.pow(ratio, 1.6);
          if (img) {
            ctx.drawImage(img, -drawS * 0.5, -drawS * 0.5, drawS, drawS);
          } else {
            ctx.fillStyle = '#8FE3FF';
            ctx.beginPath();
            ctx.arc(0, 0, drawS * 0.38, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else if (pt.kind === 'shockwave') {
          const rx = (pt.size + ratio * 62) * (bridgeRxScale * 0.55);
          const ry = rx * ISO_Y;
          ctx.save();
          ctx.globalAlpha = (1 - Math.pow(ratio, 0.85)) * pt.alpha;
          ctx.strokeStyle = '#FFF2B2';
          ctx.lineWidth = Math.max(1.5, 5.5 * (1 - ratio));
          ctx.beginPath();
          ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (pt.kind === 'flash') {
          const rad = pt.size * (0.65 + ratio * 0.8) * (bridgeRxScale * 0.42);
          ctx.save();
          ctx.globalAlpha = (1 - ratio) * pt.alpha;
          ctx.fillStyle = '#FFFCE0';
          ctx.beginPath();
          ctx.arc(sx, sy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 9. Crisp floating Iraqi action callouts («دفرة!», «بوم!», «غطس!»)
      const callouts = calloutsRef.current;
      for (let i = callouts.length - 1; i >= 0; i--) {
        const co = callouts[i];
        co.life += dt;
        if (co.life >= co.maxLife) {
          callouts.splice(i, 1);
          continue;
        }
        const ratio = co.life / co.maxLife;
        const popScale = ratio < 0.16 ? 0.65 + (ratio / 0.16) * 0.55 : 1.2 - ratio * 0.2;
        const alpha = ratio < 0.6 ? 1 : Math.max(0, 1 - (ratio - 0.6) / 0.4);
        const { sx, sy } = toScreen(co.x, co.y);
        ctx.save();
        ctx.translate(sx, sy - 26 - ratio * 34);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = alpha;
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#2d1c04';
        ctx.strokeText(co.text, 0, 0);
        ctx.fillStyle = co.color;
        ctx.fillText(co.text, 0, 0);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [currentUid]);

  // One-finger slingshot controls (inverse-rotated back into shared server world space!)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    tukTukSound.unlock();
    if (!isParticipant || game.status !== 'playing' || !myEntity?.alive || pauseOpen) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      currX: e.clientX,
      currY: e.clientY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.currX = e.clientX;
    dragRef.current.currY = e.clientY;
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const screenPullX = dragRef.current.startX - dragRef.current.currX;
    const screenPullY = dragRef.current.startY - dragRef.current.currY;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;

    const pullDist = Math.hypot(screenPullX, screenPullY);
    if (pullDist >= MIN_PULL_PX) {
      const { power } = computePullPower(pullDist);
      // Undo isometric Y compression, then rotate back by -viewRotation into canonical server coordinates
      const unSquashX = screenPullX;
      const unSquashY = screenPullY / ISO_Y;
      const unSquashMag = Math.hypot(unSquashX, unSquashY) || 1;
      const worldDir = rotatePoint(unSquashX / unSquashMag, unSquashY / unSquashMag, -viewRotationRef.current);

      // Instant zero-latency local launch prediction matching server ease-in physics
      const curState = gameRef.current.state as unknown as TukTukShoveState;
      const localEnt = renderEntitiesRef.current[currentUid];
      const serverMyEnt = curState?.entities?.[currentUid];
      const nowWall = Date.now();
      const lastCdAt = Math.max(serverMyEnt?.lastLaunchAt ?? 0, lastLocalCooldownAtRef.current);
      if (
        isParticipant &&
        gameRef.current.status === 'playing' &&
        localEnt &&
        localEnt.alive &&
        serverMyEnt?.alive &&
        nowWall - lastCdAt >= (curState?.launchCooldownMs ?? TUKTUK_CONSTANTS.LAUNCH_COOLDOWN_MS)
      ) {
        const clampedPower = Math.max(0.05, Math.min(1, power));
        const curvedPower = Math.pow(clampedPower, 1.35);
        const speed =
          TUKTUK_CONSTANTS.MIN_LAUNCH_SPEED +
          curvedPower * (TUKTUK_CONSTANTS.MAX_LAUNCH_SPEED - TUKTUK_CONSTANTS.MIN_LAUNCH_SPEED);
        localEnt.vx = Math.max(
          -TUKTUK_CONSTANTS.MAX_SPEED,
          Math.min(TUKTUK_CONSTANTS.MAX_SPEED, localEnt.vx * 0.25 + worldDir.x * speed)
        );
        localEnt.vy = Math.max(
          -TUKTUK_CONSTANTS.MAX_SPEED,
          Math.min(TUKTUK_CONSTANTS.MAX_SPEED, localEnt.vy * 0.25 + worldDir.y * speed)
        );
        localEnt.angle = Math.atan2(worldDir.y, worldDir.x);
        const rotVel = rotatePoint(localEnt.vx, localEnt.vy, viewRotationRef.current);
        if (Math.abs(rotVel.x) > 5.5) {
          localEnt.facingLeft = rotVel.x < 0;
        }
        localPredictedAtRef.current = nowWall;
        lastLocalCooldownAtRef.current = nowWall;
        tukTukSound.playLaunch(clampedPower);
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 14 + Math.random() * 24;
          pushParticle({
            x: localEnt.x + (Math.random() - 0.5) * 6,
            y: localEnt.y + (Math.random() - 0.5) * 6,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0,
            maxLife: 0.48 + Math.random() * 0.22,
            size: 7 + Math.random() * 6,
            kind: 'dust',
            angle: a,
            alpha: 0.85,
          });
        }
      }

      setHasLaunchedOnce(true);
      onLaunch(worldDir.x, worldDir.y, power);
    }
  };

  const elapsedMs = st?.startedAt ? Math.max(0, tickNow - st.startedAt) : 0;
  const shrinkLeftSec =
    st && st.shrinkLevel < st.maxShrinkLevels
      ? Math.max(0, Math.ceil((st.nextShrinkAt - tickNow) / 1000))
      : 0;
  const shrinkProgress =
    st && st.shrinkIntervalMs > 0
      ? Math.max(0, Math.min(1, (st.nextShrinkAt - tickNow) / st.shrinkIntervalMs))
      : 0;
  const isWarning = Boolean(st?.warningActive) && shrinkLeftSec > 0;

  const renderPlayerCard = (
    p: RoomGameState['players'][number],
    align: 'left' | 'right'
  ) => {
    const ent = st?.entities?.[p.uid];
    const color = ent?.color ?? getTukTukColorForSeat(p.seat);
    const hex = TUKTUK_COLOR_HEX[color];
    const isMe = p.uid === currentUid;
    const isTeammate =
      !isMe &&
      game.teamMode === 'teams' &&
      myPlayer?.team !== undefined &&
      p.team === myPlayer.team;
    const alive = ent?.alive ?? true;
    const avatarSrc = !alive
      ? '/assets/tuktuk/splash.webp'
      : p.avatarUrl || `/assets/tuktuk/tuktuk_${color}.webp`;

    return (
      <div
        key={p.uid}
        className={`flex w-[124px] items-center gap-2 rounded-xl border-2 px-1.5 py-1 shadow-[0_3px_0_rgba(16,28,38,0.65)] transition sm:w-[148px] ${
          align === 'right' ? 'flex-row-reverse text-right' : 'flex-row text-left'
        } ${
          !alive
            ? 'border-[#1f3445]/80 bg-[#3a556a]/70 opacity-80'
            : isMe
              ? 'border-[#f6c244] bg-gradient-to-b from-[#456178] to-[#2c4152]'
              : isTeammate
                ? 'border-[#22c55e] bg-gradient-to-b from-[#42666e] to-[#27414b]'
                : 'border-[#1c2e3d] bg-gradient-to-b from-[#466176] to-[#2c4050]'
        }`}
      >
        {/* Square cartoon portrait frame (avatar or splash on elimination) */}
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 sm:h-10 sm:w-10 ${
            !alive
              ? 'border-[#7ecce4]/60 bg-[#52748d]/70 p-0.5'
              : isMe
                ? 'border-[#f6c244] bg-[#f4e4bd]'
                : isTeammate
                  ? 'border-[#22c55e] bg-[#dcfce7]'
                  : 'border-[#1a2936] bg-[#d8e6ee]'
          }`}
        >
          <img
            src={avatarSrc}
            alt={isMe ? 'أنت' : p.displayName}
            className="h-full w-full object-cover"
          />
        </div>

        {/* Name + KOs */}
        <div className={`flex min-w-0 flex-1 flex-col ${align === 'right' ? 'items-end' : 'items-start'}`}>
          <div className="flex max-w-full items-center gap-1">
            <span
              className="truncate text-[11px] font-black leading-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)] sm:text-xs"
            >
              {isMe ? 'أنت' : p.displayName}
            </span>
            {game.teamMode === 'teams' && p.team && (
              <span
                className="shrink-0 rounded px-1 text-[8px] font-black text-[#182735]"
                style={{
                  backgroundColor: isTeammate
                    ? '#4ade80'
                    : isMe
                      ? '#F0B53D'
                      : p.team === 1
                        ? '#F0B53D'
                        : '#48C6EF',
                }}
              >
                {isTeammate ? 'معك' : `ف${p.team}`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-[10px] font-extrabold text-white/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            {!alive && (
              <img
                src="/assets/tuktuk/splash.webp"
                alt=""
                className="h-3.5 w-3.5 object-contain"
              />
            )}
            <span style={alive && isMe ? { color: '#ffe07d' } : undefined}>
              {!alive && isClassicMode
                ? 'عودة...'
                : isClassicMode && game.teamMode !== 'teams' && game.players.length > 2
                  ? `${st?.playerFalls?.[p.uid] ?? 0}/${targetFalls} سقطات`
                  : `${ent?.kos ?? 0} ${isClassicMode ? 'قتلات' : 'KOs'}`}
            </span>
            {alive && !isMe && (
              <span
                className="h-2 w-2 rounded-full border border-black/40"
                style={{ backgroundColor: hex }}
              />
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className="relative h-full w-full overflow-hidden select-none bg-[#72c5d3]"
    >
      {/* Interactive Full-Bleed HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="block h-full w-full touch-none"
      />

      {/* Top Cartoon HUD Bar — exact layout matching user mockup (LTR: [<] [||]   [0:42 clock]   [4 كل ضد الكل]) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 px-2.5 pt-2.5 sm:px-3.5 sm:pt-3">
        {/* Left: Back & Pause slate-blue square buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onLeave}
            aria-label="العودة"
            className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#182734] bg-gradient-to-b from-[#66869e] to-[#365064] text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.28),0_3px_0_rgba(16,28,38,0.65)] transition active:translate-y-0.5"
          >
            <ChevronLeft className="h-6 w-6 stroke-[3]" />
          </button>
          <button
            type="button"
            onClick={() => setPauseOpen((v) => !v)}
            aria-label="إيقاف مؤقت"
            className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#182734] bg-gradient-to-b from-[#66869e] to-[#365064] text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.28),0_3px_0_rgba(16,28,38,0.65)] transition active:translate-y-0.5"
          >
            {pauseOpen ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
          </button>
        </div>

        {/* Center: Timer Pill + Circular Countdown Ring + Shrink Countdown Label */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-2 rounded-2xl border-2 border-[#182734] bg-gradient-to-b from-[#54728a] to-[#2e4658] px-3.5 py-1 shadow-[inset_0_2px_0_rgba(255,255,255,0.24),0_3px_0_rgba(16,28,38,0.65)]">
            <span className="font-mono text-lg font-black leading-none tracking-wider text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.8)] sm:text-xl">
              {formatTimer(elapsedMs)}
            </span>
            <div className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#182734] bg-[#223544]">
              <svg viewBox="0 0 28 28" className="h-6 w-6 -rotate-90">
                <circle
                  cx="14"
                  cy="14"
                  r="10"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="3.2"
                />
                <circle
                  cx="14"
                  cy="14"
                  r="10"
                  fill="none"
                  stroke={isWarning ? '#FF3B30' : '#ff5f4c'}
                  strokeWidth="3.2"
                  strokeDasharray={`${Math.PI * 20}`}
                  strokeDashoffset={`${Math.PI * 20 * (1 - shrinkProgress)}`}
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {isClassicMode ? (
            <div
              dir="rtl"
              data-testid="tuktuk-classic-scoreboard"
              className="mt-1 flex flex-col items-center gap-0.5 rounded-xl border-2 border-[#182734] bg-[#1e3140]/95 px-2.5 py-1 text-white shadow-[0_3px_0_rgba(16,28,38,0.68)]"
            >
              {game.teamMode === 'teams' ? (() => {
                const myTeam = myPlayer?.team;
                const leftTeamNum = myTeam === 2 ? 2 : 1;
                const rightTeamNum = leftTeamNum === 1 ? 2 : 1;
                const leftScore = st?.teamFalls?.[leftTeamNum] ?? 0;
                const rightScore = st?.teamFalls?.[rightTeamNum] ?? 0;
                const leftLabel = myTeam ? 'فريقك' : 'فريق 1';
                const rightLabel = myTeam ? 'الخصم' : 'فريق 2';
                return (
                  <div className="flex items-center gap-2 text-[11px] font-black leading-none sm:text-xs">
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-[#F0B53D]">
                        {leftLabel}: <span className="font-mono text-[13px]">{leftScore}</span>/{targetFalls}
                      </span>
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-black/45">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-[#ffe07d] to-[#e09d24] transition-all duration-300"
                          style={{ width: `${Math.min(100, (leftScore / targetFalls) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-[10px] font-black text-white/55">ضد</span>
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-[#48C6EF]">
                        {rightLabel}: <span className="font-mono text-[13px]">{rightScore}</span>/{targetFalls}
                      </span>
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-black/45">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-[#89e2ff] to-[#2ea7d9] transition-all duration-300"
                          style={{ width: `${Math.min(100, (rightScore / targetFalls) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })() : game.players.length <= 2 ? (
                <div className="flex items-center gap-2 text-[11px] font-black leading-none sm:text-xs">
                  <span className="text-[#F0B53D]">
                    أنت: <span className="font-mono text-[13px]">{st?.playerFalls?.[currentUid] ?? 0}</span>/{targetFalls}
                  </span>
                  <span className="text-[10px] text-white/55">ضد</span>
                  <span className="text-[#48C6EF]">
                    الخصم: <span className="font-mono text-[13px]">{opponentPlayer ? (st?.playerFalls?.[opponentPlayer.uid] ?? 0) : 0}</span>/{targetFalls}
                  </span>
                </div>
              ) : (
                <span className="text-[11px] font-black text-[#ffe07d]">أول من يحقق {targetFalls} سقطات</span>
              )}
            </div>
          ) : (
            <div
              dir="rtl"
              className={`mt-1 text-center text-[11px] font-black tracking-tight sm:text-xs ${
                isWarning ? 'animate-pulse text-[#ff4b3e]' : 'text-white'
              }`}
              style={{
                textShadow:
                  '-1.5px -1.5px 0 #182734, 1.5px -1.5px 0 #182734, -1.5px 1.5px 0 #182734, 1.5px 1.5px 0 #182734, 0 2px 3px rgba(0,0,0,0.6)',
              }}
            >
              {shrinkLeftSec > 0 ? `الجسر يتقلص: ${shrinkLeftSec} ثانية` : 'أصغر مساحة للجسر!'}
            </div>
          )}
        </div>

        {/* Right: Mode Badge + Alive Count / Shrink Timer */}
        <div className="flex flex-col items-end">
          <div
            dir="rtl"
            className="rounded-xl border-2 border-[#182734] bg-gradient-to-b from-[#49657c] to-[#2a4051] px-2.5 py-1 text-[11px] font-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_3px_0_rgba(16,28,38,0.65)] sm:text-xs"
          >
            {getModeLabel(game)}
          </div>
          <div
            dir="rtl"
            className="mt-0.5 flex items-center gap-1 text-[11px] font-black text-white"
            style={{
              textShadow:
                '-1.3px -1.3px 0 #182734, 1.3px -1.3px 0 #182734, -1.3px 1.3px 0 #182734, 1.3px 1.3px 0 #182734',
            }}
          >
            {isClassicMode ? (
              <span className={isWarning ? 'animate-pulse text-[#ff4b3e]' : undefined}>
                {shrinkLeftSec > 0 ? `تقلّص: ${shrinkLeftSec}ث` : 'أصغر جسر'}
              </span>
            ) : (
              <span>{aliveCount}/{game.players.length} لاعبين</span>
            )}
            {spectatorCount > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-[#182734]/80 px-1 text-[9px] text-[#7be0ff]">
                <Eye className="h-2.5 w-2.5" />
                {spectatorCount}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Side Player Cards flanking the upper river (2 left, 2 right — clear of the circular stone bridge!) */}
      <div className="pointer-events-none absolute left-2.5 top-[64px] z-10 flex flex-col gap-1.5 sm:left-3.5 sm:top-[70px]">
        {leftPlayers.map((p) => renderPlayerCard(p, 'left'))}
      </div>
      <div className="pointer-events-none absolute right-2.5 top-[64px] z-10 flex flex-col gap-1.5 sm:right-3.5 sm:top-[70px]">
        {rightPlayers.map((p) => renderPlayerCard(p, 'right'))}
      </div>

      {/* Clean Pause Modal (Sound Mute + Instructions + Resume / Leave) */}
      {pauseOpen && (
        <div
          dir="rtl"
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#122634]/55 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-[280px] rounded-2xl border-2 border-[#182734] bg-gradient-to-b from-[#4c6b82] to-[#2c4355] p-4 text-center text-white shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
            <h3 className="text-base font-black text-[#ffe07d] drop-shadow">إيقاف مؤقت</h3>
            <p className="mt-1 text-xs font-bold text-white/90">
              اسحب التكتك للخلف بإصبع واحد وأفلت لدفع المنافسين عن الجسر.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setPauseOpen(false)}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#6a4408] bg-gradient-to-b from-[#f7cc57] to-[#e09d24] py-2 text-xs font-black text-[#2d1c04] shadow-[0_3px_0_#6a4408] active:translate-y-0.5"
              >
                <Play className="h-4 w-4 fill-current" />
                متابعة اللعب
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#182734] bg-[#243848] py-2 text-xs font-black text-white active:translate-y-0.5"
              >
                {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#7be0ff]" />}
                {muted ? 'تشغيل المؤثرات الصوتية' : 'كتم المؤثرات الصوتية'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  onLeave();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#641614] bg-[#c93b32] py-2 text-xs font-black text-white active:translate-y-0.5"
              >
                <LogOut className="h-4 w-4" />
                مغادرة الجولة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Bottom Hint (fades after first launch) & Event Toast */}
      <div
        dir="rtl"
        className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-1.5"
      >
        {isParticipant && game.status === 'playing' && myEntity?.alive && !hasLaunchedOnce && !pauseOpen && (
          <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#6a4408] bg-gradient-to-b from-[#f7cc57] to-[#e09d24] px-3.5 py-1.5 text-xs font-black text-[#2d1c04] shadow-[0_3px_0_rgba(45,28,4,0.6)]">
            <Crosshair className="h-4 w-4" />
            <span>اسحب للخلف بإصبع واحد وأفلت لدفع المنافسين!</span>
          </div>
        )}
        {isParticipant && game.status === 'playing' && myEntity && !myEntity.alive && (
          <div className="rounded-xl border-2 border-[#182734] bg-[#2c4355]/90 px-3 py-1 text-xs font-black text-[#9de8ff] shadow">
            {isClassicMode
              ? 'سقطت في نهر دجلة — ستعود للجسر خلال لحظة!'
              : 'سقطت في نهر دجلة — تتابع باقي الجولة الآن'}
          </div>
        )}
      </div>
    </div>
  );
};
