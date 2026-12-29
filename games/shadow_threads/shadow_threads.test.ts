import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SHADOW_CENTER_NODE_ID,
  SHADOW_THREADS_MAP,
  addPlayerToShadowThreadsState,
  applyShadowThreadsAction,
  computeLegalMovesForPlayer,
  createShadowThreadsGame,
  sanitizeShadowThreadsForViewer,
  startShadowThreadsState,
  type ShadowThreadsState,
} from './engine.ts';
import type { RoomGamePlayer, RoomGameState } from '../../src/types.ts';

function makePlayer(uid: string, seat: number, name: string): RoomGamePlayer {
  return { uid, seat, displayName: name, avatarUrl: '' };
}

function makeStartedMatch(count: 2 | 4): RoomGameState {
  const host = makePlayer('u1', 0, 'سارة');
  let game = createShadowThreadsGame(`st_${count}`, 'room', host, 'room_test');
  for (let i = 1; i < count; i++) {
    const p = makePlayer(`u${i + 1}`, i, `لاعب ${i + 1}`);
    const players = [...game.players, p];
    const nextState = addPlayerToShadowThreadsState(
      game.state as unknown as ShadowThreadsState,
      p,
      players
    );
    game = { ...game, players, state: nextState as unknown as Record<string, unknown> };
  }
  const startedState = startShadowThreadsState(
    game.state as unknown as ShadowThreadsState,
    game.players,
    game.players[0].uid
  );
  return {
    ...game,
    status: 'playing',
    currentTurnUid: game.players[0].uid,
    state: startedState as unknown as Record<string, unknown>,
  };
}

test('map.json has 5 rings, 5->4->3->2->1 bottleneck bridges, and 4 corner homes', () => {
  assert.equal(Object.keys(SHADOW_THREADS_MAP.ringRadii).length, 5);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['0_to_1'], 5);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['1_to_2'], 4);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['2_to_3'], 3);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['3_to_4'], 2);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['4_to_center'], 1);
  assert.equal(SHADOW_THREADS_MAP.bridges.length, 15);
  assert.equal(Object.keys(SHADOW_THREADS_MAP.homes).length, 4);
  assert.equal(
    SHADOW_THREADS_MAP.bridges.filter((b) => b.to === SHADOW_CENTER_NODE_ID).length,
    1
  );
});

test('2-player and 4-player match creation & strict CCW roll from in front of home', () => {
  for (const n of [2, 4] as const) {
    const game = makeStartedMatch(n);
    assert.equal(game.players.length, n);
    assert.equal(game.status, 'playing');

    const st = game.state as unknown as ShadowThreadsState;
    for (const p of game.players) {
      assert.equal(st.piecesByUid[p.uid].length, 3);
      assert.ok(st.piecesByUid[p.uid].every((pc) => pc.location === 'inHome'));
    }

    // Green home enters at R0_10 and moves strictly CCW: roll 2 -> R0_9
    const rolled = applyShadowThreadsAction(
      game,
      'u1',
      { type: 'roll', actionId: `roll_${n}_ccw`, _forcedRoll: 2 },
      { allowForcedRollForTest: true }
    );
    assert.equal(rolled.ok, true);
    const rst = rolled.game!.state as unknown as ShadowThreadsState;
    assert.equal(rst.lastRoll, 2);
    assert.equal(rst.phase, 'awaiting_move');
    assert.equal(rst.legalMoves.length, 3);
    for (const m of rst.legalMoves) {
      assert.deepEqual(m.path, ['R0_10', 'R0_9']);
      assert.equal(m.targetNodeId, 'R0_9');
    }
  }
});

test('stopping on a bridge node automatically crosses into the next ring/chain', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  // Green (u1) entry is R0_10; rolling 3 lands on R0_8 (bridge -> R1_6)
  const rolled = applyShadowThreadsAction(
    game,
    'u1',
    { type: 'roll', actionId: 'bridge_roll', _forcedRoll: 3 },
    { allowForcedRollForTest: true }
  );
  assert.equal(rolled.ok, true);
  const rst = rolled.game!.state as unknown as ShadowThreadsState;
  const move = rst.legalMoves[0];
  assert.equal(move.willCrossBridge, true);
  assert.deepEqual(move.path, ['R0_10', 'R0_9', 'R0_8', 'R1_6']);
  assert.equal(move.targetNodeId, 'R1_6');

  const moved = applyShadowThreadsAction(rolled.game!, 'u1', {
    type: 'move',
    actionId: 'bridge_move',
    pieceId: move.pieceId,
    targetNodeId: 'R1_6',
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.piecesByUid.u1[0].nodeId, 'R1_6');
});

test('duplicate actionId is strictly rejected (anti-replay & double-roll guard)', () => {
  const game = makeStartedMatch(2);
  const first = applyShadowThreadsAction(game, 'u1', {
    type: 'roll',
    actionId: 'unique_act_123',
  });
  assert.equal(first.ok, true);

  const dup = applyShadowThreadsAction(first.game!, 'u1', {
    type: 'roll',
    actionId: 'unique_act_123',
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.duplicate, true);
});

test('final gate R4_3 crosses into CENTER_GOLD and wins at 3/3', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  // Place u1 with 2 finished and 1 on R4_0 (CCW 1 step -> R4_3 -> crosses gate into CENTER_GOLD!)
  st.piecesByUid.u1[0].location = 'finished';
  st.piecesByUid.u1[0].nodeId = SHADOW_CENTER_NODE_ID;
  st.piecesByUid.u1[1].location = 'finished';
  st.piecesByUid.u1[1].nodeId = SHADOW_CENTER_NODE_ID;
  st.piecesByUid.u1[2].location = 'onBoard';
  st.piecesByUid.u1[2].nodeId = 'R4_0';

  const rolled = applyShadowThreadsAction(
    game,
    'u1',
    { type: 'roll', actionId: 'win_roll', _forcedRoll: 1 },
    { allowForcedRollForTest: true }
  );
  assert.equal(rolled.ok, true);
  const rst = rolled.game!.state as unknown as ShadowThreadsState;
  const finishMove = rst.legalMoves.find(
    (m) => m.pieceId === 'u1_p2' && m.targetNodeId === SHADOW_CENTER_NODE_ID
  );
  assert.ok(finishMove, 'Piece moving CCW from R4_0 to R4_3 must cross final gate to CENTER_GOLD');
  assert.equal(finishMove!.willCrossBridge, true);
  assert.deepEqual(finishMove!.path, ['R4_0', 'R4_3', SHADOW_CENTER_NODE_ID]);

  const won = applyShadowThreadsAction(rolled.game!, 'u1', {
    type: 'move',
    actionId: 'win_move',
    pieceId: finishMove!.pieceId,
    targetNodeId: SHADOW_CENTER_NODE_ID,
  });
  assert.equal(won.ok, true);
  assert.equal(won.game!.status, 'finished');
  assert.equal(won.game!.winnerUid, 'u1');
});

test('global cloak for 3 rolls hides ALL 3 pieces from opponents & reveals dice only', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  st.cloakNodeIds = ['R0_9'];
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R0_10';
  st.piecesByUid.u1[1].location = 'onBoard';
  st.piecesByUid.u1[1].nodeId = 'R0_11';
  st.piecesByUid.u1[2].location = 'onBoard';
  st.piecesByUid.u1[2].nodeId = 'R0_7';

  // Roll 1 CCW from R0_10 -> R0_9 (cloak node)
  const rolled = applyShadowThreadsAction(
    game,
    'u1',
    { type: 'roll', actionId: 'cloak_roll', _forcedRoll: 1 },
    { allowForcedRollForTest: true }
  );
  const moved = applyShadowThreadsAction(rolled.game!, 'u1', {
    type: 'move',
    actionId: 'cloak_move',
    pieceId: 'u1_p0',
    targetNodeId: 'R0_9',
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.playerCloakRollsRemaining.u1, 3);

  // Opponent view MUST strip ALL u1 onBoard nodeIds to null!
  const u2View = sanitizeShadowThreadsForViewer(moved.game!, 'u2')
    .state as unknown as ShadowThreadsState;
  assert.equal(u2View.lastRoll, 1, 'Opponent can still see dice roll');
  assert.equal(u2View.playerCloakRollsRemaining.u1, 3);
  assert.ok(u2View.piecesByUid.u1.every((pc) => pc.nodeId === null && pc.isHidden === true));
  assert.equal(u2View.processedActionIds, undefined, 'Action IDs must never leak to clients');

  // Owner view MUST see exact coordinates!
  const u1View = sanitizeShadowThreadsForViewer(moved.game!, 'u1')
    .state as unknown as ShadowThreadsState;
  assert.equal(u1View.piecesByUid.u1[0].nodeId, 'R0_9');
  assert.equal(u1View.piecesByUid.u1[1].nodeId, 'R0_11');
  assert.equal(u1View.piecesByUid.u1[2].nodeId, 'R0_7');
});

test('eating a cloaked opponent by guessing (CCW) returns piece home & breaks cloak immediately', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  // u1 is cloaked on R0_13
  st.playerCloakRollsRemaining.u1 = 3;
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R0_13';
  st.piecesByUid.u1[1].location = 'onBoard';
  st.piecesByUid.u1[1].nodeId = 'R0_11';
  // u2 stands on R0_14 -> rolls 1 CCW -> lands on R0_13 and eats u1!
  st.piecesByUid.u2[0].location = 'onBoard';
  st.piecesByUid.u2[0].nodeId = 'R0_14';
  game.currentTurnUid = 'u2';

  const rolled = applyShadowThreadsAction(
    game,
    'u2',
    { type: 'roll', actionId: 'guess_roll', _forcedRoll: 1 },
    { allowForcedRollForTest: true }
  );
  const moved = applyShadowThreadsAction(rolled.game!, 'u2', {
    type: 'move',
    actionId: 'guess_move',
    pieceId: 'u2_p0',
    targetNodeId: 'R0_13',
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.piecesByUid.u1[0].location, 'inHome', 'Captured piece returns to home');
  assert.equal(mst.piecesByUid.u1[0].nodeId, null);
  assert.equal(mst.playerCloakRollsRemaining.u1, 0, 'Cloak breaks immediately for ALL 3 pieces');
  assert.ok(mst.lastEatEvent, 'lastEatEvent must be recorded');
  assert.equal(mst.lastEatEvent!.victimUid, 'u1');
  assert.equal(mst.lastEatEvent!.brokeCloak, true);
  assert.equal(mst.lastEatEvent!.nodeId, 'R0_13');

  // After cloak breaks, u2 immediately sees u1's remaining piece on R0_11!
  const u2View = sanitizeShadowThreadsForViewer(moved.game!, 'u2')
    .state as unknown as ShadowThreadsState;
  assert.equal(u2View.piecesByUid.u1[1].nodeId, 'R0_11');
});

test('turn timeout auto-passes turn and reconnect serialization preserves state cleanly', () => {
  const game = makeStartedMatch(2);
  const serialized = JSON.parse(JSON.stringify(game)) as RoomGameState;
  assert.equal(serialized.currentTurnUid, 'u1');

  const moves = computeLegalMovesForPlayer(
    serialized.state as unknown as ShadowThreadsState,
    'u1',
    1
  );
  assert.equal(moves.length, 3);
  assert.equal(moves[0].targetNodeId, 'R0_10');

  const timedOut = applyShadowThreadsAction(serialized, 'u1', {
    type: 'timeout',
    actionId: 'timeout_1',
  });
  assert.equal(timedOut.ok, true);
  assert.equal(timedOut.game!.currentTurnUid, 'u2');
  const tst = timedOut.game!.state as unknown as ShadowThreadsState;
  assert.equal(tst.phase, 'awaiting_roll');
  assert.equal(tst.turnNumber, 2);
});
