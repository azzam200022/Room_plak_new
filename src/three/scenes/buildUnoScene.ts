import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
  createContactShadowTexture,
  createFeltTexture,
  createNameplateTexture,
  createRoundedBoxGeometry,
  createUnoCardTexture,
  createWalnutWoodTexture,
} from '../proceduralAssets';
import type { GameSceneHandle } from './buildChessScene';

interface UnoCardItem {
  id: string;
  color: 'red' | 'yellow' | 'green' | 'blue' | 'wild';
  value: string;
}

interface UnoSceneState {
  topCard: UnoCardItem | null;
  activeColor: 'red' | 'yellow' | 'green' | 'blue';
  direction: 1 | -1;
  drawPileCount?: number;
  handCounts?: Record<string, number>;
  unoCalledBy?: Record<string, boolean>;
}

const UNO_HEX: Record<string, number> = {
  red: 0xef4444,
  yellow: 0xfacc15,
  green: 0x22c55e,
  blue: 0x3b82f6,
};

function createUnoCardMesh(
  frontTex: THREE.CanvasTexture,
  backTex: THREE.CanvasTexture,
  castShadow = true
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    createRoundedBoxGeometry(1.18, 0.034, 1.72, 0.085, 2),
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.24,
      clearcoat: 0.5,
      clearcoatRoughness: 0.16,
    })
  );
  body.castShadow = castShadow;
  g.add(body);

  const topFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.66),
    new THREE.MeshPhysicalMaterial({
      map: frontTex,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.68,
      clearcoatRoughness: 0.12,
    })
  );
  topFace.rotation.x = -Math.PI / 2;
  topFace.position.y = 0.023;
  g.add(topFace);

  const bottomFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.66),
    new THREE.MeshPhysicalMaterial({
      map: backTex,
      roughness: 0.28,
      clearcoat: 0.5,
    })
  );
  bottomFace.rotation.x = Math.PI / 2;
  bottomFace.position.y = -0.023;
  g.add(bottomFace);

  return g;
}

export function buildUnoScene(
  game: RoomGameState,
  viewerUid: string,
  options: {
    maxAnisotropy: number;
  }
): GameSceneHandle {
  const group = new THREE.Group();
  const clickables: THREE.Object3D[] = [];

  const st = game.state as unknown as UnoSceneState;
  const activeHex = UNO_HEX[st.activeColor] ?? UNO_HEX.red;

  const woodTex = createWalnutWoodTexture(options.maxAnisotropy);
  const feltTex = createFeltTexture('#171238', '#2a2064', options.maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  // Grounding contact shadow beneath the round lounge arena
  const tableShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(13.6, 13.6),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.y = -0.445;
  group.add(tableShadow);

  // Sculpted walnut outer cabinet + brushed brass inner trim + midnight velvet felt
  const outerRim = new THREE.Mesh(
    new THREE.CylinderGeometry(5.95, 6.22, 0.44, 56),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.36, metalness: 0.14 })
  );
  outerRim.position.y = -0.25;
  outerRim.castShadow = true;
  outerRim.receiveShadow = true;
  group.add(outerRim);

  const brassTrim = new THREE.Mesh(
    new THREE.TorusGeometry(5.4, 0.075, 14, 64),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.24, metalness: 0.86 })
  );
  brassTrim.rotation.x = Math.PI / 2;
  brassTrim.position.y = 0.02;
  group.add(brassTrim);

  const feltTop = new THREE.Mesh(
    new THREE.CylinderGeometry(5.36, 5.36, 0.12, 56),
    new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.82 })
  );
  feltTop.position.y = -0.025;
  feltTop.receiveShadow = true;
  group.add(feltTop);

  // Active color glowing ring + secondary halo
  const colorRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.44, 0.07, 14, 60),
    new THREE.MeshStandardMaterial({
      color: activeHex,
      emissive: activeHex,
      emissiveIntensity: 0.95,
      roughness: 0.18,
    })
  );
  colorRing.rotation.x = Math.PI / 2;
  colorRing.position.y = 0.05;
  group.add(colorRing);

  const orbitGroup = new THREE.Group();
  const arrowMat = new THREE.MeshStandardMaterial({
    color: activeHex,
    emissive: activeHex,
    emissiveIntensity: 0.9,
  });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.3, 10), arrowMat);
    cone.position.set(Math.cos(ang) * 2.44, 0.13, Math.sin(ang) * 2.44);
    cone.rotation.z = Math.PI / 2;
    cone.rotation.y = -ang + (st.direction === 1 ? 0 : Math.PI);
    orbitGroup.add(cone);
  }
  group.add(orbitGroup);

  // Sleek metallic gold card-shoe bases for Draw Pile & Discard Pile
  const trayMat = new THREE.MeshStandardMaterial({
    color: 0x1e183b,
    roughness: 0.35,
    metalness: 0.45,
  });
  const trayRimMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.25,
    metalness: 0.84,
  });
  for (const px of [-1.08, 1.08]) {
    const base = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.06, 1.96, 0.1, 2), trayMat);
    base.position.set(px, 0.055, 0);
    base.receiveShadow = true;
    const rim = new THREE.Mesh(createRoundedBoxGeometry(1.48, 0.03, 2.02, 0.11, 2), trayRimMat);
    rim.position.set(px, 0.04, 0);
    group.add(base, rim);
  }

  const backTex = createUnoCardTexture('back', '', options.maxAnisotropy);

  // 3D Draw Pile stack (clickable) + glowing invite border
  const drawCount = Math.min(8, Math.max(2, Math.ceil((st.drawPileCount ?? 20) / 10)));
  const drawGroup = new THREE.Group();
  for (let i = 0; i < drawCount; i++) {
    const card = createUnoCardMesh(backTex, backTex, i === drawCount - 1);
    card.position.set((i % 2) * 0.018, 0.095 + i * 0.038, 0);
    card.rotation.y = (i - drawCount / 2) * 0.022;
    card.traverse((c) => {
      c.userData.gameAction = { kind: 'uno_draw' };
    });
    drawGroup.add(card);
  }
  drawGroup.position.set(-1.08, 0, 0);
  group.add(drawGroup);
  clickables.push(drawGroup);

  // Multi-layered Discard Pile + damped top card arrival
  let animatedTopCard: THREE.Group | null = null;
  if (st.topCard) {
    for (let i = 0; i < 3; i++) {
      const baseCard = createUnoCardMesh(backTex, backTex, false);
      baseCard.position.set(1.08 + (i - 1) * 0.03, 0.095 + i * 0.03, (i - 1) * 0.025);
      baseCard.rotation.y = -0.35 + i * 0.15;
      group.add(baseCard);
    }

    const topTex = createUnoCardTexture(
      st.topCard.color,
      st.topCard.value,
      options.maxAnisotropy
    );
    const discardCard = createUnoCardMesh(topTex, backTex, true);
    discardCard.position.set(1.08, 0.65, 0);
    discardCard.rotation.y = -0.14;
    group.add(discardCard);
    animatedTopCard = discardCard;
  }

  // Opponent card fans + nameplates seated cleanly around table
  const opponents = game.players.filter((p) => p.uid !== viewerUid);
  const fanAnchors: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: -3.75, rotY: Math.PI },
    { x: -3.75, z: 0, rotY: -Math.PI / 2 },
    { x: 3.75, z: 0, rotY: Math.PI / 2 },
  ];
  const plateGeo = new THREE.PlaneGeometry(2.3, 0.56);

  opponents.slice(0, 3).forEach((opp, idx) => {
    const anchor = fanAnchors[idx];
    const rawCount = st.handCounts?.[opp.uid] ?? 0;
    const count = Math.min(9, rawCount);
    const fan = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const card = createUnoCardMesh(backTex, backTex, true);
      const spread = (i - (count - 1) / 2) * 0.32;
      card.position.set(spread, 0.48, Math.abs(spread) * 0.1);
      card.rotation.x = Math.PI / 2.6;
      card.rotation.z = -spread * 0.15;
      fan.add(card);
    }
    const isTurn = opp.uid === game.currentTurnUid && game.status === 'playing';
    const isUnoDanger = rawCount === 1;
    if (isTurn || isUnoDanger) {
      const turnPad = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.055, 10, 32),
        new THREE.MeshStandardMaterial({
          color: isUnoDanger ? 0xf43f5e : 0xfbbf24,
          emissive: isUnoDanger ? 0xe11d48 : 0xd97706,
          emissiveIntensity: 0.95,
        })
      );
      turnPad.rotation.x = Math.PI / 2;
      turnPad.position.y = 0.055;
      fan.add(turnPad);
    }

    const plate = new THREE.Mesh(
      plateGeo,
      new THREE.MeshBasicMaterial({
        map: createNameplateTexture(
          opp.displayName,
          isUnoDanger ? 'أونو! ورقة واحدة' : `${rawCount} بطاقة`,
          isUnoDanger ? '#fb7185' : '#fbbf24',
          isTurn,
          options.maxAnisotropy
        ),
        transparent: true,
      })
    );
    plate.rotation.x = -Math.PI / 2;
    plate.rotation.z = Math.PI;
    plate.position.set(0, 0.065, -0.82);
    fan.add(plate);

    fan.position.set(anchor.x, 0, anchor.z);
    fan.rotation.y = anchor.rotY;
    group.add(fan);
  });

  // Floating Active-Color Energy Gyroscope above the center
  const gyroGroup = new THREE.Group();
  gyroGroup.position.set(0, 1.44, -0.88);
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24),
    new THREE.MeshPhysicalMaterial({
      color: activeHex,
      emissive: activeHex,
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.3,
      clearcoat: 0.85,
    })
  );
  const gyroRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.024, 10, 32),
    trayRimMat
  );
  gyroRing.rotation.x = Math.PI / 3;
  gyroGroup.add(crystal, gyroRing);
  group.add(gyroGroup);

  let cardSettled = false;

  return {
    group,
    clickables,
    update: (dt, elapsed) => {
      orbitGroup.rotation.y += dt * 0.55 * st.direction;
      crystal.rotation.y += dt * 1.3 * st.direction;
      gyroRing.rotation.y -= dt * 1.6 * st.direction;
      gyroRing.rotation.z += dt * 0.7;
      gyroGroup.position.y = 1.44 + Math.sin(elapsed * 2.5) * 0.1;

      if (animatedTopCard && !cardSettled) {
        animatedTopCard.position.y = THREE.MathUtils.damp(animatedTopCard.position.y, 0.21, 13, dt);
        if (Math.abs(animatedTopCard.position.y - 0.21) < 0.004) {
          animatedTopCard.position.y = 0.21;
          cardSettled = true;
        }
      }
    },
  };
}
