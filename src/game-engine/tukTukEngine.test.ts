import test from 'node:test';
import assert from 'node:assert/strict';
import type { RoomGamePlayer } from '../types.ts';
import {
  TUKTUK_CONSTANTS,
  applyTukTukLaunch,
  createInitialTukTukState,
  pickTukTukBotLaunch,
  stepTukTukPhysics,
} from './tukTukEngine.ts';

function makePlayers(count: 2 | 4, teams = false): RoomGamePlayer[] {
  return Array.from({ length: count }, (_, idx) => ({
    uid: `p${idx + 1}`,
    displayName: `لاعب ${idx + 1}`,
    avatarUrl: '',
    seat: idx,
    team: teams ? (idx % 2 === 0 ? 1 : 2) : undefined,
  }));
}

test('createInitialTukTukState places all players safely inside initial bridge radius', () => {
  const players = makePlayers(4);
  const st = createInitialTukTukState(players, 1000);
  assert.equal(st.bridgeRadius, TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS);
  assert.equal(st.shrinkIntervalMs, 15_000);
  assert.equal(Object.keys(st.entities).length, 4);
  for (const ent of Object.values(st.entities)) {
    assert.equal(ent.alive, true);
    assert.ok(Math.hypot(ent.x, ent.y) < st.bridgeRadius - TUKTUK_CONSTANTS.TUKTUK_RADIUS);
  }
});

test('applyTukTukLaunch validates input, clamps power, and enforces cooldown', () => {
  const players = makePlayers(2);
  const st = createInitialTukTukState(players, 1000);

  // Invalid zero vector
  const badZero = applyTukTukLaunch(st, 'p1', 0, 0, 0.8, 2000);
  assert.equal(badZero.ok, false);

  // Spectator / unknown uid blocked
  const badUid = applyTukTukLaunch(st, 'spectator', 1, 0, 0.5, 2000);
  assert.equal(badUid.ok, false);

  // Valid launch with excessive power gets clamped
  const okLaunch = applyTukTukLaunch(st, 'p1', 10, 0, 99, 2000);
  assert.equal(okLaunch.ok, true);
  assert.ok(okLaunch.state);
  const p1Speed = Math.hypot(okLaunch.state.entities.p1.vx, okLaunch.state.entities.p1.vy);
  assert.ok(p1Speed <= TUKTUK_CONSTANTS.MAX_LAUNCH_SPEED + 0.01);

  // Cooldown prevents instant double launch
  const tooFast = applyTukTukLaunch(okLaunch.state, 'p1', 1, 0, 1, 2200);
  assert.equal(tooFast.ok, false);

  // After cooldown passes, launch succeeds again
  const afterCooldown = applyTukTukLaunch(
    okLaunch.state,
    'p1',
    0,
    1,
    0.5,
    2000 + TUKTUK_CONSTANTS.LAUNCH_COOLDOWN_MS + 10
  );
  assert.equal(afterCooldown.ok, true);
});

test('circle-to-circle collision transfers shove momentum and attributes KO on splash', () => {
  const players = makePlayers(2);
  const now = 5000;
  let st = createInitialTukTukState(players, now);
  st = {
    ...st,
    entities: {
      p1: { ...st.entities.p1, x: 70, y: 0, vx: 115, vy: 0 },
      p2: { ...st.entities.p2, x: 92, y: 0, vx: 0, vy: 0 },
    },
  };

  let hitRegistered = false;
  let koDone = false;
  let curTime = now;
  for (let i = 0; i < 40; i++) {
    curTime += 40;
    const step = stepTukTukPhysics(st, players, 'solo', curTime, 0.04);
    st = step.state;
    if (st.events.some((e) => e.type === 'collision')) hitRegistered = true;
    if (step.finished) {
      assert.equal(step.winnerUid, 'p1');
      assert.equal(st.entities.p2.alive, false);
      assert.equal(st.entities.p1.kos, 1);
      koDone = true;
      break;
    }
  }
  assert.equal(hitRegistered, true);
  assert.equal(koDone, true);
});

test('bridge warns 4s before shrink and shrinks every 15 seconds', () => {
  const players = makePlayers(2);
  const t0 = 10_000;
  let st = createInitialTukTukState(players, t0);

  // Warning triggers at t = 11.5s
  const warnStep = stepTukTukPhysics(st, players, 'solo', t0 + 11_500, 0.04);
  assert.equal(warnStep.state.warningActive, true);
  assert.equal(warnStep.state.shrinkLevel, 0);

  // Shrink triggers at t = 15s
  const shrinkStep = stepTukTukPhysics(warnStep.state, players, 'solo', t0 + 15_050, 0.05);
  assert.equal(shrinkStep.state.shrinkLevel, 1);
  assert.equal(shrinkStep.state.warningActive, false);
  assert.ok(shrinkStep.state.targetBridgeRadius < TUKTUK_CONSTANTS.INITIAL_BRIDGE_RADIUS);
});

test('2v2 team match finishes when only one team remains alive', () => {
  const players = makePlayers(4, true); // p1,p3 = team 1; p2,p4 = team 2
  const now = 2000;
  let st = createInitialTukTukState(players, now);
  st = {
    ...st,
    entities: {
      ...st.entities,
      p2: { ...st.entities.p2, alive: false },
      p4: { ...st.entities.p4, x: st.bridgeRadius + 10, y: 0, vx: 30, vy: 0 },
    },
  };
  const step = stepTukTukPhysics(st, players, 'teams', now + 50, 0.05);
  assert.equal(step.finished, true);
  assert.ok(step.winnerUid === 'p1' || step.winnerUid === 'p3');
});

test('bot AI recovers toward center when near edge', () => {
  const players = makePlayers(2);
  const st = createInitialTukTukState(players, 1000);
  const nearEdge = {
    ...st,
    entities: {
      ...st.entities,
      p1: { ...st.entities.p1, x: 88, y: 0 },
      p2: { ...st.entities.p2, x: -20, y: 0 },
    },
  };
  const shot = pickTukTukBotLaunch(nearEdge, 'p1', 3000);
  assert.ok(shot);
  assert.ok(shot.dx < -0.5, 'bot near right edge should launch back leftward toward bridge center');
});

test('fast 2v2 mode waits until entire opposing team falls before finishing', () => {
  const players = makePlayers(4, true); // p1,p3 = team 1; p2,p4 = team 2
  const now = 3000;
  let st = createInitialTukTukState(players, now, 'fast');
  // Only p2 falls — p4 is still alive so match MUST continue
  st = {
    ...st,
    entities: {
      ...st.entities,
      p2: { ...st.entities.p2, x: st.bridgeRadius + 15, y: 0 },
    },
  };
  const midStep = stepTukTukPhysics(st, players, 'teams', now + 50, 0.05);
  assert.equal(midStep.finished, false);
  assert.equal(midStep.state.entities.p2.alive, false);
  assert.equal(midStep.state.entities.p4.alive, true);
});

test('classic 2v2 mode respawns fallen player with shield and wins at 10 team falls', () => {
  const players = makePlayers(4, true); // p1,p3 = team 1; p2,p4 = team 2
  let t = 5000;
  let st = createInitialTukTukState(players, t, 'classic');
  assert.equal(st.mode, 'classic');
  assert.equal(st.targetFalls, 10);
  assert.equal(st.minBridgeRadius, TUKTUK_CONSTANTS.CLASSIC_MIN_BRIDGE_RADIUS);

  // Drop team 2 member 10 times — first 9 should respawn, 10th ends match with team 1 win
  for (let fall = 1; fall <= 10; fall++) {
    st = {
      ...st,
      entities: {
        ...st.entities,
        p2: {
          ...st.entities.p2,
          alive: true,
          x: st.bridgeRadius + 20,
          y: 0,
          lastHitByUid: 'p1',
          lastHitAt: t,
        },
      },
    };
    const step = stepTukTukPhysics(st, players, 'teams', t + 40, 0.04);
    st = step.state;
    t += 40;
    assert.equal(st.teamFalls[1], fall);
    assert.equal(st.playerFalls.p1, fall);

    if (fall < 10) {
      assert.equal(step.finished, false);
      assert.equal(st.entities.p2.alive, false);
      assert.ok(st.entities.p2.respawnAt);
      // Advance past respawn timer
      t = (st.entities.p2.respawnAt ?? t) + 10;
      const respawnStep = stepTukTukPhysics(st, players, 'teams', t, 0.04);
      st = respawnStep.state;
      assert.equal(st.entities.p2.alive, true);
      assert.ok(st.entities.p2.spawnShieldUntil && st.entities.p2.spawnShieldUntil > t);
    } else {
      assert.equal(step.finished, true);
      assert.ok(step.winnerUid === 'p1' || step.winnerUid === 'p3');
    }
  }
});

test('classic 1v1 awards point to opponent even on self-fall and respects spawn shield', () => {
  const players = makePlayers(2);
  let t = 8000;
  let st = createInitialTukTukState(players, t, 'classic');
  // p2 falls off bridge with NO lastHitByUid -> p1 still gains +1 point
  st = {
    ...st,
    entities: {
      ...st.entities,
      p2: { ...st.entities.p2, x: st.bridgeRadius + 20, y: 0, lastHitByUid: undefined },
    },
  };
  const fell = stepTukTukPhysics(st, players, 'solo', t + 40, 0.04);
  assert.equal(fell.finished, false);
  assert.equal(fell.state.playerFalls.p1, 1);

  // Verify spawn shield prevents lethal knockback impulse on respawn
  const shieldedState = {
    ...fell.state,
    entities: {
      p1: { ...fell.state.entities.p1, x: -10, y: 0, vx: 120, vy: 0, spawnShieldUntil: undefined },
      p2: {
        ...fell.state.entities.p2,
        alive: true,
        x: 10,
        y: 0,
        vx: 0,
        vy: 0,
        spawnShieldUntil: t + 5000,
      },
    },
  };
  const collided = stepTukTukPhysics(shieldedState, players, 'solo', t + 100, 0.04);
  assert.equal(collided.state.entities.p2.vx, 0);
  assert.equal(collided.state.entities.p2.lastHitByUid, undefined);
});

test('short drag launches slowly while long drag launches fast and caps strictly at MAX_LAUNCH_SPEED', () => {
  const players = makePlayers(2);
  const st = createInitialTukTukState(players, 1000);

  const shortLaunch = applyTukTukLaunch(st, 'p1', 1, 0, 0.1, 2000);
  const mediumLaunch = applyTukTukLaunch(st, 'p1', 1, 0, 0.5, 2000);
  const maxLaunch = applyTukTukLaunch(st, 'p1', 1, 0, 1.0, 2000);
  const overLaunch = applyTukTukLaunch(st, 'p1', 1, 0, 5.0, 2000);

  assert.ok(shortLaunch.ok && shortLaunch.state);
  assert.ok(mediumLaunch.ok && mediumLaunch.state);
  assert.ok(maxLaunch.ok && maxLaunch.state);
  assert.ok(overLaunch.ok && overLaunch.state);

  const vShort = shortLaunch.state.entities.p1.vx;
  const vMed = mediumLaunch.state.entities.p1.vx;
  const vMax = maxLaunch.state.entities.p1.vx;
  const vOver = overLaunch.state.entities.p1.vx;

  assert.ok(vShort < 28, `expected gentle short-drag launch, got ${vShort}`);
  assert.ok(vShort < vMed && vMed < vMax, 'speed must increase monotonically with pull length');
  assert.equal(vMax, TUKTUK_CONSTANTS.MAX_LAUNCH_SPEED);
  assert.equal(vOver, vMax, 'pull beyond maximum must stay capped at MAX_LAUNCH_SPEED');
});


