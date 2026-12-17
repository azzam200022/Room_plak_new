import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createChessSquareTexture,
  createContactShadowTexture,
  createNameplateTexture,
  createRectShadowTexture,
  createRoundedBoxGeometry,
  createWalnutWoodTexture,
} from '../proceduralAssets';

export interface SelectionUpdatePayload {
  selectedChessSquare?: [number, number] | null;
  chessLegalTargets?: Array<[number, number]>;
  dominoCanPlayLeft?: boolean;
  dominoCanPlayRight?: boolean;
}

export interface GameSceneHandle {
  group: THREE.Group;
  clickables: THREE.Object3D[];
  update: (dt: number, elapsed: number) => void;
  updateSelection?: (payload: SelectionUpdatePayload) => void;
  updateTimerState?: (game: RoomGameState) => void;
}

interface ChessSceneState {
  board: (string | null)[][];
  turnColor: 'w' | 'b';
  inCheck: 'w' | 'b' | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  capturedByWhite?: string[];
  capturedByBlack?: string[];
}

const PIECE_ORDER_WEIGHT: Record<string, number> = {
  Q: 0,
  R: 1,
  B: 2,
  N: 3,
  P: 4,
};

function sortCapturedCodes(codes: string[]): string[] {
  return [...codes].sort(
    (a, b) => (PIECE_ORDER_WEIGHT[a[1]] ?? 9) - (PIECE_ORDER_WEIGHT[b[1]] ?? 9)
  );
}

function deriveCapturedPieces(st: ChessSceneState): {
  byWhite: string[];
  byBlack: string[];
} {
  if (Array.isArray(st.capturedByWhite) || Array.isArray(st.capturedByBlack)) {
    return {
      byWhite: sortCapturedCodes(st.capturedByWhite ?? []),
      byBlack: sortCapturedCodes(st.capturedByBlack ?? []),
    };
  }
  const startCounts: Record<string, number> = { Q: 1, R: 2, B: 2, N: 2, P: 8 };
  const onBoardW: Record<string, number> = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
  const onBoardB: Record<string, number> = { Q: 0, R: 0, B: 0, N: 0, P: 0 };
  for (const row of st.board ?? []) {
    for (const cell of row ?? []) {
      if (!cell || cell[1] === 'K') continue;
      if (cell[0] === 'w') onBoardW[cell[1]] = (onBoardW[cell[1]] ?? 0) + 1;
      if (cell[0] === 'b') onBoardB[cell[1]] = (onBoardB[cell[1]] ?? 0) + 1;
    }
  }
  const byWhite: string[] = [];
  const byBlack: string[] = [];
  for (const kind of ['Q', 'R', 'B', 'N', 'P']) {
    const missingB = Math.max(0, (startCounts[kind] ?? 0) - (onBoardB[kind] ?? 0));
    const missingW = Math.max(0, (startCounts[kind] ?? 0) - (onBoardW[kind] ?? 0));
    for (let i = 0; i < missingB; i++) byWhite.push(`b${kind}`);
    for (let i = 0; i < missingW; i++) byBlack.push(`w${kind}`);
  }
  return { byWhite, byBlack };
}

const labelTextureCache = new Map<string, THREE.CanvasTexture>();

function createChessLabelTexture(text: string): THREE.CanvasTexture {
  const existing = labelTextureCache.get(text);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#e5c16c';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.cached = true;
  labelTextureCache.set(text, t);
  return t;
}

function createSculptedChessPiece(
  kind: string,
  material: THREE.Material,
  accentMat: THREE.Material,
  feltMat: THREE.Material,
  cleftMat: THREE.Material,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();

  // Deep contact shadow disc grounded flush on square surface
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.003;
  g.add(shadowDisc);

  const baseRadiusMap: Record<string, number> = {
    P: 0.31,
    R: 0.35,
    N: 0.35,
    B: 0.34,
    Q: 0.37,
    K: 0.39,
  };
  const baseR = baseRadiusMap[kind] ?? 0.34;

  // Classic green billiard-felt bottom pad (creates a sharp dark outline around ivory pieces!)
  const feltPad = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 1.03, baseR * 1.05, 0.026, 28),
    feltMat
  );
  feltPad.position.y = 0.013;
  feltPad.castShadow = true;
  g.add(feltPad);

  const buildLathe = (pts: Array<[number, number]>) => {
    const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(vecs, 32);
  };

  if (kind === 'P') {
    const body = new THREE.Mesh(
      buildLathe([
        [0, 0.025],
        [0.31, 0.025],
        [0.31, 0.08],
        [0.25, 0.12],
        [0.27, 0.16],
        [0.19, 0.22],
        [0.11, 0.45],
        [0.19, 0.51],
        [0.1, 0.55],
        [0, 0.55],
      ]),
      material
    );
    body.castShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 24), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.51;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 24, 18), material);
    head.position.y = 0.68;
    head.castShadow = true;
    g.add(body, collar, head);
  } else if (kind === 'R') {
    const body = new THREE.Mesh(
      buildLathe([
        [0, 0.025],
        [0.35, 0.025],
        [0.35, 0.09],
        [0.27, 0.14],
        [0.29, 0.19],
        [0.21, 0.27],
        [0.19, 0.65],
        [0.28, 0.73],
        [0.28, 0.86],
        [0.18, 0.86],
        [0.18, 0.8],
        [0, 0.8],
      ]),
      material
    );
    body.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.024, 10, 26), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.72;
    const parapetFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.03, 20), cleftMat);
    parapetFloor.position.y = 0.815;
    g.add(body, band, parapetFloor);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.13, 0.085), material);
      merlon.position.set(Math.cos(ang) * 0.225, 0.92, Math.sin(ang) * 0.225);
      merlon.rotation.y = -ang;
      merlon.castShadow = true;
      g.add(merlon);
    }
  } else if (kind === 'N') {
    const base = new THREE.Mesh(
      buildLathe([
        [0, 0.025],
        [0.35, 0.025],
        [0.35, 0.09],
        [0.27, 0.15],
        [0.28, 0.2],
        [0.21, 0.28],
        [0, 0.28],
      ]),
      material
    );
    base.castShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 10, 24), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.28;

    // Classic Staunton equine head & arched neck
    const horseShape = new THREE.Shape();
    horseShape.moveTo(-0.17, 0);
    horseShape.quadraticCurveTo(-0.24, 0.34, -0.11, 0.62);
    horseShape.lineTo(-0.04, 0.72);
    horseShape.lineTo(0.06, 0.64);
    horseShape.lineTo(0.25, 0.48);
    horseShape.lineTo(0.21, 0.36);
    horseShape.lineTo(0.05, 0.41);
    horseShape.quadraticCurveTo(0.15, 0.2, 0.14, 0);
    horseShape.closePath();

    const horseGeo = new THREE.ExtrudeGeometry(horseShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.032,
      bevelThickness: 0.032,
    });
    horseGeo.center();
    horseGeo.rotateY(Math.PI / 2);

    const headGroup = new THREE.Group();
    const silhouette = new THREE.Mesh(horseGeo, material);
    silhouette.position.set(0, 0.6, 0.02);
    silhouette.castShadow = true;

    // Distinct left & right horse ears + sculpted mane ridge
    const earGeo = new THREE.ConeGeometry(0.038, 0.13, 6);
    const leftEar = new THREE.Mesh(earGeo, material);
    leftEar.position.set(-0.055, 0.95, -0.04);
    leftEar.rotation.x = -0.18;
    leftEar.castShadow = true;

    const rightEar = new THREE.Mesh(earGeo, material);
    rightEar.position.set(0.055, 0.95, -0.04);
    rightEar.rotation.x = -0.18;
    rightEar.castShadow = true;

    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.44, 0.085), accentMat);
    mane.position.set(0, 0.6, -0.15);
    mane.rotation.x = 0.28;

    // Distinct carved bridle / snout highlight for crisp equine readability
    const snoutBand = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.04, 0.075), accentMat);
    snoutBand.position.set(0, 0.68, 0.18);
    snoutBand.rotation.x = -0.35;

    headGroup.add(silhouette, leftEar, rightEar, mane, snoutBand);
    headGroup.rotation.y = 0.38;
    g.add(base, collar, headGroup);
  } else if (kind === 'B') {
    const body = new THREE.Mesh(
      buildLathe([
        [0, 0.025],
        [0.34, 0.025],
        [0.34, 0.09],
        [0.25, 0.15],
        [0.27, 0.2],
        [0.14, 0.6],
        [0.22, 0.68],
        [0.12, 0.72],
        [0, 0.72],
      ]),
      material
    );
    body.castShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.026, 10, 24), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.7;

    const mitre = new THREE.Mesh(new THREE.SphereGeometry(0.172, 24, 18), material);
    mitre.scale.set(0.92, 1.4, 0.92);
    mitre.position.y = 0.9;
    mitre.castShadow = true;

    // Deep unmistakable diagonal mitre cleft groove
    const cleft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.058, 0.18), cleftMat);
    cleft.position.set(0.05, 0.95, 0.06);
    cleft.rotation.z = -0.68;

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 14), accentMat);
    finial.position.y = 1.15;
    finial.castShadow = true;
    g.add(body, collar, mitre, cleft, finial);
  } else if (kind === 'Q') {
    const body = new THREE.Mesh(
      buildLathe([
        [0, 0.025],
        [0.37, 0.025],
        [0.37, 0.1],
        [0.28, 0.16],
        [0.3, 0.22],
        [0.15, 0.73],
        [0.26, 0.85],
        [0.18, 0.93],
        [0, 0.93],
      ]),
      material
    );
    body.castShadow = true;
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.032, 10, 28), accentMat);
    crownBand.rotation.x = Math.PI / 2;
    crownBand.position.y = 0.93;

    const crownBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.15, 0.04, 24), cleftMat);
    crownBowl.position.y = 0.95;

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 16), material);
    orb.position.y = 1.02;
    orb.castShadow = true;

    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 14), accentMat);
    gem.position.y = 1.17;
    gem.castShadow = true;

    g.add(body, crownBand, crownBowl, orb, gem);

    // 8 coronet points around Queen's crown
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.125, 8), material);
      point.position.set(Math.cos(ang) * 0.185, 1.01, Math.sin(ang) * 0.185);
      point.rotation.z = -Math.cos(ang) * 0.26;
      point.rotation.x = Math.sin(ang) * 0.26;
      point.castShadow = true;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), accentMat);
      tip.position.set(Math.cos(ang) * 0.205, 1.075, Math.sin(ang) * 0.205);
      g.add(point, tip);
    }
  } else {
    const body = new THREE.Mesh(
      buildLathe([
        [0, 0.025],
        [0.39, 0.025],
        [0.39, 0.1],
        [0.29, 0.16],
        [0.31, 0.22],
        [0.16, 0.8],
        [0.28, 0.94],
        [0.21, 1.02],
        [0, 1.02],
      ]),
      material
    );
    body.castShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.032, 10, 28), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.01;

    const crownRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.035, 24), cleftMat);
    crownRecess.position.y = 1.025;

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), material);
    dome.scale.set(1, 0.72, 1);
    dome.position.y = 1.06;
    dome.castShadow = true;

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.27, 0.078), accentMat);
    crossV.position.y = 1.23;
    crossV.castShadow = true;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.078), accentMat);
    crossH.position.y = 1.26;
    crossH.castShadow = true;
    g.add(body, collar, crownRecess, dome, crossV, crossH);
  }

  // Crisp Staunton scale so piece crowns, crosses, and silhouettes read with high definition
  g.scale.set(0.98, 0.9, 0.98);
  return g;
}

export function buildChessScene(
  game: RoomGameState,
  options: {
    selectedSquare: [number, number] | null;
    legalTargets: Array<[number, number]>;
    maxAnisotropy: number;
  }
): GameSceneHandle {
  const group = new THREE.Group();
  const clickables: THREE.Object3D[] = [];

  const st = game.state as unknown as ChessSceneState;
  const board = st.board ?? [];

  const woodTex = createWalnutWoodTexture(options.maxAnisotropy);
  const lightSqTex = createChessSquareTexture('light', options.maxAnisotropy);
  const darkSqTex = createChessSquareTexture('dark', options.maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  const rectShadowTex = createRectShadowTexture();

  const frameMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.4,
    metalness: 0.08,
    envMapIntensity: 0.44,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x190e08,
    roughness: 0.54,
    metalness: 0.08,
  });
  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc9a24b,
    roughness: 0.28,
    metalness: 0.84,
  });

  // Directional soft cast shadow from the raised chess cabinet across the desert desk (y = -0.818)
  const boardCastShadowMat = new THREE.MeshBasicMaterial({
    map: rectShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const boardCastShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(12.6, 12.6),
    boardCastShadowMat
  );
  boardCastShadow.rotation.x = -Math.PI / 2;
  boardCastShadow.position.set(-0.72, -0.818, 0.56);
  group.add(boardCastShadow);

  // Tight ambient occlusion contact shadow grounding the plinth base flush on the desk (y = -0.816)
  const boardAoMat = new THREE.MeshBasicMaterial({
    map: rectShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const boardAoPad = new THREE.Mesh(new THREE.PlaneGeometry(12.1, 12.1), boardAoMat);
  boardAoPad.rotation.x = -Math.PI / 2;
  boardAoPad.position.y = -0.815;
  group.add(boardAoPad);

  // Lower stepped walnut foot plinth resting flush on the mahogany desk (y = -0.82)
  const footPlinth = new THREE.Mesh(
    createRoundedBoxGeometry(9.84, 0.16, 9.84, 0.14, 2),
    plinthMat
  );
  footPlinth.position.y = -0.71;
  footPlinth.castShadow = true;
  footPlinth.receiveShadow = true;
  group.add(footPlinth);

  // Tall dark mahogany tournament cabinet walls giving strong physical height on the desk
  const cabinetBody = new THREE.Mesh(
    new THREE.BoxGeometry(9.26, 0.52, 9.26),
    plinthMat
  );
  cabinetBody.position.y = -0.39;
  cabinetBody.castShadow = true;
  cabinetBody.receiveShadow = true;
  group.add(cabinetBody);

  // Brass waist molding band encircling the cabinet side walls
  const waistBrassBand = new THREE.Mesh(
    new THREE.BoxGeometry(9.4, 0.055, 9.4),
    brassTrimMat
  );
  waistBrassBand.position.y = -0.44;
  group.add(waistBrassBand);

  // Upper beveled walnut frame top
  const frame = new THREE.Mesh(
    createRoundedBoxGeometry(9.44, 0.18, 9.44, 0.18, 3),
    frameMat
  );
  frame.position.y = -0.1;
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  const rim = new THREE.Mesh(new THREE.BoxGeometry(8.18, 0.08, 8.18), brassTrimMat);
  rim.position.y = -0.015;
  group.add(rim);

  // Subtle brass corner brackets on the walnut border
  const cornerPlateGeo = new THREE.BoxGeometry(0.42, 0.02, 0.42);
  for (const cx of [-4.4, 4.4]) {
    for (const cz of [-4.4, 4.4]) {
      const bracket = new THREE.Mesh(cornerPlateGeo, brassTrimMat);
      bracket.position.set(cx, -0.005, cz);
      group.add(bracket);
    }
  }

  const lightSqMat = new THREE.MeshStandardMaterial({
    map: lightSqTex,
    roughness: 0.5,
    metalness: 0.02,
    envMapIntensity: 0.36,
  });
  const darkSqMat = new THREE.MeshStandardMaterial({
    map: darkSqTex,
    roughness: 0.46,
    metalness: 0.04,
    envMapIntensity: 0.42,
  });
  const selectedSqMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0x92400e,
    emissiveIntensity: 0.65,
    roughness: 0.26,
  });
  const lastMoveSqMat = new THREE.MeshStandardMaterial({
    color: 0x8b6f3d,
    emissive: 0x452b09,
    emissiveIntensity: 0.42,
    roughness: 0.36,
  });

  // Warm Luminous Satin Ivory-Gold (White side) & Deep Obsidian Ebony (Black side) for comfortable figure-ground contrast
  const whitePieceMat = new THREE.MeshPhysicalMaterial({
    color: 0xeed9b0,
    roughness: 0.24,
    metalness: 0.16,
    clearcoat: 0.58,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.92,
  });
  const blackPieceMat = new THREE.MeshPhysicalMaterial({
    color: 0x151319,
    roughness: 0.28,
    metalness: 0.14,
    clearcoat: 0.56,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.72,
  });
  const whiteAccentMat = new THREE.MeshStandardMaterial({
    color: 0xb6842c,
    roughness: 0.24,
    metalness: 0.78,
    envMapIntensity: 0.85,
  });
  const blackAccentMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 0.82,
  });
  const feltBaseMat = new THREE.MeshStandardMaterial({
    color: 0x163829,
    roughness: 0.92,
    metalness: 0.0,
  });
  const cleftMat = new THREE.MeshStandardMaterial({
    color: 0x080503,
    roughness: 0.68,
  });

  const legalBeaconGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.055, 24);
  const legalBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const captureRingGeo = new THREE.TorusGeometry(0.38, 0.055, 12, 28);
  const captureRingMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const selectedHaloGeo = new THREE.RingGeometry(0.36, 0.46, 32);
  const selectedHaloMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
  });
  const selectedHalo = new THREE.Mesh(selectedHaloGeo, selectedHaloMat);
  selectedHalo.rotation.x = -Math.PI / 2;
  selectedHalo.position.set(0, 0.058, 0);
  selectedHalo.visible = false;
  group.add(selectedHalo);

  const sqGeo = new THREE.BoxGeometry(1, 0.1, 1);

  const squareMeshes: THREE.Mesh[][] = Array.from({ length: 8 }, () => []);
  const legalDots: THREE.Mesh[][] = Array.from({ length: 8 }, () => []);
  const captureRings: THREE.Mesh[][] = Array.from({ length: 8 }, () => []);
  let activeCheckHalo: THREE.Mesh | null = null;

  // Track short graceful 3D arc slide animation ONLY when a move actually executes
  let slidingPiece: {
    obj: THREE.Group;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    progress: number;
  } | null = null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const x = c - 3.5;
      const z = r - 3.5;
      const sqMesh = new THREE.Mesh(sqGeo, (r + c) % 2 === 0 ? lightSqMat : darkSqMat);
      sqMesh.position.set(x, 0, z);
      sqMesh.receiveShadow = true;
      sqMesh.userData.gameAction = { kind: 'chess_square', r, c };
      group.add(sqMesh);
      clickables.push(sqMesh);
      squareMeshes[r][c] = sqMesh;

      // Pre-allocate static legal move indicators (toggled cleanly via .visible with zero rebuilds!)
      const dot = new THREE.Mesh(legalBeaconGeo, legalBeaconMat);
      dot.position.set(x, 0.075, z);
      dot.visible = false;
      dot.userData.gameAction = { kind: 'chess_square', r, c };
      group.add(dot);
      clickables.push(dot);
      legalDots[r][c] = dot;

      const ring = new THREE.Mesh(captureRingGeo, captureRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.085, z);
      ring.visible = false;
      ring.userData.gameAction = { kind: 'chess_square', r, c };
      group.add(ring);
      clickables.push(ring);
      captureRings[r][c] = ring;

      const pieceCode = board[r]?.[c] ?? null;
      if (pieceCode) {
        const isWhite = pieceCode[0] === 'w';
        const kind = pieceCode[1];
        const pieceGroup = createSculptedChessPiece(
          kind,
          isWhite ? whitePieceMat : blackPieceMat,
          isWhite ? whiteAccentMat : blackAccentMat,
          feltBaseMat,
          cleftMat,
          shadowTex
        );
        pieceGroup.position.set(x, 0.05, z);
        if (!isWhite && kind === 'N') {
          pieceGroup.rotation.y = Math.PI;
        }
        pieceGroup.traverse((child) => {
          child.userData.gameAction = { kind: 'chess_square', r, c };
        });
        group.add(pieceGroup);
        clickables.push(pieceGroup);

        if (st.lastMove && st.lastMove.to[0] === r && st.lastMove.to[1] === c) {
          const fx = st.lastMove.from[1] - 3.5;
          const fz = st.lastMove.from[0] - 3.5;
          slidingPiece = {
            obj: pieceGroup,
            fromPos: new THREE.Vector3(fx, 0.05, fz),
            toPos: new THREE.Vector3(x, 0.05, z),
            progress: 0,
          };
          pieceGroup.position.copy(slidingPiece.fromPos);
        }

        if (kind === 'K' && st.inCheck && st.inCheck === pieceCode[0]) {
          const checkHalo = new THREE.Mesh(
            new THREE.TorusGeometry(0.44, 0.06, 12, 28),
            captureRingMat
          );
          checkHalo.rotation.x = Math.PI / 2;
          checkHalo.position.set(x, 0.095, z);
          group.add(checkHalo);
          activeCheckHalo = checkHalo;
        }
      }
    }
  }

  // Coordinate labels along edges
  const cols = 'ABCDEFGH';
  const labelGeo = new THREE.PlaneGeometry(0.38, 0.38);
  for (let i = 0; i < 8; i++) {
    const colBadge = new THREE.Mesh(
      labelGeo,
      new THREE.MeshBasicMaterial({ map: createChessLabelTexture(cols[i]), transparent: true })
    );
    colBadge.rotation.x = -Math.PI / 2;
    colBadge.position.set(i - 3.5, 0.015, 4.35);
    group.add(colBadge);

    const rowBadge = new THREE.Mesh(
      labelGeo,
      new THREE.MeshBasicMaterial({
        map: createChessLabelTexture(String(8 - i)),
        transparent: true,
      })
    );
    rowBadge.rotation.x = -Math.PI / 2;
    rowBadge.position.set(-4.35, 0.015, i - 3.5);
    group.add(rowBadge);
  }

  // Player seat plaques & felt-lined capture trays resting cleanly on the dark mahogany desk (y = -0.82)
  const whitePlayer = game.players.find((p) => p.color === 'white') ?? game.players[0];
  const blackPlayer = game.players.find((p) => p.color === 'black') ?? game.players[1];
  const plateGeo = new THREE.PlaneGeometry(2.32, 0.52);
  const plaqueBaseGeo = new THREE.BoxGeometry(2.44, 0.06, 0.62);
  const trayWoodGeo = new THREE.BoxGeometry(3.08, 0.06, 0.66);
  const trayFeltGeo = new THREE.BoxGeometry(2.92, 0.014, 0.52);

  const { byWhite, byBlack } = deriveCapturedPieces(st);

  const deskAccessoryShadowMat = new THREE.MeshBasicMaterial({
    map: rectShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const plaqueShadowGeo = new THREE.PlaneGeometry(3.15, 0.96);
  const trayShadowGeo = new THREE.PlaneGeometry(3.9, 1.02);

  const renderCapturedDeskLineup = (
    zPos: number,
    capturedCodes: string[],
    facingSign: 1 | -1
  ) => {
    // Left & right felt-lined walnut capture rails flanking the player's name plaque
    for (const sideX of [-3.04, 3.04]) {
      const trayShadow = new THREE.Mesh(trayShadowGeo, deskAccessoryShadowMat);
      trayShadow.rotation.x = -Math.PI / 2;
      trayShadow.position.set(sideX - 0.08, -0.816, zPos + 0.06);
      group.add(trayShadow);

      const trayWood = new THREE.Mesh(trayWoodGeo, plinthMat);
      trayWood.position.set(sideX, -0.79, zPos);
      trayWood.castShadow = true;
      trayWood.receiveShadow = true;
      group.add(trayWood);

      const trayFelt = new THREE.Mesh(trayFeltGeo, feltBaseMat);
      trayFelt.position.set(sideX, -0.753, zPos);
      trayFelt.receiveShadow = true;
      group.add(trayFelt);
    }

    // 16 neatly spaced slots fanning outward from center plaque across both wings
    const rightWingSlots = Array.from({ length: 8 }, (_, i) => 1.72 + i * 0.375);
    const leftWingSlots = Array.from({ length: 8 }, (_, i) => -1.72 - i * 0.375);
    const orderedSlots = [...rightWingSlots, ...leftWingSlots];

    capturedCodes.slice(0, orderedSlots.length).forEach((code, idx) => {
      const isWhitePiece = code[0] === 'w';
      const kind = code[1];
      const miniPiece = createSculptedChessPiece(
        kind,
        isWhitePiece ? whitePieceMat : blackPieceMat,
        isWhitePiece ? whiteAccentMat : blackAccentMat,
        feltBaseMat,
        cleftMat,
        shadowTex
      );
      miniPiece.scale.set(0.58, 0.54, 0.58);
      miniPiece.position.set(orderedSlots[idx], -0.745, zPos);
      if (kind === 'N') {
        miniPiece.rotation.y = facingSign === 1 ? 0 : Math.PI;
      }
      group.add(miniPiece);
    });
  };

  if (whitePlayer) {
    const isTurn = game.currentTurnUid === whitePlayer.uid && game.status === 'playing';
    const plaqueShadow = new THREE.Mesh(plaqueShadowGeo, deskAccessoryShadowMat);
    plaqueShadow.rotation.x = -Math.PI / 2;
    plaqueShadow.position.set(-0.08, -0.816, 5.36);
    group.add(plaqueShadow);

    const plaqueBase = new THREE.Mesh(plaqueBaseGeo, plinthMat);
    plaqueBase.position.set(0, -0.79, 5.3);
    plaqueBase.castShadow = true;
    plaqueBase.receiveShadow = true;
    group.add(plaqueBase);

    const plate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshBasicMaterial({
        map: createNameplateTexture(
          whitePlayer.displayName,
          isTurn ? 'الأبيض · دوره' : 'القطع البيضاء',
          '#fbbf24',
          isTurn,
          options.maxAnisotropy
        ),
        transparent: true,
      })
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(0, -0.755, 5.3);
    group.add(plate);
  }
  if (blackPlayer) {
    const isTurn = game.currentTurnUid === blackPlayer.uid && game.status === 'playing';
    const plaqueShadow = new THREE.Mesh(plaqueShadowGeo, deskAccessoryShadowMat);
    plaqueShadow.rotation.x = -Math.PI / 2;
    plaqueShadow.position.set(-0.08, -0.816, -5.24);
    group.add(plaqueShadow);

    const plaqueBase = new THREE.Mesh(plaqueBaseGeo, plinthMat);
    plaqueBase.position.set(0, -0.79, -5.3);
    plaqueBase.castShadow = true;
    plaqueBase.receiveShadow = true;
    group.add(plaqueBase);

    const plate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshBasicMaterial({
        map: createNameplateTexture(
          blackPlayer.displayName,
          isTurn ? 'الأسود · دوره' : 'القطع السوداء',
          '#c9a24b',
          isTurn,
          options.maxAnisotropy
        ),
        transparent: true,
      })
    );
    plate.rotation.x = -Math.PI / 2;
    plate.rotation.z = Math.PI;
    plate.position.set(0, -0.755, -5.3);
    group.add(plate);
  }
  renderCapturedDeskLineup(5.3, byWhite, 1);
  renderCapturedDeskLineup(-5.3, byBlack, -1);

  const applySelection = (
    selectedSquare: [number, number] | null,
    legalTargets: Array<[number, number]>
  ) => {
    const legalSet = new Set(legalTargets.map(([r, c]) => `${r},${c}`));
    if (selectedSquare) {
      selectedHalo.position.set(selectedSquare[1] - 3.5, 0.058, selectedSquare[0] - 3.5);
      selectedHalo.visible = true;
    } else {
      selectedHalo.visible = false;
    }

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const isSelected = selectedSquare?.[0] === r && selectedSquare?.[1] === c;
        const isLastMove =
          st.lastMove &&
          ((st.lastMove.from[0] === r && st.lastMove.from[1] === c) ||
            (st.lastMove.to[0] === r && st.lastMove.to[1] === c));
        const isLight = (r + c) % 2 === 0;

        squareMeshes[r][c].material = isSelected
          ? selectedSqMat
          : isLastMove
            ? lastMoveSqMat
            : isLight
              ? lightSqMat
              : darkSqMat;

        const pieceCode = board[r]?.[c] ?? null;
        const isLegal = legalSet.has(`${r},${c}`);
        legalDots[r][c].visible = isLegal && !pieceCode;
        captureRings[r][c].visible = isLegal && Boolean(pieceCode);
      }
    }
  };

  applySelection(options.selectedSquare, options.legalTargets);

  return {
    group,
    clickables,
    updateSelection: (payload) => {
      applySelection(
        payload.selectedChessSquare ?? null,
        payload.chessLegalTargets ?? []
      );
    },
    update: (dt, elapsed) => {
      if (slidingPiece && slidingPiece.progress < 1) {
        slidingPiece.progress = Math.min(1, slidingPiece.progress + dt * 4.8);
        const t = 1 - Math.pow(1 - slidingPiece.progress, 3);
        slidingPiece.obj.position.lerpVectors(slidingPiece.fromPos, slidingPiece.toPos, t);
        slidingPiece.obj.position.y = 0.05 + Math.sin(t * Math.PI) * 0.24;
        if (slidingPiece.progress >= 1) {
          slidingPiece.obj.position.copy(slidingPiece.toPos);
          slidingPiece = null;
        }
      }

      if (selectedHalo.visible) {
        const pulse = 1 + Math.sin(elapsed * 4.5) * 0.06;
        selectedHalo.scale.set(pulse, pulse, 1);
      }

      if (activeCheckHalo) {
        const cp = 1 + Math.sin(elapsed * 6.5) * 0.09;
        activeCheckHalo.scale.set(cp, cp, 1);
      }

      const beaconScale = 1 + Math.sin(elapsed * 3.8) * 0.1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (legalDots[r][c].visible) {
            legalDots[r][c].scale.set(beaconScale, 1, beaconScale);
          }
          if (captureRings[r][c].visible) {
            captureRings[r][c].scale.set(beaconScale, beaconScale, 1);
          }
        }
      }
    },
  };
}
