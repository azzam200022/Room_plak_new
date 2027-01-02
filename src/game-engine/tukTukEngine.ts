import type {
  RoomGamePlayer,
  TukTukColor,
  TukTukEntityState,
  TukTukGameMode,
  TukTukShoveState,
  TukTukVfxEvent,
} from '../types.ts';

export const TUKTUK_CONSTANTS = {
  INITIAL_BRIDGE_RADIUS: 100,
  MIN_BRIDGE_RADIUS: 34,
  CLASSIC_MIN_BRIDGE_RADIUS: 56,
  CLASSIC_TARGET_FALLS: 10,
  CLASSIC_RESPAWN_MS: 1_600,
  SPAWN_SHIELD_MS: 1_200,
  SHRINK_STEP: 13.2,
  MAX_SHRINK_LEVELS: 5,
  SHRINK_INTERVAL_MS: 15_000,
  SHRINK_WARNING_MS: 4_000,
  SHRINK_SPEED_PER_SEC: 18,
  TUKTUK_RADIUS: 12.2,
  FALL_MARGIN: 3.5,
  MIN_LAUNCH_SPEED: 14,
  MAX_LAUNCH_SPEED: 142,
  MAX_SPEED: 185,
  LAUNCH_COOLDOWN_MS: 850,
  RESTITUTION: 1.24,
  DRAG_PER_SEC: 0.24,
  LAST_HIT_ATTRIBUTION_MS: 5_000,
  MAX_EVENTS_BUFFER: 14,
  MAX_DT_SEC: 0.08,
} as const;

export const TUKTUK_COLORS_BY_SEAT: readonly TukTukColor[] = [
  'yellow',
  'red',
  'green',
  'blue',
];

export const TUKTUK_COLOR_HEX: Record<TukTukColor, string> = {
  yellow: '#F0B53D',
  red: '#FF4136',
  green: '#34C759',
  blue: '#48C6EF',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pushEvent(
  state: TukTukShoveState,
  evt: Omit<TukTukVfxEvent, 'seq'>
): void {
  state.eventSeq += 1;
  state.events.push({ ...evt, seq: state.eventSeq });
  if (state.events.length > TUKTUK_CONSTANTS.MAX_EVENTS_BUFFER) {
    state.events.splice(0, state.events.length - TUKTUK_CONSTANTS.MAX_EVENTS_BUFFER);
  }
}

export function getTukTukColorForSeat(seat: number): TukTukColor {
  return TUKTUK_COLORS_BY_SEAT[Math.abs(seat) % TUKTUK_COLORS_BY_SEAT.length];
}

export function getTukTukSpawnPosition(
  seat: number,
  playerCount: number,
  radius = TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS * 0.56
): { x: number; y: number; angle: number } {
  const count = Math.max(2, playerCount);
  let theta: number;
  if (count === 2) {
    theta = seat % 2 === 0 ? Math.PI : 0;
  } else {
    // Spread evenly around the bridge diagonal quadrants (team 1 opposite seats 0 & 2)
    theta = -Math.PI * 0.75 + (seat % count) * ((Math.PI * 2) / count);
  }
  const x = Math.cos(theta) * radius;
  const y = Math.sin(theta) * radius;
  const angle = Math.atan2(-y, -x);
  return { x, y, angle };
}

export function createInitialTukTukState(
  players: RoomGamePlayer[],
  now = Date.now(),
  mode: TukTukGameMode = 'fast'
): TukTukShoveState {
  const safeMode: TukTukGameMode = mode === 'classic' ? 'classic' : 'fast';
  const entities: Record<string, TukTukEntityState> = {};
  const playerFalls: Record<string, number> = {};
  const teamFalls: Record<number, number> = { 1: 0, 2: 0 };
  const count = Math.max(2, players.length);
  for (const p of players) {
    const pos = getTukTukSpawnPosition(p.seat, count);
    entities[p.uid] = {
      uid: p.uid,
      color: getTukTukColorForSeat(p.seat),
      team: p.team,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      angle: pos.angle,
      alive: true,
      kos: 0,
      lastLaunchAt: 0,
    };
    playerFalls[p.uid] = 0;
  }
  return {
    mode: safeMode,
    targetFalls: safeMode === 'classic' ? TUKTUK_CONSTANTS.CLASSIC_TARGET_FALLS : 1,
    playerFalls,
    teamFalls,
    entities,
    bridgeRadius: TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS,
    targetBridgeRadius: TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS,
    initialBridgeRadius: TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS,
    minBridgeRadius:
      safeMode === 'classic'
        ? TUKTUK_CONSTANTS.CLASSIC_MIN_BRIDGE_RADIUS
        : TUKTUK_CONSTANTS.MIN_BRIDGE_RADIUS,
    shrinkLevel: 0,
    maxShrinkLevels: TUKTUK_CONSTANTS.MAX_SHRINK_LEVELS,
    shrinkIntervalMs: TUKTUK_CONSTANTS.SHRINK_INTERVAL_MS,
    shrinkWarningMs: TUKTUK_CONSTANTS.SHRINK_WARNING_MS,
    nextShrinkAt: now + TUKTUK_CONSTANTS.SHRINK_INTERVAL_MS,
    warningActive: false,
    startedAt: now,
    lastTickAt: now,
    elapsedMs: 0,
    eventSeq: 0,
    events: [],
    eliminatedOrder: [],
    lastEvent:
      safeMode === 'classic'
        ? 'مباراة كلاسيكية: أول فريق أو لاعب يحقق 10 سقطات يفوز!'
        : 'اسحب التكتك للخلف وأفلته لدفع المنافسين إلى نهر دجلة!',
    launchCooldownMs: TUKTUK_CONSTANTS.LAUNCH_COOLDOWN_MS,
  };
}

export interface LaunchValidationResult {
  ok: boolean;
  error?: string;
  state?: TukTukShoveState;
}

export function applyTukTukLaunch(
  prevState: TukTukShoveState,
  actorUid: string,
  dxRaw: unknown,
  dyRaw: unknown,
  powerRaw: unknown,
  now = Date.now()
): LaunchValidationResult {
  const entity = prevState.entities[actorUid];
  if (!entity) {
    return { ok: false, error: 'أنت لست لاعباً في هذه الجولة.' };
  }
  if (!entity.alive) {
    return { ok: false, error: 'لقد سقطت في الماء ولا يمكنك الحركة.' };
  }

  const dx = Number(dxRaw);
  const dy = Number(dyRaw);
  const powerInput = Number(powerRaw);
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(powerInput)) {
    return { ok: false, error: 'بيانات الإطلاق غير صالحة.' };
  }

  const mag = Math.hypot(dx, dy);
  if (mag < 1e-4) {
    return { ok: false, error: 'حدد اتجاه الدفعة أولاً.' };
  }

  if (now - entity.lastLaunchAt < prevState.launchCooldownMs) {
    return { ok: false, error: 'انتظر لحظة قبل الدفعة التالية.' };
  }

  const nx = dx / mag;
  const ny = dy / mag;
  const power = clamp(powerInput, 0.05, 1);
  // Smooth ease-in curve: short drags give gentle slow nudges, long drags accelerate to capped max speed
  const curvedPower = Math.pow(power, 1.35);
  const speed =
    TUKTUK_CONSTANTS.MIN_LAUNCH_SPEED +
    curvedPower * (TUKTUK_CONSTANTS.MAX_LAUNCH_SPEED - TUKTUK_CONSTANTS.MIN_LAUNCH_SPEED);

  const next: TukTukShoveState = {
    ...prevState,
    entities: {
      ...prevState.entities,
      [actorUid]: {
        ...entity,
        // Blend slightly with existing velocity so players can deflect cleanly
        vx: clamp(entity.vx * 0.25 + nx * speed, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED),
        vy: clamp(entity.vy * 0.25 + ny * speed, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED),
        angle: Math.atan2(ny, nx),
        lastLaunchAt: now,
      },
    },
    events: [...prevState.events],
  };

  pushEvent(next, {
    type: 'launch',
    x: entity.x,
    y: entity.y,
    intensity: power,
    uid: actorUid,
    at: now,
  });

  return { ok: true, state: next };
}

export interface TukTukStepOutcome {
  state: TukTukShoveState;
  changed: boolean;
  finished: boolean;
  winnerUid?: string;
  isDraw?: boolean;
  newlyEliminatedUids: string[];
  reasonText?: string;
}

export function stepTukTukPhysics(
  prevState: TukTukShoveState,
  players: RoomGamePlayer[],
  teamMode: 'solo' | 'teams' | undefined,
  now = Date.now(),
  explicitDtSec?: number
): TukTukStepOutcome {
  const rawDt = explicitDtSec ?? (now - prevState.lastTickAt) / 1000;
  const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, TUKTUK_CONSTANTS.MAX_DT_SEC);

  const entities: Record<string, TukTukEntityState> = {};
  for (const [uid, ent] of Object.entries(prevState.entities)) {
    entities[uid] = { ...ent };
  }

  const mode: TukTukGameMode = prevState.mode === 'classic' ? 'classic' : 'fast';
  const targetFalls = prevState.targetFalls ?? (mode === 'classic' ? TUKTUK_CONSTANTS.CLASSIC_TARGET_FALLS : 1);
  const playerFalls: Record<string, number> = { ...(prevState.playerFalls ?? {}) };
  const teamFalls: Record<number, number> = { 1: 0, 2: 0, ...(prevState.teamFalls ?? {}) };
  for (const p of players) {
    if (typeof playerFalls[p.uid] !== 'number') playerFalls[p.uid] = 0;
  }

  const next: TukTukShoveState = {
    ...prevState,
    mode,
    targetFalls,
    playerFalls,
    teamFalls,
    entities,
    events: [...prevState.events],
    eliminatedOrder: [...prevState.eliminatedOrder],
    lastTickAt: now,
    elapsedMs: Math.max(0, now - prevState.startedAt),
  };

  let changed = false;
  const newlyEliminatedUids: string[] = [];
  const playerMap = new Map(players.map((p) => [p.uid, p]));

  // 0. Classic mode: process pending respawns onto the stone bridge with brief spawn protection
  if (mode === 'classic') {
    const count = Math.max(2, players.length);
    for (const ent of Object.values(entities)) {
      if (ent.alive || !ent.respawnAt || now < ent.respawnAt) continue;
      const p = playerMap.get(ent.uid);
      const seat = p?.seat ?? 0;
      const spawnRadius = Math.max(12, Math.min(next.bridgeRadius * 0.56, TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS * 0.56));
      const pos = getTukTukSpawnPosition(seat, count, spawnRadius);
      ent.x = pos.x;
      ent.y = pos.y;
      ent.vx = 0;
      ent.vy = 0;
      ent.angle = pos.angle;
      ent.alive = true;
      ent.eliminatedAt = undefined;
      ent.respawnAt = undefined;
      ent.fallProgress = 0;
      ent.spawnShieldUntil = now + TUKTUK_CONSTANTS.SPAWN_SHIELD_MS;
      ent.lastHitByUid = undefined;
      ent.lastHitAt = undefined;
      pushEvent(next, {
        type: 'launch',
        x: ent.x,
        y: ent.y,
        intensity: 0.45,
        uid: ent.uid,
        at: now,
      });
      changed = true;
    }
  }

  // 1. Bridge shrink schedule every 15 seconds with 4-second red warning ring
  if (next.shrinkLevel < next.maxShrinkLevels) {
    const remainingMs = next.nextShrinkAt - now;
    const shouldWarn = remainingMs <= next.shrinkWarningMs && remainingMs > 0;
    if (shouldWarn && !next.warningActive) {
      next.warningActive = true;
      next.lastEvent = 'تحذير! الجسر سيتقلص قريباً!';
      pushEvent(next, {
        type: 'shrink_warn',
        x: 0,
        y: 0,
        intensity: 1,
        at: now,
      });
      changed = true;
    }
    if (now >= next.nextShrinkAt) {
      next.shrinkLevel += 1;
      next.targetBridgeRadius = Math.max(
        next.minBridgeRadius,
        next.initialBridgeRadius - next.shrinkLevel * TUKTUK_CONSTANTS.SHRINK_STEP
      );
      next.nextShrinkAt = now + next.shrinkIntervalMs;
      next.warningActive = false;
      next.lastEvent = 'تقلّص الجسر! اقتربت المواجهة!';
      pushEvent(next, {
        type: 'shrink',
        x: 0,
        y: 0,
        intensity: next.shrinkLevel / next.maxShrinkLevels,
        at: now,
      });
      changed = true;
    }
  } else if (next.warningActive) {
    next.warningActive = false;
    changed = true;
  }

  if (next.bridgeRadius > next.targetBridgeRadius && dt > 0) {
    next.bridgeRadius = Math.max(
      next.targetBridgeRadius,
      next.bridgeRadius - TUKTUK_CONSTANTS.SHRINK_SPEED_PER_SEC * dt
    );
    changed = true;
  }

  // 2. Integrate velocity & drag
  const dragFactor = dt > 0 ? Math.pow(TUKTUK_CONSTANTS.DRAG_PER_SEC, dt) : 1;
  const aliveList: TukTukEntityState[] = [];

  for (const ent of Object.values(entities)) {
    if (!ent.alive) continue;
    aliveList.push(ent);
    const speed = Math.hypot(ent.vx, ent.vy);
    if (speed > 0.15 && dt > 0) {
      ent.x += ent.vx * dt;
      ent.y += ent.vy * dt;
      ent.vx *= dragFactor;
      ent.vy *= dragFactor;
      ent.angle = Math.atan2(ent.vy, ent.vx);
      if (Math.hypot(ent.vx, ent.vy) < 0.45) {
        ent.vx = 0;
        ent.vy = 0;
      }
      changed = true;
    } else if (speed > 0 && speed <= 0.15) {
      ent.vx = 0;
      ent.vy = 0;
    }
  }

  // 3. Circle-to-circle elastic shove collisions
  const minDist = TUKTUK_CONSTANTS.TUKTUK_RADIUS * 2;
  for (let i = 0; i < aliveList.length; i++) {
    for (let j = i + 1; j < aliveList.length; j++) {
      const a = aliveList[i];
      const b = aliveList[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= minDist) continue;

      const nx = dist > 1e-4 ? dx / dist : Math.cos(i + j);
      const ny = dist > 1e-4 ? dy / dist : Math.sin(i + j);

      // Positional separation to avoid sticking
      const overlap = (minDist - dist) * 0.51;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      const aShielded = Boolean(a.spawnShieldUntil && now < a.spawnShieldUntil);
      const bShielded = Boolean(b.spawnShieldUntil && now < b.spawnShieldUntil);

      if (aShielded || bShielded) {
        // Gentle separation while spawn-shielded so respawning players cannot be insta-bumped off
        changed = true;
        continue;
      }

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;

      if (velAlongNormal < 0) {
        const jImpulse = -((1 + TUKTUK_CONSTANTS.RESTITUTION) * velAlongNormal) / 2;
        const ix = jImpulse * nx;
        const iy = jImpulse * ny;

        a.vx = clamp(a.vx - ix, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
        a.vy = clamp(a.vy - iy, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
        b.vx = clamp(b.vx + ix, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
        b.vy = clamp(b.vy + iy, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);

        const impact = clamp(Math.abs(velAlongNormal) / 95, 0.25, 1);
        const speedA = Math.hypot(a.vx, a.vy);
        const speedB = Math.hypot(b.vx, b.vy);
        const sameTeam = teamMode === 'teams' && a.team !== undefined && a.team === b.team;

        if (!sameTeam) {
          // Attribute last hitter to both sides (stronger hitter updates more accurately)
          a.lastHitByUid = b.uid;
          a.lastHitAt = now;
          b.lastHitByUid = a.uid;
          b.lastHitAt = now;
        }

        // Subtle bonus shove along dominant attacker velocity for juicy feel
        if (speedA > speedB + 12) {
          b.vx = clamp(b.vx + nx * 10 * impact, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
          b.vy = clamp(b.vy + ny * 10 * impact, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
        } else if (speedB > speedA + 12) {
          a.vx = clamp(a.vx - nx * 10 * impact, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
          a.vy = clamp(a.vy - ny * 10 * impact, -TUKTUK_CONSTANTS.MAX_SPEED, TUKTUK_CONSTANTS.MAX_SPEED);
        }

        pushEvent(next, {
          type: 'collision',
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
          intensity: impact,
          uid: a.uid,
          targetUid: b.uid,
          at: now,
        });
      }
      changed = true;
    }
  }

  // 4. Water edge fall check & KO / classic 10-fall scoring
  const fallThreshold = next.bridgeRadius + TUKTUK_CONSTANTS.FALL_MARGIN;
  let classicWinnerUid: string | undefined;
  let classicReasonText: string | undefined;

  for (const ent of aliveList) {
    const distFromCenter = Math.hypot(ent.x, ent.y);
    if (distFromCenter > fallThreshold) {
      ent.alive = false;
      ent.eliminatedAt = now;
      ent.fallProgress = 0;
      if (mode === 'fast') {
        next.eliminatedOrder.push(ent.uid);
      } else {
        ent.respawnAt = now + TUKTUK_CONSTANTS.CLASSIC_RESPAWN_MS;
      }
      newlyEliminatedUids.push(ent.uid);

      let koUid: string | undefined;
      if (
        ent.lastHitByUid &&
        ent.lastHitAt &&
        now - ent.lastHitAt <= TUKTUK_CONSTANTS.LAST_HIT_ATTRIBUTION_MS &&
        entities[ent.lastHitByUid]
      ) {
        const hitter = entities[ent.lastHitByUid];
        const sameTeam = teamMode === 'teams' && hitter.team !== undefined && hitter.team === ent.team;
        if (!sameTeam) {
          hitter.kos += 1;
          koUid = hitter.uid;
        }
      }

      const victimName = playerMap.get(ent.uid)?.displayName ?? 'لاعب';
      const hitterName = koUid ? playerMap.get(koUid)?.displayName : undefined;
      next.lastEvent = hitterName
        ? `دفرة أسطورية! ${hitterName} أسقط ${victimName} في دجلة!`
        : `سقط ${victimName} في نهر دجلة!`;

      pushEvent(next, {
        type: 'splash',
        x: ent.x,
        y: ent.y,
        intensity: 1,
        uid: ent.uid,
        targetUid: koUid,
        at: now,
      });

      if (mode === 'classic' && !classicWinnerUid) {
        if (teamMode === 'teams' && (ent.team === 1 || ent.team === 2)) {
          const oppTeam = ent.team === 1 ? 2 : 1;
          next.teamFalls[oppTeam] = (next.teamFalls[oppTeam] ?? 0) + 1;
          if (koUid) {
            next.playerFalls[koUid] = (next.playerFalls[koUid] ?? 0) + 1;
          }
          if (next.teamFalls[oppTeam] >= next.targetFalls) {
            const oppMembers = Object.values(entities)
              .filter((e) => e.team === oppTeam)
              .sort((a, b) => b.kos - a.kos);
            classicWinnerUid = oppMembers[0]?.uid;
            classicReasonText = `حقق فريق ${oppTeam} ${next.targetFalls} سقطات وفاز بالمباراة!`;
          }
        } else if (players.length === 2) {
          const opp = players.find((p) => p.uid !== ent.uid);
          if (opp) {
            next.playerFalls[opp.uid] = (next.playerFalls[opp.uid] ?? 0) + 1;
            if (next.playerFalls[opp.uid] >= next.targetFalls) {
              classicWinnerUid = opp.uid;
              classicReasonText = `حقق ${opp.displayName} ${next.targetFalls} سقطات وفاز بالمباراة!`;
            }
          }
        } else if (koUid) {
          next.playerFalls[koUid] = (next.playerFalls[koUid] ?? 0) + 1;
          if (next.playerFalls[koUid] >= next.targetFalls) {
            classicWinnerUid = koUid;
            classicReasonText = `حقق ${playerMap.get(koUid)?.displayName ?? 'الفائز'} ${next.targetFalls} سقطات وفاز بالمباراة!`;
          }
        }
      }
      changed = true;
    }
  }

  // 5. Evaluate win condition
  if (mode === 'classic') {
    if (classicWinnerUid) {
      return {
        state: next,
        changed: true,
        finished: true,
        winnerUid: classicWinnerUid,
        newlyEliminatedUids,
        reasonText: classicReasonText,
      };
    }
    return {
      state: next,
      changed,
      finished: false,
      newlyEliminatedUids,
    };
  }

  const remaining = Object.values(entities).filter((e) => e.alive);
  if (players.length >= 2) {
    if (teamMode === 'teams') {
      const aliveTeams = new Set(
        remaining.map((e) => e.team).filter((t): t is number => typeof t === 'number')
      );
      if (aliveTeams.size <= 1) {
        if (remaining.length === 0) {
          return {
            state: next,
            changed: true,
            finished: true,
            isDraw: true,
            newlyEliminatedUids,
            reasonText: 'سقط الجميع في نهر دجلة في نفس اللحظة — تعادل!',
          };
        }
        const sortedTeamSurvivors = [...remaining].sort((a, b) => b.kos - a.kos);
        const winner = sortedTeamSurvivors[0];
        const winnerTeam = winner.team ?? 1;
        return {
          state: next,
          changed: true,
          finished: true,
          winnerUid: winner.uid,
          newlyEliminatedUids,
          reasonText: `انتصر فريق ${winnerTeam} في معركة جسر دجلة!`,
        };
      }
    } else if (remaining.length <= 1) {
      if (remaining.length === 0) {
        return {
          state: next,
          changed: true,
          finished: true,
          isDraw: true,
          newlyEliminatedUids,
          reasonText: 'سقط آخر اللاعبين معاً في نهر دجلة — تعادل!',
        };
      }
      const winner = remaining[0];
      const winnerName = playerMap.get(winner.uid)?.displayName ?? 'الفائز';
      return {
        state: next,
        changed: true,
        finished: true,
        winnerUid: winner.uid,
        newlyEliminatedUids,
        reasonText: `بقي ${winnerName} صامداً فوق جسر دجلة!`,
      };
    }
  }

  return {
    state: next,
    changed,
    finished: false,
    newlyEliminatedUids,
  };
}

export function getTukTukRankingScore(
  state: TukTukShoveState,
  uid: string
): number {
  const ent = state.entities?.[uid];
  if (!ent) return -1000;
  if (state.mode === 'classic') {
    const teamScore =
      ent.team !== undefined ? (state.teamFalls?.[ent.team] ?? 0) * 10_000 : 0;
    const personalScore = (state.playerFalls?.[uid] ?? 0) * 1_000;
    return teamScore + personalScore + ent.kos * 150 + (ent.alive ? 25 : 0);
  }
  if (ent.alive) {
    return 100_000 + ent.kos * 500;
  }
  const elimIdx = state.eliminatedOrder?.indexOf(uid) ?? -1;
  return Math.max(0, elimIdx) * 1000 + ent.kos * 250;
}

export function pickTukTukBotLaunch(
  state: TukTukShoveState,
  botUid: string,
  now = Date.now()
): { dx: number; dy: number; power: number } | null {
  const me = state.entities?.[botUid];
  if (!me || !me.alive) return null;
  if (now - me.lastLaunchAt < state.launchCooldownMs) return null;

  const distFromCenter = Math.hypot(me.x, me.y);
  // Safety first: if dangerously close to water edge, recover back toward bridge center
  if (distFromCenter > state.bridgeRadius * 0.72) {
    const cx = -me.x + (Math.random() - 0.5) * 12;
    const cy = -me.y + (Math.random() - 0.5) * 12;
    const m = Math.hypot(cx, cy) || 1;
    return {
      dx: cx / m,
      dy: cy / m,
      power: clamp(0.5 + (distFromCenter / state.bridgeRadius) * 0.35, 0.48, 0.86),
    };
  }

  const enemies = Object.values(state.entities).filter((e) => {
    if (!e.alive || e.uid === botUid) return false;
    if (me.team !== undefined && e.team !== undefined && e.team === me.team) return false;
    return true;
  });

  if (enemies.length === 0) return null;

  // Prefer enemies that are already closer to the bridge edge or nearby
  enemies.sort((a, b) => {
    const edgeA = Math.hypot(a.x, a.y) / Math.max(1, state.bridgeRadius);
    const edgeB = Math.hypot(b.x, b.y) / Math.max(1, state.bridgeRadius);
    const distA = Math.hypot(a.x - me.x, a.y - me.y);
    const distB = Math.hypot(b.x - me.x, b.y - me.y);
    return distA - edgeA * 24 - (distB - edgeB * 24);
  });

  const target = enemies[0];
  const leadX = target.x + target.vx * 0.14;
  const leadY = target.y + target.vy * 0.14;
  const dx = leadX - me.x;
  const dy = leadY - me.y;
  const mag = Math.hypot(dx, dy);
  if (mag < 1e-3) return null;

  const power = clamp(0.58 + (mag / (state.bridgeRadius * 1.4)) * 0.42, 0.55, 0.98);
  return { dx: dx / mag, dy: dy / mag, power };
}
