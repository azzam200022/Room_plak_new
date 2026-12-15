import * as THREE from 'three';
import type { RoomGameState } from '../../types';
import {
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
    createRoundedBoxGeometry(1.18, 0.032, 1.72, 0.08, 2),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 })
  );
  body.castShadow = castShadow;
  g.add(body);

  const topFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.66),
    new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.28, metalness: 0.04 })
  );
  topFace.rotation.x = -Math.PI / 2;
  topFace.position.y = 0.022;
  g.add(topFace);

  const bottomFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.66),
    new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.38 })
  );
  bottomFace.rotation.x = Math.PI / 2;
  bottomFace.position.y = -0.022;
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
  const feltTex = createFeltTexture('#1a1438', '#2a1f5c', options.maxAnisotropy);

  const outerRim = new THREE.Mesh(
    new THREE.CylinderGeometry(5.85, 6.05, 0.42, 48),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.4, metalness: 0.14 })
  );
  outerRim.position.y = -0.25;
  outerRim.receiveShadow = true;
  group.add(outerRim);

  const feltTop = new THREE.Mesh(
    new THREE.CylinderGeometry(5.35, 5.35, 0.12, 48),
    new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.85 })
  );
  feltTop.position.y = -0.03;
  feltTop.receiveShadow = true;
  group.add(feltTop);

  // Active color glowing ring
  const colorRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.42, 0.068, 14, 52),
    new THREE.MeshStandardMaterial({
      color: activeHex,
      emissive: activeHex,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    })
  );
  colorRing.rotation.x = Math.PI / 2;
  colorRing.position.y = 0.05;
  group.add(colorRing);

  const orbitGroup = new THREE.Group();
  const arrowMat = new THREE.MeshStandardMaterial({
    color: activeHex,
    emissive: activeHex,
    emissiveIntensity: 0.85,
  });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), arrowMat);
    cone.position.set(Math.cos(ang) * 2.42, 0.12, Math.sin(ang) * 2.42);
    cone.rotation.z = Math.PI / 2;
    cone.rotation.y = -ang + (st.direction === 1 ? 0 : Math.PI);
    orbitGroup.add(cone);
  }
  group.add(orbitGroup);

  const backTex = createUnoCardTexture('back', '', options.maxAnisotropy);

  // 3D Draw Pile stack (clickable)
  const drawCount = Math.min(8, Math.max(2, Math.ceil((st.drawPileCount ?? 20) / 10)));
  const drawGroup = new THREE.Group();
  for (let i = 0; i < drawCount; i++) {
    const card = createUnoCardMesh(backTex, backTex, i === drawCount - 1);
    card.position.set((i % 2) * 0.02, 0.06 + i * 0.036, 0);
    card.rotation.y = (i - drawCount / 2) * 0.025;
    card.traverse((c) => {
      c.userData.gameAction = { kind: 'uno_draw' };
    });
    drawGroup.add(card);
  }
  drawGroup.position.set(-1.05, 0, 0);
  group.add(drawGroup);
  clickables.push(drawGroup);

  // Multi-layered Discard Pile + animated top card
  let animatedTopCard: THREE.Group | null = null;
  if (st.topCard) {
    for (let i = 0; i < 3; i++) {
      const baseCard = createUnoCardMesh(backTex, backTex, false);
      baseCard.position.set(1.05 + (i - 1) * 0.03, 0.06 + i * 0.028, (i - 1) * 0.02);
      baseCard.rotation.y = -0.35 + i * 0.14;
      group.add(baseCard);
    }

    const topTex = createUnoCardTexture(
      st.topCard.color,
      st.topCard.value,
      options.maxAnisotropy
    );
    const discardCard = createUnoCardMesh(topTex, backTex, true);
    discardCard.position.set(1.05, 0.45, 0);
    discardCard.rotation.y = -0.14;
    group.add(discardCard);
    animatedTopCard = discardCard;
  }

  // Opponent card fans + nameplates seated around perimeter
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
        new THREE.TorusGeometry(0.95, 0.055, 8, 28),
        new THREE.MeshStandardMaterial({
          color: isUnoDanger ? 0xf43f5e : 0xfbbf24,
          emissive: isUnoDanger ? 0xe11d48 : 0xd97706,
          emissiveIntensity: 0.95,
        })
      );
      turnPad.rotation.x = Math.PI / 2;
      turnPad.position.y = 0.05;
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
    plate.position.set(0, 0.06, -0.82);
    fan.add(plate);

    fan.position.set(anchor.x, 0, anchor.z);
    fan.rotation.y = anchor.rotY;
    group.add(fan);
  });

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24),
    new THREE.MeshStandardMaterial({
      color: activeHex,
      emissive: activeHex,
      emissiveIntensity: 0.8,
      roughness: 0.15,
      metalness: 0.38,
    })
  );
  crystal.position.set(0, 1.38, -0.85);
  group.add(crystal);

  let cardDrop = 0;

  return {
    group,
    clickables,
    update: (dt, elapsed) => {
      orbitGroup.rotation.y += dt * 0.48 * st.direction;
      crystal.rotation.y += dt * 1.1;
      crystal.position.y = 1.38 + Math.sin(elapsed * 2.5) * 0.1;

      if (animatedTopCard && cardDrop < 1) {
        cardDrop = Math.min(1, cardDrop + dt * 5);
        const ease = 1 - Math.pow(1 - cardDrop, 3);
        animatedTopCard.position.y = 0.45 - ease * 0.28;
      }
    },
  };
}
