import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  arrangePlayersAroundUnoTable,
  canPlayCardInTurn,
  classifyUnoCardEffect,
  computeNextUnoPlayerIndex,
  computeUnoTurnTimerState,
  createStandardUnoDeck,
  findCatchableUnoOpponent,
  getUnoCardVisualOpacity,
  isUnoCardPlayable,
  resolveUnoCardRenderSpec,
  resolveUnoTransitionSounds,
  UNO_CARD_ASSETS,
  UNO_UI_ASSETS,
  UNO_UI_V2_ASSETS,
  UNO_UI_V3_ASSETS,
} from './unoEngine.ts';
import { SFX_PATHS, UNO_AUDIO_FILES, UnoAudioManager } from '../audioManager.ts';

test('createStandardUnoDeck creates 108 valid UNO cards', () => {
  const deck = createStandardUnoDeck();
  assert.equal(deck.length, 108);
  assert.equal(deck.filter((c) => c.value === 'wild').length, 4);
  assert.equal(deck.filter((c) => c.value === 'wild4').length, 4);
  assert.equal(deck.filter((c) => c.color === 'red').length, 25);
  assert.equal(deck.filter((c) => c.color === 'blue').length, 25);
  assert.equal(deck.filter((c) => c.color === 'yellow').length, 25);
  assert.equal(deck.filter((c) => c.color === 'green').length, 25);
  assert.equal(new Set(deck.map((c) => c.id)).size, 108);
});

test('isUnoCardPlayable and canPlayCardInTurn enforce color, value, wild, and drawn_playable rules', () => {
  const top = { id: 't1', color: 'blue' as const, value: '7' };
  assert.equal(isUnoCardPlayable({ id: 'c1', color: 'blue', value: '2' }, top, 'blue'), true);
  assert.equal(isUnoCardPlayable({ id: 'c2', color: 'red', value: '7' }, top, 'blue'), true);
  assert.equal(isUnoCardPlayable({ id: 'c3', color: 'wild', value: 'wild' }, top, 'blue'), true);
  assert.equal(isUnoCardPlayable({ id: 'c4', color: 'green', value: '3' }, top, 'blue'), false);

  const drawnState = {
    topCard: top,
    activeColor: 'blue' as const,
    phase: 'drawn_playable' as const,
    drawnCardId: 'drawn_1',
  };
  assert.equal(
    canPlayCardInTurn({ id: 'other', color: 'blue', value: '4' }, drawnState, true),
    false
  );
  assert.equal(
    canPlayCardInTurn({ id: 'drawn_1', color: 'blue', value: '4' }, drawnState, true),
    true
  );
  assert.equal(
    canPlayCardInTurn({ id: 'drawn_1', color: 'blue', value: '4' }, drawnState, false),
    false
  );
});

test('getUnoCardVisualOpacity keeps unplayable cards at 0.45 during player turn', () => {
  assert.equal(getUnoCardVisualOpacity(true, true), 1);
  assert.equal(getUnoCardVisualOpacity(false, true), 0.45);
  assert.equal(getUnoCardVisualOpacity(false, false), 0.88);
});

test('classifyUnoCardEffect maps special cards to exact effects and sounds', () => {
  assert.deepEqual(classifyUnoCardEffect({ id: '1', color: 'wild', value: 'wild4' }), {
    soundKey: 'sfx_draw_penalty',
    skipNext: true,
    drawCount: 4,
    reversesDirection: false,
    requiresColorChoice: true,
  });
  assert.deepEqual(classifyUnoCardEffect({ id: '2', color: 'green', value: 'draw2' }), {
    soundKey: 'sfx_draw_penalty',
    skipNext: true,
    drawCount: 2,
    reversesDirection: false,
    requiresColorChoice: false,
  });
  assert.equal(
    classifyUnoCardEffect({ id: '3', color: 'red', value: 'skip' }).skipNext,
    true
  );
  assert.equal(
    classifyUnoCardEffect({ id: '4', color: 'yellow', value: 'reverse' }).reversesDirection,
    true
  );
  assert.equal(
    classifyUnoCardEffect({ id: '5', color: 'wild', value: 'wild' }).requiresColorChoice,
    true
  );
  assert.equal(
    classifyUnoCardEffect({ id: '6', color: 'blue', value: '5' }).soundKey,
    'sfx_card_play'
  );
});

test('computeNextUnoPlayerIndex handles direction, skip, and forfeited seats', () => {
  const players = [{ uid: 'p1' }, { uid: 'p2' }, { uid: 'p3' }, { uid: 'p4' }];
  assert.equal(computeNextUnoPlayerIndex(players, 0, 1, 1), 1);
  assert.equal(computeNextUnoPlayerIndex(players, 0, 1, 2), 2);
  assert.equal(computeNextUnoPlayerIndex(players, 0, -1, 1), 3);
  assert.equal(computeNextUnoPlayerIndex(players, 0, 1, 1, ['p2']), 2);
});

test('findCatchableUnoOpponent detects opponent with 1 card who forgot UNO', () => {
  const players = [
    { uid: 'me', displayName: 'أنا' },
    { uid: 'op1', displayName: 'سارة' },
    { uid: 'op2', displayName: 'خالد' },
  ];
  const catchable = findCatchableUnoOpponent(players, 'me', {
    handCounts: { me: 3, op1: 1, op2: 1 },
    unoCalledBy: { op1: true, op2: false },
  });
  assert.equal(catchable?.uid, 'op2');

  const none = findCatchableUnoOpponent(
    players,
    'me',
    { handCounts: { me: 3, op1: 1, op2: 1 }, unoCalledBy: { op1: true, op2: false } },
    ['op2']
  );
  assert.equal(none, null);
});

test('arrangePlayersAroundUnoTable places self at bottom podium', () => {
  const players = [
    { uid: 'u0', seat: 0 },
    { uid: 'u1', seat: 1 },
    { uid: 'u2', seat: 2 },
    { uid: 'u3', seat: 3 },
  ];
  const seats = arrangePlayersAroundUnoTable(players, 'u2');
  assert.equal(seats.bottom?.uid, 'u2');
  assert.equal(seats.left?.uid, 'u3');
  assert.equal(seats.top?.uid, 'u0');
  assert.equal(seats.right?.uid, 'u1');
});

test('resolveUnoCardRenderSpec uses verified specials and blank royal templates for numbers', () => {
  const wild4 = resolveUnoCardRenderSpec({ id: 'w4', color: 'wild', value: 'wild4' });
  assert.equal(wild4.baseImage, UNO_CARD_ASSETS.wild4);
  assert.equal(wild4.needsOverlay, false);

  const greenDraw2 = resolveUnoCardRenderSpec({ id: 'g2', color: 'green', value: 'draw2' });
  assert.equal(greenDraw2.baseImage, UNO_CARD_ASSETS.greenDraw2);
  assert.equal(greenDraw2.needsOverlay, false);

  const blueSeven = resolveUnoCardRenderSpec({ id: 'b7', color: 'blue', value: '7' });
  assert.equal(blueSeven.baseImage, UNO_CARD_ASSETS.blankBlue);
  assert.equal(blueSeven.needsOverlay, true);
  assert.equal(blueSeven.centerText, '7');
});

test('all referenced UNO UI, card, and audio assets exist on disk with non-zero size', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const allAssets = [
    ...Object.values(UNO_UI_ASSETS),
    ...Object.values(UNO_UI_V2_ASSETS),
    ...Object.values(UNO_UI_V3_ASSETS),
    ...Object.values(UNO_CARD_ASSETS),
    ...Object.values(UNO_AUDIO_FILES),
  ];

  assert.equal(Object.keys(UNO_AUDIO_FILES).length, 12);
  for (const relUrl of allAssets) {
    const filePath = path.join(publicDir, relUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing asset file: ${relUrl}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 100, `Asset file looks empty/corrupt: ${relUrl} (${stat.size} bytes)`);
  }
});

test('UnoAudioManager enforces 100ms SFX cooldown, independent mutes, and Agora auto-ducking', () => {
  const mgr = new UnoAudioManager();
  assert.equal(mgr.canPlaySfx('sfx_card_play', 1000), true);
  assert.equal(mgr.canPlaySfx('sfx_card_play', 1050), false);
  assert.equal(mgr.canPlaySfx('sfx_card_play', 1100), true);

  // Different SFX keys do not block each other
  assert.equal(mgr.canPlaySfx('sfx_card_draw', 1100), true);

  // Ducking while Agora speaker is active
  assert.equal(mgr.getSnapshot().targetBgmVolume, 0.26);
  mgr.setAgoraSpeaking(true);
  assert.equal(mgr.getSnapshot().agoraSpeaking, true);
  assert.equal(mgr.getSnapshot().targetBgmVolume, 0.06);

  // Independent BGM mute does not mute SFX or Mic
  mgr.setBgmMuted(true);
  assert.equal(mgr.getSnapshot().targetBgmVolume, 0);
  assert.equal(mgr.getSnapshot().sfxMuted, false);
  assert.equal(mgr.canPlaySfx('sfx_uno_call', 2000), true);

  // Mic toggle is independent from SFX/BGM
  mgr.setMicMuted(false);
  assert.equal(mgr.getSnapshot().micMuted, false);
  assert.equal(mgr.getSnapshot().bgmMuted, true);

  mgr.setSfxMuted(true);
  assert.equal(mgr.canPlaySfx('sfx_uno_call', 3000), false);
});

test('SFX_PATHS matches all 12 exact case-sensitive audio filenames and resolves engine transitions', () => {
  assert.equal(SFX_PATHS, UNO_AUDIO_FILES);
  const expectedNames = [
    'bgm_royal_loop.mp3',
    'sfx_shuffle.mp3',
    'sfx_card_play.mp3',
    'sfx_card_draw.mp3',
    'sfx_skip.mp3',
    'sfx_reverse.mp3',
    'sfx_draw_penalty.mp3',
    'sfx_wild_color.mp3',
    'sfx_uno_call.mp3',
    'sfx_uno_penalty.mp3',
    'sfx_timer_tick.mp3',
    'sfx_victory.mp3',
  ];
  for (const fname of expectedNames) {
    assert.ok(
      Object.values(SFX_PATHS).includes(`/assets/audio/uno/${fname}`),
      `Missing literal SFX_PATHS entry for ${fname}`
    );
  }

  const base = {
    status: 'playing',
    topCardId: 't1',
    topCardValue: '5',
    activeColor: 'red' as const,
    direction: 1 as const,
    drawPileCount: 40,
    unoCalledCount: 0,
    lastEvent: '',
  };

  // No sound when state is unchanged (rejected card / raw tap)
  assert.deepEqual(resolveUnoTransitionSounds(base, { ...base }), []);

  // Valid card play
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, topCardId: 't2', topCardValue: '9' }),
    ['sfx_card_play']
  );

  // Skip, Reverse, Draw2, Wild color, Wild4
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, topCardId: 't3', topCardValue: 'skip' }),
    ['sfx_skip']
  );
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, topCardId: 't4', topCardValue: 'reverse', direction: -1 }),
    ['sfx_reverse']
  );
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, topCardId: 't5', topCardValue: 'draw2' }),
    ['sfx_draw_penalty']
  );
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, topCardId: 't6', topCardValue: 'wild', activeColor: 'blue' }),
    ['sfx_wild_color']
  );
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, topCardId: 't7', topCardValue: 'wild4', activeColor: 'green' }),
    ['sfx_draw_penalty']
  );

  // Deck reshuffle
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, drawPileCount: 60 }),
    ['sfx_shuffle']
  );

  // Normal draw vs UNO call vs forget-UNO catch penalty
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, lastEvent: 'سحب طارق بطاقة' }),
    ['sfx_card_draw']
  );
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, unoCalledCount: 1 }),
    ['sfx_uno_call']
  );
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, lastEvent: 'عقوبة نسي أونو على فيصل (+2)' }),
    ['sfx_uno_penalty']
  );

  // Victory pauses BGM
  assert.deepEqual(
    resolveUnoTransitionSounds(base, { ...base, status: 'finished' }),
    ['sfx_victory']
  );
  const mgr = new UnoAudioManager();
  mgr.playVictory();
  assert.equal(mgr.getSnapshot().bgmPausedForVictory, true);
  mgr.startBgm();
  assert.equal(mgr.getSnapshot().bgmPausedForVictory, false);
});

test('computeUnoTurnTimerState syncs to server deadline and never stalls at 0s on match start', () => {
  // Missing server timestamps at round start still fall back safely to 25s
  const startFallback = computeUnoTurnTimerState({
    status: 'playing',
    elapsedLocalMs: 0,
  });
  assert.equal(startFallback.secondsLeft, 25);
  assert.equal(startFallback.progress, 1);

  // Synced server deadline
  const synced = computeUnoTurnTimerState({
    status: 'playing',
    turnDurationMs: 25_000,
    turnDeadlineAt: 100_000 + 25_000,
    serverRefNow: 105_000,
    elapsedLocalMs: 5_000,
  });
  assert.equal(synced.secondsLeft, 15);
  assert.ok(Math.abs(synced.progress - 0.6) < 0.001);

  // Finished game shows 0s
  assert.deepEqual(
    computeUnoTurnTimerState({ status: 'finished', elapsedLocalMs: 0 }),
    { secondsLeft: 0, progress: 0 }
  );
});
