import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ROOM_LEVEL,
  ROOM_LEVEL_DEFINITIONS,
  calculateRoomLevelFromXp,
  getMinimumLevelForSeats,
  getRoomLevelDef,
  getRoomSeatLimitError,
  getXpForRoomLevel,
  isSeatTierUnlocked,
} from './roomLevels';

test('room levels span 1 to 30 with strictly increasing XP and listener capacity', () => {
  assert.equal(ROOM_LEVEL_DEFINITIONS.length, MAX_ROOM_LEVEL);
  assert.equal(ROOM_LEVEL_DEFINITIONS[0].level, 1);
  assert.equal(ROOM_LEVEL_DEFINITIONS[0].minXp, 0);
  assert.equal(ROOM_LEVEL_DEFINITIONS[0].maxSeatsAllowed, 8);
  assert.equal(ROOM_LEVEL_DEFINITIONS[0].maxListenersAllowed, 30);

  const lv30 = ROOM_LEVEL_DEFINITIONS[29];
  assert.equal(lv30.level, 30);
  assert.equal(lv30.maxSeatsAllowed, 24);
  assert.equal(lv30.maxListenersAllowed, 1000);

  for (let i = 1; i < ROOM_LEVEL_DEFINITIONS.length; i++) {
    assert.ok(ROOM_LEVEL_DEFINITIONS[i].minXp > ROOM_LEVEL_DEFINITIONS[i - 1].minXp);
    assert.ok(
      ROOM_LEVEL_DEFINITIONS[i].maxListenersAllowed >
        ROOM_LEVEL_DEFINITIONS[i - 1].maxListenersAllowed
    );
    assert.ok(
      ROOM_LEVEL_DEFINITIONS[i].maxSeatsAllowed >=
        ROOM_LEVEL_DEFINITIONS[i - 1].maxSeatsAllowed
    );
  }
});

test('calculateRoomLevelFromXp progresses accurately across thresholds and caps at level 30', () => {
  const start = calculateRoomLevelFromXp(0);
  assert.equal(start.level, 1);
  assert.equal(start.nextLevelXp, getXpForRoomLevel(2));
  assert.equal(start.maxSeatsAllowed, 8);

  const lv5 = calculateRoomLevelFromXp(getXpForRoomLevel(5));
  assert.equal(lv5.level, 5);
  assert.equal(lv5.maxSeatsAllowed, 10);
  assert.equal(lv5.maxListenersAllowed, 60);

  const lv15 = calculateRoomLevelFromXp(getXpForRoomLevel(15));
  assert.equal(lv15.level, 15);
  assert.equal(lv15.maxSeatsAllowed, 14);

  const lv30 = calculateRoomLevelFromXp(999_999_999);
  assert.equal(lv30.level, 30);
  assert.equal(lv30.nextLevelXp, null);
  assert.equal(lv30.progressPct, 100);
  assert.equal(lv30.maxSeatsAllowed, 24);
  assert.equal(lv30.maxListenersAllowed, 1000);
});

test('seat unlock gates enforce minimum required room level per mic tier', () => {
  assert.equal(getMinimumLevelForSeats(8), 1);
  assert.equal(getMinimumLevelForSeats(10), 5);
  assert.equal(getMinimumLevelForSeats(12), 10);
  assert.equal(getMinimumLevelForSeats(14), 15);
  assert.equal(getMinimumLevelForSeats(16), 20);
  assert.equal(getMinimumLevelForSeats(20), 25);
  assert.equal(getMinimumLevelForSeats(24), 30);

  assert.equal(isSeatTierUnlocked(1, 8), true);
  assert.equal(isSeatTierUnlocked(1, 10), false);
  assert.equal(isSeatTierUnlocked(5, 10), true);
  assert.equal(isSeatTierUnlocked(29, 24), false);
  assert.equal(isSeatTierUnlocked(30, 24), true);

  const err = getRoomSeatLimitError(3, 12);
  assert.ok(err && err.includes('10'));
  assert.equal(getRoomSeatLimitError(getRoomLevelDef(10).level, 12), null);
});
