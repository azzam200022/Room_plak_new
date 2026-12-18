import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearAuthUid,
  isDemoOrGuestUid,
  isVerifiedAuthenticatedUser,
  readSavedAuthUid,
  saveAuthUid,
} from './authGate';

function withMockWindowStorage(initial: Record<string, string>, fn: (store: Map<string, string>) => void) {
  const store = new Map<string, string>(Object.entries(initial));
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  try {
    fn(store);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('isDemoOrGuestUid blocks empty, guest_, and seeded demo UIDs', () => {
  assert.equal(isDemoOrGuestUid(''), true);
  assert.equal(isDemoOrGuestUid('guest_samar_user'), true);
  assert.equal(isDemoOrGuestUid('guest_12345'), true);
  assert.equal(isDemoOrGuestUid('host_tariq'), true);
  assert.equal(isDemoOrGuestUid('member_reem'), true);
  assert.equal(isDemoOrGuestUid('user_abc123def'), false);
  assert.equal(isDemoOrGuestUid('firebase_uid_xyz'), false);
});

test('readSavedAuthUid returns empty and clears guest/demo values', () => {
  withMockWindowStorage({ sawtna_active_uid_v1: 'guest_samar_user' }, (store) => {
    assert.equal(readSavedAuthUid(), '');
    assert.equal(store.has('sawtna_active_uid_v1'), false);
  });

  withMockWindowStorage({ sawtna_active_uid_v1: 'user_real_123' }, () => {
    assert.equal(readSavedAuthUid(), 'user_real_123');
  });
});

test('saveAuthUid and clearAuthUid manage real authenticated UIDs only', () => {
  withMockWindowStorage({}, (store) => {
    saveAuthUid('guest_someone');
    assert.equal(store.has('sawtna_active_uid_v1'), false);

    saveAuthUid('user_998877');
    assert.equal(store.get('sawtna_active_uid_v1'), 'user_998877');

    clearAuthUid();
    assert.equal(store.has('sawtna_active_uid_v1'), false);
  });
});

test('isVerifiedAuthenticatedUser gates app entry cleanly', () => {
  assert.equal(isVerifiedAuthenticatedUser(null, false), false);
  assert.equal(
    isVerifiedAuthenticatedUser(
      { uid: 'guest_samar_user', isDemoAccount: true, isAdmin: false, isPrimaryOwner: false, isBanned: false },
      false
    ),
    false
  );
  assert.equal(
    isVerifiedAuthenticatedUser(
      { uid: 'user_abc123', isDemoAccount: false, isAdmin: false, isPrimaryOwner: false, isBanned: false },
      false
    ),
    true
  );
  assert.equal(
    isVerifiedAuthenticatedUser(
      { uid: 'user_abc123', isDemoAccount: false, isAdmin: false, isPrimaryOwner: false, isBanned: true },
      true
    ),
    false
  );
  assert.equal(
    isVerifiedAuthenticatedUser(
      { uid: 'fb_google_123', isDemoAccount: false, isAdmin: false, isPrimaryOwner: false, isBanned: false },
      true
    ),
    true
  );
});
