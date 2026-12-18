import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createDominoDropGuideTexture,
  createDominoFaceTexture,
  createFeltTexture,
  createNameplateTexture,
  createRectShadowTexture,
  createRoundedBoxGeometry,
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
    0.19,
    faceUp && isDouble ? 1.18 : 0.64,
    0.06,
    2
  );
  const ivoryMat = new THREE.MeshPhysicalMaterial({
    color: faceUp ? 0xf8f0dc : 0x2a1154,
    emissive: highlightGold ? 0xb45309 : 0x000000,
    emissiveIntensity: highlightGold ? 0.36 : 0,
    roughness: faceUp ? 0.16 : 0.3,
    metalness: faceUp ? 0.06 : 0.22,
    clearcoat: 0.72,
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
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.58,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.56), faceMat);
    facePlane.rotation.x = -Math.PI / 2;
    if (isDouble) {
      facePlane.rotation.z = Math.PI / 2;
    }
    facePlane.position.y = 0.104;
    g.add(facePlane);

    // Tactile gleaming 3D gold center brass rivet
    const spinner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.02, 18),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.9 })
    );
    spinner.position.y = 0.108;
    g.add(spinner);

    if (highlightGold) {
      const glowHalo = new THREE.Mesh(
        new THREE.PlaneGeometry(isDouble ? 0.86 : 1.4, isDouble ? 1.4 : 0.86),
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        })
      );
      glowHalo.rotation.x = -Math.PI / 2;
      glowHalo.position.y = -0.06;
      g.add(glowHalo);
    }
  } else {
    const backTrim = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.26, metalness: 0.84 })
    );
    backTrim.rotation.x = -Math.PI / 2;
    backTrim.position.y = 0.104;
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

  const feltTex = createFeltTexture('#2d105e', '#451a86', options.maxAnisotropy);
  const rectShadowTex = createRectShadowTexture();

  // Soft square shadow grounding the gold-framed purple table
  const tableShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(13.8, 13.8),
    new THREE.MeshBasicMaterial({
      map: rectShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.set(0, -0.445, 0.15);
  group.add(tableShadow);

  const goldFrameMat = new THREE.MeshStandardMaterial({
    color: 0xd4a537,
    roughness: 0.24,
    metalness: 0.86,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x7c5316,
    roughness: 0.34,
    metalness: 0.78,
  });
  const darkPurpleRimMat = new THREE.MeshStandardMaterial({
    color: 0x240b49,
    roughness: 0.48,
    metalness: 0.25,
  });

  // Square ornate gold outer cabinet + inner dark-purple trim + carved corner medallions
  const outerGoldCabinet = new THREE.Mesh(
    createRoundedBoxGeometry(11.15, 0.44, 11.15, 0.44, 3),
    goldFrameMat
  );
  outerGoldCabinet.position.y = -0.25;
  outerGoldCabinet.castShadow = true;
  outerGoldCabinet.receiveShadow = true;
  group.add(outerGoldCabinet);

  const innerTrimRim = new THREE.Mesh(
    createRoundedBoxGeometry(10.22, 0.18, 10.22, 0.32, 3),
    darkPurpleRimMat
  );
  innerTrimRim.position.y = -0.055;
  group.add(innerTrimRim);

  const goldInnerFillet = new THREE.Mesh(
    createRoundedBoxGeometry(9.96, 0.15, 9.96, 0.28, 3),
    darkBronzeMat
  );
  goldInnerFillet.position.y = -0.035;
  group.add(goldInnerFillet);

  // Ornate carved golden corner brackets & stud medallions
  for (const cx of [-5.15, 5.15]) {
    for (const cz of [-5.15, 5.15]) {
      const cornerPlate = new THREE.Mesh(
        createRoundedBoxGeometry(0.84, 0.1, 0.84, 0.14, 2),
        goldFrameMat
      );
      cornerPlate.position.set(cx, 0.0, cz);
      group.add(cornerPlate);

      const cornerGem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 0.06, 16),
        goldFrameMat
      );
      cornerGem.position.set(cx * 0.96, 0.06, cz * 0.96);
      group.add(cornerGem);
    }
  }

  // Royal purple velvet baize surface
  const felt = new THREE.Mesh(
    createRoundedBoxGeometry(9.72, 0.14, 9.72, 0.24, 3),
    new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.85, metalness: 0.03 })
  );
  felt.position.y = -0.01;
  felt.receiveShadow = true;
  group.add(felt);

  // Subtle gold center diamond inlay when table is empty
  if (chain.length === 0) {
    const centerDiamond = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.93, 4),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      })
    );
    centerDiamond.rotation.x = -Math.PI / 2;
    centerDiamond.position.y = 0.068;
    group.add(centerDiamond);
  }

  // Layout chain cleanly inside square purple velvet board
  const tileCoords: Array<{ x: number; z: number; rotY: number; tile: DominoPlaced }> = [];
  const maxPerRow = 5;
  const spacingX = 1.32;
  const spacingZ = 1.54;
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
    mesh.position.set(item.x, isLatest ? 0.56 : 0.145, item.z);
    if (!isDouble) {
      mesh.rotation.y = item.rotY;
    }
    group.add(mesh);
    if (isLatest) newestTileMesh = mesh;
  });

  // Helper to build dashed golden guide pad + connecting dashed golden trail
  const buildGuidePad = (
    side: 'left' | 'right',
    x: number,
    z: number,
    anchorX: number,
    anchorZ: number,
    pipVal: number | null,
    activePad: boolean
  ): THREE.Group => {
    const padGroup = new THREE.Group();

    const guideTex = createDominoDropGuideTexture(pipVal, activePad, options.maxAnisotropy);
    const guidePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.84),
      new THREE.MeshBasicMaterial({
        map: guideTex,
        transparent: true,
        depthWrite: false,
        opacity: activePad ? 1 : 0.72,
      })
    );
    guidePlane.rotation.x = -Math.PI / 2;
    guidePlane.position.y = 0.085;
    padGroup.add(guidePlane);

    // Subtle dashed connector dashes between chain tip and target guide
    const dx = x - anchorX;
    const dz = z - anchorZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.35) {
      const steps = 3;
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        const dot = new THREE.Mesh(
          new THREE.PlaneGeometry(0.11, 0.06),
          new THREE.MeshBasicMaterial({
            color: activePad ? 0xfef08a : 0xfbbf24,
            transparent: true,
            opacity: activePad ? 0.9 : 0.55,
            depthWrite: false,
          })
        );
        dot.rotation.x = -Math.PI / 2;
        dot.rotation.z = Math.atan2(-dz, dx);
        dot.position.set(
          (anchorX - x) * (1 - t) * 0.55,
          0.08,
          (anchorZ - z) * (1 - t) * 0.55
        );
        padGroup.add(dot);
      }
    }

    padGroup.position.set(x, 0, z);

    if (activePad) {
      padGroup.traverse((child) => {
        child.userData.gameAction = { kind: 'domino_side', side };
      });
      clickables.push(padGroup);
      pulsingPads.push(padGroup);
    }

    group.add(padGroup);
    return padGroup;
  };

  let centerPad: THREE.Group | null = null;
  let leftPad: THREE.Group | null = null;
  let rightPad: THREE.Group | null = null;
  let leftPassiveGuide: THREE.Group | null = null;
  let rightPassiveGuide: THREE.Group | null = null;

  if (chain.length === 0) {
    centerPad = buildGuidePad('right', 0, 0, 0, 0, null, true);
  } else {
    const first = tileCoords[0];
    const last = tileCoords[tileCoords.length - 1];
    const lastRow = Math.floor((total - 1) / maxPerRow);
    const dir = lastRow % 2 === 1 ? -1 : 1;

    const leftX = Math.max(-4.05, first.x - 1.38);
    const rightX = Math.max(-4.05, Math.min(4.05, last.x + 1.38 * dir));

    leftPassiveGuide = buildGuidePad('left', leftX, first.z, first.x, first.z, st.leftEnd ?? null, false);
    rightPassiveGuide = buildGuidePad('right', rightX, last.z, last.x, last.z, st.rightEnd ?? null, false);

    leftPad = buildGuidePad('left', leftX, first.z, first.x, first.z, st.leftEnd ?? null, true);
    rightPad = buildGuidePad('right', rightX, last.z, last.x, last.z, st.rightEnd ?? null, true);
  }

  // Boneyard stack in top-left corner of purple table (clickable to draw)
  const boneyardCount = st.boneyardCount ?? 0;
  if (boneyardCount > 0) {
    const stackGroup = new THREE.Group();
    const tray = new THREE.Mesh(
      createRoundedBoxGeometry(1.48, 0.08, 0.98, 0.09, 2),
      darkPurpleRimMat
    );
    tray.position.y = 0.08;
    tray.receiveShadow = true;
    stackGroup.add(tray);

    const layers = Math.min(boneyardCount, 6);
    for (let i = 0; i < layers; i++) {
      const tile = buildDominoTileMesh(0, 0, false, options.maxAnisotropy, false);
      tile.position.set((i % 2) * 0.03, 0.18 + i * 0.175, 0);
      tile.rotation.y = i * 0.07 - 0.14;
      tile.traverse((c) => {
        c.userData.gameAction = { kind: 'domino_draw' };
      });
      stackGroup.add(tile);
    }
    stackGroup.position.set(-3.85, 0, -3.95);
    group.add(stackGroup);
    clickables.push(stackGroup);
  }

  // Opponent concealed purple-gold racks along outer edge of square table
  const opponents = game.players.filter((p) => p.uid !== viewerUid);
  const rackSpots: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0.4, z: -4.25, rotY: 0 },
    { x: -4.25, z: 0.5, rotY: Math.PI / 2 },
    { x: 4.25, z: 0.5, rotY: -Math.PI / 2 },
  ];
  const plateGeo = new THREE.PlaneGeometry(2.15, 0.52);

  opponents.slice(0, 3).forEach((opp, idx) => {
    const count = st.handCounts?.[opp.uid] ?? 0;
    const spot = rackSpots[idx];
    const rack = new THREE.Group();
    const visibleTiles = Math.min(count, 8);

    const rackLength = Math.max(2.3, visibleTiles * 0.58 + 0.35);
    const rackBase = new THREE.Mesh(
      createRoundedBoxGeometry(rackLength, 0.14, 0.44, 0.05, 2),
      darkPurpleRimMat
    );
    rackBase.position.set(0, 0.11, 0);
    rackBase.castShadow = true;
    rackBase.receiveShadow = true;
    rack.add(rackBase);

    const rackTrim = new THREE.Mesh(
      new THREE.BoxGeometry(rackLength - 0.16, 0.025, 0.045),
      goldFrameMat
    );
    rackTrim.position.set(0, 0.185, 0.18);
    rack.add(rackTrim);

    for (let i = 0; i < visibleTiles; i++) {
      const hidden = buildDominoTileMesh(0, 0, false, options.maxAnisotropy, false);
      hidden.rotation.x = Math.PI / 2.3;
      hidden.rotation.z = Math.PI / 2;
      hidden.position.set((i - (visibleTiles - 1) / 2) * 0.57, 0.46, 0);
      rack.add(hidden);
    }

    const isTurn = opp.uid === game.currentTurnUid && game.status === 'playing';
    const plate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshBasicMaterial({
        map: createNameplateTexture(
          opp.displayName,
          `${count} قطع`,
          '#fbbf24',
          isTurn,
          options.maxAnisotropy
        ),
        transparent: true,
      })
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(0, 0.09, 0.84);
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
    setVisible(leftPassiveGuide, !canLeft);
    setVisible(rightPassiveGuide, !canRight);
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
        newestTileMesh.position.y = THREE.MathUtils.damp(newestTileMesh.position.y, 0.145, 13, dt);
        if (Math.abs(newestTileMesh.position.y - 0.145) < 0.004) {
          newestTileMesh.position.y = 0.145;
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
