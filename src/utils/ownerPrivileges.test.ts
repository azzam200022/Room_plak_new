import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIMARY_OWNER_EMAIL,
  canPurchaseWithBalance,
  formatUserCoins,
  hasUserUnlimitedCoins,
  isUserPrimaryOwner,
} from './ownerPrivileges';

test('PRIMARY_OWNER_EMAIL defaults to zzam8160@gmail.com', () => {
  assert.equal(PRIMARY_OWNER_EMAIL, 'zzam8160@gmail.com');
});

test('primary owner automatically receives unlimited coins privileges', () => {
  const owner = {
    coins: 0,
    isPrimaryOwner: true,
    hasUnlimitedCoins: true,
  };
  assert.equal(isUserPrimaryOwner(owner), true);
  assert.equal(hasUserUnlimitedCoins(owner), true);
  assert.equal(formatUserCoins(owner), '∞');
  assert.equal(formatUserCoins(owner, { withLabel: true }), '∞ بلا حدود');
  assert.equal(canPurchaseWithBalance(owner, 999_999_999), true);
});

test('regular users format numeric coins and respect balance constraints', () => {
  const member = {
    coins: 1200,
    isPrimaryOwner: false,
    hasUnlimitedCoins: false,
  };
  assert.equal(isUserPrimaryOwner(member), false);
  assert.equal(hasUserUnlimitedCoins(member), false);
  assert.equal(formatUserCoins(member), '1,200');
  assert.equal(formatUserCoins(member, { withLabel: true }), '1,200');
  assert.equal(canPurchaseWithBalance(member, 1200), true);
  assert.equal(canPurchaseWithBalance(member, 1201), false);
});
