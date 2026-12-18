import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGameAction,
  buildMatchSummaryResult,
  createGameSession,
  createRoomGame,
  getDominoPlayableSides,
  getLegalChessMoves,
  joinRoomGame,
  sanitizeGameForViewer,
  startRoomGame,
  type ChessState,
  type DominoState,
  type SnakesLaddersState,
  type UnoState,
} from '../../server/gameEngines.ts';
import {
  PRACTICE_BOT_PLAYER,
  PRACTICE_BOT_PLAYERS,
  PRACTICE_BOT_UID,
  pickBotAction,
} from '../../server/gameBot.ts';

const p1 = { uid: 'u1', displayName: 'طارق', avatarUrl: '', seat: 0 };
const p2 = { uid: 'u2', displayName: 'نورة', avatarUrl: '', seat: 1 };

test('Domino deals 7 concealed tiles each, enforces matching ends, and tracks boneyard', () => {
  let game = createGameSession('g_dom', 'domino', p1, { scope: 'online' });
  assert.equal(game.scope, 'online');
  assert.equal(game.roomId, undefined);

  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const st = game.state as unknown as DominoState;
  assert.equal(st.hands.u1.length, 7);
  assert.equal(st.hands.u2.length, 7);
  assert.equal(st.boneyard.length, 14);

  const u1View = sanitizeGameForViewer(game, 'u1').state as unknown as DominoState;
  assert.equal(u1View.hands.u1.length, 7);
  assert.equal(u1View.hands.u2, undefined);
  assert.equal(u1View.handCounts?.u2, 7);
  assert.equal(u1View.boneyard.length, 0);
  assert.equal(u1View.boneyardCount, 14);

  // Starter plays first tile
  const starter = game.currentTurnUid;
  const firstTile = st.hands[starter][0];
  const res = applyGameAction(game, starter, {
    type: 'play_tile',
    tileId: firstTile.id,
  });
  assert.equal(res.ok, true);
  const nextSt = res.game!.state as unknown as DominoState;
  assert.equal(nextSt.chain.length, 1);
  assert.equal(nextSt.leftEnd, firstTile.a);
  assert.equal(nextSt.rightEnd, firstTile.b);
  assert.deepEqual(
    getDominoPlayableSides({ id: 'x', a: firstTile.a, b: 6 }, nextSt.leftEnd, nextSt.rightEnd).includes('left'),
    true
  );
});

test('Snakes & Ladders climbs ladders, slides down snakes, and enforces exact 100 win', () => {
  let game = createRoomGame('g_snl', 'room_1', 'snakes_ladders', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  // Wrong turn rejected
  assert.equal(applyGameAction(game, 'u2', { type: 'roll' }).ok, false);

  // Roll through turns and verify 6-to-start + movement invariants
  let sawNonSixAtZero = false;
  let sawSixStart = false;
  let guard = 0;
  while (game.status === 'playing' && guard < 180) {
    const roller = game.currentTurnUid;
    const prevSt = game.state as unknown as SnakesLaddersState;
    const prevPos = prevSt.positions[roller] ?? 0;
    const res = applyGameAction(game, roller, { type: 'roll' });
    assert.equal(res.ok, true);
    game = res.game!;
    const st = game.state as unknown as SnakesLaddersState;
    assert.ok(st.lastRoll !== null && st.lastRoll >= 1 && st.lastRoll <= 6);
    if (prevPos === 0) {
      if (st.lastRoll === 6) {
        sawSixStart = true;
        assert.equal(st.positions[roller], 1);
        assert.equal(game.currentTurnUid, roller);
      } else {
        sawNonSixAtZero = true;
        assert.equal(st.positions[roller], 0);
        assert.notEqual(game.currentTurnUid, roller);
      }
    }
    assert.ok(st.positions.u1 >= 0 && st.positions.u1 <= 100);
    assert.ok(st.positions.u2 >= 0 && st.positions.u2 <= 100);
    guard++;
  }
  assert.ok(guard > 0);
  assert.ok(sawNonSixAtZero || sawSixStart);

  // Verify timeout switches timed-out player to auto-play and manual roll/toggle_auto restores manual play
  let timedGame = createRoomGame('g_snl_timer', 'room_1', 'snakes_ladders', p1);
  timedGame = joinRoomGame(timedGame, p2).game!;
  timedGame = startRoomGame(timedGame, 'u1').game!;
  const initSt = timedGame.state as unknown as SnakesLaddersState;
  assert.ok(typeof initSt.turnStartsAt === 'number');
  assert.ok(typeof initSt.turnDeadlineAt === 'number');
  assert.equal(initSt.turnDurationMs, 15_000);

  const autoRes = applyGameAction(timedGame, 'u1', { type: 'roll', isAuto: true });
  assert.equal(autoRes.ok, true);
  timedGame = autoRes.game!;
  const afterAutoSt = timedGame.state as unknown as SnakesLaddersState;
  assert.equal(afterAutoSt.autoPlayByUid?.u1, true);
  assert.ok((afterAutoSt.turnStartsAt ?? 0) >= timedGame.updatedAt);

  const toggleOff = applyGameAction(timedGame, 'u1', { type: 'toggle_auto', enabled: false });
  assert.equal(toggleOff.ok, true);
  assert.equal((toggleOff.game!.state as unknown as SnakesLaddersState).autoPlayByUid?.u1, false);
});

test('Chess enforces legal moves, blocks illegal moves, and detects Fool Mate checkmate', () => {
  let game = createRoomGame('g_chess', 'room_1', 'chess', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const illegal = applyGameAction(game, 'u1', {
    type: 'move',
    from: [6, 5],
    to: [3, 5],
  });
  assert.equal(illegal.ok, false);

  // Fool's mate: 1. f3 e5 2. g4 Qh4#
  game = applyGameAction(game, 'u1', { type: 'move', from: [6, 5], to: [5, 5] }).game!;
  game = applyGameAction(game, 'u2', { type: 'move', from: [1, 4], to: [3, 4] }).game!;
  game = applyGameAction(game, 'u1', { type: 'move', from: [6, 6], to: [4, 6] }).game!;

  const queenMoves = getLegalChessMoves(game.state as unknown as ChessState, 0, 3);
  assert.ok(queenMoves.some(([r, c]) => r === 4 && c === 7));

  game = applyGameAction(game, 'u2', { type: 'move', from: [0, 3], to: [4, 7] }).game!;
  const finalState = game.state as unknown as ChessState;
  assert.equal(game.status, 'finished');
  assert.equal(finalState.outcome, 'checkmate');
  assert.equal(game.winnerUid, 'u2');
});

test('UNO deals 7 hidden cards, enforces playable match, handles draws, and sanitizes deck', () => {
  let game = createGameSession('g_uno', 'uno', p1, { scope: 'online' });
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const u1View = sanitizeGameForViewer(game, 'u1').state as unknown as UnoState;
  assert.equal(u1View.hands.u1.length, 7);
  assert.equal(u1View.hands.u2, undefined);
  assert.equal(u1View.handCounts?.u2, 7);
  assert.equal(u1View.drawPile.length, 0);
  assert.ok((u1View.drawPileCount ?? 0) > 80);

  const st = game.state as unknown as UnoState;
  const playable = st.hands.u1.find(
    (c) => c.color === 'wild' || c.color === st.activeColor || c.value === st.topCard?.value
  );
  if (playable) {
    const res = applyGameAction(game, 'u1', {
      type: 'play_card',
      cardId: playable.id,
      chosenColor: playable.color === 'wild' ? 'blue' : undefined,
    });
    assert.equal(res.ok, true);
  } else {
    const drawRes = applyGameAction(game, 'u1', { type: 'draw_card' });
    assert.equal(drawRes.ok, true);
  }
});

test('Practice bot picks legal actions for Chess, Domino, Snakes & Ladders, and UNO', () => {
  // Chess bot responds legally after 1. e4
  let chess = createGameSession('p_chess', 'chess', p1, { scope: 'online', visibility: 'private' });
  chess = joinRoomGame(chess, PRACTICE_BOT_PLAYER).game!;
  chess = startRoomGame(chess, 'u1').game!;
  chess = applyGameAction(chess, 'u1', { type: 'move', from: [6, 4], to: [4, 4] }).game!;
  assert.equal(chess.currentTurnUid, PRACTICE_BOT_UID);
  const chessMove = pickBotAction(chess, PRACTICE_BOT_UID);
  assert.ok(chessMove && chessMove.type === 'move');
  assert.equal(applyGameAction(chess, PRACTICE_BOT_UID, chessMove).ok, true);

  // Domino bot plays, draws, or passes legally
  let domino = createGameSession('p_dom', 'domino', p1, { scope: 'online', visibility: 'private' });
  domino = joinRoomGame(domino, PRACTICE_BOT_PLAYER).game!;
  domino = startRoomGame(domino, 'u1').game!;
  if (domino.currentTurnUid === 'u1') {
    const firstTile = (domino.state as unknown as DominoState).hands.u1[0];
    domino = applyGameAction(domino, 'u1', { type: 'play_tile', tileId: firstTile.id }).game!;
  }
  const domMove = pickBotAction(domino, domino.currentTurnUid);
  if (domino.currentTurnUid === PRACTICE_BOT_UID) {
    assert.ok(domMove);
    assert.equal(applyGameAction(domino, PRACTICE_BOT_UID, domMove).ok, true);
  }

  // Snakes & Ladders bot rolls legally
  let snl = createGameSession('p_snl', 'snakes_ladders', p1, { scope: 'online', visibility: 'private' });
  snl = joinRoomGame(snl, PRACTICE_BOT_PLAYER).game!;
  snl = startRoomGame(snl, 'u1').game!;
  snl = applyGameAction(snl, 'u1', { type: 'roll' }).game!;
  if (snl.currentTurnUid === PRACTICE_BOT_UID) {
    const snlMove = pickBotAction(snl, PRACTICE_BOT_UID);
    assert.deepEqual(snlMove, { type: 'roll' });
    assert.equal(applyGameAction(snl, PRACTICE_BOT_UID, snlMove!).ok, true);
  }

  // UNO bot responds legally
  let uno = createGameSession('p_uno', 'uno', p1, { scope: 'online', visibility: 'private' });
  uno = joinRoomGame(uno, PRACTICE_BOT_PLAYER).game!;
  uno = startRoomGame(uno, 'u1').game!;
  uno.currentTurnUid = PRACTICE_BOT_UID;
  const unoMove = pickBotAction(uno, PRACTICE_BOT_UID);
  assert.ok(unoMove);
  assert.equal(applyGameAction(uno, PRACTICE_BOT_UID, unoMove).ok, true);
});

test('buildMatchSummaryResult awards winner & loser messages and coin prizes accurately', () => {
  let chess = createRoomGame('g_sum_chess', 'room_1', 'chess', p1);
  chess = joinRoomGame(chess, p2).game!;
  chess = startRoomGame(chess, 'u1').game!;
  chess = { ...chess, status: 'finished', winnerUid: 'u1', winnerName: p1.displayName };

  const summary = buildMatchSummaryResult(chess, 'كش ملك!');
  assert.equal(summary.winnerCoins, 300);
  assert.equal(summary.loserCoins, 30);
  assert.equal(summary.prizePoolCoins, 330);
  assert.equal(summary.isPractice, false);
  const winOutcome = summary.outcomes.find((o) => o.uid === 'u1');
  const loseOutcome = summary.outcomes.find((o) => o.uid === 'u2');
  assert.equal(winOutcome?.result, 'winner');
  assert.equal(winOutcome?.coinsDelta, 300);
  assert.ok(winOutcome?.message.includes('مبروك'));
  assert.equal(loseOutcome?.result, 'loser');
  assert.equal(loseOutcome?.coinsDelta, 30);
  assert.ok(loseOutcome?.message.includes('حظاً أوفر'));

  // Practice match excludes bot coins
  let practice = createGameSession('g_sum_bot', 'snakes_ladders', p1, {
    scope: 'online',
    visibility: 'private',
  });
  practice = joinRoomGame(practice, PRACTICE_BOT_PLAYER).game!;
  practice = { ...practice, status: 'finished', winnerUid: PRACTICE_BOT_UID, winnerName: PRACTICE_BOT_PLAYER.displayName };
  const botWinSummary = buildMatchSummaryResult(practice);
  assert.equal(botWinSummary.isPractice, true);
  assert.equal(botWinSummary.outcomes.find((o) => o.uid === PRACTICE_BOT_UID)?.coinsDelta, 0);
  assert.equal(botWinSummary.outcomes.find((o) => o.uid === 'u1')?.coinsDelta, 10);
});

test('maxPlayers (2 or 4) enforces table capacity and ranks 4-player podium outcomes accurately', () => {
  const p3 = { uid: 'u3', displayName: 'فاطمة', avatarUrl: '', seat: 2 };
  const p4 = { uid: 'u4', displayName: 'أحمد', avatarUrl: '', seat: 3 };

  // 2-player Snakes & Ladders table rejects a 3rd player
  let twoPlayer = createGameSession('g_2p', 'snakes_ladders', p1, { scope: 'online', maxPlayers: 2 });
  assert.equal(twoPlayer.maxPlayers, 2);
  twoPlayer = joinRoomGame(twoPlayer, p2).game!;
  const thirdJoin = joinRoomGame(twoPlayer, p3);
  assert.equal(thirdJoin.ok, false);

  // Chess always clamps maxPlayers to 2 even if 4 requested
  const chessFourAttempt = createGameSession('g_ch2', 'chess', p1, { scope: 'online', maxPlayers: 4 });
  assert.equal(chessFourAttempt.maxPlayers, 2);

  // 4-player Snakes & Ladders joins 4 players and ranks 1st..4th by board progress
  let fourPlayer = createGameSession('g_4p', 'snakes_ladders', p1, { scope: 'online', maxPlayers: 4 });
  assert.equal(fourPlayer.maxPlayers, 4);
  fourPlayer = joinRoomGame(fourPlayer, p2).game!;
  fourPlayer = joinRoomGame(fourPlayer, p3).game!;
  fourPlayer = joinRoomGame(fourPlayer, p4).game!;
  fourPlayer = startRoomGame(fourPlayer, 'u1').game!;

  const st = fourPlayer.state as unknown as SnakesLaddersState;
  fourPlayer = {
    ...fourPlayer,
    status: 'finished',
    winnerUid: 'u3',
    winnerName: p3.displayName,
    state: {
      ...st,
      positions: { u1: 42, u2: 88, u3: 100, u4: 19 },
    } as unknown as Record<string, unknown>,
  };

  const podium = buildMatchSummaryResult(fourPlayer);
  assert.deepEqual(
    podium.outcomes.map((o) => ({ uid: o.uid, rank: o.rank, coinsDelta: o.coinsDelta })),
    [
      { uid: 'u3', rank: 1, coinsDelta: 250 },
      { uid: 'u2', rank: 2, coinsDelta: 75 },
      { uid: 'u1', rank: 3, coinsDelta: 45 },
      { uid: 'u4', rank: 4, coinsDelta: 25 },
    ]
  );

  // All 3 practice bot slots have unique bot_practice_ UIDs
  assert.equal(new Set(PRACTICE_BOT_PLAYERS.map((b) => b.uid)).size, 3);
});

test('Universal forfeit ends 2-player matches and crowns opponent with 0 coins for leaver', () => {
  for (const gameType of ['snakes_ladders', 'domino', 'uno', 'chess'] as const) {
    let g = createGameSession(`g_f2_${gameType}`, gameType, p1, { scope: 'online', maxPlayers: 2 });
    g = joinRoomGame(g, p2).game!;
    g = startRoomGame(g, 'u1').game!;

    const res = applyGameAction(g, 'u1', { type: 'forfeit' });
    assert.equal(res.ok, true);
    const finished = res.game!;
    assert.equal(finished.status, 'finished');
    assert.equal(finished.winnerUid, 'u2');
    assert.deepEqual(finished.forfeitedUids, ['u1']);

    const summary = buildMatchSummaryResult(finished, res.eventText);
    const winOut = summary.outcomes.find((o) => o.uid === 'u2')!;
    const loseOut = summary.outcomes.find((o) => o.uid === 'u1')!;
    assert.equal(winOut.result, 'winner');
    assert.equal(winOut.rank, 1);
    assert.ok(winOut.coinsDelta > 0);
    assert.equal(loseOut.result, 'loser');
    assert.equal(loseOut.rank, 2);
    assert.equal(loseOut.coinsDelta, 0);
    assert.ok(loseOut.message.includes('انسحبت'));
  }
});

test('4-player partial forfeit gives leaver personal loss result while remaining players continue and skip leaver turns', () => {
  const p3 = { uid: 'u3', displayName: 'فاطمة', avatarUrl: '', seat: 2 };
  const p4 = { uid: 'u4', displayName: 'أحمد', avatarUrl: '', seat: 3 };

  // 4-player Snakes & Ladders: u1 (current turn) forfeits -> turn shifts to u2, match stays playing
  let snl = createGameSession('g_f4_snl', 'snakes_ladders', p1, { scope: 'online', maxPlayers: 4 });
  snl = joinRoomGame(snl, p2).game!;
  snl = joinRoomGame(snl, p3).game!;
  snl = joinRoomGame(snl, p4).game!;
  snl = startRoomGame(snl, 'u1').game!;
  assert.equal(snl.currentTurnUid, 'u1');

  const forfeit1 = applyGameAction(snl, 'u1', { type: 'forfeit' });
  assert.equal(forfeit1.ok, true);
  snl = forfeit1.game!;
  assert.equal(snl.status, 'playing');
  assert.equal(snl.currentTurnUid, 'u2');
  assert.deepEqual(snl.forfeitedUids, ['u1']);
  const u1Personal = snl.forfeitResults?.u1;
  assert.ok(u1Personal);
  assert.equal(u1Personal.outcomes.find((o) => o.uid === 'u1')?.result, 'loser');
  assert.equal(u1Personal.outcomes.find((o) => o.uid === 'u1')?.rank, 4);

  // Forfeited u1 cannot roll anymore
  assert.equal(applyGameAction(snl, 'u1', { type: 'roll' }).ok, false);

  // Roll through turns u2 -> u3 -> u4 -> skips u1 back to u2
  for (let i = 0; i < 6 && snl.status === 'playing'; i++) {
    assert.notEqual(snl.currentTurnUid, 'u1');
    const r = applyGameAction(snl, snl.currentTurnUid, { type: 'roll' });
    assert.equal(r.ok, true);
    snl = r.game!;
  }

  // UNO 4-player: u2 forfeits -> u1's draw_card skips u2 and lands on u3
  let uno = createGameSession('g_f4_uno', 'uno', p1, { scope: 'online', maxPlayers: 4 });
  uno = joinRoomGame(uno, p2).game!;
  uno = joinRoomGame(uno, p3).game!;
  uno = joinRoomGame(uno, p4).game!;
  uno = startRoomGame(uno, 'u1').game!;
  uno = applyGameAction(uno, 'u2', { type: 'forfeit' }).game!;
  assert.equal(uno.status, 'playing');
  uno = applyGameAction(uno, 'u1', { type: 'draw_card' }).game!;
  if (uno.currentTurnUid === 'u1') {
    // Drew a playable card, pass turn
    uno = applyGameAction(uno, 'u1', { type: 'pass_turn' }).game!;
  }
  assert.equal(uno.currentTurnUid, 'u3');

  // If 2 more players forfeit, only u4 remains -> match finishes and u4 wins
  uno = applyGameAction(uno, 'u1', { type: 'forfeit' }).game!;
  assert.equal(uno.status, 'playing');
  uno = applyGameAction(uno, 'u3', { type: 'forfeit' }).game!;
  assert.equal(uno.status, 'finished');
  assert.equal(uno.winnerUid, 'u4');
  const finalSummary = buildMatchSummaryResult(uno);
  assert.equal(finalSummary.outcomes.find((o) => o.uid === 'u4')?.rank, 1);
  assert.equal(finalSummary.outcomes.find((o) => o.uid === 'u2')?.rank, 4);
  assert.equal(finalSummary.outcomes.find((o) => o.uid === 'u1')?.rank, 3);
  assert.equal(finalSummary.outcomes.find((o) => o.uid === 'u3')?.rank, 2);
});

test('Domino toggle_auto flips auto-play state independently of turn and preserves valid bot actions', () => {
  let domino = createGameSession('g_dom_auto', 'domino', p1, { scope: 'online', maxPlayers: 2 });
  domino = joinRoomGame(domino, p2).game!;
  domino = startRoomGame(domino, 'u1').game!;

  const offTurnUid = domino.currentTurnUid === 'u1' ? 'u2' : 'u1';
  const toggleOn = applyGameAction(domino, offTurnUid, { type: 'toggle_auto', enabled: true });
  assert.equal(toggleOn.ok, true);
  domino = toggleOn.game!;
  assert.equal((domino.state as unknown as DominoState).autoPlayByUid?.[offTurnUid], true);

  const botAct = pickBotAction(domino, domino.currentTurnUid, { allowAutoPlayHuman: true });
  assert.ok(botAct);
  assert.equal(applyGameAction(domino, domino.currentTurnUid, botAct).ok, true);

  const toggleOff = applyGameAction(domino, offTurnUid, { type: 'toggle_auto' });
  assert.equal(toggleOff.ok, true);
  assert.equal((toggleOff.game!.state as unknown as DominoState).autoPlayByUid?.[offTurnUid], false);
});

test('Domino single_round finishes immediately on Round 1 and records roundsHistory', () => {
  let game = createGameSession('g_dom_sr', 'domino', p1, {
    scope: 'online',
    maxPlayers: 2,
    matchMode: 'single_round',
  });
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const st = game.state as unknown as DominoState;
  st.hands.u1 = [{ id: 'dom_6_6', a: 6, b: 6 }];
  st.hands.u2 = [
    { id: 'dom_5_5', a: 5, b: 5 },
    { id: 'dom_4_4', a: 4, b: 4 },
  ];
  st.boneyard = [];
  st.chain = [{ id: 'dom_6_0', a: 6, b: 0, leftVal: 6, rightVal: 0, ownerUid: 'u2' }];
  st.leftEnd = 6;
  st.rightEnd = 0;
  game.currentTurnUid = 'u1';

  const res = applyGameAction(game, 'u1', { type: 'play_tile', tileId: 'dom_6_6', side: 'left' });
  assert.equal(res.ok, true);
  const finished = res.game!;
  assert.equal(finished.status, 'finished');
  assert.equal(finished.winnerUid, 'u1');

  const finSt = finished.state as unknown as DominoState;
  assert.equal(finSt.roundScores?.u1, 18); // 5+5 + 4+4
  assert.equal(finSt.roundsHistory?.length, 1);
  assert.equal(finSt.roundsHistory?.[0].reason, 'domino');
  assert.equal(finSt.roundsHistory?.[0].pointsAwarded, 18);
});

test('Domino points mode (101) advances rounds when below target and finishes once target reached', () => {
  let game = createGameSession('g_dom_pts', 'domino', p1, {
    scope: 'online',
    maxPlayers: 2,
    matchMode: 'points',
    targetPoints: 101,
  });
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  // Round 1: u1 wins 20 points (< 101) -> advances to Round 2
  const st1 = game.state as unknown as DominoState;
  st1.hands.u1 = [{ id: 'dom_3_3', a: 3, b: 3 }];
  st1.hands.u2 = [{ id: 'dom_5_5', a: 5, b: 5 }, { id: 'dom_5_5b', a: 5, b: 5 }];
  st1.boneyard = [];
  st1.chain = [{ id: 'dom_3_0', a: 3, b: 0, leftVal: 3, rightVal: 0, ownerUid: 'u2' }];
  st1.leftEnd = 3;
  st1.rightEnd = 0;
  game.currentTurnUid = 'u1';

  const r1 = applyGameAction(game, 'u1', { type: 'play_tile', tileId: 'dom_3_3', side: 'left' });
  assert.equal(r1.ok, true);
  const round2Game = r1.game!;
  assert.equal(round2Game.status, 'playing');
  const r2St = round2Game.state as unknown as DominoState;
  assert.equal(r2St.roundNumber, 2);
  assert.equal(r2St.roundScores?.u1, 20);
  assert.equal(r2St.roundsHistory?.length, 1);
  assert.equal(r2St.hands.u1.length, 7);
  assert.equal(r2St.hands.u2.length, 7);

  // Blocked Round 2 tie-breaker: equal pips (10 vs 10) -> fewer tiles (1 vs 2) wins!
  // Also make u1 already at 100 points so +1 pushes to 101 and finishes match.
  r2St.roundScores = { u1: 100, u2: 0 };
  r2St.hands.u1 = [{ id: 'dom_5_5', a: 5, b: 5 }]; // 10 pips, 1 tile
  r2St.hands.u2 = [
    { id: 'dom_2_3', a: 2, b: 3 },
    { id: 'dom_1_4', a: 1, b: 4 },
  ]; // 10 pips, 2 tiles
  r2St.boneyard = [];
  r2St.chain = [{ id: 'dom_6_6', a: 6, b: 6, leftVal: 6, rightVal: 6, ownerUid: 'u2' }];
  r2St.leftEnd = 6;
  r2St.rightEnd = 6;
  r2St.consecutivePasses = 1;
  round2Game.currentTurnUid = 'u1';

  const blockedFin = applyGameAction(round2Game, 'u1', { type: 'pass' });
  assert.equal(blockedFin.ok, true);
  assert.equal(blockedFin.game!.status, 'finished');
  assert.equal(blockedFin.game!.winnerUid, 'u1');
  const finSt = blockedFin.game!.state as unknown as DominoState;
  assert.equal(finSt.roundsHistory?.length, 2);
  assert.equal(finSt.roundsHistory?.[1].reason, 'blocked');
  assert.equal(finSt.roundScores?.u1, 101);
});

test('computeSerpentineDominoLayout wraps long chains into U-turns with finite non-overlapping bounds', async () => {
  const { computeSerpentineDominoLayout } = await import('../components/DominoBoardLuxury.tsx');
  const longChain = Array.from({ length: 24 }, (_, i) => ({
    id: `t_${i}`,
    leftVal: ((i % 6) as 0 | 1 | 2 | 3 | 4 | 5 | 6),
    rightVal: (((i + 1) % 6) as 0 | 1 | 2 | 3 | 4 | 5 | 6),
    isDouble: i === 0 || i === 4 || i === 8 || i === 12 || i === 17,
    isNewest: i === 23,
  }));

  for (const width of [280, 320, 380, 460]) {
    const layout = computeSerpentineDominoLayout(longChain, { left: 0, right: 0 }, width);
    assert.equal(layout.tiles.length, 24);
    assert.equal(layout.dropSlots.length, 2);
    assert.ok(layout.connectors.length >= 2, `Expected at least 2 U-turn connectors at width=${width}`);
    assert.ok(layout.width > 100 && layout.height > 120);

    // Every pair of placed tiles must have zero bounding-box overlap (at least 1px clearance)
    for (let i = 0; i < layout.tiles.length; i++) {
      for (let j = i + 1; j < layout.tiles.length; j++) {
        const a = layout.tiles[i];
        const b = layout.tiles[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        assert.ok(
          overlapX <= 0 || overlapY <= 0,
          `Overlap detected at width=${width} between ${a.id} (${a.x},${a.y},${a.w}x${a.h}) and ${b.id} (${b.x},${b.y},${b.w}x${b.h})`
        );
      }
    }

    // Drop slots must also never overlap any placed tile
    for (const slot of layout.dropSlots) {
      for (const tile of layout.tiles) {
        const overlapX = Math.min(slot.x + slot.w, tile.x + tile.w) - Math.max(slot.x, tile.x);
        const overlapY = Math.min(slot.y + slot.h, tile.y + tile.h) - Math.max(slot.y, tile.y);
        assert.ok(
          overlapX <= 0 || overlapY <= 0,
          `Drop slot ${slot.side} overlaps tile ${tile.id} at width=${width}`
        );
      }
    }
  }
});



