import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const agoraToken = require('agora-token') as {
  RtcTokenBuilder: {
    buildTokenWithUid: (
      appId: string,
      appCertificate: string,
      channelName: string,
      uid: number | string,
      role: number,
      tokenExpire: number,
      privilegeExpire?: number
    ) => string;
  };
  RtcRole: {
    PUBLISHER: number;
    SUBSCRIBER: number;
  };
};

// Public Agora App ID for Sawtna real-time voice rooms (override via AGORA_APP_ID).
export const DEFAULT_AGORA_APP_ID = 'd0eff8cfad574f9b97ccad142f8aef8e';
export const AGORA_TOKEN_TTL_SECONDS = 3600;

export interface AgoraSessionConfig {
  appId: string;
  channel: string;
  uid: number;
  accountUid: string;
  token: string | null;
  expiresAt: number | null;
  mode: 'token' | 'app_id';
}

export function resolveAgoraAppId(env: NodeJS.ProcessEnv = process.env): string {
  const configured = String(env.AGORA_APP_ID || env.VITE_AGORA_APP_ID || '').trim();
  if (/^[a-f0-9]{32}$/i.test(configured)) {
    return configured;
  }
  return DEFAULT_AGORA_APP_ID;
}

export function resolveAgoraAppCertificate(env: NodeJS.ProcessEnv = process.env): string {
  return String(env.AGORA_APP_CERTIFICATE || '').trim();
}

/**
 * Normalizes a Sawtna roomId into a valid Agora channel name (<= 64 bytes, safe ASCII).
 */
export function buildAgoraChannelName(roomId: string): string {
  const cleaned = String(roomId || '')
    .trim()
    .replace(/[^a-zA-Z0-9!#$%&()+\-:;<=>.?@[\]^_{}|~,]/g, '_');
  if (!cleaned) {
    throw new Error('معرّف الغرفة غير صالح لقناة الصوت.');
  }
  const prefixed = cleaned.startsWith('sawtna_') ? cleaned : `sawtna_${cleaned}`;
  return prefixed.slice(0, 64);
}

/**
 * Deterministic positive 31-bit integer UID (1 .. 2_147_483_647) for Agora RTC compatibility.
 */
export function uidToAgoraNumericUid(uid: string): number {
  const clean = String(uid || '').trim();
  if (!clean) {
    throw new Error('معرّف المستخدم غير صالح.');
  }
  let hash = 0x811c9dc5;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 0) % 2_147_483_646) + 1;
}

export function buildAgoraSessionConfig(params: {
  roomId: string;
  uid: string;
  canPublish?: boolean;
  ttlSeconds?: number;
  env?: NodeJS.ProcessEnv;
}): AgoraSessionConfig {
  const env = params.env ?? process.env;
  const appId = resolveAgoraAppId(env);
  const appCertificate = resolveAgoraAppCertificate(env);
  const channel = buildAgoraChannelName(params.roomId);
  const agoraUid = uidToAgoraNumericUid(params.uid);
  const ttlSeconds = Math.max(
    60,
    Math.min(86400, Math.floor(params.ttlSeconds ?? AGORA_TOKEN_TTL_SECONDS))
  );

  if (appCertificate) {
    const role =
      params.canPublish === false ? agoraToken.RtcRole.SUBSCRIBER : agoraToken.RtcRole.PUBLISHER;
    const token = agoraToken.RtcTokenBuilder.buildTokenWithUid(
      appId,
      appCertificate,
      channel,
      agoraUid,
      role,
      ttlSeconds,
      ttlSeconds
    );
    return {
      appId,
      channel,
      uid: agoraUid,
      accountUid: params.uid,
      token,
      expiresAt: Date.now() + ttlSeconds * 1000,
      mode: 'token',
    };
  }

  return {
    appId,
    channel,
    uid: agoraUid,
    accountUid: params.uid,
    token: null,
    expiresAt: null,
    mode: 'app_id',
  };
}
