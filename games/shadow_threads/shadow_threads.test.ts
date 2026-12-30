import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SHADOW_CENTER_NODE_ID,
  SHADOW_CLOAK_NODE_COUNT,
  SHADOW_CLOAK_ROTATE_EVERY_ROLLS,
  SHADOW_THREADS_MAP,
  addPlayerToShadowThreadsState,
  applyShadowThreadsAction,
  buildFirebaseSplitStates,
  computeLegalMovesForPlayer,
  createShadowThreadsGame,
  pickRandomCloakNodes,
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

test('map.json has 4 rings (40 nodes), exact 4->3->2->1 bridges, and 4 corner homes', () => {
  assert.equal(Object.keys(SHADOW_THREADS_MAP.ringRadii).length, 4);
  const ringNodes = SHADOW_THREADS_MAP.nodes.filter((n) => !n.isCenter);
  assert.equal(ringNodes.length, 40);
  assert.equal(ringNodes.filter((n) => n.ring === 1).length, 16);
  assert.equal(ringNodes.filter((n) => n.ring === 2).length, 12);
  assert.equal(ringNodes.filter((n) => n.ring === 3).length, 8);
  assert.equal(ringNodes.filter((n) => n.ring === 4).length, 4);

  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['1_to_2'], 4);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['2_to_3'], 3);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['3_to_4'], 2);
  assert.equal(SHADOW_THREADS_MAP.bridgeCounts['4_to_center'], 1);
  assert.equal(SHADOW_THREADS_MAP.bridges.length, 10);

  assert.equal(SHADOW_THREADS_MAP.homes.yellow.entryNodeId, 'R1_0');
  assert.equal(SHADOW_THREADS_MAP.homes.blue.entryNodeId, 'R1_4');
  assert.equal(SHADOW_THREADS_MAP.homes.red.entryNodeId, 'R1_8');
  assert.equal(SHADOW_THREADS_MAP.homes.green.entryNodeId, 'R1_12');

  const finalBridges = SHADOW_THREADS_MAP.bridges.filter((b) => b.to === SHADOW_CENTER_NODE_ID);
  assert.equal(finalBridges.length, 1);
  assert.equal(finalBridges[0].from, 'R4_0');

  assert.equal(SHADOW_CLOAK_NODE_COUNT, 2);
  const picked = pickRandomCloakNodes();
  assert.equal(picked.length, 2);
  for (const id of picked) {
    const node = SHADOW_THREADS_MAP.nodes.find((n) => n.id === id);
    assert.ok(node && node.ring >= 1 && node.ring <= 3);
  }
});

test('exiting home strictly requires rolling 6; rolls 1-5 auto-pass when all pieces are inHome', () => {
  const game = makeStartedMatch(2);

  for (const roll of [1, 2, 3, 4, 5]) {
    const moves = computeLegalMovesForPlayer(
      game.state as unknown as ShadowThreadsState,
      'u1',
      roll
    );
    assert.equal(moves.length, 0, `Roll ${roll} must not allow exiting home`);
  }

  const rolled3 = applyShadowThreadsAction(
    game,
    'u1',
    { type: 'roll', actionId: 'roll_no_six', _forcedRoll: 3 },
    { allowForcedRollForTest: true }
  );
  assert.equal(rolled3.ok, true);
  assert.equal(rolled3.game!.currentTurnUid, 'u2', 'Turn passes when no 6 is rolled with all pieces inHome');
  const stAfter = rolled3.game!.state as unknown as ShadowThreadsState;
  assert.equal(stAfter.phase, 'awaiting_roll');
  assert.ok(stAfter.lastEvent.includes('رقم 6'));
});

test('rolling 6 lets player exit home to entryNodeId OR move any on-board piece freely', () => {
  for (const n of [2, 4] as const) {
    const game = makeStartedMatch(n);
    const rolled6 = applyShadowThreadsAction(
      game,
      'u1',
      { type: 'roll', actionId: `roll_${n}_six`, _forcedRoll: 6 },
      { allowForcedRollForTest: true }
    );
    assert.equal(rolled6.ok, true);
    const rst = rolled6.game!.state as unknown as ShadowThreadsState;
    assert.equal(rst.lastRoll, 6);
    assert.equal(rst.phase, 'awaiting_move');
    assert.equal(rst.legalMoves.length, 3);
    for (const m of rst.legalMoves) {
      assert.deepEqual(m.path, ['R1_12']);
      assert.equal(m.targetNodeId, 'R1_12');
    }

    // Move piece out of home onto R1_12
    const movedOut = applyShadowThreadsAction(rolled6.game!, 'u1', {
      type: 'move',
      actionId: `exit_${n}`,
      pieceId: 'u1_p0',
      targetNodeId: 'R1_12',
    });
    assert.equal(movedOut.ok, true);
    const mst = movedOut.game!.state as unknown as ShadowThreadsState;
    assert.equal(mst.piecesByUid.u1[0].location, 'onBoard');
    assert.equal(mst.piecesByUid.u1[0].nodeId, 'R1_12');
  }

  // Now put u1_p0 on board (R1_12) and keep u1_p1, u1_p2 inHome:
  // On roll 6, player MUST be offered BOTH home exit (to R1_12) AND advancing u1_p0 by 6 steps CCW!
  const gameMixed = makeStartedMatch(2);
  const st = gameMixed.state as unknown as ShadowThreadsState;
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R1_12';

  const movesOn6 = computeLegalMovesForPlayer(st, 'u1', 6);
  const homeMove = movesOn6.find((m) => m.pieceId === 'u1_p1');
  const boardMove = movesOn6.find((m) => m.pieceId === 'u1_p0');
  assert.ok(homeMove && homeMove.targetNodeId === 'R1_12');
  // From R1_12 CCW 6 steps: R1_12 -> R1_13 -> R1_14 -> R1_15 -> R1_0 -> R1_1 -> R1_2 (bridge -> R2_1!)
  assert.ok(boardMove && boardMove.targetNodeId === 'R2_1' && boardMove.willCrossBridge === true);

  // On roll 2, ONLY u1_p0 (onBoard) may move — inHome pieces cannot!
  const movesOn2 = computeLegalMovesForPlayer(st, 'u1', 2);
  assert.equal(movesOn2.length, 1);
  assert.equal(movesOn2[0].pieceId, 'u1_p0');
  assert.equal(movesOn2[0].targetNodeId, 'R2_10');
});

test('stopping on bridge node R1_14 automatically crosses into R2_10', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  // Place u1_p0 already on board at R1_12; roll 2 -> R1_14 (bridge -> R2_10)
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R1_12';

  const rolled = applyShadowThreadsAction(
    game,
    'u1',
    { type: 'roll', actionId: 'bridge_roll', _forcedRoll: 2 },
    { allowForcedRollForTest: true }
  );
  assert.equal(rolled.ok, true);
  const rst = rolled.game!.state as unknown as ShadowThreadsState;
  const move = rst.legalMoves[0];
  assert.equal(move.willCrossBridge, true);
  assert.deepEqual(move.path, ['R1_12', 'R1_13', 'R1_14', 'R2_10']);
  assert.equal(move.targetNodeId, 'R2_10');

  const moved = applyShadowThreadsAction(rolled.game!, 'u1', {
    type: 'move',
    actionId: 'bridge_move',
    pieceId: move.pieceId,
    targetNodeId: 'R2_10',
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.piecesByUid.u1[0].nodeId, 'R2_10');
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

test('final gate R4_0 crosses into CENTER_GOLD and wins at 3/3', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  st.piecesByUid.u1[0].location = 'finished';
  st.piecesByUid.u1[0].nodeId = SHADOW_CENTER_NODE_ID;
  st.piecesByUid.u1[1].location = 'finished';
  st.piecesByUid.u1[1].nodeId = SHADOW_CENTER_NODE_ID;
  st.piecesByUid.u1[2].location = 'onBoard';
  st.piecesByUid.u1[2].nodeId = 'R4_3';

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
  assert.ok(finishMove, 'Piece moving CCW from R4_3 to R4_0 must cross final gate to CENTER_GOLD');
  assert.equal(finishMove!.willCrossBridge, true);
  assert.deepEqual(finishMove!.path, ['R4_3', 'R4_0', SHADOW_CENTER_NODE_ID]);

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

test('global cloak for 3 rolls hides ALL 3 pieces in sanitize & Firebase publicState split', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  st.cloakNodeIds = ['R1_13', 'R2_5'];
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R1_12';
  st.piecesByUid.u1[1].location = 'onBoard';
  st.piecesByUid.u1[1].nodeId = 'R1_11';
  st.piecesByUid.u1[2].location = 'onBoard';
  st.piecesByUid.u1[2].nodeId = 'R1_15';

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
    targetNodeId: 'R1_13',
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.playerCloakRollsRemaining.u1, 3);

  const u2View = sanitizeShadowThreadsForViewer(moved.game!, 'u2')
    .state as unknown as ShadowThreadsState;
  assert.equal(u2View.lastRoll, 1, 'Opponent can still see dice roll');
  assert.equal(u2View.playerCloakRollsRemaining.u1, 3);
  assert.ok(u2View.piecesByUid.u1.every((pc) => pc.nodeId === null && pc.isHidden === true));
  assert.equal(u2View.processedActionIds, undefined, 'Action IDs must never leak to clients');

  const u1View = sanitizeShadowThreadsForViewer(moved.game!, 'u1')
    .state as unknown as ShadowThreadsState;
  assert.equal(u1View.piecesByUid.u1[0].nodeId, 'R1_13');
  assert.equal(u1View.piecesByUid.u1[1].nodeId, 'R1_11');
  assert.equal(u1View.piecesByUid.u1[2].nodeId, 'R1_15');

  const split = buildFirebaseSplitStates(moved.game!);
  assert.ok(split.publicState.visiblePiecesByUid.u1.every((pc) => pc.nodeId === null && pc.isHidden === true));
  assert.equal(split.privatePositionsByUid.u1.pieces[0].nodeId, 'R1_13');
  assert.equal(split.privatePositionsByUid.u1.cloakRollsRemaining, 3);
});

test('eating a cloaked opponent by guessing returns piece home & breaks cloak immediately', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  st.playerCloakRollsRemaining.u1 = 3;
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R1_5';
  st.piecesByUid.u1[1].location = 'onBoard';
  st.piecesByUid.u1[1].nodeId = 'R1_9';
  st.piecesByUid.u2[0].location = 'onBoard';
  st.piecesByUid.u2[0].nodeId = 'R1_4';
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
    targetNodeId: 'R1_5',
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.piecesByUid.u1[0].location, 'inHome');
  assert.equal(mst.piecesByUid.u1[0].nodeId, null);
  assert.equal(mst.playerCloakRollsRemaining.u1, 0);
  assert.ok(mst.lastEatEvent);
  assert.equal(mst.lastEatEvent!.victimUid, 'u1');
  assert.equal(mst.lastEatEvent!.brokeCloak, true);
  assert.equal(mst.lastEatEvent!.nodeId, 'R1_5');

  const u2View = sanitizeShadowThreadsForViewer(moved.game!, 'u2')
    .state as unknown as ShadowThreadsState;
  assert.equal(u2View.piecesByUid.u1[1].nodeId, 'R1_9');
});

test('turn timeout auto-executes legal move when awaiting_move, auto-passes when awaiting_roll', () => {
  const game = makeStartedMatch(2);
  const serialized = JSON.parse(JSON.stringify(game)) as RoomGameState;

  const timedOutRoll = applyShadowThreadsAction(serialized, 'u1', {
    type: 'timeout',
    actionId: 'timeout_roll_1',
  });
  assert.equal(timedOutRoll.ok, true);
  assert.equal(timedOutRoll.game!.currentTurnUid, 'u2');

  // u2 rolls 6 -> can legally exit home; timeout auto-executes exiting home so room never stalls
  const rolledU2 = applyShadowThreadsAction(
    timedOutRoll.game!,
    'u2',
    { type: 'roll', actionId: 'u2_roll_for_timeout', _forcedRoll: 6 },
    { allowForcedRollForTest: true }
  );
  assert.equal(rolledU2.ok, true);
  const timedOutMove = applyShadowThreadsAction(rolledU2.game!, 'u2', {
    type: 'timeout',
    actionId: 'timeout_move_2',
  });
  assert.equal(timedOutMove.ok, true);
  assert.equal(timedOutMove.game!.currentTurnUid, 'u1');
  const tst = timedOutMove.game!.state as unknown as ShadowThreadsState;
  assert.equal(tst.phase, 'awaiting_roll');
  assert.ok(tst.piecesByUid.u2.some((pc) => pc.location === 'onBoard'));
});

test('stealth nodes rotate periodically every configured number of rolls', () => {
  const game = makeStartedMatch(2);
  const st = game.state as unknown as ShadowThreadsState;
  st.piecesByUid.u1[0].location = 'onBoard';
  st.piecesByUid.u1[0].nodeId = 'R1_12';
  st.roundRollCount = SHADOW_CLOAK_ROTATE_EVERY_ROLLS - 1;

  const rolled = applyShadowThreadsAction(
    game,
    'u1',
    { type: 'roll', actionId: 'rot_roll', _forcedRoll: 1 },
    { allowForcedRollForTest: true }
  );
  const rst = rolled.game!.state as unknown as ShadowThreadsState;
  const move = rst.legalMoves[0];
  const moved = applyShadowThreadsAction(rolled.game!, 'u1', {
    type: 'move',
    actionId: 'rot_move',
    pieceId: move.pieceId,
    targetNodeId: move.targetNodeId,
  });
  assert.equal(moved.ok, true);
  const mst = moved.game!.state as unknown as ShadowThreadsState;
  assert.equal(mst.cloakNodeIds.length, 2);
  assert.ok(mst.lastEvent.includes('تجددت مواقع عقدتي الاختفاء'));
});
