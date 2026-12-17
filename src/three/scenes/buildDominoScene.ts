import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createDominoFaceTexture,
  createFeltTexture,
  createNameplateTexture,
  createRectShadowTexture,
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
    faceUp && isDouble ? 0.64 : 1.18,
    0.18,
    faceUp && isDouble ? 1.18 : 0.64,
    0.055,
    2
  );
  const ivoryMat = new THREE.MeshPhysicalMaterial({
    color: faceUp ? 0xf7f1e3 : 0x1e293b,
    emissive: highlightGold ? 0x92400e : 0x000000,
    emissiveIntensity: highlightGold ? 0.34 : 0,
    roughness: 0.18,
    metalness: 0.08,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
  });
  const body = new THREE.Mesh(bodyGeo, ivoryMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  if (faceUp) {
    const faceTex = createDominoFaceTexture(leftVal, rightVal, maxAnisotropy);
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: faceTex,
      roughness: 0.2,
      metalness: 0.05,
      clearcoat: 0.55,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.56), faceMat);
    facePlane.rotation.x = -Math.PI / 2;
    if (isDouble) {
      facePlane.rotation.z = Math.PI / 2;
    }
    facePlane.position.y = 0.098;
    g.add(facePlane);

    // Tactile inset brass center spinner rivet
    const spinner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.04, 0.016, 16),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.22, metalness: 0.88 })
    );
    spinner.position.y = 0.101;
    g.add(spinner);
  } else {
    const backTrim = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.82 })
    );
    backTrim.rotation.x = -Math.PI / 2;
    backTrim.position.y = 0.098;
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
  const pulsingPads: THREE.Group[] = [];

  const st = game.state as unknown as DominoSceneState;
  const chain = st.chain ?? [];

  const woodTex = createWalnutWoodTexture(options.maxAnisotropy);
  const feltTex = createFeltTexture('#0c4a38', '#167054', options.maxAnisotropy);
  const rectShadowTex = createRectShadowTexture();

  // Soft cast shadow grounding the table onto the lounge surface
  const tableShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(16.6, 12.0),
    new THREE.MeshBasicMaterial({
      map: rectShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.set(-0.2, -0.445, 0.25);
  group.add(tableShadow);

  const walnutMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.36,
    metalness: 0.14,
    envMapIntensity: 0.5,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.24,
    metalness: 0.86,
  });

  // Luxury walnut cabinet & brass corner brackets framing the emerald baize
  const rim = new THREE.Mesh(createRoundedBoxGeometry(14.2, 0.44, 9.6, 0.42, 3), walnutMat);
  rim.position.y = -0.26;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  const brassInnerBezel = new THREE.Mesh(
    createRoundedBoxGeometry(13.08, 0.16, 8.48, 0.28, 3),
    brassMat
  );
  brassInnerBezel.position.y = -0.055;
  group.add(brassInnerBezel);

  for (const cx of [-6.65, 6.65]) {
    for (const cz of [-4.35, 4.35]) {
      const bracket = new THREE.Mesh(createRoundedBoxGeometry(0.54, 0.06, 0.54, 0.06, 2), brassMat);
      bracket.position.set(cx, -0.02, cz);
      group.add(bracket);
    }
  }

  const felt = new THREE.Mesh(
    createRoundedBoxGeometry(12.82, 0.14, 8.22, 0.24, 3),
    new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.84, metalness: 0.02 })
  );
  felt.position.y = -0.035;
  felt.receiveShadow = true;
  group.add(felt);

  // Subtle gold center diamond inlay on felt when table is empty
  if (chain.length === 0) {
    const centerDiamond = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.78, 4),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      })
    );
    centerDiamond.rotation.x = -Math.PI / 2;
    centerDiamond.position.y = 0.04;
    group.add(centerDiamond);
  }

  // Layout chain cleanly in serpentine rows centered on table
  const tileCoords: Array<{ x: number; z: number; rotY: number; tile: DominoPlaced }> = [];
  const maxPerRow = 7;
  const spacingX = 1.26;
  const spacingZ = 1.5;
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
    mesh.position.set(item.x, isLatest ? 0.56 : 0.115, item.z);
    if (!isDouble) {
      mesh.rotation.y = item.rotY;
    }
    group.add(mesh);
    if (isLatest) newestTileMesh = mesh;
  });

  // Glowing dual-ring placement pads (toggled in-place without rebuilding)
  const buildDropPad = (side: 'left' | 'right', x: number, z: number): THREE.Group => {
    const padGroup = new THREE.Group();
    const padMesh = new THREE.Mesh(
      createRoundedBoxGeometry(1.24, 0.075, 0.72, 0.08, 2),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        transparent: true,
        opacity: 0.86,
      })
    );
    const haloRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.045;
    padGroup.add(padMesh, haloRing);
    padGroup.position.set(x, 0.07, z);
    padGroup.traverse((child) => {
      child.userData.gameAction = { kind: 'domino_side', side };
    });
    group.add(padGroup);
    clickables.push(padGroup);
    pulsingPads.push(padGroup);
    return padGroup;
  };

  let centerPad: THREE.Group | null = null;
  let leftPad: THREE.Group | null = null;
  let rightPad: THREE.Group | null = null;

  if (chain.length === 0) {
    centerPad = buildDropPad('right', 0, 0);
  } else {
    const first = tileCoords[0];
    const last = tileCoords[tileCoords.length - 1];
    const lastRow = Math.floor((total - 1) / maxPerRow);
    const dir = lastRow % 2 === 1 ? -1 : 1;
    leftPad = buildDropPad('left', first.x - 1.3, first.z);
    rightPad = buildDropPad('right', last.x + 1.3 * dir, last.z);
  }

  // Boneyard wooden tray & stack (clickable to draw)
  const boneyardCount = st.boneyardCount ?? 0;
  if (boneyardCount > 0) {
    const stackGroup = new THREE.Group();
    const tray = new THREE.Mesh(createRoundedBoxGeometry(1.5, 0.07, 1.0, 0.08, 2), walnutMat);
    tray.position.y = 0.05;
    tray.receiveShadow = true;
    stackGroup.add(tray);

    const layers = Math.min(boneyardCount, 7);
    for (let i = 0; i < layers; i++) {
      const tile = buildDominoTileMesh(0, 0, false, options.maxAnisotropy, false);
      tile.position.set((i % 2) * 0.035, 0.14 + i * 0.175, 0);
      tile.rotation.y = i * 0.07 - 0.16;
      tile.traverse((c) => {
        c.userData.gameAction = { kind: 'domino_draw' };
      });
      stackGroup.add(tile);
    }
    stackGroup.position.set(-5.35, 0, -2.95);
    group.add(stackGroup);
    clickables.push(stackGroup);
  }

  // Opponent concealed wooden racks + illuminated brass nameplates along rim
  const opponents = game.players.filter((p) => p.uid !== viewerUid);
  const rackSpots: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: -3.45, rotY: 0 },
    { x: -5.45, z: 0.4, rotY: Math.PI / 2 },
    { x: 5.45, z: 0.4, rotY: -Math.PI / 2 },
  ];
  const plateGeo = new THREE.PlaneGeometry(2.35, 0.56);

  opponents.slice(0, 3).forEach((opp, idx) => {
    const count = st.handCounts?.[opp.uid] ?? 0;
    const spot = rackSpots[idx];
    const rack = new THREE.Group();
    const visibleTiles = Math.min(count, 9);

    // Sculpted walnut rack base holding concealed opponent dominoes
    const rackLength = Math.max(2.6, visibleTiles * 0.62 + 0.4);
    const rackBase = new THREE.Mesh(
      createRoundedBoxGeometry(rackLength, 0.14, 0.46, 0.05, 2),
      walnutMat
    );
    rackBase.position.set(0, 0.09, 0);
    rackBase.castShadow = true;
    rackBase.receiveShadow = true;
    rack.add(rackBase);

    const rackTrim = new THREE.Mesh(
      new THREE.BoxGeometry(rackLength - 0.18, 0.025, 0.04),
      brassMat
    );
    rackTrim.position.set(0, 0.165, 0.19);
    rack.add(rackTrim);

    for (let i = 0; i < visibleTiles; i++) {
      const hidden = buildDominoTileMesh(0, 0, false, options.maxAnisotropy, false);
      hidden.rotation.x = Math.PI / 2.3;
      hidden.rotation.z = Math.PI / 2;
      hidden.position.set((i - (visibleTiles - 1) / 2) * 0.61, 0.46, 0);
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
    plate.position.set(0, 0.065, 0.88);
    rack.add(plate);

    rack.position.set(spot.x, 0, spot.z);
    rack.rotation.y = spot.rotY;
    group.add(rack);
  });

  const applySelection = (canLeft: boolean, canRight: boolean) => {
    const setVisible = (obj: THREE.Group | null, vis: boolean) => {
      if (!obj) return;
      obj.visible = vis;
      obj.traverse((c) => {
        c.visible = vis;
      });
    };
    setVisible(centerPad, canLeft || canRight);
    setVisible(leftPad, canLeft);
    setVisible(rightPad, canRight);
  };
  applySelection(options.canPlayLeft, options.canPlayRight);

  let dropVelocityDone = false;

  return {
    group,
    clickables,
    updateSelection: (payload) => {
      applySelection(Boolean(payload.dominoCanPlayLeft), Boolean(payload.dominoCanPlayRight));
    },
    update: (dt, elapsed) => {
      if (newestTileMesh && !dropVelocityDone) {
        newestTileMesh.position.y = THREE.MathUtils.damp(newestTileMesh.position.y, 0.115, 13, dt);
        if (Math.abs(newestTileMesh.position.y - 0.115) < 0.004) {
          newestTileMesh.position.y = 0.115;
          dropVelocityDone = true;
        }
      }
      const s = 1 + Math.sin(elapsed * 4.5) * 0.075;
      for (const pad of pulsingPads) {
        if (pad.visible) {
          pad.scale.set(s, 1, s);
        }
      }
    },
  };
}
