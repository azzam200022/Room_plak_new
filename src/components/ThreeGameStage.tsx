import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RoomGameState } from '../types';
import {
  createStageGlowTexture,
  createTabletopWoodTexture,
  detectSoftwareWebGL,
  disposeSceneObjects,
} from '../three/proceduralAssets';
import { gameSoundFx } from '../three/soundFx';
import { buildChessScene, type GameSceneHandle } from '../three/scenes/buildChessScene';
import { buildDominoScene } from '../three/scenes/buildDominoScene';
import { buildSnakesLaddersScene } from '../three/scenes/buildSnakesLaddersScene';
import { buildUnoScene } from '../three/scenes/buildUnoScene';

export type CameraPreset = 'angled' | 'top' | 'close';

export type SceneClickAction =
  | { kind: 'chess_square'; r: number; c: number }
  | { kind: 'domino_side'; side: 'left' | 'right' }
  | { kind: 'domino_draw' }
  | { kind: 'snakes_roll' }
  | { kind: 'uno_draw' };

interface ThreeGameStageProps {
  game: RoomGameState;
  viewerUid: string;
  cameraPreset: CameraPreset;
  presetVersion: number;
  hudTopInset?: number;
  hudBottomInset?: number;
  selectedChessSquare: [number, number] | null;
  chessLegalTargets: Array<[number, number]>;
  selectedDominoTile: { id: string; a: number; b: number } | null;
  dominoCanPlayLeft: boolean;
  dominoCanPlayRight: boolean;
  onSceneAction: (action: SceneClickAction) => void;
  onSnakesAnimationComplete?: () => void;
  onSnakesPawnHop?: () => void;
  onSnakesSpecialTransition?: (kind: 'ladder' | 'snake') => void;
}

const _controlsDefaultTarget = new THREE.Vector3(0, 0.14, 0);
const _snakesDefaultTarget = new THREE.Vector3(0, 0.04, 0.56);
const CHESS_FOV_DEG = 44;

function computeChessFramedCameraPosition(
  viewportWidth: number,
  viewportHeight: number,
  topInset: number,
  bottomInset: number,
  flipSide: boolean
): THREE.Vector3 {
  const zSign = flipSide ? -1 : 1;
  const w = Math.max(viewportWidth, 240);
  const h = Math.max(viewportHeight, 240);
  const aspect = w / h;

  const safeTop = Math.max(0, Math.min(topInset, h * 0.38));
  const safeBottom = Math.max(0, Math.min(bottomInset, h * 0.38));
  const freeH = Math.max(h - safeTop - safeBottom, h * 0.42);
  const freeRatio = freeH / h;

  // Fixed elevated angled view (~48 deg pitch) showing board cabinet height on the desk and crisp piece silhouettes
  const pitchRad = THREE.MathUtils.degToRad(48);
  const backDir = new THREE.Vector3(
    0,
    Math.sin(pitchRad),
    Math.cos(pitchRad) * zSign
  ).normalize();
  const camForward = backDir.clone().negate();
  const camRight = new THREE.Vector3(flipSide ? -1 : 1, 0, 0);
  const camUp = new THREE.Vector3().crossVectors(camRight, camForward).normalize();

  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(CHESS_FOV_DEG / 2));
  const tanHalfH = tanHalfV * aspect;

  // Tight horizontal bound so left/right board edges fill portrait screens edge-to-edge
  const halfX = 4.82;
  const halfZ = 5.68;
  const minY = -0.84;
  const maxY = 1.2;

  const marginX = 0.985;
  const marginY = Math.max(0.32, freeRatio * 0.91);

  let requiredDist = 12.2;
  const corner = new THREE.Vector3();
  const rel = new THREE.Vector3();

  for (const sx of [-1, 1]) {
    for (const sy of [minY, maxY]) {
      for (const sz of [-1, 1]) {
        corner.set(sx * halfX, sy, sz * halfZ);
        rel.subVectors(corner, _controlsDefaultTarget);

        const projRight = Math.abs(rel.dot(camRight));
        const projUp = Math.abs(rel.dot(camUp));
        const projForward = rel.dot(camForward);

        const distX = projRight / (marginX * tanHalfH) - projForward;
        const distY = projUp / (marginY * tanHalfV) - projForward;
        requiredDist = Math.max(requiredDist, distX, distY);
      }
    }
  }

  return _controlsDefaultTarget.clone().addScaledVector(backDir, requiredDist);
}

function applyCameraHudOffset(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  topInset: number,
  bottomInset: number,
  enabled: boolean
) {
  const w = Math.max(width, 1);
  const h = Math.max(height, 1);
  camera.aspect = w / h;
  if (enabled) {
    const safeTop = Math.max(0, Math.min(topInset, h * 0.38));
    const safeBottom = Math.max(0, Math.min(bottomInset, h * 0.38));
    const offsetY = (safeBottom - safeTop) / 2;
    camera.setViewOffset(w, h, 0, offsetY, w, h);
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}

function computeSnakesFramedCameraPosition(
  viewportWidth: number,
  viewportHeight: number,
  topInset: number,
  bottomInset: number,
  preset: CameraPreset
): THREE.Vector3 {
  const w = Math.max(viewportWidth, 240);
  const h = Math.max(viewportHeight, 240);
  const aspect = w / h;

  const safeTop = Math.max(0, Math.min(topInset, h * 0.42));
  const safeBottom = Math.max(0, Math.min(bottomInset, h * 0.42));
  const freeH = Math.max(h - safeTop - safeBottom, h * 0.36);
  const freeRatio = freeH / h;

  const pitchDeg = preset === 'top' ? 84 : preset === 'close' ? 50 : 66;
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const backDir = new THREE.Vector3(0, Math.sin(pitchRad), Math.cos(pitchRad)).normalize();
  const camForward = backDir.clone().negate();
  const camRight = new THREE.Vector3(1, 0, 0);
  const camUp = new THREE.Vector3().crossVectors(camRight, camForward).normalize();

  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(CHESS_FOV_DEG / 2));
  const tanHalfH = tanHalfV * aspect;

  const halfX = 4.94;
  const minZ = -4.96;
  const maxZ = 6.38;
  const minY = -0.45;
  const maxY = 0.65;

  const marginX = preset === 'close' ? 1.18 : 1.01;
  const marginY =
    preset === 'close' ? Math.max(0.5, freeRatio * 1.16) : Math.max(0.42, freeRatio * 0.985);

  let requiredDist = preset === 'close' ? 6.8 : 7.6;
  const corner = new THREE.Vector3();
  const rel = new THREE.Vector3();

  for (const sx of [-1, 1]) {
    for (const sy of [minY, maxY]) {
      for (const sz of [minZ, maxZ]) {
        corner.set(sx * halfX, sy, sz);
        rel.subVectors(corner, _snakesDefaultTarget);

        const projRight = Math.abs(rel.dot(camRight));
        const projUp = Math.abs(rel.dot(camUp));
        const projForward = rel.dot(camForward);

        const distX = projRight / (marginX * tanHalfH) - projForward;
        const distY = projUp / (marginY * tanHalfV) - projForward;
        requiredDist = Math.max(requiredDist, distX, distY);
      }
    }
  }

  return _snakesDefaultTarget.clone().addScaledVector(backDir, requiredDist);
}

function computeDominoFramedCameraPosition(
  viewportWidth: number,
  viewportHeight: number,
  topInset: number,
  bottomInset: number,
  preset: CameraPreset
): THREE.Vector3 {
  const w = Math.max(viewportWidth, 240);
  const h = Math.max(viewportHeight, 240);
  const aspect = w / h;

  const safeTop = Math.max(0, Math.min(topInset, h * 0.42));
  const safeBottom = Math.max(0, Math.min(bottomInset, h * 0.42));
  const freeH = Math.max(h - safeTop - safeBottom, h * 0.34);
  const freeRatio = freeH / h;

  const pitchDeg = preset === 'top' ? 84 : preset === 'close' ? 52 : 66;
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const backDir = new THREE.Vector3(0, Math.sin(pitchRad), Math.cos(pitchRad)).normalize();
  const camForward = backDir.clone().negate();
  const camRight = new THREE.Vector3(1, 0, 0);
  const camUp = new THREE.Vector3().crossVectors(camRight, camForward).normalize();

  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(CHESS_FOV_DEG / 2));
  const tanHalfH = tanHalfV * aspect;

  const halfX = 5.72;
  const halfZ = 5.72;
  const minY = -0.45;
  const maxY = 0.72;

  const marginX = preset === 'close' ? 1.15 : 0.99;
  const marginY =
    preset === 'close' ? Math.max(0.48, freeRatio * 1.12) : Math.max(0.38, freeRatio * 0.95);

  let requiredDist = preset === 'close' ? 7.4 : 8.6;
  const corner = new THREE.Vector3();
  const rel = new THREE.Vector3();

  for (const sx of [-1, 1]) {
    for (const sy of [minY, maxY]) {
      for (const sz of [-1, 1]) {
        corner.set(sx * halfX, sy, sz * halfZ);
        rel.subVectors(corner, _controlsDefaultTarget);

        const projRight = Math.abs(rel.dot(camRight));
        const projUp = Math.abs(rel.dot(camUp));
        const projForward = rel.dot(camForward);

        const distX = projRight / (marginX * tanHalfH) - projForward;
        const distY = projUp / (marginY * tanHalfV) - projForward;
        requiredDist = Math.max(requiredDist, distX, distY);
      }
    }
  }

  return _controlsDefaultTarget.clone().addScaledVector(backDir, requiredDist);
}

function getCameraPresetPosition(
  gameType: RoomGameState['gameType'],
  preset: CameraPreset,
  flipSide: boolean,
  viewportWidth = 430,
  viewportHeight = 780,
  topInset = 0,
  bottomInset = 0
): THREE.Vector3 {
  if (gameType === 'chess') {
    return computeChessFramedCameraPosition(
      viewportWidth,
      viewportHeight,
      topInset,
      bottomInset,
      flipSide
    );
  }
  if (gameType === 'snakes_ladders') {
    return computeSnakesFramedCameraPosition(
      viewportWidth,
      viewportHeight,
      topInset,
      bottomInset,
      preset
    );
  }
  if (gameType === 'domino') {
    return computeDominoFramedCameraPosition(
      viewportWidth,
      viewportHeight,
      topInset,
      bottomInset,
      preset
    );
  }
  const zSign = flipSide ? -1 : 1;
  const aspect = Math.max(viewportWidth, 240) / Math.max(viewportHeight, 240);
  const portraitScale = aspect < 0.85 ? Math.min(1.55, 0.85 / aspect) : 1;
  if (preset === 'top') {
    return new THREE.Vector3(0, 14.8 * portraitScale, 0.35 * zSign);
  }
  if (preset === 'close') {
    return new THREE.Vector3(0, 6.4 * portraitScale, 6.8 * zSign * portraitScale);
  }
  if (gameType === 'uno') {
    return new THREE.Vector3(0, 9.5 * portraitScale, 10.0 * zSign * portraitScale);
  }
  return new THREE.Vector3(0, 9.6 * portraitScale, 9.4 * zSign * portraitScale);
}

export function ThreeGameStage({
  game,
  viewerUid,
  cameraPreset,
  presetVersion,
  hudTopInset = 0,
  hudBottomInset = 0,
  selectedChessSquare,
  chessLegalTargets,
  selectedDominoTile,
  dominoCanPlayLeft,
  dominoCanPlayRight,
  onSceneAction,
  onSnakesAnimationComplete,
  onSnakesPawnHop,
  onSnakesSpecialTransition,
}: ThreeGameStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [stageNonce, setStageNonce] = useState(0);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneHandleRef = useRef<GameSceneHandle | null>(null);
  const cameraTargetPosRef = useRef<THREE.Vector3 | null>(null);
  const maxAnisoRef = useRef<number>(4);
  const compiledOnceRef = useRef<boolean>(false);
  const isSoftwareRef = useRef<boolean>(false);

  const hudInsetsRef = useRef({ top: hudTopInset, bottom: hudBottomInset });
  hudInsetsRef.current = { top: hudTopInset, bottom: hudBottomInset };

  const onSceneActionRef = useRef(onSceneAction);
  onSceneActionRef.current = onSceneAction;

  const onSnakesAnimCompleteRef = useRef(onSnakesAnimationComplete);
  onSnakesAnimCompleteRef.current = onSnakesAnimationComplete;

  const onSnakesPawnHopRef = useRef(onSnakesPawnHop);
  onSnakesPawnHopRef.current = onSnakesPawnHop;

  const onSnakesSpecialRef = useRef(onSnakesSpecialTransition);
  onSnakesSpecialRef.current = onSnakesSpecialTransition;

  const selectionRef = useRef({
    selectedChessSquare,
    chessLegalTargets,
    selectedDominoTile,
    dominoCanPlayLeft,
    dominoCanPlayRight,
  });
  selectionRef.current = {
    selectedChessSquare,
    chessLegalTargets,
    selectedDominoTile,
    dominoCanPlayLeft,
    dominoCanPlayRight,
  };

  const isLockedChess = game.gameType === 'chess';
  const isSnakesGame = game.gameType === 'snakes_ladders';
  const isDominoGame = game.gameType === 'domino';
  const isRoyalThemeStage = isSnakesGame || isDominoGame;
  const isBlackChessPlayer =
    isLockedChess &&
    game.players.find((p) => p.uid === viewerUid)?.color === 'black';
  const isBlackChessRef = useRef(isBlackChessPlayer);
  isBlackChessRef.current = isBlackChessPlayer;
  const cameraPresetRef = useRef(cameraPreset);
  cameraPresetRef.current = cameraPreset;

  // Initialize WebGLRenderer, Scene, Lights, RoomEnvironment & OrbitControls once per game instance
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setContextLost(false);
    compiledOnceRef.current = false;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const isSoftware = detectSoftwareWebGL(renderer.getContext());
    isSoftwareRef.current = isSoftware;
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftware;
    if (!isSoftware) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    maxAnisoRef.current = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const bgHex = isRoyalThemeStage ? 0x180934 : 0x2a1b10;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isLockedChess ? 0.0095 : isRoyalThemeStage ? 0.011 : 0.0115);
    sceneRef.current = scene;

    // Studio reflection environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.05);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    // Tabletop stage surface (deep royal plum-violet beneath Snakes & Domino, warm lounge wood for others)
    const tabletopTex = isRoyalThemeStage ? null : createTabletopWoodTexture(maxAnisoRef.current);
    const parlorTable = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      isRoyalThemeStage
        ? new THREE.MeshStandardMaterial({
            color: 0x1b0b3c,
            roughness: 0.9,
            metalness: 0.08,
            envMapIntensity: 0.16,
          })
        : new THREE.MeshStandardMaterial({
            map: tabletopTex,
            color: 0xf8e9d2,
            roughness: 0.76,
            metalness: 0.02,
            envMapIntensity: 0.26,
          })
    );
    parlorTable.rotation.x = -Math.PI / 2;
    parlorTable.position.y = isLockedChess ? -0.82 : -0.45;
    parlorTable.receiveShadow = true;
    scene.add(parlorTable);

    // Soft radial studio spotlight aura grounding the game cabinet onto the lounge surface
    const stageGlowTex = isRoyalThemeStage
      ? createStageGlowTexture('rgba(251, 191, 36, 0.24)', 'rgba(139, 92, 246, 0.16)')
      : createStageGlowTexture('rgba(251, 191, 36, 0.18)', 'rgba(180, 115, 45, 0.08)');
    const stageHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({
        map: stageGlowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    stageHalo.rotation.x = -Math.PI / 2;
    stageHalo.position.y = (isLockedChess ? -0.82 : -0.45) + 0.002;
    scene.add(stageHalo);

    // Calibrated 3-point studio lighting rig
    const hemi = new THREE.HemisphereLight(
      isRoyalThemeStage ? 0xf3e8ff : 0xfff1d6,
      isRoyalThemeStage ? 0x120628 : 0x3b2614,
      isRoyalThemeStage ? 0.68 : 0.5
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      isRoyalThemeStage ? 0xf8fafc : 0xffefd2,
      isRoyalThemeStage ? 1.42 : 1.48
    );
    keyLight.position.set(8.5, 12.0, -5.5);
    if (!isSoftware) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 38;
      keyLight.shadow.camera.left = -10.5;
      keyLight.shadow.camera.right = 10.5;
      keyLight.shadow.camera.top = 10.5;
      keyLight.shadow.camera.bottom = -10.5;
      keyLight.shadow.radius = 3.2;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.018;
    }
    scene.add(keyLight);

    const tableSpot = new THREE.SpotLight(
      isRoyalThemeStage ? 0xc4b5fd : 0xffe8c8,
      isRoyalThemeStage ? 20 : 30,
      38,
      isRoyalThemeStage ? Math.PI / 4.2 : Math.PI / 3.4,
      0.8,
      1.4
    );
    tableSpot.position.set(0, 13.5, 2.0);
    scene.add(tableSpot);

    const fillLight = new THREE.DirectionalLight(
      isRoyalThemeStage ? 0xfde68a : 0xfed7aa,
      0.46
    );
    fillLight.position.set(-7.5, 6.2, 8.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
      isRoyalThemeStage ? 0xa78bfa : 0xfef3c7,
      isRoyalThemeStage ? 0.72 : 0.72
    );
    rimLight.position.set(-8.0, 7.5, -9.0);
    scene.add(rimLight);

    const stageTarget = isSnakesGame ? _snakesDefaultTarget : _controlsDefaultTarget;
    const camera = new THREE.PerspectiveCamera(CHESS_FOV_DEG, width / height, 0.1, 140);
    const insets = hudInsetsRef.current;
    const initPos = getCameraPresetPosition(
      game.gameType,
      cameraPreset,
      isBlackChessPlayer,
      width,
      height,
      insets.top,
      insets.bottom
    );
    camera.position.copy(initPos);
    camera.lookAt(stageTarget);
    applyCameraHudOffset(
      camera,
      width,
      height,
      insets.top,
      insets.bottom,
      isLockedChess || isRoyalThemeStage
    );
    cameraRef.current = camera;

    const controlsLocked = isLockedChess || isRoyalThemeStage;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = !controlsLocked;
    controls.enableDamping = !isSoftware && !controlsLocked;
    controls.dampingFactor = 0.065;
    controls.enablePan = !controlsLocked;
    controls.enableZoom = !controlsLocked;
    controls.enableRotate = !controlsLocked;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 5.2;
    controls.maxDistance = 60;
    controls.target.copy(stageTarget);
    if (!controlsLocked) {
      controls.update();
    }
    controlsRef.current = controls;

    const onControlStart = () => {
      cameraTargetPosRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // Pointer click + hover raycasting (ignoring camera orbit drags)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const findGameAction = (obj: THREE.Object3D | null): SceneClickAction | null => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (cur.userData?.gameAction) {
          return cur.userData.gameAction as SceneClickAction;
        }
        cur = cur.parent;
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 8) return;
      const handle = sceneHandleRef.current;
      if (!handle || handle.clickables.length === 0) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(handle.clickables, true);
      for (const hit of hits) {
        // Skip hidden selection dots/pads
        if (!hit.object.visible) continue;
        const action = findGameAction(hit.object);
        if (action) {
          onSceneActionRef.current(action);
          break;
        }
      }
    };

    let lastHoverCheck = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 60) return;
      lastHoverCheck = now;
      const handle = sceneHandleRef.current;
      const idleCursor = controlsLocked ? 'default' : 'grab';
      if (!handle || handle.clickables.length === 0) {
        renderer.domElement.style.cursor = idleCursor;
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(handle.clickables, true);
      const visibleHit = hits.find((h) => h.object.visible);
      renderer.domElement.style.cursor = visibleHit ? 'pointer' : idleCursor;
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        renderer.setSize(w, h);
        if (isLockedChess) {
          const curInsets = hudInsetsRef.current;
          const pos = computeChessFramedCameraPosition(
            w,
            h,
            curInsets.top,
            curInsets.bottom,
            isBlackChessRef.current
          );
          camera.position.copy(pos);
          camera.lookAt(_controlsDefaultTarget);
          applyCameraHudOffset(camera, w, h, curInsets.top, curInsets.bottom, true);
        } else if (isSnakesGame || isDominoGame) {
          const curInsets = hudInsetsRef.current;
          const pos = isSnakesGame
            ? computeSnakesFramedCameraPosition(
                w,
                h,
                curInsets.top,
                curInsets.bottom,
                cameraPresetRef.current
              )
            : computeDominoFramedCameraPosition(
                w,
                h,
                curInsets.top,
                curInsets.bottom,
                cameraPresetRef.current
              );
          camera.position.copy(pos);
          camera.lookAt(stageTarget);
          cameraTargetPosRef.current = null;
          applyCameraHudOffset(camera, w, h, curInsets.top, curInsets.bottom, true);
        } else {
          applyCameraHudOffset(camera, w, h, 0, 0, false);
        }
      }
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;
    let timerId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        timerId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!isLockedChess) {
        if (cameraTargetPosRef.current) {
          const alpha = 1 - Math.exp(-7 * dt);
          camera.position.lerp(cameraTargetPosRef.current, alpha);
          if (controls.enabled) {
            controls.target.lerp(stageTarget, alpha);
          } else {
            camera.lookAt(stageTarget);
          }
          if (camera.position.distanceTo(cameraTargetPosRef.current) < 0.04) {
            camera.position.copy(cameraTargetPosRef.current);
            if (controls.enabled) {
              controls.target.copy(stageTarget);
            } else {
              camera.lookAt(stageTarget);
            }
            cameraTargetPosRef.current = null;
          }
        }
        if (controls.enabled) {
          controls.update();
        }
      }
      sceneHandleRef.current?.update(dt, elapsed);
      renderer.render(scene, camera);

      if (isSoftware) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);

      if (sceneHandleRef.current) {
        scene.remove(sceneHandleRef.current.group);
        disposeSceneObjects(sceneHandleRef.current.group);
        sceneHandleRef.current = null;
      }
      disposeSceneObjects(parlorTable);
      disposeSceneObjects(stageHalo);
      envRT.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
    // Re-create WebGL stage only when switching game id/type or recovering from context loss
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.id, game.gameType, stageNonce]);

  // Reframe locked Chess camera immediately on HUD inset or side changes; smooth preset lerp for other games
  useEffect(() => {
    const container = containerRef.current;
    const camera = cameraRef.current;
    const w = Math.max(container?.clientWidth ?? 430, 240);
    const h = Math.max(container?.clientHeight ?? 780, 240);

    if (isLockedChess && camera) {
      const pos = computeChessFramedCameraPosition(
        w,
        h,
        hudTopInset,
        hudBottomInset,
        isBlackChessPlayer
      );
      camera.position.copy(pos);
      camera.lookAt(_controlsDefaultTarget);
      applyCameraHudOffset(camera, w, h, hudTopInset, hudBottomInset, true);
      cameraTargetPosRef.current = null;
      return;
    }

    if ((isSnakesGame || isDominoGame) && camera) {
      applyCameraHudOffset(camera, w, h, hudTopInset, hudBottomInset, true);
    }

    cameraTargetPosRef.current = getCameraPresetPosition(
      game.gameType,
      cameraPreset,
      isBlackChessPlayer,
      w,
      h,
      hudTopInset,
      hudBottomInset
    );
  }, [
    cameraPreset,
    presetVersion,
    game.gameType,
    isLockedChess,
    isSnakesGame,
    isDominoGame,
    isBlackChessPlayer,
    hudTopInset,
    hudBottomInset,
  ]);

  // Rebuild board state ONLY when authoritative board state updates (not on local square taps or auto-play toggles!)
  const snlLastMoveTs =
    game.gameType === 'snakes_ladders'
      ? ((game.state as { lastMove?: { timestamp?: number } | null })?.lastMove?.timestamp ?? 0)
      : 0;
  const lastAnimatedSnlTsRef = useRef<number>(0);
  const boardStateKey =
    game.gameType === 'snakes_ladders'
      ? `${game.id}:${game.gameType}:${game.status}:${game.players.length}:${snlLastMoveTs}:${game.currentTurnUid}:${viewerUid}`
      : `${game.id}:${game.gameType}:${game.status}:${game.updatedAt}:${viewerUid}`;
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!scene) return;

    if (sceneHandleRef.current) {
      scene.remove(sceneHandleRef.current.group);
      disposeSceneObjects(sceneHandleRef.current.group);
      sceneHandleRef.current = null;
    }

    const sel = selectionRef.current;
    const maxAniso = maxAnisoRef.current;
    let handle: GameSceneHandle;

    switch (game.gameType) {
      case 'chess':
        handle = buildChessScene(game, {
          selectedSquare: sel.selectedChessSquare,
          legalTargets: sel.chessLegalTargets,
          maxAnisotropy: maxAniso,
        });
        break;
      case 'domino':
        handle = buildDominoScene(game, viewerUid, {
          selectedTile: sel.selectedDominoTile,
          canPlayLeft: sel.dominoCanPlayLeft,
          canPlayRight: sel.dominoCanPlayRight,
          maxAnisotropy: maxAniso,
        });
        break;
      case 'snakes_ladders': {
        const skipMoveAnimation =
          snlLastMoveTs > 0 && snlLastMoveTs === lastAnimatedSnlTsRef.current;
        if (snlLastMoveTs > 0) {
          lastAnimatedSnlTsRef.current = snlLastMoveTs;
        } else {
          lastAnimatedSnlTsRef.current = 0;
        }
        handle = buildSnakesLaddersScene(game, {
          maxAnisotropy: maxAniso,
          skipMoveAnimation,
          onAnimationComplete: () => onSnakesAnimCompleteRef.current?.(),
          onPawnHop: () => {
            if (onSnakesPawnHopRef.current) onSnakesPawnHopRef.current();
            else gameSoundFx.playPawnHop();
          },
          onSpecialTransition: (kind) => {
            if (onSnakesSpecialRef.current) {
              onSnakesSpecialRef.current(kind);
            } else if (kind === 'ladder') {
              gameSoundFx.playLadderBoost();
            } else {
              gameSoundFx.playSnakeSlide();
            }
          },
        });
        break;
      }
      case 'uno':
        handle = buildUnoScene(game, viewerUid, { maxAnisotropy: maxAniso });
        break;
      default:
        return;
    }

    scene.add(handle.group);
    sceneHandleRef.current = handle;

    if (!compiledOnceRef.current && renderer && camera && !isSoftwareRef.current) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Ignore shader compile guard failures
      }
      compiledOnceRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardStateKey]);

  // Update 3D countdown ring uniforms in place without rebuilding the scene
  useEffect(() => {
    if (game.gameType === 'snakes_ladders') {
      sceneHandleRef.current?.updateTimerState?.(game);
    }
  }, [game]);

  // Zero-rebuild, zero-flicker in-place selection updates (Chess squares / Domino pads)
  useEffect(() => {
    sceneHandleRef.current?.updateSelection?.({
      selectedChessSquare,
      chessLegalTargets,
      dominoCanPlayLeft,
      dominoCanPlayRight,
    });
  }, [
    selectedChessSquare,
    chessLegalTargets,
    dominoCanPlayLeft,
    dominoCanPlayRight,
  ]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090814]">
      <div
        ref={containerRef}
        data-testid="three-game-canvas"
        className="h-full w-full select-none overflow-hidden"
      />
      {contextLost && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#090814]/95 p-4 text-center">
          <p className="text-sm font-bold text-amber-200">
            توقف عرض الرسوميات مؤقتاً بسبب وضع توفير الطاقة
          </p>
          <button
            type="button"
            onClick={() => setStageNonce((n) => n + 1)}
            className="luxe-gold-btn min-h-[42px] rounded-xl px-5 text-xs font-extrabold"
          >
            إعادة تشغيل العرض 3D
          </button>
        </div>
      )}
    </div>
  );
}
