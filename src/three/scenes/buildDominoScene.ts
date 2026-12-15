import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createDominoFaceTexture,
  createFeltTexture,
  createNameplateTexture,
  createRoundedBoxGeometry,
  createWalnutWoodTexture,
} from '../proceduralAssets';
import type { GameSceneHandle } from './buildChessScene';

interface DominoTileItem {
  id: string;
  a: number;
  b: number;
}

interface DominoPlaced {
  id: string;
  a: number;
  b: number;
  leftVal: number;
  rightVal: number;
  ownerUid: string;
}

interface DominoSceneState {
  chain: DominoPlaced[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyardCount?: number;
  handCounts?: Record<string, number>;
}

function buildDominoTileMesh(
  leftVal: number,
  rightVal: number,
  faceUp: boolean,
  maxAnisotropy: number,
  isDouble: boolean,
  highlightGold = false
): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = createRoundedBoxGeometry(
    faceUp && isDouble ? 0.62 : 1.15,
    0.16,
    faceUp && isDouble ? 1.15 : 0.62,
    0.05,
    2
  );
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: faceUp ? 0xf6f0e1 : 0x1e293b,
    emissive: highlightGold ? 0x78350f : 0x000000,
    emissiveIntensity: highlightGold ? 0.35 : 0,
    roughness: 0.24,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, ivoryMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  if (faceUp) {
    const faceTex = createDominoFaceTexture(leftVal, rightVal, maxAnisotropy);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.28,
      metalness: 0.05,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.54), faceMat);
    facePlane.rotation.x = -Math.PI / 2;
    if (isDouble) {
      facePlane.rotation.z = Math.PI / 2;
    }
    facePlane.position.y = 0.095;
    g.add(facePlane);
  } else {
    const backTrim = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.35, metalness: 0.78 })
    );
    backTrim.rotation.x = -Math.PI / 2;
    backTrim.position.y = 0.092;
    g.add(backTrim);
  }

  return g;
}

export function buildDominoScene(
  game: RoomGameState,
  viewerUid: string,
  options: {
    selectedTile: DominoTileItem | null;
    canPlayLeft: boolean;
    canPlayRight: boolean;
    maxAnisotropy: number;
  }
): GameSceneHandle {
  const group = new THREE.Group();
  const clickables: THREE.Object3D[] = [];
  const pulsingPads: THREE.Mesh[] = [];

  const st = game.state as unknown as DominoSceneState;
  const chain = st.chain ?? [];

  const woodTex = createWalnutWoodTexture(options.maxAnisotropy);
  const feltTex = createFeltTexture('#0c4a38', '#14694f', options.maxAnisotropy);

  // Expanded luxury walnut & baize table so long chains + drop pads never clip off edges
  const rim = new THREE.Mesh(
    createRoundedBoxGeometry(14.0, 0.46, 9.4, 0.4, 3),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.42, metalness: 0.14 })
  );
  rim.position.y = -0.28;
  rim.receiveShadow = true;
  group.add(rim);

  const felt = new THREE.Mesh(
    createRoundedBoxGeometry(12.8, 0.14, 8.2, 0.24, 3),
    new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.85, metalness: 0.02 })
  );
  felt.position.y = -0.05;
  felt.receiveShadow = true;
  group.add(felt);

  // Layout chain cleanly in serpentine rows centered on table
  const tileCoords: Array<{ x: number; z: number; rotY: number; tile: DominoPlaced }> = [];
  const maxPerRow = 7;
  const spacingX = 1.24;
  const spacingZ = 1.48;
  const total = chain.length;
  const rowsCount = Math.max(1, Math.ceil(total / maxPerRow));
  const startZ = -((rowsCount - 1) * spacingZ) / 2;

  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / maxPerRow);
    const colInRow = i % maxPerRow;
    const countInThisRow = Math.min(maxPerRow, total - row * maxPerRow);
    const reversed = row % 2 === 1;
    const visualCol = reversed ? countInThisRow - 1 - colInRow : colInRow;
    const rowWidth = (countInThisRow - 1) * spacingX;
    const x = -rowWidth / 2 + visualCol * spacingX;
    const z = startZ + row * spacingZ;
    tileCoords.push({
      x,
      z,
      rotY: reversed ? Math.PI : 0,
      tile: chain[i],
    });
  }

  let newestTileMesh: THREE.Group | null = null;
  tileCoords.forEach((item, idx) => {
    const isDouble = item.tile.leftVal === item.tile.rightVal;
    const isLatest = idx === tileCoords.length - 1;
    const mesh = buildDominoTileMesh(
      item.tile.leftVal,
      item.tile.rightVal,
      true,
      options.maxAnisotropy,
      isDouble,
      isLatest
    );
    mesh.position.set(item.x, isLatest ? 0.35 : 0.1, item.z);
    if (!isDouble) {
      mesh.rotation.y = item.rotY;
    }
    group.add(mesh);
    if (isLatest) newestTileMesh = mesh;
  });

  // Pre-create drop pads & toggle visibility in-place (zero rebuilds when selecting a tile!)
  const padGeo = createRoundedBoxGeometry(1.22, 0.08, 0.72, 0.08, 2);
  const activePadMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.8,
    roughness: 0.25,
    transparent: true,
    opacity: 0.92,
  });

  let centerPad: THREE.Mesh | null = null;
  let leftPad: THREE.Mesh | null = null;
  let rightPad: THREE.Mesh | null = null;

  if (chain.length === 0) {
    centerPad = new THREE.Mesh(padGeo, activePadMat);
    centerPad.position.set(0, 0.06, 0);
    centerPad.userData.gameAction = { kind: 'domino_side', side: 'right' };
    group.add(centerPad);
    clickables.push(centerPad);
    pulsingPads.push(centerPad);
  } else {
    const first = tileCoords[0];
    const last = tileCoords[tileCoords.length - 1];
    const lastRow = Math.floor((total - 1) / maxPerRow);
    const dir = lastRow % 2 === 1 ? -1 : 1;

    leftPad = new THREE.Mesh(padGeo, activePadMat);
    leftPad.position.set(first.x - 1.28, 0.07, first.z);
    leftPad.userData.gameAction = { kind: 'domino_side', side: 'left' };
    group.add(leftPad);
    clickables.push(leftPad);
    pulsingPads.push(leftPad);

    rightPad = new THREE.Mesh(padGeo, activePadMat);
    rightPad.position.set(last.x + 1.28 * dir, 0.07, last.z);
    rightPad.userData.gameAction = { kind: 'domino_side', side: 'right' };
    group.add(rightPad);
    clickables.push(rightPad);
    pulsingPads.push(rightPad);
  }

  // Boneyard stack (clickable to draw)
  const boneyardCount = st.boneyardCount ?? 0;
  if (boneyardCount > 0) {
    const stackGroup = new THREE.Group();
    const layers = Math.min(boneyardCount, 7);
    for (let i = 0; i < layers; i++) {
      const tile = buildDominoTileMesh(0, 0, false, options.maxAnisotropy, false);
      tile.position.set((i % 2) * 0.04, 0.08 + i * 0.16, 0);
      tile.rotation.y = i * 0.08 - 0.18;
      tile.traverse((c) => {
        c.userData.gameAction = { kind: 'domino_draw' };
      });
      stackGroup.add(tile);
    }
    stackGroup.position.set(-5.35, 0, -2.95);
    group.add(stackGroup);
    clickables.push(stackGroup);
  }

  // Opponent concealed racks + nameplates along rim
  const opponents = game.players.filter((p) => p.uid !== viewerUid);
  const rackSpots: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: -3.45, rotY: 0 },
    { x: -5.45, z: 0.4, rotY: Math.PI / 2 },
    { x: 5.45, z: 0.4, rotY: -Math.PI / 2 },
  ];
  const plateGeo = new THREE.PlaneGeometry(2.3, 0.56);

  opponents.slice(0, 3).forEach((opp, idx) => {
    const count = st.handCounts?.[opp.uid] ?? 0;
    const spot = rackSpots[idx];
    const rack = new THREE.Group();
    for (let i = 0; i < Math.min(count, 9); i++) {
      const hidden = buildDominoTileMesh(0, 0, false, options.maxAnisotropy, false);
      hidden.rotation.x = Math.PI / 2.25;
      hidden.rotation.z = Math.PI / 2;
      hidden.position.set((i - (Math.min(count, 9) - 1) / 2) * 0.6, 0.42, 0);
      rack.add(hidden);
    }
    const isTurn = opp.uid === game.currentTurnUid && game.status === 'playing';
    const plate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshBasicMaterial({
        map: createNameplateTexture(
          opp.displayName,
          `${count} قطع`,
          '#34d399',
          isTurn,
          options.maxAnisotropy
        ),
        transparent: true,
      })
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(0, 0.06, 0.92);
    rack.add(plate);

    rack.position.set(spot.x, 0, spot.z);
    rack.rotation.y = spot.rotY;
    group.add(rack);
  });

  const applySelection = (canLeft: boolean, canRight: boolean) => {
    if (centerPad) centerPad.visible = canLeft || canRight;
    if (leftPad) leftPad.visible = canLeft;
    if (rightPad) rightPad.visible = canRight;
  };
  applySelection(options.canPlayLeft, options.canPlayRight);

  let dropProgress = 0;

  return {
    group,
    clickables,
    updateSelection: (payload) => {
      applySelection(Boolean(payload.dominoCanPlayLeft), Boolean(payload.dominoCanPlayRight));
    },
    update: (dt, elapsed) => {
      if (newestTileMesh && dropProgress < 1) {
        dropProgress = Math.min(1, dropProgress + dt * 5);
        const ease = 1 - Math.pow(1 - dropProgress, 3);
        newestTileMesh.position.y = 0.35 - ease * 0.25;
      }
      const s = 1 + Math.sin(elapsed * 4.5) * 0.07;
      for (const pad of pulsingPads) {
        if (pad.visible) {
          pad.scale.set(s, 1, s);
        }
      }
    },
  };
}
