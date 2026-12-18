import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AGORA_APP_ID,
  buildAgoraChannelName,
  buildAgoraSessionConfig,
  resolveAgoraAppId,
  uidToAgoraNumericUid,
} from '../../server/agora.ts';

test('resolveAgoraAppId uses configured App ID or falls back to default Sawtna App ID', () => {
  assert.equal(resolveAgoraAppId({} as NodeJS.ProcessEnv), DEFAULT_AGORA_APP_ID);
  assert.equal(DEFAULT_AGORA_APP_ID, 'd0eff8cfad574f9b97ccad142f8aef8e');

  const customId = '0123456789abcdef0123456789abcdef';
  assert.equal(
    resolveAgoraAppId({ AGORA_APP_ID: customId } as unknown as NodeJS.ProcessEnv),
    customId
  );
  assert.equal(
    resolveAgoraAppId({ AGORA_APP_ID: 'invalid-short-id' } as unknown as NodeJS.ProcessEnv),
    DEFAULT_AGORA_APP_ID
  );
});

test('buildAgoraChannelName sanitizes room IDs into valid <= 64 char Agora channel names', () => {
  assert.equal(buildAgoraChannelName('room_majlis_tarab'), 'sawtna_room_majlis_tarab');
  assert.equal(buildAgoraChannelName('room with spaces/عربي'), 'sawtna_room_with_spaces_____');
  assert.ok(buildAgoraChannelName('r'.repeat(100)).length <= 64);
  assert.throws(() => buildAgoraChannelName('   '));
});

test('uidToAgoraNumericUid maps user IDs deterministically to positive 31-bit integers', () => {
  const uidA = uidToAgoraNumericUid('user_12345');
  const uidA2 = uidToAgoraNumericUid('user_12345');
  const uidB = uidToAgoraNumericUid('user_67890');

  assert.equal(uidA, uidA2);
  assert.notEqual(uidA, uidB);
  assert.ok(Number.isInteger(uidA) && uidA >= 1 && uidA <= 2_147_483_647);
  assert.ok(Number.isInteger(uidB) && uidB >= 1 && uidB <= 2_147_483_647);
  assert.throws(() => uidToAgoraNumericUid(''));
});

test('buildAgoraSessionConfig returns app_id mode without certificate and signed token mode with certificate', () => {
  const noCertSession = buildAgoraSessionConfig({
    roomId: 'room_majlis_tarab',
    uid: 'user_alice',
    env: {} as NodeJS.ProcessEnv,
  });
  assert.equal(noCertSession.appId, DEFAULT_AGORA_APP_ID);
  assert.equal(noCertSession.channel, 'sawtna_room_majlis_tarab');
  assert.equal(noCertSession.token, null);
  assert.equal(noCertSession.expiresAt, null);
  assert.equal(noCertSession.mode, 'app_id');

  const withCertSession = buildAgoraSessionConfig({
    roomId: 'room_majlis_tarab',
    uid: 'user_alice',
    ttlSeconds: 1800,
    env: {
      AGORA_APP_CERTIFICATE: 'fedcba9876543210fedcba9876543210',
    } as unknown as NodeJS.ProcessEnv,
  });
  assert.equal(withCertSession.appId, DEFAULT_AGORA_APP_ID);
  assert.equal(withCertSession.channel, 'sawtna_room_majlis_tarab');
  assert.equal(withCertSession.mode, 'token');
  assert.equal(typeof withCertSession.token, 'string');
  assert.ok((withCertSession.token ?? '').length > 20);
  assert.ok((withCertSession.expiresAt ?? 0) > Date.now());
});
