import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import compression from 'compression';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AudioConnectionStatus,
  PinnedThrowState,
  SoundboardCategory,
  RoomGameType,
  ThrowablePlayEvent,
  VotingMatchOutcome,
  VotingMatchStatus,
} from './src/types.ts';
import { BUILT_IN_THROWABLE_IDS } from './src/data/throwableActions.ts';
import { sawtnaStore } from './server/store.ts';
import { fetchUpcomingRealMatches } from './server/matchSync.ts';
import { fetchLatestNewsBatch, NEWS_SYNC_INTERVAL_MS } from './server/newsFeedService.ts';
import { extractMp4DurationSeconds, MAX_SHORT_VIDEO_SECONDS } from './server/mediaDuration.ts';
import {
  DOMINO_TURN_TIMEOUT_MS,
  SNAKES_TURN_TIMEOUT_MS,
  sanitizeGameForViewer,
} from './server/gameEngines.ts';
import { isPracticeBotUid, pickBotAction } from './server/gameBot.ts';
import { buildAgoraSessionConfig, resolveAgoraAppId } from './server/agora.ts';
import {
  closeMongo,
  findMediaMetaFromMongo,
  getMongoStatus,
  hasMediaInMongo,
  isMongoConnected,
  openMediaDownloadStream,
  saveMediaToMongo,
} from './server/mongo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientUser {
  uid: string;
  displayName: string;
  avatarUrl: string;
  level: number;
}

interface RoomPeer {
  ws: WebSocket;
  user: ClientUser;
  roomId: string | null;
  audioStatus: AudioConnectionStatus;
  spectatingGameId?: string | null;
}

const peersBySocket = new Map<WebSocket, RoomPeer>();
const socketsByUid = new Map<string, Set<WebSocket>>();

function getUidFromReq(req: Request): string {
  const headerUid = String(req.headers['x-sawtna-uid'] || '').trim();
  if (headerUid) return headerUid;
  const queryUid = String(req.query.uid || '').trim();
  return queryUid || 'guest_samar_user';
}

const WS_BACKPRESSURE_SKIP_BYTES = 2 * 1024 * 1024;
const WS_BACKPRESSURE_KILL_BYTES = 4 * 1024 * 1024;

function safeSendWs(ws: WebSocket, data: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > WS_BACKPRESSURE_KILL_BYTES) {
    ws.terminate();
    return;
  }
  if (ws.bufferedAmount > WS_BACKPRESSURE_SKIP_BYTES) return;
  ws.send(data);
}

function broadcastAll(payload: unknown): void {
  const data = JSON.stringify(payload);
  for (const [ws] of peersBySocket.entries()) {
    safeSendWs(ws, data);
  }
}

function broadcastToRoom(roomId: string, payload: unknown, excludeSocket?: WebSocket): void {
  const data = JSON.stringify(payload);
  for (const [ws, peer] of peersBySocket.entries()) {
    if (peer.roomId === roomId && ws !== excludeSocket) {
      safeSendWs(ws, data);
    }
  }
}

function sendToUid(uid: string, payload: unknown): void {
  const sockets = socketsByUid.get(uid);
  if (!sockets) return;
  const data = JSON.stringify(payload);
  for (const ws of sockets) {
    safeSendWs(ws, data);
  }
}

function broadcastToAdmins(payload: unknown): void {
  const data = JSON.stringify(payload);
  for (const [uid, sockets] of socketsByUid.entries()) {
    if (!sawtnaStore.isAppAdmin(uid)) continue;
    for (const ws of sockets) {
      safeSendWs(ws, data);
    }
  }
}

function getSpectatorsForGame(gameId: string): Array<{
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
}> {
  const raw = sawtnaStore.getRawGame(gameId);
  const playerUids = new Set((raw?.players ?? []).map((p) => p.uid));
  const byUid = new Map<
    string,
    { uid: string; displayName: string; avatarUrl: string; avatarFrame?: string }
  >();
  for (const [ws, peer] of peersBySocket.entries()) {
    if (
      ws.readyState === WebSocket.OPEN &&
      peer.spectatingGameId === gameId &&
      !playerUids.has(peer.user.uid) &&
      !byUid.has(peer.user.uid)
    ) {
      const liveUser = sawtnaStore.getUser(peer.user.uid);
      byUid.set(peer.user.uid, {
        uid: peer.user.uid,
        displayName: liveUser?.displayName ?? peer.user.displayName,
        avatarUrl: liveUser?.avatarUrl ?? peer.user.avatarUrl,
        avatarFrame: liveUser?.equippedAvatarFrame,
      });
    }
  }
  return Array.from(byUid.values());
}

function getSpectatorCountForGame(gameId: string): number {
  return getSpectatorsForGame(gameId).length;
}

function broadcastGameRoomState(roomId: string, gameId: string): void {
  const spectators = getSpectatorsForGame(gameId);
  const spectatorCount = spectators.length;
  for (const [ws, peer] of peersBySocket.entries()) {
    if (peer.roomId === roomId && ws.readyState === WebSocket.OPEN) {
      const sanitized = sawtnaStore.getGameForViewer(gameId, peer.user.uid);
      if (sanitized) {
        ws.send(JSON.stringify({ type: 'game:state', roomId, game: sanitized, spectatorCount, spectators }));
      }
    }
  }
}

function broadcastToGameViewers(
  gameId: string,
  payload: unknown,
  options?: { onlyExternalSpectators?: boolean }
): void {
  const raw = sawtnaStore.getRawGame(gameId);
  if (!raw) return;
  const playerUidSet = new Set(
    raw.players.filter((p) => !isPracticeBotUid(p.uid)).map((p) => p.uid)
  );
  const data = JSON.stringify(payload);
  for (const [ws, peer] of peersBySocket.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    const isSpectator = peer.spectatingGameId === gameId;
    const isRoomMember = Boolean(raw.scope === 'room' && raw.roomId && peer.roomId === raw.roomId);
    const isPlayer = playerUidSet.has(peer.user.uid);
    if (options?.onlyExternalSpectators) {
      if (isSpectator && !isRoomMember && !isPlayer) {
        ws.send(data);
      }
      continue;
    }
    if (isSpectator || isRoomMember || isPlayer) {
      ws.send(data);
    }
  }
}

const botTimersByGameId = new Map<string, NodeJS.Timeout>();

function clearBotTimer(gameId: string): void {
  const existing = botTimersByGameId.get(gameId);
  if (existing) {
    clearTimeout(existing);
    botTimersByGameId.delete(gameId);
  }
}

const getBotThinkDelayMs = (): number => 2000 + Math.floor(Math.random() * 2001);

function scheduleBotTurnIfNeeded(gameId: string): void {
  clearBotTimer(gameId);
  const raw = sawtnaStore.getRawGame(gameId);
  if (!raw || raw.status !== 'playing' || raw.gameType === 'tuk_tuk_shove') {
    return;
  }

  if (raw.gameType === 'snakes_ladders') {
    const st = raw.state as { turnDeadlineAt?: number };
    const now = Date.now();
    const isBotTurn = isPracticeBotUid(raw.currentTurnUid);
    const deadline = st.turnDeadlineAt ?? (now + SNAKES_TURN_TIMEOUT_MS);
    const waitMs = isBotTurn ? getBotThinkDelayMs() : Math.max(250, deadline - now);
    const scheduledUpdatedAt = raw.updatedAt;
    const scheduledTurnUid = raw.currentTurnUid;

    const timer = setTimeout(() => {
      botTimersByGameId.delete(gameId);
      const latest = sawtnaStore.getRawGame(gameId);
      if (
        !latest ||
        latest.status !== 'playing' ||
        latest.currentTurnUid !== scheduledTurnUid ||
        latest.updatedAt !== scheduledUpdatedAt
      ) {
        return;
      }
      const action = isPracticeBotUid(latest.currentTurnUid)
        ? pickBotAction(latest, latest.currentTurnUid)
        : { type: 'roll', isAuto: true };
      if (!action) return;
      const res = sawtnaStore.performGameAction(gameId, latest.currentTurnUid, action);
      if (res.ok && res.game) {
        broadcastGameUpdate(gameId);
        if (res.game.status === 'finished' && res.game.scope === 'room' && res.game.roomId) {
          emitRoomState(res.game.roomId);
        }
      }
    }, waitMs);
    botTimersByGameId.set(gameId, timer);
    return;
  }

  if (raw.gameType === 'domino') {
    const dst = raw.state as {
      phase?: 'playing' | 'round_summary';
      roundSummaryEndsAt?: number;
      roundNumber?: number;
      autoPlayByUid?: Record<string, boolean>;
      turnDeadlineAt?: number;
    };
    if (dst.phase === 'round_summary') {
      const now = Date.now();
      const waitMs = Math.max(400, (dst.roundSummaryEndsAt ?? now + 8500) - now);
      const scheduledRound = dst.roundNumber ?? 1;
      const scheduledUpdatedAt = raw.updatedAt;
      const timer = setTimeout(() => {
        botTimersByGameId.delete(gameId);
        const latest = sawtnaStore.getRawGame(gameId);
        if (!latest || latest.status !== 'playing' || latest.updatedAt !== scheduledUpdatedAt) {
          return;
        }
        const lst = latest.state as { phase?: string; roundNumber?: number };
        if (lst.phase !== 'round_summary' || (lst.roundNumber ?? 1) !== scheduledRound) {
          return;
        }
        const actor = latest.currentTurnUid || latest.players[0]?.uid;
        if (!actor) return;
        const res = sawtnaStore.performGameAction(gameId, actor, { type: 'next_round' });
        if (res.ok && res.game) {
          broadcastGameUpdate(gameId);
        }
      }, waitMs);
      botTimersByGameId.set(gameId, timer);
      return;
    }

    const isAutoOrBot =
      isPracticeBotUid(raw.currentTurnUid) ||
      Boolean(dst.autoPlayByUid?.[raw.currentTurnUid]);

    if (!isAutoOrBot) {
      const now = Date.now();
      const deadline = dst.turnDeadlineAt ?? now + DOMINO_TURN_TIMEOUT_MS;
      const waitMs = Math.max(250, deadline - now);
      const scheduledUpdatedAt = raw.updatedAt;
      const scheduledTurnUid = raw.currentTurnUid;
      const timer = setTimeout(() => {
        botTimersByGameId.delete(gameId);
        const latest = sawtnaStore.getRawGame(gameId);
        if (
          !latest ||
          latest.status !== 'playing' ||
          latest.currentTurnUid !== scheduledTurnUid ||
          latest.updatedAt !== scheduledUpdatedAt
        ) {
          return;
        }
        const res = sawtnaStore.performGameAction(gameId, latest.currentTurnUid, {
          type: 'timeout',
        });
        if (res.ok && res.game) {
          broadcastGameUpdate(gameId);
        }
      }, waitMs);
      botTimersByGameId.set(gameId, timer);
      return;
    }
  }

  if (raw.gameType === 'uno') {
    const ust = raw.state as {
      autoPlayByUid?: Record<string, boolean>;
      turnDeadlineAt?: number;
      turnDurationMs?: number;
    };
    const isAutoOrBot =
      isPracticeBotUid(raw.currentTurnUid) ||
      Boolean(ust.autoPlayByUid?.[raw.currentTurnUid]);

    if (!isAutoOrBot) {
      const now = Date.now();
      const defaultDuration =
        ust.turnDurationMs && ust.turnDurationMs >= 1000 ? ust.turnDurationMs : 25_000;
      const deadline = ust.turnDeadlineAt ?? now + defaultDuration;
      const waitMs = Math.max(250, deadline - now);
      const scheduledUpdatedAt = raw.updatedAt;
      const scheduledTurnUid = raw.currentTurnUid;
      const timer = setTimeout(() => {
        botTimersByGameId.delete(gameId);
        const latest = sawtnaStore.getRawGame(gameId);
        if (
          !latest ||
          latest.status !== 'playing' ||
          latest.currentTurnUid !== scheduledTurnUid ||
          latest.updatedAt !== scheduledUpdatedAt
        ) {
          return;
        }
        const res = sawtnaStore.performGameAction(gameId, latest.currentTurnUid, {
          type: 'timeout',
        });
        if (res.ok && res.game) {
          broadcastGameUpdate(gameId);
        }
      }, waitMs);
      botTimersByGameId.set(gameId, timer);
      return;
    }
  }

  if (raw.gameType === 'chess') {
    const cst = raw.state as {
      turnDeadlineAt?: number;
      turnDurationMs?: number;
    };
    const isBotTurn = isPracticeBotUid(raw.currentTurnUid);
    if (!isBotTurn) {
      const now = Date.now();
      const defaultDuration =
        cst.turnDurationMs && cst.turnDurationMs >= 1000 ? cst.turnDurationMs : 30_000;
      const deadline = cst.turnDeadlineAt ?? now + defaultDuration;
      const waitMs = Math.max(250, deadline - now);
      const scheduledUpdatedAt = raw.updatedAt;
      const scheduledTurnUid = raw.currentTurnUid;
      const timer = setTimeout(() => {
        botTimersByGameId.delete(gameId);
        const latest = sawtnaStore.getRawGame(gameId);
        if (
          !latest ||
          latest.status !== 'playing' ||
          latest.currentTurnUid !== scheduledTurnUid ||
          latest.updatedAt !== scheduledUpdatedAt
        ) {
          return;
        }
        const res = sawtnaStore.performGameAction(gameId, latest.currentTurnUid, {
          type: 'timeout',
        });
        if (res.ok && res.game) {
          broadcastGameUpdate(gameId);
          if (res.game.status === 'finished' && res.game.scope === 'room' && res.game.roomId) {
            emitRoomState(res.game.roomId);
          }
        }
      }, waitMs);
      botTimersByGameId.set(gameId, timer);
      return;
    }
  }

  const isAutoHuman =
    (raw.gameType === 'domino' || raw.gameType === 'uno') &&
    Boolean((raw.state as { autoPlayByUid?: Record<string, boolean> }).autoPlayByUid?.[raw.currentTurnUid]);

  if (!isPracticeBotUid(raw.currentTurnUid) && !isAutoHuman) {
    return;
  }
  const scheduledUpdatedAt = raw.updatedAt;
  const scheduledTurnUid = raw.currentTurnUid;
  const timer = setTimeout(() => {
    botTimersByGameId.delete(gameId);
    const latest = sawtnaStore.getRawGame(gameId);
    if (
      !latest ||
      latest.status !== 'playing' ||
      latest.currentTurnUid !== scheduledTurnUid ||
      latest.updatedAt !== scheduledUpdatedAt
    ) {
      return;
    }
    const stillAuto =
      (latest.gameType === 'domino' || latest.gameType === 'uno') &&
      Boolean((latest.state as { autoPlayByUid?: Record<string, boolean> }).autoPlayByUid?.[latest.currentTurnUid]);
    if (!isPracticeBotUid(latest.currentTurnUid) && !stillAuto) {
      return;
    }
    const botAction = pickBotAction(latest, latest.currentTurnUid, {
      allowAutoPlayHuman: stillAuto,
    });
    if (!botAction) return;
    const res = sawtnaStore.performGameAction(gameId, latest.currentTurnUid, botAction);
    if (res.ok && res.game) {
      broadcastGameUpdate(gameId);
      if (res.game.status === 'finished' && res.game.scope === 'room' && res.game.roomId) {
        emitRoomState(res.game.roomId);
      }
    }
  }, isAutoHuman ? 1400 : getBotThinkDelayMs());
  botTimersByGameId.set(gameId, timer);
}

function broadcastGameUpdate(gameId: string): void {
  const raw = sawtnaStore.getRawGame(gameId);
  if (!raw) return;
  const spectators = getSpectatorsForGame(gameId);
  const spectatorCount = spectators.length;
  if (raw.scope === 'room' && raw.roomId) {
    broadcastGameRoomState(raw.roomId, gameId);
    for (const [ws, peer] of peersBySocket.entries()) {
      if (
        ws.readyState === WebSocket.OPEN &&
        peer.spectatingGameId === gameId &&
        peer.roomId !== raw.roomId
      ) {
        const sanitized = sawtnaStore.getGameForViewer(gameId, peer.user.uid);
        if (sanitized) {
          ws.send(JSON.stringify({ type: 'spectate:state', game: sanitized, spectatorCount, spectators }));
        }
      }
    }
    if (raw.status === 'finished' && raw.matchResult) {
      for (const outcome of raw.matchResult.outcomes) {
        if (outcome.uid.startsWith('bot_practice_') || outcome.coinsDelta <= 0) continue;
        const boot = sawtnaStore.getBootstrap(outcome.uid);
        sendToUid(outcome.uid, {
          type: 'wallet:sync',
          coins: boot.currentUser.coins,
          transactions: boot.walletTransactions,
        });
      }
    }
    if (raw.status !== 'playing') {
      broadcastAll({ type: 'online-game:lobby-refresh' });
    }
    scheduleBotTurnIfNeeded(gameId);
    return;
  }
  const playerUids = new Set<string>();
  for (const player of raw.players) {
    if (isPracticeBotUid(player.uid)) continue;
    playerUids.add(player.uid);
    const sanitized = sawtnaStore.getGameForViewer(gameId, player.uid);
    if (sanitized) {
      sendToUid(player.uid, { type: 'online-game:state', game: sanitized, spectatorCount, spectators });
    }
  }
  for (const [ws, peer] of peersBySocket.entries()) {
    if (
      ws.readyState === WebSocket.OPEN &&
      peer.spectatingGameId === gameId &&
      !playerUids.has(peer.user.uid)
    ) {
      const sanitized = sawtnaStore.getGameForViewer(gameId, peer.user.uid);
      if (sanitized) {
        ws.send(JSON.stringify({ type: 'spectate:state', game: sanitized, spectatorCount, spectators }));
      }
    }
  }
  if (raw.status === 'finished' && raw.matchResult) {
    for (const outcome of raw.matchResult.outcomes) {
      if (outcome.uid.startsWith('bot_practice_') || outcome.coinsDelta <= 0) continue;
      const boot = sawtnaStore.getBootstrap(outcome.uid);
      sendToUid(outcome.uid, {
        type: 'wallet:sync',
        coins: boot.currentUser.coins,
        transactions: boot.walletTransactions,
      });
    }
  }
  const isPrivatePractice =
    raw.visibility === 'private' && raw.players.some((p) => isPracticeBotUid(p.uid));
  if (!isPrivatePractice) {
    broadcastAll({ type: 'online-game:lobby-refresh' });
  }
  scheduleBotTurnIfNeeded(gameId);
}

const TEST_GIFT_LISTENER_ROOM_ID = 'room_oud_night';
const TEST_GIFT_LISTENER_UID = 'member_faisal';

function getActiveUidsByRoom(): Map<string, Set<string>> {
  const byRoom = new Map<string, Set<string>>();
  for (const [ws, peer] of peersBySocket.entries()) {
    if (ws.readyState === WebSocket.OPEN && peer.roomId && peer.user?.uid) {
      let set = byRoom.get(peer.roomId);
      if (!set) {
        set = new Set<string>();
        byRoom.set(peer.roomId, set);
      }
      set.add(peer.user.uid);
    }
  }
  if (
    sawtnaStore.getRoom(TEST_GIFT_LISTENER_ROOM_ID) &&
    sawtnaStore.getUser(TEST_GIFT_LISTENER_UID)
  ) {
    let set = byRoom.get(TEST_GIFT_LISTENER_ROOM_ID);
    if (!set) {
      set = new Set<string>();
      byRoom.set(TEST_GIFT_LISTENER_ROOM_ID, set);
    }
    set.add(TEST_GIFT_LISTENER_UID);
  }
  return byRoom;
}

function reconcileLiveRoomPresence(emitChanged = true): void {
  const changedRoomIds = sawtnaStore.syncRoomsPresence(getActiveUidsByRoom());
  if (emitChanged) {
    for (const roomId of changedRoomIds) {
      emitRoomState(roomId);
    }
  }
}

function detachUidFromRoomPeers(roomId: string, uid?: string): void {
  for (const peer of peersBySocket.values()) {
    if (peer.roomId === roomId && (!uid || peer.user.uid === uid)) {
      peer.roomId = null;
      peer.audioStatus = 'disconnected';
    }
  }
}

function emitRoomState(roomId: string): void {
  const room = sawtnaStore.getRoom(roomId);
  if (!room) return;
  broadcastToRoom(roomId, {
    type: 'room:state',
    roomId,
    room,
  });
  broadcastAll({
    type: 'room:summary',
    room,
  });
}

function leaveCurrentRoom(ws: WebSocket): void {
  const peer = peersBySocket.get(ws);
  if (!peer || !peer.roomId) return;
  const roomId = peer.roomId;
  const uid = peer.user.uid;
  peer.roomId = null;
  peer.audioStatus = 'disconnected';

  // Only clean membership if this user has no other open socket in the same room
  let hasAnotherSocketInRoom = false;
  for (const [otherWs, otherPeer] of peersBySocket.entries()) {
    if (
      otherWs !== ws &&
      otherWs.readyState === WebSocket.OPEN &&
      otherPeer.user.uid === uid &&
      otherPeer.roomId === roomId
    ) {
      hasAnotherSocketInRoom = true;
      break;
    }
  }
  if (!hasAnotherSocketInRoom) {
    const { room, leaveMessage } = sawtnaStore.leaveRoomMember(roomId, uid);
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      actorName: peer.user.displayName,
      action: 'مغادرة غرفة',
      details: `غادر غرفة ${room?.title || roomId}`,
      roomId,
      roomTitle: room?.title,
    });
    const roomPins = pinnedThrowsByRoom.get(roomId);
    if (roomPins && roomPins.delete(uid)) {
      if (roomPins.size === 0) {
        pinnedThrowsByRoom.delete(roomId);
      }
      broadcastToRoom(roomId, {
        type: 'room:pinned-throws',
        roomId,
        pinnedByUid: serializePinnedThrows(pinnedThrowsByRoom.get(roomId)),
      });
    }
    reconcileLiveRoomPresence(false);
    if (leaveMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: leaveMessage });
    }
    if (room) {
      emitRoomState(roomId);
    }
  }
}

const ALLOWED_MEDIA_MIME: Record<string, { ext: string; maxBytes: number }> = {
  'image/png': { ext: 'png', maxBytes: 5 * 1024 * 1024 },
  'image/jpeg': { ext: 'jpg', maxBytes: 5 * 1024 * 1024 },
  'image/jpg': { ext: 'jpg', maxBytes: 5 * 1024 * 1024 },
  'image/webp': { ext: 'webp', maxBytes: 5 * 1024 * 1024 },
  'image/gif': { ext: 'gif', maxBytes: 5 * 1024 * 1024 },
  'video/mp4': { ext: 'mp4', maxBytes: 25 * 1024 * 1024 },
  'video/x-m4v': { ext: 'mp4', maxBytes: 25 * 1024 * 1024 },
  'video/webm': { ext: 'webm', maxBytes: 25 * 1024 * 1024 },
  'video/quicktime': { ext: 'mov', maxBytes: 25 * 1024 * 1024 },
};

function matchesMediaMagicBytes(ext: string, buf: Buffer): boolean {
  if (buf.length < 12) return false;
  switch (ext) {
    case 'png':
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    case 'jpg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'gif':
      return buf.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'webp':
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case 'mp4':
    case 'mov': {
      const box = buf.subarray(4, 8).toString('ascii');
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(box);
    }
    default:
      return false;
  }
}

const ALLOWED_AUDIO_UPLOAD_MIME: Record<string, { ext: 'mp3' | 'wav' | 'm4a' | 'ogg' | 'webm' | 'aac'; maxBytes: number }> = {
  'audio/mpeg': { ext: 'mp3', maxBytes: 3 * 1024 * 1024 },
  'audio/mp3': { ext: 'mp3', maxBytes: 3 * 1024 * 1024 },
  'audio/wav': { ext: 'wav', maxBytes: 3 * 1024 * 1024 },
  'audio/x-wav': { ext: 'wav', maxBytes: 3 * 1024 * 1024 },
  'audio/wave': { ext: 'wav', maxBytes: 3 * 1024 * 1024 },
  'audio/mp4': { ext: 'm4a', maxBytes: 3 * 1024 * 1024 },
  'audio/x-m4a': { ext: 'm4a', maxBytes: 3 * 1024 * 1024 },
  'audio/m4a': { ext: 'm4a', maxBytes: 3 * 1024 * 1024 },
  'audio/aac': { ext: 'aac', maxBytes: 3 * 1024 * 1024 },
  'audio/ogg': { ext: 'ogg', maxBytes: 3 * 1024 * 1024 },
  'audio/webm': { ext: 'webm', maxBytes: 3 * 1024 * 1024 },
};

const BUILT_IN_SOUNDBOARD_IDS = new Set([
  'welcome_royal',
  'welcome_oud',
  'welcome_chime',
  'welcome_warm',
  'welcome_trumpet',
  'applause_warm',
  'applause_crowd',
  'applause_royal',
  'applause_rhythmic',
  'react_laugh',
  'react_whistle',
  'react_cheer',
  'react_wow',
  'event_drumroll',
  'event_winner',
  'event_bell',
]);

function matchesAudioMagicBytes(ext: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  switch (ext) {
    case 'mp3':
      return (
        buf.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    case 'wav':
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WAVE'
      );
    case 'm4a':
      return (
        buf.length >= 8 &&
        ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(buf.subarray(4, 8).toString('ascii'))
      );
    case 'aac':
      return (
        buf.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buf[0] === 0xff && (buf[1] & 0xf0) === 0xf0) ||
        buf.subarray(0, 4).toString('ascii') === 'ADIF'
      );
    case 'ogg':
      return buf.subarray(0, 4).toString('ascii') === 'OggS';
    case 'webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    default:
      return false;
  }
}

const soundboardCooldownByUid = new Map<string, number>();
const throwCooldownByUid = new Map<string, number>();
const pinnedThrowsByRoom = new Map<string, Map<string, PinnedThrowState>>();
const pinnedThrowsByGame = new Map<string, Map<string, PinnedThrowState>>();

function serializePinnedThrows(
  map: Map<string, PinnedThrowState> | undefined
): Record<string, PinnedThrowState> {
  if (!map || map.size === 0) return {};
  const out: Record<string, PinnedThrowState> = {};
  for (const [uid, entry] of map.entries()) {
    out[uid] = entry;
  }
  return out;
}

function setPinnedThrow(
  store: Map<string, Map<string, PinnedThrowState>>,
  scopeId: string,
  pinned: PinnedThrowState
): Record<string, PinnedThrowState> {
  let map = store.get(scopeId);
  if (!map) {
    if (store.size > 400) {
      const oldestKey = store.keys().next().value;
      if (oldestKey) store.delete(oldestKey);
    }
    map = new Map<string, PinnedThrowState>();
    store.set(scopeId, map);
  }
  map.set(pinned.targetUid, pinned);
  return serializePinnedThrows(map);
}

const execFileAsync = promisify(execFile);

let transcodeQueueTail: Promise<void> = Promise.resolve();

function runTranscodeSerial<T>(task: () => Promise<T>): Promise<T> {
  const next = transcodeQueueTail.then(task, task);
  transcodeQueueTail = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

async function streamRequestBodyToTempFile(
  req: Request,
  tmpPath: string,
  maxBytes: number
): Promise<{ ok: true; size: number; headerBuf: Buffer } | { ok: false; status: number; error: string }> {
  const declaredLen = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    req.resume();
    return { ok: false, status: 413, error: `حجم الملف يتجاوز الحد المسموح (${maxMb} ميجابايت).` };
  }

  return await new Promise((resolve) => {
    let totalBytes = 0;
    let settled = false;
    const headerChunks: Buffer[] = [];
    let headerLen = 0;
    const writeStream = fs.createWriteStream(tmpPath);

    const finish = (
      result: { ok: true; size: number; headerBuf: Buffer } | { ok: false; status: number; error: string }
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(idleTimer);
      if (!result.ok) {
        writeStream.destroy();
        safeUnlink(tmpPath);
      }
      resolve(result);
    };

    let idleTimer = setTimeout(() => {
      req.unpipe(writeStream);
      req.resume();
      finish({ ok: false, status: 408, error: 'انتهت مهلة استقبال بيانات الملف. حاول مجدداً.' });
    }, 45_000);

    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        req.unpipe(writeStream);
        req.resume();
        finish({ ok: false, status: 408, error: 'انتهت مهلة استقبال بيانات الملف. حاول مجدداً.' });
      }, 45_000);
    };

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      resetIdleTimer();
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        const maxMb = Math.round(maxBytes / (1024 * 1024));
        req.unpipe(writeStream);
        req.resume();
        finish({ ok: false, status: 413, error: `حجم الملف يتجاوز الحد المسموح (${maxMb} ميجابايت).` });
        return;
      }
      if (headerLen < 64) {
        const slice = chunk.subarray(0, 64 - headerLen);
        headerChunks.push(slice);
        headerLen += slice.length;
      }
    });

    req.on('error', () => {
      finish({ ok: false, status: 400, error: 'تعذر قراءة بيانات الملف المرفوع.' });
    });
    req.on('aborted', () => {
      finish({ ok: false, status: 400, error: 'تم إلغاء رفع الملف قبل اكتماله.' });
    });
    req.on('close', () => {
      if (!req.complete) {
        finish({ ok: false, status: 400, error: 'انقطع الاتصال أثناء رفع الملف قبل اكتماله.' });
      }
    });
    writeStream.on('error', () => {
      finish({ ok: false, status: 500, error: 'تعذر حفظ الملف على القرص مؤقتاً.' });
    });
    writeStream.on('finish', () => {
      if (totalBytes === 0) {
        finish({ ok: false, status: 400, error: 'لم يتم استلام بيانات الملف.' });
        return;
      }
      finish({ ok: true, size: totalBytes, headerBuf: Buffer.concat(headerChunks) });
    });

    req.pipe(writeStream);
  });
}

async function ensureBrowserCompatibleGiftVideo(
  destPath: string,
  ext: string,
  allowRenameToMp4: boolean,
  options?: { forceEnhance?: boolean }
): Promise<{ finalPath: string; finalFilename: string; optimized?: boolean; bytesBefore?: number; bytesAfter?: number }> {
  const originalFilename = path.basename(destPath);
  if (ext !== 'mp4' && ext !== 'mov' && ext !== 'webm') {
    return { finalPath: destPath, finalFilename: originalFilename };
  }
  const bytesBefore = fs.existsSync(destPath) ? fs.statSync(destPath).size : 0;
  if (String(process.env.SKIP_VIDEO_TRANSCODE || '').toLowerCase() === 'true' && !options?.forceEnhance) {
    return { finalPath: destPath, finalFilename: originalFilename, optimized: false, bytesBefore, bytesAfter: bytesBefore };
  }
  return await runTranscodeSerial(async () => {
    const tmpOutPath = `${destPath}.tmp_${randomUUID().slice(0, 8)}.mp4`;
    try {
      const { stdout } = await execFileAsync(
        'ffprobe',
        [
          '-v',
          'error',
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=codec_name,profile,pix_fmt,width,height,bit_rate,avg_frame_rate:format=bit_rate',
          '-of',
          'json',
          destPath,
        ],
        { timeout: 10000 }
      );
      const parsed = JSON.parse(stdout || '{}') as {
        streams?: Array<{
          codec_name?: string;
          profile?: string;
          pix_fmt?: string;
          width?: number;
          height?: number;
          bit_rate?: string;
          avg_frame_rate?: string;
        }>;
        format?: {
          bit_rate?: string;
        };
      };
      const stream = parsed.streams?.[0];
      if (!stream) {
        return { finalPath: destPath, finalFilename: originalFilename, optimized: false, bytesBefore, bytesAfter: bytesBefore };
      }
      const width = Number(stream.width || 0);
      const height = Number(stream.height || 0);
      const needsFullTranscode =
        Boolean(options?.forceEnhance) ||
        ext === 'mov' ||
        ext === 'webm' ||
        stream.codec_name !== 'h264' ||
        stream.pix_fmt !== 'yuv420p' ||
        width % 2 !== 0 ||
        height % 2 !== 0;

      const targetFilename =
        allowRenameToMp4 && (ext === 'mov' || ext === 'webm')
          ? originalFilename.replace(/\.(mov|webm)$/i, '.mp4')
          : originalFilename;
      const targetPath = path.resolve(path.dirname(destPath), targetFilename);

      // High-efficiency crisp H.264 settings safe on low-memory containers:
      // keeps up to 1080p with Lanczos scaling, gentle denoise + micro-sharpen,
      // High@4.1, CRF 22, keyframe every ~2.5s (g=60) for higher clarity at smaller size.
      const args = needsFullTranscode
        ? [
            '-y',
            '-threads',
            '1',
            '-i',
            destPath,
            '-vf',
            "scale='if(gte(iw,ih),min(1080,iw),-2)':'if(gte(iw,ih),-2,min(1080,ih))':flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2,hqdn3d=0.5:0.5:1.0:1.0,unsharp=3:3:0.35:3:3:0.0,eq=contrast=1.02:saturation=1.03",
            '-c:v',
            'libx264',
            '-profile:v',
            'high',
            '-level',
            '4.1',
            '-preset',
            'faster',
            '-tune',
            'film',
            '-x264-params',
            'rc-lookahead=15:sync-lookahead=0:threads=1',
            '-crf',
            '22',
            '-maxrate',
            '1800k',
            '-bufsize',
            '3600k',
            '-max_muxing_queue_size',
            '256',
            '-g',
            '60',
            '-keyint_min',
            '24',
            '-bf',
            '3',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '96k',
            '-movflags',
            '+faststart',
            tmpOutPath,
          ]
        : ['-y', '-i', destPath, '-c', 'copy', '-movflags', '+faststart', tmpOutPath];

      await execFileAsync('ffmpeg', args, { timeout: 90000 });
      if (fs.existsSync(tmpOutPath) && fs.statSync(tmpOutPath).size > 0) {
        const bytesAfter = fs.statSync(tmpOutPath).size;
        // When force-enhancing an already browser-compatible file, only keep it if it stays <= original size
        if (options?.forceEnhance && targetPath === destPath && bytesBefore > 0 && bytesAfter > bytesBefore) {
          safeUnlink(tmpOutPath);
          return { finalPath: destPath, finalFilename: originalFilename, optimized: false, bytesBefore, bytesAfter: bytesBefore };
        }
        fs.renameSync(tmpOutPath, targetPath);
        if (targetPath !== destPath) {
          safeUnlink(destPath);
        }
        return {
          finalPath: targetPath,
          finalFilename: targetFilename,
          optimized: needsFullTranscode,
          bytesBefore,
          bytesAfter,
        };
      }
    } catch (err) {
      console.warn('[video-compat] skipped transcode for', originalFilename, err);
    } finally {
      safeUnlink(tmpOutPath);
    }
    return { finalPath: destPath, finalFilename: originalFilename, optimized: false, bytesBefore, bytesAfter: bytesBefore };
  });
}

async function startServer(): Promise<void> {
  await sawtnaStore.initPersistence();
  reconcileLiveRoomPresence(false);

  const app = express();
  app.set('trust proxy', 1);

  // Standard Express compression (safe streaming, backpressure, ETag, and proxy compatibility)
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.headers['x-no-compression'] || req.headers.range) return false;
        const ct = String(res.getHeader('Content-Type') || '');
        if (/^(?:video|audio|image\/(?!svg\+xml))/i.test(ct)) return false;
        return compression.filter(req, res);
      },
    })
  );

  const uploadsRoot = path.resolve(process.cwd(), '.data', 'uploads');
  const giftUploadsDir = path.resolve(uploadsRoot, 'gifts');
  const roomUploadsDir = path.resolve(uploadsRoot, 'rooms');
  const chatUploadsDir = path.resolve(uploadsRoot, 'chat');
  const feedUploadsDir = path.resolve(uploadsRoot, 'feed');
  const audioUploadsDir = path.resolve(uploadsRoot, 'audio');
  fs.mkdirSync(giftUploadsDir, { recursive: true });
  fs.mkdirSync(roomUploadsDir, { recursive: true });
  fs.mkdirSync(chatUploadsDir, { recursive: true });
  fs.mkdirSync(feedUploadsDir, { recursive: true });
  fs.mkdirSync(audioUploadsDir, { recursive: true });
  app.use(
    '/uploads',
    express.static(uploadsRoot, {
      maxAge: '7d',
      etag: true,
      lastModified: true,
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}gifts${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        }
      },
    })
  );

  const cachingMediaUrls = new Set<string>();

  app.get('/uploads/:folder/:filename', async (req: Request, res: Response) => {
    const folder = String(req.params.folder || '').trim();
    const filename = String(req.params.filename || '').trim();
    if (!['gifts', 'rooms', 'chat', 'feed', 'audio'].includes(folder) || !/^[a-zA-Z0-9_.\-]+$/.test(filename) || filename.includes('..')) {
      res.status(404).end();
      return;
    }
    const targetDir = path.resolve(uploadsRoot, folder);
    const destPath = path.resolve(targetDir, filename);
    if (!destPath.startsWith(targetDir + path.sep)) {
      res.status(404).end();
      return;
    }
    const cacheHeader =
      folder === 'gifts' ? 'public, max-age=604800, immutable' : 'public, max-age=86400';
    if (fs.existsSync(destPath)) {
      res.setHeader('Cache-Control', cacheHeader);
      res.sendFile(destPath);
      return;
    }
    const mediaUrl = `/uploads/${folder}/${filename}`;
    const meta = await findMediaMetaFromMongo(mediaUrl);
    if (!meta || meta.length <= 0) {
      res.status(404).end();
      return;
    }

    // Cache to local disk once via low-memory stream so future requests hit express.static
    if (!cachingMediaUrls.has(mediaUrl)) {
      cachingMediaUrls.add(mediaUrl);
      const cacheStream = openMediaDownloadStream(meta.fileId);
      if (cacheStream) {
        const tmpDiskPath = `${destPath}.dl_${randomUUID().slice(0, 6)}`;
        const writeStream = fs.createWriteStream(tmpDiskPath);
        const cleanupCacheStream = () => {
          cachingMediaUrls.delete(mediaUrl);
          cacheStream.destroy();
          writeStream.destroy();
          try {
            if (fs.existsSync(tmpDiskPath)) fs.unlinkSync(tmpDiskPath);
          } catch {
            // Ignore temp cleanup failure
          }
        };
        cacheStream.on('error', cleanupCacheStream);
        writeStream.on('error', cleanupCacheStream);
        cacheStream.pipe(writeStream).on('finish', () => {
          try {
            fs.renameSync(tmpDiskPath, destPath);
          } catch {
            try {
              if (fs.existsSync(tmpDiskPath)) fs.unlinkSync(tmpDiskPath);
            } catch {
              // Ignore temp cleanup failure
            }
          } finally {
            cachingMediaUrls.delete(mediaUrl);
          }
        });
      } else {
        cachingMediaUrls.delete(mediaUrl);
      }
    }

    res.setHeader('Cache-Control', cacheHeader);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', meta.contentType);

    const rangeHeader = String(req.headers.range || '').trim();
    if (rangeHeader) {
      const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${meta.length}`).end();
        return;
      }
      const total = meta.length;
      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : total - 1;
      if (!match[1] && match[2]) {
        const suffixLen = Number(match[2]);
        start = Math.max(0, total - suffixLen);
        end = total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      end = Math.min(end, total - 1);
      const chunkLength = end - start + 1;
      const stream = openMediaDownloadStream(meta.fileId, { start, end });
      if (!stream) {
        res.status(404).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(chunkLength));
      res.on('close', () => {
        stream.destroy();
      });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    const fullStream = openMediaDownloadStream(meta.fileId);
    if (!fullStream) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Length', String(meta.length));
    res.on('close', () => {
      fullStream.destroy();
    });
    fullStream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    fullStream.pipe(res);
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.json({
      ok: true,
      connectedPeers: peersBySocket.size,
      memoryMb: {
        rss: Math.round(mem.rss / 1048576),
        heapUsed: Math.round(mem.heapUsed / 1048576),
      },
      database: getMongoStatus(),
    });
  });

  app.get('/api/config/public', (_req, res) => {
    const apiKey = String(
      process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || ''
    ).trim();
    const authDomain = String(
      process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || ''
    ).trim();
    const projectId = String(
      process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || ''
    ).trim();
    const appId = String(
      process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || ''
    ).trim();
    const storageBucket = String(
      process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET || ''
    ).trim();
    const messagingSenderId = String(
      process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID || ''
    ).trim();
    const firestoreDatabaseId = String(
      process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIREBASE_DATABASE_ID || ''
    ).trim();

    const hasCustom = Boolean(apiKey && authDomain && projectId);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      agora: {
        appId: resolveAgoraAppId(),
      },
      firebase: hasCustom
        ? {
            apiKey,
            authDomain,
            projectId,
            appId: appId || undefined,
            storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
            messagingSenderId: messagingSenderId || undefined,
            firestoreDatabaseId: firestoreDatabaseId || '(default)',
          }
        : null,
    });
  });

  app.post('/api/agora/token', (req: Request, res: Response) => {
    try {
      const uid = getUidFromReq(req);
      const body = (req.body || {}) as { roomId?: unknown; role?: unknown };
      const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : '';
      if (!roomId || roomId.length > 120) {
        res.status(400).json({ ok: false, error: 'معرّف الغرفة غير صالح.' });
        return;
      }

      const user = sawtnaStore.getUser(uid);
      if (!user) {
        res.status(401).json({ ok: false, error: 'يرجى تسجيل الدخول أولاً.' });
        return;
      }

      if (sawtnaStore.isTrialDemoUser(uid)) {
        res.status(403).json({
          ok: false,
          error: 'تشغيل المايكات والقناة الصوتية غير متاح للحسابات التجريبية حالياً.',
        });
        return;
      }

      const room = sawtnaStore.getRoom(roomId);
      if (!room) {
        res.status(404).json({ ok: false, error: 'الغرفة الصوتية غير موجودة.' });
        return;
      }

      const entry = sawtnaStore.verifyRoomEntry(roomId, uid);
      if (!entry.ok) {
        res.status(403).json({
          ok: false,
          error: entry.error || 'غير مصرح بالانضمام إلى القناة الصوتية لهذه الغرفة.',
        });
        return;
      }

      const session = buildAgoraSessionConfig({
        roomId,
        uid,
        canPublish: body.role !== 'subscriber',
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, ...session });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر تهيئة القناة الصوتية.',
      });
    }
  });

  app.post('/api/auth/session', (req: Request, res: Response) => {
    try {
      const { uid, displayName, handle, avatarUrl, email, bio } = req.body as Record<string, string>;
      if (!uid) {
        res.status(400).json({ ok: false, error: 'UID مطلوب.' });
        return;
      }
      const user = sawtnaStore.identifyOrSyncUser({ uid, displayName, handle, avatarUrl, email, bio });
      res.json({ ok: true, user });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'تعذر تسجيل الجلسة' });
    }
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { email, password, displayName } = (req.body || {}) as Record<string, string>;
    const result = sawtnaStore.registerWithEmail({
      email: email || '',
      password: password || '',
      displayName: displayName || '',
    });
    if (!result.ok || !result.user) {
      res.status(result.status || 400).json(result);
      return;
    }
    sawtnaStore.logActivity({
      category: 'auth',
      actorUid: result.user.uid,
      actorName: result.user.displayName,
      action: 'إنشاء حساب جديد',
      details: `تسجيل بالبريد: ${email || ''}`,
    });
    res.json({ ok: true, user: result.user });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = (req.body || {}) as Record<string, string>;
    const result = sawtnaStore.loginWithEmail({
      email: email || '',
      password: password || '',
    });
    if (!result.ok || !result.user) {
      res.status(result.status || 401).json(result);
      return;
    }
    sawtnaStore.logActivity({
      category: 'auth',
      actorUid: result.user.uid,
      actorName: result.user.displayName,
      action: 'تسجيل دخول',
      details: `دخول بالبريد: ${email || ''}`,
    });
    res.json({ ok: true, user: result.user });
  });

  app.get('/api/bootstrap', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    reconcileLiveRoomPresence(false);
    const data = sawtnaStore.getBootstrap(uid);
    // Room chat stays saved on server/DB, but entering users never receive old chat history
    res.json({ ok: true, ...data, messagesByRoom: {} });
  });

  app.patch('/api/profile', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { displayName, bio, avatarUrl } = req.body as {
      displayName?: string;
      bio?: string;
      avatarUrl?: string;
    };
    const result = sawtnaStore.updateUserProfile(
      uid,
      displayName || '',
      bio || '',
      typeof avatarUrl === 'string' ? avatarUrl : undefined
    );
    if (!result.ok || !result.user) {
      res.status(400).json(result);
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    if (result.user.currentRoomId) {
      emitRoomState(result.user.currentRoomId);
    }
    sawtnaStore.logActivity({
      category: 'auth',
      actorUid: uid,
      actorName: result.user.displayName,
      action: 'تحديث الملف الشخصي',
      details: `الاسم: ${result.user.displayName}${avatarUrl ? ' · تم تغيير الصورة' : ''}${bio ? ` · النبذة: ${bio.slice(0, 60)}` : ''}`,
    });
    res.json(result);
  });

  app.post('/api/account/email', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { newEmail, currentPassword } = (req.body || {}) as {
      newEmail?: string;
      currentPassword?: string;
    };
    const result = sawtnaStore.switchUserEmail(uid, {
      newEmail: String(newEmail || ''),
      currentPassword: currentPassword ? String(currentPassword) : undefined,
    });
    if (!result.ok || !result.user) {
      res.status(result.status || 400).json({ ok: false, error: result.error || 'تعذر تبديل البريد الإلكتروني.' });
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    res.json({ ok: true, user: result.user });
  });

  app.post('/api/account/password', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { currentPassword, newPassword } = (req.body || {}) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const result = sawtnaStore.changeUserPassword(uid, {
      currentPassword: currentPassword ? String(currentPassword) : undefined,
      newPassword: String(newPassword || ''),
    });
    if (!result.ok) {
      res.status(result.status || 400).json({ ok: false, error: result.error || 'تعذر تغيير كلمة المرور.' });
      return;
    }
    res.json({ ok: true, user: result.user });
  });

  app.post('/api/rooms', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.createRoom(uid, req.body);
    if (!result.ok || !result.room) {
      res.status(400).json(result);
      return;
    }
    broadcastAll({ type: 'room:created', room: result.room });
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: 'إنشاء غرفة جديدة',
      details: `عنوان الغرفة: ${result.room.title} · التصنيف: ${result.room.category}${result.room.privacy === 'private' ? ' (خاصة)' : ''}`,
      roomId: result.room.id,
      roomTitle: result.room.title,
    });
    res.json(result);
  });

  app.post('/api/rooms/:id/verify-password', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { password } = req.body as { password?: string };
    const check = sawtnaStore.verifyRoomEntry(req.params.id, uid, password);
    if (!check.ok) {
      res.status(check.needsPassword ? 401 : 403).json(check);
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/rooms/:id', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.updateRoomSettings(req.params.id, uid, req.body);
    if (!result.ok || !result.room) {
      res.status(403).json(result);
      return;
    }
    if (req.body?.status === 'ended') {
      detachUidFromRoomPeers(req.params.id);
    }
    if (result.systemMessage) {
      broadcastToRoom(req.params.id, {
        type: 'chat:message',
        roomId: req.params.id,
        message: result.systemMessage,
      });
    }
    emitRoomState(req.params.id);
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: 'تعديل إعدادات غرفة',
      details: `غرفة ${result.room.title}${req.body?.title ? ` · الاسم: ${String(req.body.title).slice(0, 40)}` : ''}${req.body?.status === 'ended' ? ' · إغلاق الغرفة' : ''}`,
      roomId: result.room.id,
      roomTitle: result.room.title,
    });
    res.json(result);
  });

  app.post('/api/rooms/:id/role-permissions', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const body = (req.body || {}) as {
      role?: 'co_owner' | 'moderator';
      permissions?: string[];
    };
    const role = body.role === 'co_owner' ? 'co_owner' : 'moderator';
    const permissions = Array.isArray(body.permissions) ? body.permissions : [];
    const result = sawtnaStore.setRoomRolePermissions(
      req.params.id,
      uid,
      role,
      permissions as import('./src/types.ts').ModeratorPermission[]
    );
    if (!result.ok || !result.room) {
      res.status(403).json(result);
      return;
    }
    emitRoomState(req.params.id);
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: 'تعديل صلاحيات رتب الغرفة',
      details: `${result.room.title} · رتبة ${role === 'co_owner' ? 'نائب مدير' : 'مشرف'}`,
      roomId: result.room.id,
      roomTitle: result.room.title,
    });
    res.json(result);
  });

  app.delete('/api/rooms/:id', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    const prevRoomTitle = sawtnaStore.getRoom(roomId)?.title || roomId;
    const result = sawtnaStore.deleteRoom(roomId, uid);
    if (!result.ok) {
      res.status(403).json(result);
      return;
    }
    detachUidFromRoomPeers(roomId);
    broadcastAll({ type: 'room:deleted', roomId });
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: 'حذف غرفة',
      details: `تم حذف غرفة: ${prevRoomTitle}`,
      roomId,
      roomTitle: prevRoomTitle,
    });
    res.json(result);
  });

  app.post('/api/rooms/:id/mic-requests', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.requestMic(req.params.id, uid);
    if (!result.ok || !result.room) {
      res.status(400).json(result);
      return;
    }
    emitRoomState(req.params.id);
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: 'طلب صعود مايك',
      details: `في غرفة ${result.room.title}`,
      roomId: result.room.id,
      roomTitle: result.room.title,
    });
    res.json(result);
  });

  app.post('/api/rooms/:id/mic-requests/:reqId', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const decision = req.body?.decision === 'accepted' ? 'accepted' : 'rejected';
    const result = sawtnaStore.decideMicRequest(req.params.id, uid, req.params.reqId, decision);
    if (!result.ok || !result.room) {
      res.status(403).json(result);
      return;
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    emitRoomState(req.params.id);
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: decision === 'accepted' ? 'قبول طلب مايك' : 'رفض طلب مايك',
      details: `في غرفة ${result.room.title}`,
      roomId: result.room.id,
      roomTitle: result.room.title,
    });
    res.json(result);
  });

  app.post('/api/rooms/:id/moderation', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.moderateMember(req.params.id, uid, req.body);
    if (!result.ok || !result.room) {
      res.status(403).json(result);
      return;
    }
    if (result.kickedUid) {
      detachUidFromRoomPeers(req.params.id, result.kickedUid);
      sendToUid(result.kickedUid, {
        type: 'room:kicked',
        roomId: req.params.id,
        reason: req.body?.action === 'ban' ? 'تم حظرك من دخول هذه الغرفة' : 'تم إخراجك من الغرفة بواسطة الإدارة',
      });
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    emitRoomState(req.params.id);
    sawtnaStore.logActivity({
      category: 'room',
      actorUid: uid,
      action: `إجراء إشرافي داخل غرفة (${String(req.body?.action || '')})`,
      details: `غرفة ${result.room.title}${req.body?.role ? ` · الرتبة: ${String(req.body.role)}` : ''}`,
      targetUid: req.body?.targetUid ? String(req.body.targetUid) : undefined,
      roomId: result.room.id,
      roomTitle: result.room.title,
    });
    res.json(result);
  });

  app.delete('/api/rooms/:id/messages/:msgId', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.deleteMessage(req.params.id, req.params.msgId, uid);
    if (!result.ok) {
      res.status(403).json(result);
      return;
    }
    broadcastToRoom(req.params.id, {
      type: 'chat:deleted',
      roomId: req.params.id,
      messageId: req.params.msgId,
      message: result.message,
    });
    sawtnaStore.logActivity({
      category: 'chat',
      actorUid: uid,
      action: 'مسح رسالة في غرفة',
      details: `معرّف الرسالة: ${req.params.msgId}`,
      roomId: req.params.id,
    });
    res.json(result);
  });

  app.post('/api/gifts/send', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { roomId, gameId, giftId, recipientUid, quantity, idempotencyKey } = req.body as {
      roomId?: string;
      gameId?: string;
      giftId: string;
      recipientUid: string;
      quantity: number;
      idempotencyKey?: string;
    };
    const result = sawtnaStore.sendGift({
      senderUid: uid,
      roomId,
      gameId,
      giftId,
      recipientUid,
      quantity: Number(quantity || 1),
      idempotencyKey,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    const effectiveRoomId = result.room?.id || roomId;
    if (effectiveRoomId) {
      for (const ev of result.events ?? []) {
        broadcastToRoom(effectiveRoomId, { type: 'gift:received', roomId: effectiveRoomId, giftEvent: ev });
        if (result.targetGameId) {
          broadcastToGameViewers(
            result.targetGameId,
            { type: 'gift:received', roomId: effectiveRoomId, gameId: result.targetGameId, giftEvent: ev },
            { onlyExternalSpectators: true }
          );
        }
      }
      for (const msg of result.messages ?? []) {
        broadcastToRoom(effectiveRoomId, { type: 'chat:message', roomId: effectiveRoomId, message: msg });
      }
      if (result.updatedEvent) {
        broadcastToRoom(effectiveRoomId, {
          type: 'event:state',
          roomId: effectiveRoomId,
          event: result.updatedEvent,
        });
      }
      emitRoomState(effectiveRoomId);
      broadcastAll({
        type: 'room_league:updated',
        roomLeague: sawtnaStore.getRoomLeagueSnapshot(),
      });
      const royalEv = (result.events ?? []).find(
        (ev) =>
          ev.gift.tier === 'royal' ||
          ev.gift.tier === 'luxury' ||
          ev.gift.tier === 'vip' ||
          ev.gift.tier === 'diamond'
      );
      if (royalEv && result.room) {
        const count = (result.events ?? []).length;
        broadcastAll({
          type: 'room:royal-gift-banner',
          banner: {
            id: royalEv.id,
            roomId: effectiveRoomId,
            roomTitle: result.room.title,
            senderName: royalEv.senderName,
            senderAvatar: royalEv.senderAvatar,
            recipientName: count > 1 ? 'جميع المتحدثين' : royalEv.recipientName,
            giftName: royalEv.gift.name,
            giftImageUrl: royalEv.gift.imageUrl,
            quantity: royalEv.quantity,
            createdAt: royalEv.createdAt,
          },
        });
      }
    } else if (result.targetGameId) {
      for (const ev of result.events ?? []) {
        broadcastToGameViewers(result.targetGameId, {
          type: 'gift:received',
          gameId: result.targetGameId,
          giftEvent: ev,
        });
      }
    }
    if (result.targetGameId) {
      for (const gmsg of result.gameChatMessages ?? []) {
        broadcastToGameViewers(result.targetGameId, {
          type: 'game:chat',
          gameId: result.targetGameId,
          message: gmsg,
        });
      }
    }
    for (const notif of result.notifications ?? []) {
      sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
    }
    for (const creditedUser of result.creditedUsers ?? []) {
      sendToUid(creditedUser.uid, { type: 'user:updated', user: creditedUser });
    }
    const firstEv = result.events?.[0];
    sawtnaStore.logActivity({
      category: 'gift',
      actorUid: uid,
      action: 'إرسال هدية',
      details: `${firstEv?.gift?.name || giftId} ×${Number(quantity || 1)} (${firstEv?.totalCoins ?? 0} عملة)`,
      targetUid: recipientUid,
      roomId: effectiveRoomId || undefined,
    });
    res.json(result);
  });

  const tempFrameExpiryTimers = new Map<string, NodeJS.Timeout>();

  app.post('/api/gifts/send-frame', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { roomId, gameId, frameId, recipientUid, idempotencyKey } = req.body as {
      roomId?: string;
      gameId?: string;
      frameId: string;
      recipientUid: string;
      idempotencyKey?: string;
    };
    const result = sawtnaStore.sendFrameGift({
      senderUid: uid,
      roomId,
      gameId,
      frameId,
      recipientUid,
      idempotencyKey,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    const effectiveRoomId = result.room?.id || roomId;
    if (effectiveRoomId) {
      for (const ev of result.events ?? []) {
        broadcastToRoom(effectiveRoomId, { type: 'gift:received', roomId: effectiveRoomId, giftEvent: ev });
        if (result.targetGameId) {
          broadcastToGameViewers(
            result.targetGameId,
            { type: 'gift:received', roomId: effectiveRoomId, gameId: result.targetGameId, giftEvent: ev },
            { onlyExternalSpectators: true }
          );
        }
      }
      for (const msg of result.messages ?? []) {
        broadcastToRoom(effectiveRoomId, { type: 'chat:message', roomId: effectiveRoomId, message: msg });
      }
      emitRoomState(effectiveRoomId);
    } else if (result.targetGameId) {
      for (const ev of result.events ?? []) {
        broadcastToGameViewers(result.targetGameId, {
          type: 'gift:received',
          gameId: result.targetGameId,
          giftEvent: ev,
        });
      }
    }
    if (result.targetGameId) {
      for (const gmsg of result.gameChatMessages ?? []) {
        broadcastToGameViewers(result.targetGameId, {
          type: 'game:chat',
          gameId: result.targetGameId,
          message: gmsg,
        });
      }
    }
    for (const notif of result.notifications ?? []) {
      sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
    }
    for (const creditedUser of result.creditedUsers ?? []) {
      sendToUid(creditedUser.uid, { type: 'user:updated', user: creditedUser });
    }
    const expiryDelayMs = result.expiresAt ? Math.max(1000, result.expiresAt - Date.now() + 200) : 180_200;
    for (const recUser of result.recipientUsers ?? []) {
      sendToUid(recUser.uid, { type: 'user:updated', user: recUser });
      const prevTimer = tempFrameExpiryTimers.get(recUser.uid);
      if (prevTimer) clearTimeout(prevTimer);
      const timer = setTimeout(() => {
        tempFrameExpiryTimers.delete(recUser.uid);
        const cleared = sawtnaStore.clearExpiredTempFrame(recUser.uid);
        if (cleared.cleared) {
          if (cleared.user) {
            sendToUid(recUser.uid, { type: 'user:updated', user: cleared.user });
          }
          if (effectiveRoomId) emitRoomState(effectiveRoomId);
          if (cleared.roomId && cleared.roomId !== effectiveRoomId) emitRoomState(cleared.roomId);
        }
      }, expiryDelayMs);
      tempFrameExpiryTimers.set(recUser.uid, timer);
    }
    const fEv = result.events?.[0];
    sawtnaStore.logActivity({
      category: 'gift',
      actorUid: uid,
      action: 'إرسال إطار هدية',
      details: `${fEv?.gift?.name || frameId} (${fEv?.totalCoins ?? 0} عملة)`,
      targetUid: recipientUid,
      roomId: effectiveRoomId || undefined,
    });
    res.json(result);
  });

  app.post('/api/wallet/daily-reward', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.claimDailyReward(uid);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'استلام المكافأة اليومية',
      details: `تم استلام مكافأة الدخول اليومي`,
    });
    res.json(result);
  });

  app.post('/api/themes/purchase', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { themeId, roomId } = req.body as {
      themeId: string;
      roomId?: string;
    };
    const result = sawtnaStore.purchaseTheme(uid, themeId, roomId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.user) sendToUid(uid, { type: 'user:updated', user: result.user });
    if (roomId && result.room) {
      emitRoomState(roomId);
    }
    const chargedCurrency = result.tx?.currency === 'gems' ? 'الجواهر' : 'الذهب';
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'شراء ثيم غرفة',
      details: `الثيم: ${themeId} · الدفع بـ ${chargedCurrency}`,
      roomId,
    });
    res.json(result);
  });

  app.post('/api/vip/purchase', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { packageId } = req.body as {
      packageId: string;
    };
    const result = sawtnaStore.purchaseVip(uid, packageId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.user) sendToUid(uid, { type: 'user:updated', user: result.user });
    const chargedCurrency = result.tx?.currency === 'gems' ? 'الجواهر' : 'الذهب';
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'شراء باقة VIP',
      details: `الباقة: ${packageId} · الدفع بـ ${chargedCurrency}`,
    });
    res.json(result);
  });

  app.post('/api/cosmetics/purchase', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { itemId } = (req.body || {}) as {
      itemId: string;
    };
    const result = sawtnaStore.purchaseCosmetic(uid, String(itemId || ''));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.user) sendToUid(uid, { type: 'user:updated', user: result.user });
    const chargedCurrency = result.tx?.currency === 'gems' ? 'الجواهر' : 'الذهب';
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'شراء عنصر من المتجر',
      details: `العنصر: ${String(itemId || '')} · الدفع بـ ${chargedCurrency}`,
    });
    res.json(result);
  });

  app.post('/api/cosmetics/equip', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { category, itemId } = (req.body || {}) as {
      category: 'avatar_frame' | 'verify_badge' | 'chat_frame' | 'chat_wallpaper' | 'entry_banner' | 'domino_board' | 'domino_back';
      itemId: string;
    };
    const result = sawtnaStore.equipCosmetic(uid, category, String(itemId || ''));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    sawtnaStore.logActivity({
      category: 'auth',
      actorUid: uid,
      action: 'تغيير مظهر أو إطار',
      details: `${category}: ${String(itemId || 'افتراضي')}`,
    });
    res.json(result);
  });

  app.post('/api/notifications/read', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const notifications = sawtnaStore.markNotificationsRead(uid, req.body?.notifId);
    res.json({ ok: true, notifications });
  });

  app.get('/api/users/search', (req: Request, res: Response) => {
    const viewerUid = getUidFromReq(req);
    const q = String(req.query.q || '').trim().slice(0, 64);
    const users = sawtnaStore.searchUsers(viewerUid, q);
    res.json({ ok: true, users });
  });

  app.get('/api/friends/recent-opponents', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const opponents = sawtnaStore.getRecentOpponents(uid);
    res.json({ ok: true, opponents });
  });

  app.get('/api/store/catalog', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(false),
      storeThemes: sawtnaStore.getStoreThemesCatalog(false),
      storeVipPackages: sawtnaStore.getStoreVipPackagesCatalog(),
    });
  });

  app.get('/api/room-league', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      roomLeague: sawtnaStore.getRoomLeagueSnapshot(),
    });
  });

  app.get('/api/game-leagues', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    res.json({
      ok: true,
      gameLeagues: sawtnaStore.getAllGameLeaguesSnapshot(uid || undefined),
    });
  });

  app.get('/api/game-leagues/:gameType', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const gt = String(req.params.gameType || '') as RoomGameType;
    if (!['uno', 'domino', 'snakes_ladders', 'chess', 'tuk_tuk_shove'].includes(gt)) {
      res.status(400).json({ ok: false, error: 'نوع اللعبة غير صالح.' });
      return;
    }
    res.json({
      ok: true,
      gameLeague: sawtnaStore.getGameLeagueSnapshot(gt, uid || undefined),
    });
  });

  app.get('/api/users/:uid/public-profile', (req: Request, res: Response) => {
    const viewerUid = getUidFromReq(req);
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid.length > 120) {
      res.status(400).json({ ok: false, error: 'معرّف المستخدم غير صالح.' });
      return;
    }
    const profile = sawtnaStore.getPublicUserProfile(viewerUid, targetUid);
    if (!profile) {
      res.status(404).json({ ok: false, error: 'الملف الشخصي غير موجود.' });
      return;
    }
    res.json({ ok: true, profile });
  });

  app.post('/api/friends/request', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.sendFriendRequest(uid, String(req.body?.recipientUid || ''));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    sawtnaStore.logActivity({
      category: 'social',
      actorUid: uid,
      action: 'إرسال طلب صداقة',
      details: `أرسل طلب صداقة`,
      targetUid: String(req.body?.recipientUid || ''),
    });
    res.json(result);
  });

  app.post('/api/friends/respond', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { friendshipId, decision } = req.body as {
      friendshipId: string;
      decision: 'accepted' | 'declined';
    };
    const result = sawtnaStore.respondFriendRequest(friendshipId, uid, decision);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    sawtnaStore.logActivity({
      category: 'social',
      actorUid: uid,
      action: decision === 'accepted' ? 'قبول طلب صداقة' : 'رفض طلب صداقة',
      details: `معرّف الطلب: ${friendshipId}`,
    });
    res.json(result);
  });

  app.patch('/api/privacy/friends', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const body = (req.body || {}) as {
      allowFriendRoomFollow?: boolean;
      allowFriendGameSpectate?: boolean;
    };
    const result = sawtnaStore.updateFriendPrivacy(uid, {
      allowFriendRoomFollow:
        typeof body.allowFriendRoomFollow === 'boolean'
          ? body.allowFriendRoomFollow
          : undefined,
      allowFriendGameSpectate:
        typeof body.allowFriendGameSpectate === 'boolean'
          ? body.allowFriendGameSpectate
          : undefined,
    });
    if (!result.ok || !result.user) {
      res.status(400).json(result);
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    broadcastAll({
      type: 'friend:privacy-updated',
      uid,
      allowFriendRoomFollow: result.user.allowFriendRoomFollow !== false,
      allowFriendGameSpectate: result.user.allowFriendGameSpectate !== false,
    });
    sawtnaStore.logActivity({
      category: 'social',
      actorUid: uid,
      action: 'تعديل خصوصية الأصدقاء',
      details: `تتبع الغرفة: ${result.user.allowFriendRoomFollow !== false ? 'مسموح' : 'معطّل'} · مشاهدة الألعاب: ${result.user.allowFriendGameSpectate !== false ? 'مسموح' : 'معطّل'}`,
    });
    res.json(result);
  });

  app.get('/api/friends/blocked', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const users = sawtnaStore.getBlockedUsers(uid);
    res.json({ ok: true, users, blockedUids: sawtnaStore.getBlockedUids(uid) });
  });

  app.post('/api/friends/block', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const targetUid = String(req.body?.targetUid || '').trim();
    const result = sawtnaStore.blockUser(uid, targetUid);
    if (!result.ok || !result.user) {
      res.status(400).json(result);
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    sendToUid(uid, {
      type: 'friendship:removed',
      otherUid: targetUid,
      removedFriendshipIds: result.removedFriendshipIds ?? [],
    });
    sendToUid(targetUid, {
      type: 'friendship:removed',
      otherUid: uid,
      removedFriendshipIds: result.removedFriendshipIds ?? [],
    });
    sawtnaStore.logActivity({
      category: 'social',
      actorUid: uid,
      action: 'حظر مستخدم',
      details: 'تم حظر العضو وإلغاء الصداقة',
      targetUid,
    });
    res.json(result);
  });

  app.delete('/api/friends/block/:targetUid', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const targetUid = String(req.params.targetUid || '').trim();
    const result = sawtnaStore.unblockUser(uid, targetUid);
    if (!result.ok || !result.user) {
      res.status(400).json(result);
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    sawtnaStore.logActivity({
      category: 'social',
      actorUid: uid,
      action: 'إلغاء حظر مستخدم',
      details: 'تم فك الحظر عن العضو',
      targetUid,
    });
    res.json(result);
  });

  app.post('/api/direct-messages', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { friendUid, text, inviteRoomId, imageUrl, stickerUrl } = (req.body || {}) as {
      friendUid: string;
      text: string;
      inviteRoomId?: string;
      imageUrl?: string;
      stickerUrl?: string;
    };
    const result = sawtnaStore.sendDirectMessage(
      uid,
      friendUid,
      text,
      inviteRoomId,
      imageUrl,
      stickerUrl
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.notification) {
      sendToUid(friendUid, { type: 'notification:new', notification: result.notification });
    }
    if (result.message) {
      sendToUid(friendUid, { type: 'dm:new', message: result.message });
    }
    sawtnaStore.logActivity({
      category: 'chat',
      actorUid: uid,
      action: 'رسالة خاصة',
      details: text ? String(text).slice(0, 120) : inviteRoomId ? 'دعوة لغرفة' : 'وسائط/ملصق',
      targetUid: friendUid,
    });
    res.json(result);
  });

  app.post('/api/reports', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.submitReport(uid, req.body);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    sawtnaStore.logActivity({
      category: 'report',
      actorUid: uid,
      action: 'تقديم بلاغ جديد',
      details: `${String(req.body?.targetLabel || req.body?.targetId || '')} — ${String(req.body?.reason || '').slice(0, 120)}`,
      roomId: req.body?.roomId ? String(req.body.roomId) : undefined,
    });
    res.json(result);
  });

  /* ==================== GAMES REST ROUTES (ROOM & ONLINE) ==================== */

  app.get('/api/online-games', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const snap = sawtnaStore.getOnlineGamesSnapshot(uid);
    res.json({ ok: true, ...snap });
  });

  app.post('/api/online-games/matchmake', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { gameType, mode, maxPlayers, teamMode, matchMode, targetPoints, tukTukMode, entryFee } = (req.body || {}) as {
      gameType: RoomGameType;
      mode?: 'matchmake' | 'create_public';
      maxPlayers?: 2 | 4;
      teamMode?: 'solo' | 'teams';
      matchMode?: 'single_round' | 'points';
      targetPoints?: number;
      tukTukMode?: 'fast' | 'classic';
      entryFee?: number;
    };
    const result = sawtnaStore.matchmakeOnlineGame(
      uid,
      gameType,
      mode === 'create_public' ? 'create_public' : 'matchmake',
      maxPlayers,
      {
        teamMode,
        matchMode,
        targetPoints,
        tukTukMode: tukTukMode === 'classic' ? 'classic' : 'fast',
        stakeCurrency: 'coins',
        entryFee,
      }
    );
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    const updatedUser = sawtnaStore.getUser(uid);
    if (updatedUser) sendToUid(uid, { type: 'user:updated', user: updatedUser });
    broadcastGameUpdate(result.game.id);
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: result.matched ? 'انضمام لمباراة أونلاين' : 'إنشاء طاولة لعب أونلاين',
      details: `اللعبة: ${gameType} (${result.game.id})`,
    });
    res.json({
      ok: true,
      matched: Boolean(result.matched),
      game: sanitizeGameForViewer(result.game, uid),
      user: updatedUser,
    });
  });

  app.post('/api/online-games/practice', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { gameType, maxPlayers, teamMode, matchMode, targetPoints, tukTukMode } = (req.body || {}) as {
      gameType: RoomGameType;
      maxPlayers?: 2 | 4;
      teamMode?: 'solo' | 'teams';
      matchMode?: 'single_round' | 'points';
      targetPoints?: number;
      tukTukMode?: 'fast' | 'classic';
    };
    const result = sawtnaStore.startOnlinePracticeGame(uid, gameType, maxPlayers, {
      teamMode,
      matchMode,
      targetPoints,
      tukTukMode: tukTukMode === 'classic' ? 'classic' : 'fast',
    });
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: 'بدء مباراة تدريب',
      details: `اللعبة: ${gameType}`,
    });
    res.json({
      ok: true,
      game: sanitizeGameForViewer(result.game, uid),
    });
  });

  app.post('/api/online-games/challenge', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { gameType, friendUid, maxPlayers, teamMode, matchMode, targetPoints, tukTukMode, entryFee } =
      (req.body || {}) as {
        gameType: RoomGameType;
        friendUid: string;
        maxPlayers?: 2 | 4;
        teamMode?: 'solo' | 'teams';
        matchMode?: 'single_round' | 'points';
        targetPoints?: number;
        tukTukMode?: 'fast' | 'classic';
        entryFee?: number;
      };
    const result = sawtnaStore.createOnlineFriendChallenge(
      uid,
      gameType,
      friendUid,
      maxPlayers,
      {
        teamMode,
        matchMode,
        targetPoints,
        tukTukMode: tukTukMode === 'classic' ? 'classic' : 'fast',
        stakeCurrency: 'coins',
        entryFee,
      }
    );
    if (!result.ok || !result.game || !result.invite) {
      res.status(400).json(result);
      return;
    }
    const updatedUser = sawtnaStore.getUser(uid);
    if (updatedUser) sendToUid(uid, { type: 'user:updated', user: updatedUser });
    sendToUid(friendUid, { type: 'online-game:invite', invite: result.invite });
    broadcastGameUpdate(result.game.id);
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: 'تحدي صديق في لعبة',
      details: `اللعبة: ${gameType}`,
      targetUid: friendUid,
    });
    res.json({
      ok: true,
      invite: result.invite,
      game: sanitizeGameForViewer(result.game, uid),
      user: updatedUser,
    });
  });

  /* ==================== REAL MATCH VOTING REST ROUTES (GEMS ONLY) ==================== */

  const runMatchVotingSync = async () => {
    const synced = await fetchUpcomingRealMatches(7, 3);
    const applied = sawtnaStore.applySyncedFixtures(synced.fixtures, synced.fetchedAt);
    for (const notif of applied.notifications) {
      sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
    }
    for (const affectedUid of applied.affectedUids) {
      const u = sawtnaStore.getUser(affectedUid);
      if (u) sendToUid(affectedUid, { type: 'user:updated', user: u });
    }
    if (applied.added > 0 || applied.updated > 0 || applied.settledMatchIds.length > 0) {
      broadcastAll({ type: 'match_voting:updated', lastMatchSyncAt: synced.fetchedAt });
    }
    return { ...synced, ...applied };
  };

  app.get('/api/match-voting/matches', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const snap = sawtnaStore.getMatchVotingSnapshot(uid);
    res.json({ ok: true, ...snap });
  });

  app.post('/api/match-voting/vote', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const { matchId, choice, amount } = (req.body || {}) as {
      matchId?: string;
      choice?: VotingMatchOutcome;
      amount?: number;
    };
    const result = sawtnaStore.placeMatchVote(
      uid,
      String(matchId || ''),
      choice as VotingMatchOutcome,
      Number(amount)
    );
    if (!result.ok || !result.match) {
      res.status(400).json(result);
      return;
    }
    if (result.user) sendToUid(uid, { type: 'user:updated', user: result.user });
    broadcastAll({ type: 'match_voting:updated', matchId: result.match.id });
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: 'تصويت على مباراة',
      details: `${result.match.homeTeam} × ${result.match.awayTeam} (${choice} · ${Number(amount)} ذهب)`,
    });
    res.json(result);
  });

  app.post('/api/admin/match-voting/sync', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({ ok: false, needsAdminPin: true, error: 'يلزم تأكيد رمز أمان الإدارة.' });
      return;
    }
    try {
      const result = await runMatchVotingSync();
      const snap = sawtnaStore.getMatchVotingSnapshot(uid);
      res.json({
        ok: true,
        sourceOk: result.sourceOk,
        added: result.added,
        updated: result.updated,
        settledCount: result.settledMatchIds.length,
        ...snap,
      });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر جلب المباريات من المصدر الخارجي حالياً.' });
    }
  });

  app.post('/api/admin/match-voting/matches', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({ ok: false, needsAdminPin: true, error: 'يلزم تأكيد رمز أمان الإدارة.' });
      return;
    }
    const body = (req.body || {}) as {
      id?: string;
      leagueName?: string;
      homeTeam?: string;
      awayTeam?: string;
      homeLogo?: string;
      awayLogo?: string;
      kickoffAt?: number;
      status?: VotingMatchStatus;
      scoreHome?: number;
      scoreAway?: number;
    };
    const result = sawtnaStore.upsertManualVotingMatch(uid, {
      id: body.id ? String(body.id) : undefined,
      leagueName: String(body.leagueName || ''),
      homeTeam: String(body.homeTeam || ''),
      awayTeam: String(body.awayTeam || ''),
      homeLogo: body.homeLogo !== undefined ? String(body.homeLogo) : undefined,
      awayLogo: body.awayLogo !== undefined ? String(body.awayLogo) : undefined,
      kickoffAt: Number(body.kickoffAt),
      status: body.status,
      scoreHome: body.scoreHome !== undefined ? Number(body.scoreHome) : undefined,
      scoreAway: body.scoreAway !== undefined ? Number(body.scoreAway) : undefined,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastAll({ type: 'match_voting:updated', matchId: result.match?.id });
    res.json({ ok: true, match: result.match, ...sawtnaStore.getMatchVotingSnapshot(uid) });
  });

  app.post('/api/admin/match-voting/matches/:id/settle', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({ ok: false, needsAdminPin: true, error: 'يلزم تأكيد رمز أمان الإدارة.' });
      return;
    }
    const { decision, scoreHome, scoreAway } = (req.body || {}) as {
      decision?: VotingMatchOutcome | 'cancelled';
      scoreHome?: number;
      scoreAway?: number;
    };
    if (decision !== 'home' && decision !== 'draw' && decision !== 'away' && decision !== 'cancelled') {
      res.status(400).json({ ok: false, error: 'يرجى تحديد نتيجة صحيحة للمباراة.' });
      return;
    }
    const result = sawtnaStore.settleVotingMatch(
      uid,
      req.params.id,
      decision,
      scoreHome !== undefined ? Number(scoreHome) : undefined,
      scoreAway !== undefined ? Number(scoreAway) : undefined
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    for (const notif of result.notifications ?? []) {
      sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
    }
    for (const affectedUid of result.affectedUids ?? []) {
      const u = sawtnaStore.getUser(affectedUid);
      if (u) sendToUid(affectedUid, { type: 'user:updated', user: u });
    }
    broadcastAll({ type: 'match_voting:updated', matchId: req.params.id });
    res.json({ ok: true, match: result.match, ...sawtnaStore.getMatchVotingSnapshot(uid) });
  });

  app.delete('/api/admin/match-voting/matches/:id', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({ ok: false, needsAdminPin: true, error: 'يلزم تأكيد رمز أمان الإدارة.' });
      return;
    }
    const result = sawtnaStore.deleteVotingMatch(uid, req.params.id);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    for (const affectedUid of result.affectedUids ?? []) {
      const u = sawtnaStore.getUser(affectedUid);
      if (u) sendToUid(affectedUid, { type: 'user:updated', user: u });
    }
    broadcastAll({ type: 'match_voting:updated', matchId: req.params.id });
    res.json({ ok: true, ...sawtnaStore.getMatchVotingSnapshot(uid) });
  });

  app.post('/api/online-games/:gameId/invite', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const friendUid = String(req.body?.friendUid || '');
    const result = sawtnaStore.inviteFriendToOnlineGame(req.params.gameId, uid, friendUid);
    if (!result.ok || !result.invite || !result.game) {
      res.status(400).json(result);
      return;
    }
    sendToUid(friendUid, { type: 'online-game:invite', invite: result.invite });
    res.json({
      ok: true,
      invite: result.invite,
      game: sanitizeGameForViewer(result.game, uid),
    });
  });

  app.post('/api/online-games/:gameId/visibility', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const visibility = req.body?.visibility === 'friends' ? 'friends' : 'public';
    const result = sawtnaStore.updateOnlineGameVisibility(req.params.gameId, uid, visibility);
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    broadcastAll({ type: 'online-game:lobby-refresh' });
    res.json({
      ok: true,
      game: sanitizeGameForViewer(result.game, uid),
    });
  });

  app.post('/api/online-games/invites/:inviteId/respond', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const decision = req.body?.decision === 'accepted' ? 'accepted' : 'declined';
    const result = sawtnaStore.respondOnlineGameInvite(req.params.inviteId, uid, decision);
    if (!result.ok || !result.invite) {
      res.status(400).json(result);
      return;
    }
    for (const affectedUid of result.affectedUids ?? [result.invite.fromUid, uid]) {
      const u = sawtnaStore.getUser(affectedUid);
      if (u) sendToUid(affectedUid, { type: 'user:updated', user: u });
    }
    sendToUid(result.invite.fromUid, {
      type: 'online-game:invite-responded',
      invite: result.invite,
      game: result.game ? sanitizeGameForViewer(result.game, result.invite.fromUid) : undefined,
      mergedFromGameId: result.mergedFromGameId,
    });
    if (result.mergedFromGameId && result.game) {
      for (const p of result.game.players) {
        sendToUid(p.uid, {
          type: 'online-game:team-matched',
          gameId: result.game.id,
          oldGameId: result.mergedFromGameId,
          game: sanitizeGameForViewer(result.game, p.uid),
        });
      }
      broadcastAll({ type: 'online-game:lobby-refresh' });
    }
    if (result.game) {
      broadcastGameUpdate(result.game.id);
    }
    const updatedJoiner = sawtnaStore.getUser(uid);
    res.json({
      ok: true,
      invite: result.invite,
      game: result.game ? sanitizeGameForViewer(result.game, uid) : undefined,
      mergedFromGameId: result.mergedFromGameId,
      user: updatedJoiner,
    });
  });

  app.post('/api/rooms/:id/games', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.createGame(
      req.params.id,
      uid,
      req.body?.gameType,
      req.body?.maxPlayers,
      {
        teamMode: req.body?.teamMode,
        matchMode: req.body?.matchMode,
        targetPoints: req.body?.targetPoints,
        tukTukMode: req.body?.tukTukMode === 'classic' ? 'classic' : 'fast',
      }
    );
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    const msgs = sawtnaStore.getBootstrap(uid).messagesByRoom[req.params.id] ?? [];
    const lastMsg = msgs[msgs.length - 1];
    if (lastMsg) broadcastToRoom(req.params.id, { type: 'chat:message', roomId: req.params.id, message: lastMsg });
    res.json({ ok: true, game: sanitizeGameForViewer(result.game, uid) });
  });

  // ==================== In-Room Events (Wheel & Mystery Boxes) ====================
  const wheelAutoTimersByRoom = new Map<string, NodeJS.Timeout>();
  const clearWheelAutoTimer = (roomId: string) => {
    const existing = wheelAutoTimersByRoom.get(roomId);
    if (existing) {
      clearTimeout(existing);
      wheelAutoTimersByRoom.delete(roomId);
    }
  };

  const syncEventWallets = (uids?: string[]) => {
    for (const targetUid of new Set(uids ?? [])) {
      const boot = sawtnaStore.getBootstrap(targetUid);
      sendToUid(targetUid, {
        type: 'wallet:sync',
        coins: boot.currentUser.coins,
        transactions: boot.walletTransactions.slice(0, 60),
      });
    }
  };

  const scheduleNextAutoWheelSpin = (roomId: string, delayMs = 5200) => {
    clearWheelAutoTimer(roomId);
    const timer = setTimeout(() => {
      wheelAutoTimersByRoom.delete(roomId);
      const current = sawtnaStore.getActiveEventForRoom(roomId);
      if (!current || current.type !== 'wheel' || current.wheelMode !== 'elimination_4') return;
      if (current.status === 'finished') return;
      const alive = current.participants.filter((p) => !p.eliminated);
      if (alive.length < 2) return;
      const res = sawtnaStore.spinWheelEvent(roomId, current.hostUid, { systemAuto: true });
      if (!res.ok || !res.event) return;
      broadcastToRoom(roomId, { type: 'event:state', roomId, event: res.event });
      if (res.roomMessage) {
        broadcastToRoom(roomId, { type: 'chat:message', roomId, message: res.roomMessage });
      }
      syncEventWallets(res.syncedUids);
      if (res.shouldScheduleNext) {
        scheduleNextAutoWheelSpin(roomId, 5200);
      }
    }, delayMs);
    wheelAutoTimersByRoom.set(roomId, timer);
  };

  const pkBattleTimersByRoom = new Map<string, NodeJS.Timeout>();
  const clearPkBattleTimer = (roomId: string) => {
    const existing = pkBattleTimersByRoom.get(roomId);
    if (existing) {
      clearTimeout(existing);
      pkBattleTimersByRoom.delete(roomId);
    }
  };
  const schedulePkBattleFinish = (roomId: string, endsAt: number) => {
    clearPkBattleTimer(roomId);
    const delayMs = Math.max(0, endsAt - Date.now());
    const timer = setTimeout(() => {
      pkBattleTimersByRoom.delete(roomId);
      const res = sawtnaStore.finishPkBattleEvent(roomId);
      if (!res.ok || !res.event) return;
      broadcastToRoom(roomId, { type: 'event:state', roomId, event: res.event });
      if (res.roomMessage) {
        broadcastToRoom(roomId, { type: 'chat:message', roomId, message: res.roomMessage });
      }
      const finishedEventId = res.event.id;
      const clearTimer = setTimeout(() => {
        if (sawtnaStore.clearFinishedPkEvent(roomId, finishedEventId)) {
          broadcastToRoom(roomId, { type: 'event:cleared', roomId });
        }
      }, 6000);
      pkBattleTimersByRoom.set(roomId, clearTimer);
    }, delayMs);
    pkBattleTimersByRoom.set(roomId, timer);
  };

  app.post('/api/rooms/:id/events/create', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    clearWheelAutoTimer(roomId);
    clearPkBattleTimer(roomId);
    const result = sawtnaStore.createRoomEvent(roomId, uid, {
      type: req.body?.type,
      wheelMode: req.body?.wheelMode,
      fundingMode: req.body?.fundingMode,
      amount: req.body?.amount,
      freeEntries: req.body?.freeEntries,
      totalBoxes: req.body?.totalBoxes,
      giftId: req.body?.giftId,
      recipientUid: req.body?.recipientUid,
      competitorAUid: req.body?.competitorAUid,
      competitorBUid: req.body?.competitorBUid,
    });
    if (!result.ok || !result.event) {
      res.status(400).json(result);
      return;
    }
    broadcastToRoom(roomId, { type: 'event:state', roomId, event: result.event });
    if (result.roomMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: result.roomMessage });
    }
    if (result.event.type === 'pk' && result.event.status === 'playing') {
      schedulePkBattleFinish(roomId, result.event.endsAt);
    }
    syncEventWallets(result.syncedUids);
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: 'إنشاء فعالية داخل غرفة',
      details: `النوع: ${String(req.body?.type || '')}`,
      roomId,
    });
    res.json({ ok: true, event: result.event });
  });

  app.post('/api/rooms/:id/events/join', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    const result = sawtnaStore.joinWheelEvent(roomId, uid);
    if (!result.ok || !result.event) {
      res.status(400).json(result);
      return;
    }
    broadcastToRoom(roomId, { type: 'event:state', roomId, event: result.event });
    if (result.roomMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: result.roomMessage });
    }
    syncEventWallets(result.syncedUids);
    // When 4th player joins elimination_4, automatically begin the 3-spin elimination sequence!
    if (
      result.event.type === 'wheel' &&
      result.event.wheelMode === 'elimination_4' &&
      result.event.status === 'playing' &&
      result.event.participants.length === 4 &&
      result.event.round === 0
    ) {
      scheduleNextAutoWheelSpin(roomId, 1100);
    }
    res.json({ ok: true, event: result.event });
  });

  app.post('/api/rooms/:id/events/spin', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    clearWheelAutoTimer(roomId);
    const result = sawtnaStore.spinWheelEvent(roomId, uid);
    if (!result.ok || !result.event) {
      res.status(400).json(result);
      return;
    }
    broadcastToRoom(roomId, { type: 'event:state', roomId, event: result.event });
    if (result.roomMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: result.roomMessage });
    }
    syncEventWallets(result.syncedUids);
    if (result.shouldScheduleNext) {
      scheduleNextAutoWheelSpin(roomId, 5200);
    }
    res.json({ ok: true, event: result.event });
  });

  app.post('/api/rooms/:id/events/open-box', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    const result = sawtnaStore.openMysteryBox(roomId, uid, Number(req.body?.boxIndex));
    if (!result.ok || !result.event) {
      res.status(400).json(result);
      return;
    }
    broadcastToRoom(roomId, { type: 'event:state', roomId, event: result.event });
    if (result.roomMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: result.roomMessage });
    }
    if (result.giftEvent) {
      broadcastToRoom(roomId, { type: 'gift:received', giftEvent: result.giftEvent });
      emitRoomState(roomId);
    }
    res.json({ ok: true, event: result.event, foundGift: Boolean(result.foundGift) });
  });

  app.post('/api/rooms/:id/events/award-gift', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    const result = sawtnaStore.awardMysteryBoxGift(roomId, uid, String(req.body?.recipientUid || ''));
    if (!result.ok || !result.event) {
      res.status(400).json(result);
      return;
    }
    broadcastToRoom(roomId, { type: 'event:state', roomId, event: result.event });
    if (result.roomMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: result.roomMessage });
    }
    if (result.giftEvent) {
      broadcastToRoom(roomId, { type: 'gift:received', giftEvent: result.giftEvent });
      emitRoomState(roomId);
    }
    for (const notif of result.notifications ?? []) {
      sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
    }
    for (const creditedUser of result.creditedUsers ?? []) {
      sendToUid(creditedUser.uid, { type: 'user:updated', user: creditedUser });
    }
    syncEventWallets(result.syncedUids);
    res.json({ ok: true, event: result.event });
  });

  app.delete('/api/rooms/:id/events', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    clearWheelAutoTimer(roomId);
    clearPkBattleTimer(roomId);
    const result = sawtnaStore.clearRoomEvent(roomId, uid);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastToRoom(roomId, { type: 'event:cleared', roomId });
    if (result.roomMessage) {
      broadcastToRoom(roomId, { type: 'chat:message', roomId, message: result.roomMessage });
    }
    syncEventWallets(result.syncedUids);
    res.json({ ok: true });
  });

  app.post('/api/rooms/:id/soundboard', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    const room = sawtnaStore.getRoom(roomId);
    if (!room) {
      req.resume();
      res.status(404).json({ ok: false, error: 'الغرفة غير موجودة.' });
      return;
    }
    const user = sawtnaStore.getBootstrap(uid).currentUser;
    if (!user || user.isBanned) {
      req.resume();
      res.status(403).json({ ok: false, error: 'حسابك غير مصرح له برفع المؤثرات الصوتية.' });
      return;
    }

    const contentType = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const spec = ALLOWED_AUDIO_UPLOAD_MIME[contentType];
    if (!spec) {
      req.resume();
      res.status(415).json({
        ok: false,
        error: 'صيغة الصوت غير مدعومة. استخدم MP3 أو WAV أو M4A أو OGG أو WebM.',
      });
      return;
    }

    let rawLabel = '';
    let rawEmoji = '';
    try {
      rawLabel = decodeURIComponent(String(req.headers['x-sound-label'] || '')).trim();
    } catch {
      rawLabel = String(req.headers['x-sound-label'] || '').trim();
    }
    try {
      rawEmoji = decodeURIComponent(String(req.headers['x-sound-emoji'] || '')).trim();
    } catch {
      rawEmoji = '';
    }
    const rawCategory = String(req.headers['x-sound-category'] || 'welcome').trim().toLowerCase() as SoundboardCategory;

    const filename = `snd_${Date.now()}_${randomUUID().slice(0, 8)}.${spec.ext}`;
    const destPath = path.resolve(audioUploadsDir, filename);
    if (!destPath.startsWith(audioUploadsDir + path.sep)) {
      req.resume();
      res.status(400).json({ ok: false, error: 'مسار الحفظ غير صالح.' });
      return;
    }

    const tmpPath = `${destPath}.up_${randomUUID().slice(0, 6)}`;
    const streamed = await streamRequestBodyToTempFile(req, tmpPath, spec.maxBytes);
    if (!streamed.ok) {
      res.status(streamed.status).json({ ok: false, error: streamed.error });
      return;
    }
    if (!matchesAudioMagicBytes(spec.ext, streamed.headerBuf)) {
      safeUnlink(tmpPath);
      res.status(400).json({ ok: false, error: 'محتوى الملف لا يطابق صيغة الصوت المحددة.' });
      return;
    }

    fs.renameSync(tmpPath, destPath);
    const audioUrl = `/uploads/audio/${filename}`;
    const added = sawtnaStore.addRoomCustomSound(roomId, uid, {
      label: rawLabel || 'مؤثر مخصص',
      category: rawCategory,
      emoji: rawEmoji,
      audioUrl,
    });
    if (!added.ok || !added.sound) {
      safeUnlink(destPath);
      res.status(400).json({ ok: false, error: added.error || 'تعذر حفظ المؤثر الصوتي.' });
      return;
    }

    await saveMediaToMongo(audioUrl, destPath, contentType);
    emitRoomState(roomId);
    res.json({ ok: true, sound: added.sound, room: added.room });
  });

  app.delete('/api/rooms/:id/soundboard/:soundId', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const roomId = req.params.id;
    const soundId = req.params.soundId;
    const removed = sawtnaStore.removeRoomCustomSound(roomId, uid, soundId);
    if (!removed.ok) {
      res.status(400).json(removed);
      return;
    }
    if (removed.removed?.audioUrl?.startsWith('/uploads/audio/')) {
      const target = path.resolve(audioUploadsDir, path.basename(removed.removed.audioUrl));
      if (target.startsWith(audioUploadsDir + path.sep)) {
        safeUnlink(target);
      }
    }
    emitRoomState(roomId);
    res.json({ ok: true, room: removed.room });
  });

  app.post('/api/games/:gameId/join', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.joinGame(req.params.gameId, uid);
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: 'انضمام للعبة',
      details: `اللعبة: ${result.game.gameType} (${result.game.id})`,
      roomId: result.game.roomId || undefined,
    });
    res.json({ ok: true, game: sanitizeGameForViewer(result.game, uid) });
  });

  app.post('/api/games/:gameId/start', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.startGame(req.params.gameId, uid);
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    sawtnaStore.logActivity({
      category: 'game',
      actorUid: uid,
      action: 'بدء مباراة',
      details: `اللعبة: ${result.game.gameType} (${result.game.id})`,
      roomId: result.game.roomId || undefined,
    });
    res.json({ ok: true, game: sanitizeGameForViewer(result.game, uid) });
  });

  app.post('/api/games/:gameId/practice', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.fillAndStartPracticeGame(req.params.gameId, uid);
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    if (result.game.scope === 'room' && result.game.roomId) {
      const msgs = sawtnaStore.getBootstrap(uid).messagesByRoom[result.game.roomId] ?? [];
      const lastMsg = msgs[msgs.length - 1];
      if (lastMsg) broadcastToRoom(result.game.roomId, { type: 'chat:message', roomId: result.game.roomId, message: lastMsg });
    }
    res.json({ ok: true, game: sanitizeGameForViewer(result.game, uid) });
  });

  app.post('/api/games/:gameId/action', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.performGameAction(req.params.gameId, uid, req.body || {});
    if (!result.ok || !result.game) {
      res.status(400).json(result);
      return;
    }
    broadcastGameUpdate(result.game.id);
    if (result.game.status === 'finished') {
      if (result.game.scope === 'room' && result.game.roomId) {
        emitRoomState(result.game.roomId);
      }
      broadcastAll({
        type: 'game_league:updated',
        gameType: result.game.gameType,
      });
    }
    const boot = sawtnaStore.getBootstrap(uid);
    res.json({
      ok: true,
      game: sanitizeGameForViewer(result.game, uid),
      userCoins: boot.currentUser.coins,
    });
  });

  app.get('/api/games/:gameId/view', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.getGameView(req.params.gameId, uid);
    if (!result.ok || !result.game) {
      res.status(404).json(result);
      return;
    }
    const spectators = getSpectatorsForGame(req.params.gameId);
    res.json({
      ok: true,
      game: result.game,
      chatMessages: result.chatMessages ?? [],
      spectatorCount: spectators.length,
      spectators,
    });
  });

  app.post('/api/games/:gameId/chat', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.addGameChatMessage(
      req.params.gameId,
      uid,
      String(req.body?.text || ''),
      typeof req.body?.stickerUrl === 'string' ? req.body.stickerUrl : undefined
    );
    if (!result.ok || !result.message) {
      res.status(400).json(result);
      return;
    }
    broadcastToGameViewers(req.params.gameId, {
      type: 'game:chat',
      gameId: req.params.gameId,
      message: result.message,
    });
    sawtnaStore.logActivity({
      category: 'chat',
      actorUid: uid,
      action: 'رسالة داخل لعبة',
      details: String(req.body?.text || 'ملصق').slice(0, 120),
    });
    res.json({ ok: true, message: result.message });
  });

  app.delete('/api/games/:gameId', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const result = sawtnaStore.closeGame(req.params.gameId, uid);
    if (!result.ok) {
      res.status(403).json(result);
      return;
    }
    if (result.closedTable !== false) {
      clearBotTimer(req.params.gameId);
      for (const [ws, peer] of peersBySocket.entries()) {
        if (peer.spectatingGameId === req.params.gameId) {
          peer.spectatingGameId = null;
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'spectate:closed', gameId: req.params.gameId }));
          }
        }
      }
      if (result.scope === 'room' && result.roomId) {
        broadcastToRoom(result.roomId, { type: 'game:closed', roomId: result.roomId, gameId: req.params.gameId });
      } else if (result.scope === 'online') {
        for (const participantUid of result.participantUids ?? []) {
          sendToUid(participantUid, { type: 'online-game:closed', gameId: req.params.gameId });
          const u = sawtnaStore.getUser(participantUid);
          if (u) sendToUid(participantUid, { type: 'user:updated', user: u });
        }
      }
      broadcastAll({ type: 'online-game:lobby-refresh' });
    }
    res.json({ ok: true });
  });

  /* ==================== ADMIN DASHBOARD REST ROUTES ==================== */

  app.get('/api/admin/security-status', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const status = sawtnaStore.getAdminSecurityStatus(uid);
    if (!status.isAdmin) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    const unlocked = sawtnaStore.verifyAdminToken(uid, token);
    res.json({ ok: true, ...status, unlocked });
  });

  app.post('/api/admin/security/setup', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const pin = String(req.body?.pin || '');
    const result = sawtnaStore.setupAdminPin(uid, pin);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/admin/security/verify', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const pin = String(req.body?.pin || '');
    const result = sawtnaStore.verifyAdminPin(uid, pin);
    if (!result.ok) {
      res.status(result.status || 401).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/dashboard', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({
        ok: false,
        needsAdminPin: true,
        error: 'يلزم تأكيد رمز أمان الإدارة لفتح لوحة التحكم.',
      });
      return;
    }
    const dash = sawtnaStore.getAdminDashboard(uid);
    if (!dash) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    res.json({ ok: true, ...dash });
  });

  // ==================== GEMS, AGENTS & CURRENCY AUDIT ====================
  const ensureAdminSession = (req: Request, res: Response): string | null => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return null;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({
        ok: false,
        needsAdminPin: true,
        error: 'انتهت صلاحية جلسة الأمان الإدارية. يرجى إدخال رمز الأمان مجدداً.',
      });
      return null;
    }
    return uid;
  };

  app.get('/api/gems/agents', (_req: Request, res: Response) => {
    res.json({ ok: true, ...sawtnaStore.getPublicAgents() });
  });

  app.get('/api/gems/lookup-user', (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ ok: true, user: null });
      return;
    }
    res.json({ ok: true, user: sawtnaStore.lookupUserPreview(q) });
  });

  app.post('/api/gems/redeem', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول.' });
      return;
    }
    const code = String(req.body?.code || '');
    const result = sawtnaStore.redeemGemCode(uid, code);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.user) sendToUid(uid, { type: 'user:updated', user: result.user });
    broadcastAll({ type: 'gems:agents-updated' });
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'شحن جواهر بكود',
      details: `+${result.gemsAdded} جوهرة · الوكيل: ${result.agentName} · الكود: ${code.trim().toUpperCase()}`,
    });
    res.json(result);
  });

  app.post('/api/gems/transfer', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول.' });
      return;
    }
    const { targetIdentifier, amount, note } = (req.body || {}) as {
      targetIdentifier?: string;
      amount?: number;
      note?: string;
    };
    const result = sawtnaStore.transferGems(
      uid,
      String(targetIdentifier || ''),
      Number(amount),
      typeof note === 'string' ? note : undefined
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.sender) sendToUid(uid, { type: 'user:updated', user: result.sender });
    if (result.recipient) {
      sendToUid(result.recipient.uid, { type: 'user:updated', user: result.recipient });
      if (result.isToAgent) {
        sendToUid(result.recipient.uid, { type: 'agent:portal-updated' });
      }
    }
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: result.isToAgent ? 'تحويل جواهر إلى وكيل (0% عمولة)' : 'تحويل جواهر بين مستخدمين (10% عمولة)',
      details: `المبلغ: ${Number(amount)} جوهرة · الصافي: ${result.netAmount} · العمولة: ${result.feeAmount}`,
      targetUid: result.recipient?.uid,
      targetName: result.recipient?.displayName,
    });
    res.json(result);
  });

  app.get('/api/agent/portal', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول.' });
      return;
    }
    const result = sawtnaStore.getAgentPortalData(uid);
    if (!result.ok) {
      res.status(403).json(result);
      return;
    }
    res.json({ ok: true, ...result.data });
  });

  app.post('/api/agent/direct-charge', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!uid) {
      res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول.' });
      return;
    }
    const { targetIdentifier, amount, note } = (req.body || {}) as {
      targetIdentifier?: string;
      amount?: number;
      note?: string;
    };
    const result = sawtnaStore.agentDirectChargeUser(
      uid,
      String(targetIdentifier || ''),
      Number(amount),
      typeof note === 'string' ? note : undefined
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.targetUser) {
      sendToUid(result.targetUser.uid, { type: 'user:updated', user: result.targetUser });
    }
    sendToUid(uid, { type: 'agent:portal-updated' });
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'شحن مباشر من وكيل',
      details: `+${Number(amount)} جوهرة لحساب ${result.targetUser?.displayName || targetIdentifier}`,
      targetUid: result.targetUser?.uid,
      targetName: result.targetUser?.displayName,
    });
    res.json(result);
  });

  app.get('/api/admin/agents', (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    res.json({ ok: true, ...sawtnaStore.getAdminAgentsOverview() });
  });

  app.post('/api/admin/agents', async (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    const result = sawtnaStore.adminUpsertAgent(adminUid, req.body || {});
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    await sawtnaStore.flushPersistence();
    if (result.user) {
      sendToUid(result.user.uid, { type: 'user:updated', user: result.user });
      sendToUid(result.user.uid, { type: 'agent:portal-updated' });
    }
    broadcastAll({ type: 'gems:agents-updated' });
    res.json({ ...result, overview: sawtnaStore.getAdminAgentsOverview() });
  });

  app.post('/api/admin/agents/:agentId/balance', async (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    const agentId = String(req.params.agentId || '');
    const { amount, note } = (req.body || {}) as { amount?: number; note?: string };
    const result = sawtnaStore.adminAdjustAgentBalance(
      adminUid,
      agentId,
      Number(amount),
      typeof note === 'string' ? note : undefined
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    await sawtnaStore.flushPersistence();
    if (result.agent) {
      sendToUid(result.agent.uid, { type: 'agent:portal-updated' });
    }
    res.json({ ...result, overview: sawtnaStore.getAdminAgentsOverview() });
  });

  app.post('/api/admin/agents/codes', async (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    const result = sawtnaStore.adminCreateGemCodes(adminUid, req.body || {});
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    await sawtnaStore.flushPersistence();
    if (result.agent) {
      sendToUid(result.agent.uid, { type: 'agent:portal-updated' });
    }
    res.json({ ...result, overview: sawtnaStore.getAdminAgentsOverview() });
  });

  app.post('/api/admin/agents/codes/:codeId/cancel', async (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    const codeId = String(req.params.codeId || '');
    const result = sawtnaStore.adminCancelGemCode(adminUid, codeId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    await sawtnaStore.flushPersistence();
    if (result.agent) {
      sendToUid(result.agent.uid, { type: 'agent:portal-updated' });
    }
    res.json({ ...result, overview: sawtnaStore.getAdminAgentsOverview() });
  });

  app.get('/api/admin/activity-logs', (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    const logs = sawtnaStore.getAdminActivityLogs(adminUid, {
      category: String(req.query.category || 'all'),
      uid: String(req.query.uid || ''),
      search: String(req.query.q || ''),
      limit: Number(req.query.limit || 250),
    });
    if (!logs) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    res.json({ ok: true, logs });
  });

  app.get('/api/admin/users/:uid/currency-audit', (req: Request, res: Response) => {
    const adminUid = ensureAdminSession(req, res);
    if (!adminUid) return;
    const targetUid = String(req.params.uid || '');
    const result = sawtnaStore.getAdminUserCurrencyAudit(targetUid);
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/reports/:id/details', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({
        ok: false,
        needsAdminPin: true,
        error: 'انتهت صلاحية جلسة الأمان الإدارية.',
      });
      return;
    }
    const result = sawtnaStore.getAdminReportDetails(uid, String(req.params.id || ''));
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/admin/action', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({
        ok: false,
        needsAdminPin: true,
        error: 'انتهت صلاحية جلسة الأمان الإدارية. يرجى إدخال رمز الأمان مجدداً.',
      });
      return;
    }
    const result = sawtnaStore.executeAdminAction(uid, req.body || {});
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.catalogUpdated || result.updatedRoom) {
      await sawtnaStore.flushPersistence();
    }
    const dash = sawtnaStore.getAdminDashboard(uid);
    if (req.body?.action === 'delete_room' && req.body?.targetId) {
      detachUidFromRoomPeers(req.body.targetId);
      broadcastAll({ type: 'room:deleted', roomId: req.body.targetId });
    } else if (result.updatedRoom) {
      if (result.updatedRoom.status === 'ended') {
        detachUidFromRoomPeers(result.updatedRoom.id);
      }
      emitRoomState(result.updatedRoom.id);
    } else if (
      (req.body?.action === 'close_room' || req.body?.action === 'feature_room') &&
      req.body?.targetId
    ) {
      if (req.body?.action === 'close_room') {
        detachUidFromRoomPeers(req.body.targetId);
      }
      emitRoomState(req.body.targetId);
    }
    if (result.kickedUser) {
      detachUidFromRoomPeers(result.kickedUser.roomId, result.kickedUser.uid);
      sendToUid(result.kickedUser.uid, {
        type: 'room:kicked',
        roomId: result.kickedUser.roomId,
        reason: result.kickedUser.reason,
      });
      emitRoomState(result.kickedUser.roomId);
    }
    if (result.updatedUser) {
      sendToUid(result.updatedUser.uid, { type: 'user:updated', user: result.updatedUser });
    }
    if (result.catalogUpdated) {
      broadcastAll({
        type: 'catalog:updated',
        giftCatalog: sawtnaStore.getBootstrap(uid).giftCatalog,
      });
    }
    res.json({ ok: true, dashboard: dash });
  });

  const requireVerifiedAdmin = (req: Request, res: Response, next: NextFunction) => {
    const uid = getUidFromReq(req);
    if (!sawtnaStore.isAppAdmin(uid)) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    const token = String(req.headers['x-admin-token'] || '');
    if (!sawtnaStore.verifyAdminToken(uid, token)) {
      res.status(401).json({
        ok: false,
        needsAdminPin: true,
        error: 'انتهت صلاحية جلسة الأمان الإدارية. يرجى إدخال رمز الأمان مجدداً.',
      });
      return;
    }
    next();
  };

  app.post(
    '/api/admin/store/cosmetics',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const result = sawtnaStore.upsertStoreCosmetic(uid, req.body || {});
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'store:updated',
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(false),
        storeThemes: sawtnaStore.getStoreThemesCatalog(false),
      });
      res.json({
        ok: true,
        item: result.item,
        storeCosmetics: result.cosmetics,
        storeThemes: sawtnaStore.getStoreThemesCatalog(true),
      });
    }
  );

  app.delete(
    '/api/admin/store/cosmetics/:itemId',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const result = sawtnaStore.deleteStoreCosmetic(uid, String(req.params.itemId || ''));
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'store:updated',
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(false),
        storeThemes: sawtnaStore.getStoreThemesCatalog(false),
      });
      res.json({
        ok: true,
        storeCosmetics: result.cosmetics,
        storeThemes: sawtnaStore.getStoreThemesCatalog(true),
      });
    }
  );

  app.post(
    '/api/admin/store/themes',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const result = sawtnaStore.upsertStoreTheme(uid, req.body || {});
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'store:updated',
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(false),
        storeThemes: sawtnaStore.getStoreThemesCatalog(false),
      });
      res.json({
        ok: true,
        item: result.item,
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(true),
        storeThemes: result.themes,
      });
    }
  );

  app.delete(
    '/api/admin/store/themes/:themeId',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const result = sawtnaStore.deleteStoreTheme(uid, String(req.params.themeId || ''));
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'store:updated',
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(false),
        storeThemes: sawtnaStore.getStoreThemesCatalog(false),
      });
      res.json({
        ok: true,
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(true),
        storeThemes: result.themes,
      });
    }
  );

  app.post(
    '/api/admin/store/vip-packages',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const { id, priceCoins, currency } = (req.body || {}) as {
        id: string;
        priceCoins: number;
        currency: 'coins' | 'gems';
      };
      const result = sawtnaStore.updateStoreVipPackage(uid, {
        id: String(id || ''),
        priceCoins: Number(priceCoins),
        currency: currency === 'gems' ? 'gems' : 'coins',
      });
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'store:updated',
        storeCosmetics: sawtnaStore.getStoreCosmeticsCatalog(false),
        storeThemes: sawtnaStore.getStoreThemesCatalog(false),
        storeVipPackages: sawtnaStore.getStoreVipPackagesCatalog(),
      });
      res.json({
        ok: true,
        storeVipPackages: result.vipPackages,
      });
    }
  );

  app.post(
    '/api/admin/room-league/config',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const { title, prizesGems } = (req.body || {}) as {
        title?: string;
        prizesGems?: number[];
      };
      const result = sawtnaStore.updateRoomLeagueConfig(uid, { title, prizesGems });
      if (!result.ok || !result.league) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'room_league:updated',
        roomLeague: result.league,
      });
      res.json({ ok: true, roomLeague: result.league });
    }
  );

  app.post(
    '/api/admin/room-league/distribute',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const result = sawtnaStore.distributeRoomLeaguePrizes(uid);
      if (!result.ok || !result.league) {
        res.status(400).json(result);
        return;
      }
      for (const notif of result.notifications ?? []) {
        sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
      }
      for (const targetUid of result.affectedUids ?? []) {
        const updatedUser = sawtnaStore.getUser(targetUid);
        if (updatedUser) {
          sendToUid(targetUid, { type: 'user:updated', user: updatedUser });
        }
      }
      broadcastAll({
        type: 'room_league:updated',
        roomLeague: result.league,
      });
      res.json({
        ok: true,
        roomLeague: result.league,
        historyEntry: result.historyEntry,
      });
    }
  );

  app.post(
    '/api/admin/game-leagues/:gameType/config',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const gt = String(req.params.gameType || '') as RoomGameType;
      const { title, prizesGems } = (req.body || {}) as {
        title?: string;
        prizesGems?: number[];
      };
      const result = sawtnaStore.updateGameLeagueConfig(uid, gt, { title, prizesGems });
      if (!result.ok || !result.league) {
        res.status(400).json(result);
        return;
      }
      broadcastAll({
        type: 'game_league:updated',
        gameType: gt,
      });
      res.json({ ok: true, gameLeague: result.league });
    }
  );

  app.post(
    '/api/admin/game-leagues/:gameType/distribute',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const gt = String(req.params.gameType || '') as RoomGameType;
      const result = sawtnaStore.distributeGameLeaguePrizes(uid, gt);
      if (!result.ok || !result.league) {
        res.status(400).json(result);
        return;
      }
      for (const notif of result.notifications ?? []) {
        sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
      }
      for (const targetUid of result.affectedUids ?? []) {
        const updatedUser = sawtnaStore.getUser(targetUid);
        if (updatedUser) {
          sendToUid(targetUid, { type: 'user:updated', user: updatedUser });
        }
      }
      broadcastAll({
        type: 'game_league:updated',
        gameType: gt,
      });
      res.json({
        ok: true,
        gameLeague: result.league,
        historyEntry: result.historyEntry,
      });
    }
  );

  app.get(
    '/api/admin/achievements',
    requireVerifiedAdmin,
    (_req: Request, res: Response) => {
      res.json({ ok: true, items: sawtnaStore.getAdminAchievementConfigs() });
    }
  );

  app.post(
    '/api/admin/achievements',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const body = (req.body || {}) as {
        id?: string;
        baseRewardCoins?: number;
        stageBonusCoins?: number;
        maxRewardCoins?: number;
        baseRewardXp?: number;
        stageBonusXp?: number;
        maxRewardXp?: number;
        rewardCurrency?: 'coins' | 'gems';
      };
      const result = sawtnaStore.updateAdminAchievementConfig(uid, {
        id: String(body.id || ''),
        baseRewardCoins: Number(body.baseRewardCoins),
        stageBonusCoins: body.stageBonusCoins !== undefined ? Number(body.stageBonusCoins) : undefined,
        maxRewardCoins: body.maxRewardCoins !== undefined ? Number(body.maxRewardCoins) : undefined,
        baseRewardXp: Number(body.baseRewardXp),
        stageBonusXp: body.stageBonusXp !== undefined ? Number(body.stageBonusXp) : undefined,
        maxRewardXp: body.maxRewardXp !== undefined ? Number(body.maxRewardXp) : undefined,
        rewardCurrency: body.rewardCurrency === 'gems' ? 'gems' : 'coins',
      });
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    }
  );

  app.post(
    '/api/admin/achievements/reset',
    requireVerifiedAdmin,
    (req: Request, res: Response) => {
      const uid = getUidFromReq(req);
      const { id } = (req.body || {}) as { id?: string };
      const result = sawtnaStore.resetAdminAchievementConfig(uid, String(id || ''));
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    }
  );

  app.post(
    '/api/admin/upload-media',
    requireVerifiedAdmin,
    async (req: Request, res: Response) => {
      const contentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const spec = ALLOWED_MEDIA_MIME[contentType];
      if (!spec) {
        req.resume();
        res.status(415).json({
          ok: false,
          error: 'نوع الملف غير مدعوم. يُسمح بصور PNG/JPG/WebP/GIF أو فيديو MP4/WebM/MOV فقط.',
        });
        return;
      }

      const filename = `gift_${Date.now()}_${randomUUID().slice(0, 8)}.${spec.ext}`;
      const destPath = path.resolve(giftUploadsDir, filename);
      if (!destPath.startsWith(giftUploadsDir + path.sep)) {
        req.resume();
        res.status(400).json({ ok: false, error: 'مسار الحفظ غير صالح.' });
        return;
      }

      const tmpUploadPath = `${destPath}.up_${randomUUID().slice(0, 6)}`;
      try {
        const streamed = await streamRequestBodyToTempFile(req, tmpUploadPath, spec.maxBytes);
        if (!streamed.ok) {
          res.status(streamed.status).json({ ok: false, error: streamed.error });
          return;
        }
        if (!matchesMediaMagicBytes(spec.ext, streamed.headerBuf)) {
          safeUnlink(tmpUploadPath);
          res.status(400).json({ ok: false, error: 'محتوى الملف لا يطابق الصيغة المحددة.' });
          return;
        }

        fs.renameSync(tmpUploadPath, destPath);
        const { finalPath, finalFilename } = await ensureBrowserCompatibleGiftVideo(
          destPath,
          spec.ext,
          true
        );
        const mediaUrl = `/uploads/gifts/${finalFilename}`;
        let persistedToDb = false;
        try {
          const storedContentType = finalFilename.toLowerCase().endsWith('.mp4')
            ? 'video/mp4'
            : contentType;
          const mongoSavePromise = saveMediaToMongo(mediaUrl, finalPath, storedContentType);
          const timedOut = Symbol('timeout');
          const result = await Promise.race([
            mongoSavePromise,
            new Promise<typeof timedOut>((resolve) => setTimeout(() => resolve(timedOut), 15_000)),
          ]);
          if (result === timedOut) {
            console.warn('[media] MongoDB save timed out after 15s (continuing in background):', mediaUrl);
            void mongoSavePromise.catch((err) =>
              console.warn('[media] Background MongoDB save failed:', mediaUrl, err)
            );
          } else {
            persistedToDb = result;
            if (!persistedToDb) {
              console.warn('[media] Uploaded gift media was NOT saved to MongoDB (ephemeral disk only):', mediaUrl);
            }
          }
        } catch (err) {
          console.warn('[media] Failed to persist gift media to MongoDB:', mediaUrl, err);
        }
        res.json({ ok: true, url: mediaUrl, persistedToDb });
      } catch (err) {
        safeUnlink(tmpUploadPath);
        console.error('[media] Unexpected error in /api/admin/upload-media:', err);
        if (!res.headersSent) {
          res.status(500).json({ ok: false, error: 'حدث خطأ أثناء رفع أو حفظ الفيديو على الخادم.' });
        }
      }
    }
  );

  app.post(
    '/api/admin/optimize-gift-videos',
    requireVerifiedAdmin,
    async (req: Request, res: Response) => {
      try {
        const actorUid = getUidFromReq(req);
        const gifts = sawtnaStore.getAdminDashboard(actorUid)?.giftCatalog ?? [];
        const uniqueUrls: string[] = Array.from(
          new Set(
            gifts
              .map((g) => (typeof g.videoUrl === 'string' ? g.videoUrl.trim() : ''))
              .filter((u) => u.startsWith('/uploads/gifts/') && /\.(mp4|mov|webm)$/i.test(u))
          )
        );

        let optimized = 0;
        let skipped = 0;
        let bytesBeforeTotal = 0;
        let bytesAfterTotal = 0;

        for (const urlPath of uniqueUrls) {
          const filename = urlPath.slice('/uploads/gifts/'.length);
          if (!filename || filename.includes('..') || filename.includes('/')) {
            skipped += 1;
            continue;
          }
          const ext = path.extname(filename).slice(1).toLowerCase();
          const localPath = path.resolve(giftUploadsDir, filename);
          if (!localPath.startsWith(giftUploadsDir + path.sep)) {
            skipped += 1;
            continue;
          }

          let hasSource = fs.existsSync(localPath);
          if (!hasSource && isMongoConnected()) {
            const meta = await findMediaMetaFromMongo(urlPath);
            if (meta) {
              const dlStream = openMediaDownloadStream(meta.fileId);
              if (dlStream) {
                await new Promise<void>((resolve, reject) => {
                  const ws = fs.createWriteStream(localPath);
                  dlStream.on('error', reject).pipe(ws).on('finish', () => resolve()).on('error', reject);
                });
                hasSource = fs.existsSync(localPath);
              }
            }
          }

          if (!hasSource) {
            skipped += 1;
            continue;
          }

          const result = await ensureBrowserCompatibleGiftVideo(localPath, ext, false, { forceEnhance: true });
          const before = result.bytesBefore ?? 0;
          const after = result.bytesAfter ?? before;
          bytesBeforeTotal += before;
          bytesAfterTotal += after;

          if (result.optimized) {
            optimized += 1;
            await saveMediaToMongo(urlPath, result.finalPath, 'video/mp4').catch(() => {});
          } else {
            skipped += 1;
          }
        }

        res.json({
          ok: true,
          total: uniqueUrls.length,
          optimized,
          skipped,
          bytesBefore: bytesBeforeTotal,
          bytesAfter: bytesAfterTotal,
        });
      } catch (err) {
        console.error('[media] optimize-gift-videos failed:', err);
        res.status(500).json({ ok: false, error: 'تعذر تحسين جودة فيديوهات الهدايا حالياً.' });
      }
    }
  );

  const ALLOWED_IMAGE_UPLOAD_MIME: Record<string, { ext: string; maxBytes: number }> = {
    'image/png': { ext: 'png', maxBytes: 5 * 1024 * 1024 },
    'image/jpeg': { ext: 'jpg', maxBytes: 5 * 1024 * 1024 },
    'image/jpg': { ext: 'jpg', maxBytes: 5 * 1024 * 1024 },
    'image/webp': { ext: 'webp', maxBytes: 5 * 1024 * 1024 },
    'image/gif': { ext: 'gif', maxBytes: 5 * 1024 * 1024 },
  };

  app.post('/api/uploads/image', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const user = sawtnaStore.getBootstrap(uid).currentUser;
    if (!user || user.isBanned) {
      req.resume();
      res.status(403).json({ ok: false, error: 'حسابك غير مصرح له برفع الصور.' });
      return;
    }

    const kindHeader = String(req.headers['x-upload-kind'] || 'chat').trim().toLowerCase();
    const uploadKind: 'room' | 'chat' = kindHeader === 'room' ? 'room' : 'chat';
    const targetDir = uploadKind === 'room' ? roomUploadsDir : chatUploadsDir;

    const contentType = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const spec = ALLOWED_IMAGE_UPLOAD_MIME[contentType];
    if (!spec) {
      req.resume();
      res.status(415).json({
        ok: false,
        error: 'نوع الصورة غير مدعوم. يُسمح بصور PNG/JPG/WebP/GIF فقط.',
      });
      return;
    }

    const filename = `${uploadKind}_${Date.now()}_${randomUUID().slice(0, 8)}.${spec.ext}`;
    const destPath = path.resolve(targetDir, filename);
    if (!destPath.startsWith(targetDir + path.sep)) {
      req.resume();
      res.status(400).json({ ok: false, error: 'مسار الحفظ غير صالح.' });
      return;
    }

    const tmpUploadPath = `${destPath}.up_${randomUUID().slice(0, 6)}`;
    const streamed = await streamRequestBodyToTempFile(req, tmpUploadPath, spec.maxBytes);
    if (!streamed.ok) {
      res.status(streamed.status).json({ ok: false, error: streamed.error });
      return;
    }
    if (!matchesMediaMagicBytes(spec.ext, streamed.headerBuf)) {
      safeUnlink(tmpUploadPath);
      res.status(400).json({ ok: false, error: 'محتوى الملف لا يطابق صيغة الصورة المحددة.' });
      return;
    }

    fs.renameSync(tmpUploadPath, destPath);
    const folder = uploadKind === 'room' ? 'rooms' : 'chat';
    const mediaUrl = `/uploads/${folder}/${filename}`;
    await saveMediaToMongo(mediaUrl, destPath, contentType);
    res.json({ ok: true, url: mediaUrl });
  });

  const ALLOWED_FEED_MEDIA_MIME: Record<string, { ext: string; maxBytes: number; kind: 'image' | 'video' }> = {
    'image/png': { ext: 'png', maxBytes: 6 * 1024 * 1024, kind: 'image' },
    'image/jpeg': { ext: 'jpg', maxBytes: 6 * 1024 * 1024, kind: 'image' },
    'image/jpg': { ext: 'jpg', maxBytes: 6 * 1024 * 1024, kind: 'image' },
    'image/webp': { ext: 'webp', maxBytes: 6 * 1024 * 1024, kind: 'image' },
    'image/gif': { ext: 'gif', maxBytes: 6 * 1024 * 1024, kind: 'image' },
    'video/mp4': { ext: 'mp4', maxBytes: 25 * 1024 * 1024, kind: 'video' },
    'video/x-m4v': { ext: 'mp4', maxBytes: 25 * 1024 * 1024, kind: 'video' },
    'video/webm': { ext: 'webm', maxBytes: 25 * 1024 * 1024, kind: 'video' },
    'video/quicktime': { ext: 'mov', maxBytes: 25 * 1024 * 1024, kind: 'video' },
  };

  app.post('/api/uploads/media', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const user = sawtnaStore.getBootstrap(uid).currentUser;
    if (!user || user.isBanned) {
      req.resume();
      res.status(403).json({ ok: false, error: 'حسابك غير مصرح له برفع الوسائط.' });
      return;
    }

    const contentType = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const spec = ALLOWED_FEED_MEDIA_MIME[contentType];
    if (!spec) {
      req.resume();
      res.status(415).json({
        ok: false,
        error: 'نوع الملف غير مدعوم. يُسمح بالصور (PNG/JPG/WebP/GIF) والفيديو (MP4/WebM/MOV).',
      });
      return;
    }

    const filename = `feed_${Date.now()}_${randomUUID().slice(0, 8)}.${spec.ext}`;
    const destPath = path.resolve(feedUploadsDir, filename);
    if (!destPath.startsWith(feedUploadsDir + path.sep)) {
      req.resume();
      res.status(400).json({ ok: false, error: 'مسار الحفظ غير صالح.' });
      return;
    }

    const tmpUploadPath = `${destPath}.up_${randomUUID().slice(0, 6)}`;
    const streamed = await streamRequestBodyToTempFile(req, tmpUploadPath, spec.maxBytes);
    if (!streamed.ok) {
      res.status(streamed.status).json({ ok: false, error: streamed.error });
      return;
    }
    if (!matchesMediaMagicBytes(spec.ext, streamed.headerBuf)) {
      safeUnlink(tmpUploadPath);
      res.status(400).json({ ok: false, error: 'محتوى الملف لا يطابق الصيغة المحددة.' });
      return;
    }

    if (spec.kind === 'video' && (spec.ext === 'mp4' || spec.ext === 'mov')) {
      const durationSec = extractMp4DurationSeconds(tmpUploadPath);
      if (durationSec !== null && durationSec > MAX_SHORT_VIDEO_SECONDS) {
        safeUnlink(tmpUploadPath);
        res.status(400).json({
          ok: false,
          code: 'VIDEO_TOO_LONG',
          durationSec: Math.round(durationSec),
          error: `تم اكتشاف فيديو طويل (${Math.round(durationSec)} ثانية). يُمنع نشره كاملاً — يرجى نشر ملخص فقط.`,
        });
        return;
      }
    }

    fs.renameSync(tmpUploadPath, destPath);
    const mediaUrl = `/uploads/feed/${filename}`;
    await saveMediaToMongo(mediaUrl, destPath, contentType);
    res.json({ ok: true, url: mediaUrl, kind: spec.kind });
  });

  /* ==================== SOCIAL FEED, STORIES & GIFTS ==================== */

  app.get('/api/feed', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const snap = sawtnaStore.getFeedSnapshot(uid);
    res.json({ ok: true, ...snap });
  });

  app.get('/api/feed/saved', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const posts = sawtnaStore.getSavedFeedPosts(uid);
    res.json({ ok: true, posts });
  });

  app.post('/api/feed/news/sync', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const status = sawtnaStore.getAdminSecurityStatus(uid);
    if (!status.isAdmin) {
      res.status(403).json({ ok: false, error: 'صلاحيات الإدارة مطلوبة.' });
      return;
    }
    try {
      const result = await runNewsFeedSync({ force: true, maxIraq: 0, maxWorld: 0, maxSports: 3 });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر تحديث الأخبار حالياً.',
      });
    }
  });

  app.post('/api/feed/posts', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const body = (req.body || {}) as {
      mediaKind?: 'image' | 'video' | 'reel';
      mediaUrl?: string;
      caption?: string;
      visibility?: 'public' | 'friends' | 'selected_friends';
      allowedUids?: string[];
      durationSec?: number;
      isVideoSummary?: boolean;
      originalVideoDurationSec?: number;
    };
    const numericDuration = Number(body.durationSec);
    if (
      (body.mediaKind === 'video' || body.mediaKind === 'reel') &&
      Number.isFinite(numericDuration) &&
      numericDuration > MAX_SHORT_VIDEO_SECONDS
    ) {
      res.status(400).json({
        ok: false,
        code: 'VIDEO_TOO_LONG',
        error: `يُمنع نشر الفيديوهات الطويلة (أكثر من ${MAX_SHORT_VIDEO_SECONDS} ثانية). انشر ملخصاً لها فقط.`,
      });
      return;
    }
    const result = sawtnaStore.createFeedPost(uid, {
      mediaKind: body.mediaKind || 'image',
      mediaUrl: String(body.mediaUrl || ''),
      caption: body.caption,
      visibility: body.visibility,
      allowedUids: Array.isArray(body.allowedUids) ? body.allowedUids : undefined,
      isVideoSummary: Boolean(body.isVideoSummary),
      originalVideoDurationSec: Number.isFinite(Number(body.originalVideoDurationSec))
        ? Math.max(0, Math.round(Number(body.originalVideoDurationSec)))
        : undefined,
    });
    if (!result.ok || !result.post) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر نشر المنشور.' });
      return;
    }
    const vis = result.post.visibility || 'public';
    const broadcastPayload = {
      type: 'feed:post-created',
      post: { ...result.post, likedByMe: false, savedByMe: false, allowedUids: undefined },
    };
    if (vis === 'public') {
      broadcastAll(broadcastPayload);
    } else {
      for (const viewerUid of result.viewerUids || [uid]) {
        sendToUid(
          viewerUid,
          viewerUid === uid
            ? { type: 'feed:post-created', post: result.post }
            : broadcastPayload
        );
      }
    }
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: body.mediaKind === 'reel' ? 'نشر ريلز جديد' : body.mediaKind === 'video' ? 'نشر فيديو' : 'نشر صورة',
      details: `${String(body.caption || 'بدون وصف').slice(0, 100)} · الخصوصية: ${vis === 'public' ? 'عام' : vis === 'friends' ? 'الأصدقاء' : 'أشخاص محددون'}`,
    });
    res.json({ ok: true, post: result.post });
  });

  app.patch('/api/feed/posts/:id/privacy', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const postId = String(req.params.id || '').trim();
    const body = (req.body || {}) as {
      visibility?: 'public' | 'friends' | 'selected_friends';
      allowedUids?: string[];
    };
    const result = sawtnaStore.updateFeedPostPrivacy(
      uid,
      postId,
      body.visibility || 'public',
      Array.isArray(body.allowedUids) ? body.allowedUids : undefined
    );
    if (!result.ok || !result.post) {
      res.status(403).json({ ok: false, error: result.error || 'تعذر تحديث خصوصية المنشور.' });
      return;
    }
    const prevSet = new Set(result.prevViewerUids || []);
    const nextSet = new Set(result.nextViewerUids || []);
    const publicCopy = { ...result.post, allowedUids: undefined };
    // Remove from users who lost access
    for (const oldUid of prevSet) {
      if (!nextSet.has(oldUid)) {
        sendToUid(oldUid, { type: 'feed:post-deleted', postId });
      }
    }
    // Add or update for users who have access
    for (const nextUid of nextSet) {
      if (nextUid === uid) {
        sendToUid(nextUid, { type: 'feed:post-updated', post: result.post });
      } else if (!prevSet.has(nextUid)) {
        sendToUid(nextUid, {
          type: 'feed:post-created',
          post: { ...publicCopy, likedByMe: false, savedByMe: false },
        });
      } else {
        sendToUid(nextUid, { type: 'feed:post-updated', post: publicCopy });
      }
    }
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: 'تغيير خصوصية منشور',
      details: `المنشور ${postId} · ${body.visibility === 'friends' ? 'الأصدقاء' : body.visibility === 'selected_friends' ? 'أشخاص محددون' : 'عام'}`,
    });
    res.json({ ok: true, post: result.post });
  });

  app.post('/api/feed/posts/:id/save', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const postId = String(req.params.id || '').trim();
    const result = sawtnaStore.toggleSaveFeedPost(uid, postId);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر تحديث الحفظ.' });
      return;
    }
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: result.saved ? 'حفظ منشور' : 'إلغاء حفظ منشور',
      details: `معرّف المنشور: ${postId}`,
    });
    res.json(result);
  });

  app.delete('/api/feed/posts/:id', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const postId = String(req.params.id || '').trim();
    const result = sawtnaStore.deleteFeedPost(uid, postId);
    if (!result.ok) {
      res.status(403).json({ ok: false, error: result.error || 'تعذر حذف المنشور.' });
      return;
    }
    broadcastAll({ type: 'feed:post-deleted', postId });
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: 'حذف منشور/ريلز',
      details: `معرّف المنشور: ${postId}`,
    });
    res.json({ ok: true });
  });

  app.post('/api/feed/posts/:id/like', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const postId = String(req.params.id || '').trim();
    const result = sawtnaStore.toggleFeedPostLike(uid, postId);
    if (!result.ok || !result.post) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر تحديث الإعجاب.' });
      return;
    }
    const vis = result.post.visibility || 'public';
    const sanitized = { ...result.post, allowedUids: undefined };
    if (vis === 'public') {
      broadcastAll({ type: 'feed:post-updated', post: sanitized });
    } else {
      for (const viewerUid of sawtnaStore.getFeedPostViewerUids(result.post)) {
        sendToUid(viewerUid, {
          type: 'feed:post-updated',
          post: viewerUid === uid ? result.post : sanitized,
        });
      }
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: result.post.likedByMe ? 'إعجاب بمنشور' : 'إلغاء إعجاب بمنشور',
      details: `منشور ${result.post.authorName} (${postId})`,
      targetUid: result.post.authorUid,
    });
    res.json({ ok: true, post: result.post });
  });

  app.post('/api/feed/posts/:id/comments', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const postId = String(req.params.id || '').trim();
    const body = (req.body || {}) as { text?: string };
    const result = sawtnaStore.addFeedComment(uid, postId, String(body.text || ''));
    if (!result.ok || !result.post) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر إضافة التعليق.' });
      return;
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    const vis = result.post.visibility || 'public';
    const sanitized = { ...result.post, allowedUids: undefined };
    if (vis === 'public') {
      broadcastAll({ type: 'feed:post-updated', post: sanitized });
    } else {
      for (const viewerUid of sawtnaStore.getFeedPostViewerUids(result.post)) {
        sendToUid(viewerUid, {
          type: 'feed:post-updated',
          post: viewerUid === uid ? result.post : sanitized,
        });
      }
    }
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: 'تعليق على منشور',
      details: String(body.text || '').slice(0, 120),
      targetUid: result.post.authorUid,
    });
    res.json({ ok: true, post: result.post, comment: result.comment });
  });

  app.delete('/api/feed/posts/:id/comments/:commentId', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const postId = String(req.params.id || '').trim();
    const commentId = String(req.params.commentId || '').trim();
    const result = sawtnaStore.deleteFeedComment(uid, postId, commentId);
    if (!result.ok || !result.post) {
      res.status(403).json({ ok: false, error: result.error || 'تعذر حذف التعليق.' });
      return;
    }
    const vis = result.post.visibility || 'public';
    const sanitized = { ...result.post, allowedUids: undefined };
    if (vis === 'public') {
      broadcastAll({ type: 'feed:post-updated', post: sanitized });
    } else {
      for (const viewerUid of sawtnaStore.getFeedPostViewerUids(result.post)) {
        sendToUid(viewerUid, {
          type: 'feed:post-updated',
          post: viewerUid === uid ? result.post : sanitized,
        });
      }
    }
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: 'حذف تعليق من منشور',
      details: `المنشور: ${postId}`,
    });
    res.json({ ok: true, post: result.post });
  });

  app.post('/api/feed/stories', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const body = (req.body || {}) as {
      mediaKind?: 'image' | 'video';
      mediaUrl?: string;
      caption?: string;
      durationSec?: number;
      isVideoSummary?: boolean;
      originalVideoDurationSec?: number;
    };
    const storyDuration = Number(body.durationSec);
    if (body.mediaKind === 'video' && Number.isFinite(storyDuration) && storyDuration > MAX_SHORT_VIDEO_SECONDS) {
      res.status(400).json({
        ok: false,
        code: 'VIDEO_TOO_LONG',
        error: `يُمنع نشر الفيديوهات الطويلة (أكثر من ${MAX_SHORT_VIDEO_SECONDS} ثانية). انشر ملخصاً لها فقط.`,
      });
      return;
    }
    const result = sawtnaStore.createFeedStory(uid, {
      mediaKind: body.mediaKind === 'video' ? 'video' : 'image',
      mediaUrl: String(body.mediaUrl || ''),
      caption: body.caption,
      isVideoSummary: Boolean(body.isVideoSummary),
      originalVideoDurationSec: Number.isFinite(Number(body.originalVideoDurationSec))
        ? Math.max(0, Math.round(Number(body.originalVideoDurationSec)))
        : undefined,
    });
    if (!result.ok || !result.story) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر نشر الستوري.' });
      return;
    }
    broadcastAll({ type: 'feed:story-created', story: result.story });
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: 'نشر قصة (ستوري)',
      details: String(body.caption || (body.mediaKind === 'video' ? 'فيديو' : 'صورة')).slice(0, 100),
    });
    res.json({ ok: true, story: result.story });
  });

  app.delete('/api/feed/stories/:id', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const storyId = String(req.params.id || '').trim();
    const result = sawtnaStore.deleteFeedStory(uid, storyId);
    if (!result.ok) {
      res.status(403).json({ ok: false, error: result.error || 'تعذر حذف الستوري.' });
      return;
    }
    broadcastAll({ type: 'feed:story-deleted', storyId });
    sawtnaStore.logActivity({
      category: 'feed',
      actorUid: uid,
      action: 'حذف قصة (ستوري)',
      details: `معرّف الستوري: ${storyId}`,
    });
    res.json({ ok: true });
  });

  app.post('/api/feed/stories/:id/like', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const storyId = String(req.params.id || '').trim();
    const result = sawtnaStore.toggleFeedStoryLike(uid, storyId);
    if (!result.ok || !result.story) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر التفاعل مع القصة.' });
      return;
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    broadcastAll({ type: 'feed:story-updated', story: result.story });
    res.json({ ok: true, story: result.story });
  });

  app.post('/api/feed/stories/:id/reply', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const storyId = String(req.params.id || '').trim();
    const body = (req.body || {}) as { text?: string };
    const result = sawtnaStore.replyToFeedStory(uid, storyId, String(body.text || ''));
    if (!result.ok || !result.message) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر إرسال التعليق.' });
      return;
    }
    sendToUid(result.message.friendUid, { type: 'dm:new', message: result.message });
    sendToUid(result.message.senderUid, { type: 'dm:new', message: result.message });
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    res.json({ ok: true, message: result.message });
  });

  app.post('/api/feed/gift', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const body = (req.body || {}) as {
      recipientUid?: string;
      giftId?: string;
      quantity?: number;
      postId?: string;
      storyId?: string;
    };
    const result = sawtnaStore.sendFeedGift({
      senderUid: uid,
      recipientUid: String(body.recipientUid || '').trim(),
      giftId: String(body.giftId || '').trim(),
      quantity: Number(body.quantity) || 1,
      postId: body.postId ? String(body.postId).trim() : undefined,
      storyId: body.storyId ? String(body.storyId).trim() : undefined,
    });
    if (!result.ok || !result.sender) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر إرسال الهدية.' });
      return;
    }
    sendToUid(result.sender.uid, { type: 'user:updated', user: result.sender });
    if (result.recipient) {
      sendToUid(result.recipient.uid, { type: 'user:updated', user: result.recipient });
    }
    if (result.notification) {
      sendToUid(result.notification.recipientUid, {
        type: 'notification:new',
        notification: result.notification,
      });
    }
    if (result.post) {
      const vis = result.post.visibility || 'public';
      const sanitized = { ...result.post, allowedUids: undefined };
      if (vis === 'public') {
        broadcastAll({ type: 'feed:post-updated', post: sanitized });
      } else {
        for (const viewerUid of sawtnaStore.getFeedPostViewerUids(result.post)) {
          sendToUid(viewerUid, {
            type: 'feed:post-updated',
            post: viewerUid === uid ? result.post : sanitized,
          });
        }
      }
    }
    sawtnaStore.logActivity({
      category: 'gift',
      actorUid: uid,
      action: 'إرسال هدية على منشور/ريلز',
      details: `${result.gift?.name || 'هدية'} (${result.totalCost ?? 0} عملة)`,
      targetUid: result.post?.authorUid,
    });
    res.json({
      ok: true,
      sender: result.sender,
      post: result.post,
      totalCost: result.totalCost,
      gift: result.gift,
    });
  });

  /* ==================== DAILY QUESTS & ACHIEVEMENTS ROUTES ==================== */

  app.get('/api/progress', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const snapshot = sawtnaStore.getProgressionSnapshot(uid);
    if (!snapshot) {
      res.status(404).json({ ok: false, error: 'تعذر العثور على بيانات المستخدم.' });
      return;
    }
    res.json({ ok: true, snapshot });
  });

  app.post('/api/progress/daily/claim', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const taskId = String((req.body as { taskId?: string } | undefined)?.taskId || '').trim();
    const result = sawtnaStore.claimDailyTaskReward(uid, taskId);
    if (!result.ok || !result.user || !result.snapshot) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر استلام المكافأة.' });
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'استلام مكافأة مهمة يومية',
      details: `المهمة: ${taskId} · +${result.rewardCoins} عملة · +${result.rewardXp} XP`,
    });
    res.json({
      ok: true,
      user: result.user,
      snapshot: result.snapshot,
      rewardCoins: result.rewardCoins,
      rewardXp: result.rewardXp,
    });
  });

  app.post('/api/progress/achievements/claim', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const achievementId = String(
      (req.body as { achievementId?: string } | undefined)?.achievementId || ''
    ).trim();
    const result = sawtnaStore.claimAchievementReward(uid, achievementId);
    if (!result.ok || !result.user || !result.snapshot) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر استلام مكافأة الإنجاز.' });
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    sawtnaStore.logActivity({
      category: 'economy',
      actorUid: uid,
      action: 'استلام مكافأة إنجاز',
      details: `الإنجاز: ${achievementId} · +${result.rewardCoins} عملة · +${result.rewardXp} XP`,
    });
    res.json({
      ok: true,
      user: result.user,
      snapshot: result.snapshot,
      rewardCoins: result.rewardCoins,
      rewardXp: result.rewardXp,
    });
  });

  app.post('/api/progress/titles', (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const rawTitles = (req.body as { equippedTitles?: unknown } | undefined)?.equippedTitles;
    const titleIds = Array.isArray(rawTitles)
      ? rawTitles.filter((t): t is string => typeof t === 'string')
      : [];
    const result = sawtnaStore.setEquippedTitles(uid, titleIds);
    if (!result.ok || !result.user || !result.snapshot) {
      res.status(400).json({ ok: false, error: result.error || 'تعذر حفظ الألقاب.' });
      return;
    }
    sendToUid(uid, { type: 'user:updated', user: result.user });
    res.json({ ok: true, user: result.user, snapshot: result.snapshot });
  });

  /* ==================== PERSISTENT STORAGE HYDRATION ROUTES ==================== */

  app.post('/api/persistence/hydrate', async (req: Request, res: Response) => {
    const uid = getUidFromReq(req);
    const beforeRoomIds = new Set(sawtnaStore.getBootstrap(uid).rooms.map((r) => r.id));
    const body = (req.body || {}) as {
      rooms?: never[];
      giftCatalog?: never[];
      deletedRoomIds?: string[];
      deletedGiftIds?: string[];
    };
    const result = sawtnaStore.hydratePersistentSnapshot(body, giftUploadsDir);
    if (result.missingMediaUrls.length > 0 && isMongoConnected()) {
      const checks = await Promise.all(
        result.missingMediaUrls.map(async (url) => ({
          url,
          exists: await hasMediaInMongo(url),
        }))
      );
      result.missingMediaUrls = checks.filter((c) => !c.exists).map((c) => c.url);
    }
    if (result.changedRooms) {
      for (const room of result.rooms) {
        if (!beforeRoomIds.has(room.id)) {
          broadcastAll({ type: 'room:created', room });
        }
      }
    }
    if (result.changedCatalog) {
      broadcastAll({
        type: 'catalog:updated',
        giftCatalog: result.giftCatalog,
      });
    }
    res.json(result);
  });

  app.post('/api/persistence/hydrate-media', async (req: Request, res: Response) => {
    const mediaUrl = String(req.headers['x-media-url'] || '').trim();
    const giftMatch = mediaUrl.match(
      /^\/uploads\/gifts\/(gift_[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif|mp4|webm|mov))$/i
    );
    const roomMatch = mediaUrl.match(
      /^\/uploads\/rooms\/(room_[a-zA-Z0-9_\-]+\.(png|jpg|jpeg|webp|gif))$/i
    );
    const match = giftMatch || roomMatch;
    if (!match) {
      req.resume();
      res.status(400).json({ ok: false, error: 'مسار الملف المطلوب استعادته غير صالح.' });
      return;
    }
    const targetDir = roomMatch ? roomUploadsDir : giftUploadsDir;
    const filename = match[1];
    const urlExt = match[2].toLowerCase() === 'jpeg' ? 'jpg' : match[2].toLowerCase();
    const contentType = String(req.headers['content-type'] || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const spec = ALLOWED_MEDIA_MIME[contentType];
    if (!spec || spec.ext !== urlExt) {
      req.resume();
      res.status(415).json({ ok: false, error: 'نوع الوسائط غير مطابق للملف.' });
      return;
    }

    const destPath = path.resolve(targetDir, filename);
    if (!destPath.startsWith(targetDir + path.sep)) {
      req.resume();
      res.status(400).json({ ok: false, error: 'مسار الحفظ غير صالح.' });
      return;
    }
    if (fs.existsSync(destPath)) {
      req.resume();
      res.json({ ok: true, url: mediaUrl });
      return;
    }

    const tmpUploadPath = `${destPath}.up_${randomUUID().slice(0, 6)}`;
    const streamed = await streamRequestBodyToTempFile(req, tmpUploadPath, spec.maxBytes);
    if (!streamed.ok) {
      res.status(streamed.status).json({ ok: false, error: streamed.error });
      return;
    }
    if (!matchesMediaMagicBytes(spec.ext, streamed.headerBuf)) {
      safeUnlink(tmpUploadPath);
      res.status(400).json({ ok: false, error: 'محتوى الملف غير صالح أو يتجاوز الحد المسموح.' });
      return;
    }

    fs.renameSync(tmpUploadPath, destPath);
    if (giftMatch) {
      const { finalPath } = await ensureBrowserCompatibleGiftVideo(destPath, spec.ext, false);
      await saveMediaToMongo(mediaUrl, finalPath, contentType);
    } else {
      await saveMediaToMongo(mediaUrl, destPath, contentType);
    }
    res.json({ ok: true, url: mediaUrl });
  });

  /* ==================== WEBSOCKET REAL-TIME (AUDIO ROUTED VIA AGORA RTC) ==================== */

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 * 1024 });
  const aliveSockets = new WeakSet<WebSocket>();

  const wsHeartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (!aliveSockets.has(client)) {
        leaveCurrentRoom(client);
        client.terminate();
        continue;
      }
      aliveSockets.delete(client);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
    // Sweep orphaned game bot timers so timers never retain closed game closures
    for (const [gid, timer] of botTimersByGameId.entries()) {
      const g = sawtnaStore.getRawGame(gid);
      if (!g || g.status !== 'playing') {
        clearTimeout(timer);
        botTimersByGameId.delete(gid);
      }
    }
    sawtnaStore.pruneIfDue();
    reconcileLiveRoomPresence(true);
  }, 30_000);
  wsHeartbeatTimer.unref();

  sawtnaStore.setActivityListener((entry) => {
    broadcastToAdmins({ type: 'admin:activity', entry });
  });

  wss.on('connection', (ws: WebSocket) => {
    aliveSockets.add(ws);
    ws.on('error', () => {
      // Prevent unhandled socket errors from leaking or crashing the process
    });
    ws.on('pong', () => {
      aliveSockets.add(ws);
    });
    ws.on('message', (raw) => {
      aliveSockets.add(ws);
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        const eventType = String(msg.type || '');

        if (eventType === 'auth:identify') {
          const user = msg.user as ClientUser | undefined;
          if (!user?.uid) return;
          sawtnaStore.identifyOrSyncUser({
            uid: user.uid,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
          });
          const existingPeer = peersBySocket.get(ws);
          if (existingPeer) {
            if (existingPeer.user.uid !== user.uid) {
              const prevSet = socketsByUid.get(existingPeer.user.uid);
              if (prevSet) {
                prevSet.delete(ws);
                if (prevSet.size === 0) {
                  socketsByUid.delete(existingPeer.user.uid);
                }
              }
            }
            existingPeer.user = user;
          } else {
            peersBySocket.set(ws, { ws, user, roomId: null, audioStatus: 'disconnected' });
          }
          if (!socketsByUid.has(user.uid)) {
            socketsByUid.set(user.uid, new Set());
          }
          socketsByUid.get(user.uid)!.add(ws);
          return;
        }

        const peer = peersBySocket.get(ws);
        if (!peer) return;

        if (eventType === 'room:join') {
          const roomId = String(msg.roomId || '');
          if (!roomId) return;
          if (peer.roomId && peer.roomId !== roomId) {
            leaveCurrentRoom(ws);
          }
          const res = sawtnaStore.joinRoomMember(roomId, peer.user.uid);
          if (!res.ok || !res.room) {
            ws.send(JSON.stringify({ type: 'room:error', roomId, error: res.error }));
            return;
          }
          peer.roomId = roomId;
          peer.audioStatus = 'disconnected';
          reconcileLiveRoomPresence(false);
          const freshRoom = sawtnaStore.getRoom(roomId) ?? res.room;
          ws.send(JSON.stringify({ type: 'room:state', roomId, room: freshRoom }));
          const activeGame = sawtnaStore.getActiveGameForRoomViewer(roomId, peer.user.uid);
          if (activeGame) {
            ws.send(JSON.stringify({ type: 'game:state', roomId, game: activeGame }));
            const gamePins = serializePinnedThrows(pinnedThrowsByGame.get(activeGame.id));
            if (Object.keys(gamePins).length > 0) {
              ws.send(JSON.stringify({ type: 'game:pinned-throws', gameId: activeGame.id, pinnedByUid: gamePins }));
            }
          } else {
            ws.send(JSON.stringify({ type: 'game:closed', roomId }));
          }
          const roomPins = serializePinnedThrows(pinnedThrowsByRoom.get(roomId));
          if (Object.keys(roomPins).length > 0) {
            ws.send(JSON.stringify({ type: 'room:pinned-throws', roomId, pinnedByUid: roomPins }));
          }
          const activeEvent = sawtnaStore.getActiveEventForRoom(roomId);
          if (activeEvent) {
            ws.send(JSON.stringify({ type: 'event:state', roomId, event: activeEvent }));
          } else {
            ws.send(JSON.stringify({ type: 'event:cleared', roomId }));
          }
          if (res.joinMessage) {
            broadcastToRoom(roomId, { type: 'chat:message', roomId, message: res.joinMessage });
          }
          emitRoomState(roomId);
          sawtnaStore.logActivity({
            category: 'room',
            actorUid: peer.user.uid,
            actorName: peer.user.displayName,
            action: 'دخول غرفة',
            details: `دخل غرفة ${freshRoom.title}`,
            roomId,
            roomTitle: freshRoom.title,
          });
          return;
        }

        if (eventType === 'room:leave') {
          leaveCurrentRoom(ws);
          return;
        }

        if (eventType === 'audio:status') {
          const roomId = String(msg.roomId || peer.roomId || '');
          const requestedStatus = String(msg.audioStatus || 'disconnected') as AudioConnectionStatus;
          if (!roomId) return;
          if (
            !['disconnected', 'connecting', 'connected', 'reconnecting', 'denied'].includes(
              requestedStatus
            )
          ) {
            return;
          }
          if (sawtnaStore.isTrialDemoUser(peer.user.uid) && requestedStatus !== 'disconnected') {
            peer.audioStatus = 'disconnected';
            sawtnaStore.updateAudioStatus(roomId, peer.user.uid, 'disconnected');
            ws.send(
              JSON.stringify({
                type: 'room:error',
                roomId,
                error: 'تشغيل المايكات والقناة الصوتية غير متاح للحسابات التجريبية حالياً.',
              })
            );
            emitRoomState(roomId);
            return;
          }
          if (peer.audioStatus === requestedStatus) {
            return;
          }
          peer.audioStatus = requestedStatus;
          sawtnaStore.updateAudioStatus(roomId, peer.user.uid, requestedStatus);
          emitRoomState(roomId);
          return;
        }

        if (eventType === 'seat:update') {
          const roomId = String(msg.roomId || peer.roomId || '');
          if (!roomId) return;
          const res = sawtnaStore.handleSeatAction(roomId, peer.user.uid, {
            action: String(msg.action || '') as
              | 'claim'
              | 'leave'
              | 'mute'
              | 'speaking'
              | 'lock'
              | 'lock_all_empty'
              | 'unlock_all'
              | 'mod_mute'
              | 'demote',
            seatIndex: msg.seatIndex !== undefined ? Number(msg.seatIndex) : undefined,
            targetUid: msg.targetUid ? String(msg.targetUid) : undefined,
            isMuted: msg.isMuted !== undefined ? Boolean(msg.isMuted) : undefined,
            isLocked: msg.isLocked !== undefined ? Boolean(msg.isLocked) : undefined,
            isSpeaking: msg.isSpeaking !== undefined ? Boolean(msg.isSpeaking) : undefined,
          });
          if (!res.ok) {
            ws.send(JSON.stringify({ type: 'room:error', roomId, error: res.error }));
            return;
          }
          emitRoomState(roomId);
          const seatAct = String(msg.action || '');
          if (seatAct !== 'speaking') {
            sawtnaStore.logActivity({
              category: 'room',
              actorUid: peer.user.uid,
              actorName: peer.user.displayName,
              action: `تحكم بالمايك (${seatAct})`,
              details: `المقعد: ${msg.seatIndex !== undefined ? Number(msg.seatIndex) + 1 : '-'}${msg.targetUid ? ` · الهدف: ${String(msg.targetUid)}` : ''}`,
              roomId,
            });
          }
          return;
        }

        if (eventType === 'chat:send') {
          const roomId = String(msg.roomId || peer.roomId || '');
          const rawText = String(msg.text || '').trim().slice(0, 400);
          const rawImageUrl = typeof msg.imageUrl === 'string' ? msg.imageUrl.trim() : '';
          const rawStickerUrl = typeof msg.stickerUrl === 'string' ? msg.stickerUrl.trim() : '';
          const rawSmileyId = typeof msg.smileyId === 'string' ? msg.smileyId.trim().slice(0, 48) : '';
          const rawRecipientId = typeof msg.recipientId === 'string' ? msg.recipientId.trim().slice(0, 80) : '';
          const rawRecipientName = typeof msg.recipientName === 'string' ? msg.recipientName.trim().slice(0, 60) : '';
          if (!roomId || (!rawText && !rawImageUrl && !rawStickerUrl && !rawSmileyId)) return;
          const saved = sawtnaStore.appendRoomMessage(roomId, {
            id: msg.id ? String(msg.id) : undefined,
            senderId: peer.user.uid,
            senderName: peer.user.displayName,
            senderAvatar: peer.user.avatarUrl,
            text: rawText || (rawSmileyId ? 'سمايل متحرك' : rawStickerUrl ? 'ملصق' : 'صورة'),
            type: rawImageUrl || rawStickerUrl ? 'image' : 'chat',
            imageUrl: rawImageUrl || undefined,
            stickerUrl: rawStickerUrl || undefined,
            smileyId: rawSmileyId || undefined,
            recipientId: rawRecipientId || undefined,
            recipientName: rawRecipientName || undefined,
            replyTo: msg.replyTo as never,
          });
          if ((rawImageUrl || rawStickerUrl) && !saved.imageUrl && !saved.stickerUrl && !rawText && !rawSmileyId) return;
          broadcastToRoom(roomId, {
            type: 'chat:message',
            roomId,
            message: saved,
          });
          emitRoomState(roomId);
          sawtnaStore.logActivity({
            category: 'chat',
            actorUid: peer.user.uid,
            actorName: peer.user.displayName,
            action: 'رسالة في غرفة',
            details: saved.text ? saved.text.slice(0, 140) : 'وسائط/ملصق',
            roomId,
          });
          return;
        }

        if (eventType === 'soundboard:play') {
          const roomId = String(msg.roomId || peer.roomId || '');
          const soundId = String(msg.soundId || '').trim().slice(0, 64);
          if (!roomId || !soundId) return;
          const room = sawtnaStore.getRoom(roomId);
          if (!room) return;
          const now = Date.now();
          const lastAt = soundboardCooldownByUid.get(peer.user.uid) ?? 0;
          if (now - lastAt < 850) {
            return;
          }
          const customSound = (room.customSounds ?? []).find((s) => s.id === soundId);
          if (!BUILT_IN_SOUNDBOARD_IDS.has(soundId) && !customSound) {
            return;
          }
          soundboardCooldownByUid.set(peer.user.uid, now);
          const allowedCats: SoundboardCategory[] = ['welcome', 'applause', 'reaction', 'events'];
          const rawCat = String(msg.category || 'welcome') as SoundboardCategory;
          const category: SoundboardCategory = customSound
            ? customSound.category
            : allowedCats.includes(rawCat)
              ? rawCat
              : soundId.startsWith('applause_')
                ? 'applause'
                : soundId.startsWith('react_')
                  ? 'reaction'
                  : soundId.startsWith('event_')
                    ? 'events'
                    : 'welcome';
          broadcastToRoom(roomId, {
            type: 'soundboard:played',
            roomId,
            event: {
              playId: String(msg.playId || `sbp_${now}_${randomUUID().slice(0, 6)}`),
              roomId,
              soundId,
              label: customSound?.label || String(msg.label || 'مؤثر صوتي').slice(0, 32),
              emoji: customSound?.emoji || String(msg.emoji || '🔊').slice(0, 8),
              category,
              senderUid: peer.user.uid,
              senderName: peer.user.displayName,
              senderAvatar: peer.user.avatarUrl,
              audioUrl: customSound?.audioUrl,
              createdAt: now,
            },
          });
          sawtnaStore.logActivity({
            category: 'room',
            actorUid: peer.user.uid,
            actorName: peer.user.displayName,
            action: 'تشغيل مؤثر صوتي',
            details: `${customSound?.label || String(msg.label || soundId).slice(0, 32)}`,
            roomId,
            roomTitle: room.title,
          });
          return;
        }

        if (eventType === 'room:throw') {
          const roomId = String(msg.roomId || peer.roomId || '');
          const actionId = String(msg.actionId || '').trim().slice(0, 32);
          const targetUid = String(msg.targetUid || '').trim().slice(0, 80);
          if (!roomId || !targetUid || !BUILT_IN_THROWABLE_IDS.has(actionId)) return;
          const room = sawtnaStore.getRoom(roomId);
          if (!room) return;
          const now = Date.now();
          const lastAt = throwCooldownByUid.get(peer.user.uid) ?? 0;
          if (now - lastAt < 400) return;
          throwCooldownByUid.set(peer.user.uid, now);
          const targetName = String(msg.targetName || 'عضو').trim().slice(0, 60);
          const event: ThrowablePlayEvent = {
            throwId: String(msg.throwId || `thr_${now}_${randomUUID().slice(0, 6)}`).slice(0, 64),
            scope: 'room',
            scopeId: roomId,
            actionId,
            senderUid: peer.user.uid,
            senderName: peer.user.displayName,
            senderAvatar: peer.user.avatarUrl,
            targetUid,
            targetName,
            createdAt: now,
          };
          const pinnedByUid = setPinnedThrow(pinnedThrowsByRoom, roomId, {
            throwId: event.throwId,
            actionId: event.actionId,
            senderUid: event.senderUid,
            senderName: event.senderName,
            targetUid: event.targetUid,
            createdAt: event.createdAt,
          });
          const throwPayload = JSON.stringify({
            type: 'room:thrown',
            roomId,
            event,
            pinnedByUid,
          });
          if (!peer.roomId) {
            peer.roomId = roomId;
          }
          const delivered = new Set<WebSocket>();
          for (const [sock, p] of peersBySocket.entries()) {
            if (p.roomId === roomId) {
              safeSendWs(sock, throwPayload);
              delivered.add(sock);
            }
          }
          // Fallback fanout to any listener/seat member whose peer.roomId drifted
          const roomUids = new Set<string>();
          for (const l of room.listeners ?? []) {
            if (l?.uid) roomUids.add(l.uid);
          }
          for (const s of room.seats ?? []) {
            if (s?.occupiedByUid) roomUids.add(s.occupiedByUid);
          }
          for (const memberUid of roomUids) {
            const socks = socketsByUid.get(memberUid);
            if (!socks) continue;
            for (const sock of socks) {
              if (!delivered.has(sock)) {
                safeSendWs(sock, throwPayload);
                delivered.add(sock);
              }
            }
          }
          sawtnaStore.logActivity({
            category: 'room',
            actorUid: peer.user.uid,
            actorName: peer.user.displayName,
            action: 'تفاعل / رمي داخل غرفة',
            details: `${actionId} على ${targetName}`,
            targetUid,
            targetName,
            roomId,
            roomTitle: room.title,
          });
          return;
        }

        if (eventType === 'game:throw') {
          const gameId = String(msg.gameId || '').trim().slice(0, 80);
          const actionId = String(msg.actionId || '').trim().slice(0, 32);
          const targetUid = String(msg.targetUid || '').trim().slice(0, 80);
          if (!gameId || !targetUid || !BUILT_IN_THROWABLE_IDS.has(actionId)) return;
          const now = Date.now();
          const lastAt = throwCooldownByUid.get(peer.user.uid) ?? 0;
          if (now - lastAt < 400) return;
          throwCooldownByUid.set(peer.user.uid, now);
          const targetName = String(msg.targetName || 'الخصم').trim().slice(0, 60);
          const event: ThrowablePlayEvent = {
            throwId: String(msg.throwId || `gthr_${now}_${randomUUID().slice(0, 6)}`).slice(0, 64),
            scope: 'game',
            scopeId: gameId,
            actionId,
            senderUid: peer.user.uid,
            senderName: peer.user.displayName,
            senderAvatar: peer.user.avatarUrl,
            targetUid,
            targetName,
            createdAt: now,
          };
          const pinnedByUid = setPinnedThrow(pinnedThrowsByGame, gameId, {
            throwId: event.throwId,
            actionId: event.actionId,
            senderUid: event.senderUid,
            senderName: event.senderName,
            targetUid: event.targetUid,
            createdAt: event.createdAt,
          });
          const gameThrowPayload = {
            type: 'game:thrown',
            gameId,
            event,
            pinnedByUid,
          };
          broadcastToGameViewers(gameId, gameThrowPayload);
          // Fallback direct delivery to sender socket if peer state wasn't matched yet
          const rawGame = sawtnaStore.getRawGame(gameId);
          if (rawGame) {
            const serialized = JSON.stringify(gameThrowPayload);
            for (const pl of rawGame.players ?? []) {
              if (!pl?.uid || isPracticeBotUid(pl.uid)) continue;
              const socks = socketsByUid.get(pl.uid);
              if (!socks) continue;
              for (const sock of socks) {
                const p = peersBySocket.get(sock);
                const alreadySent =
                  p &&
                  (p.spectatingGameId === gameId ||
                    (rawGame.scope === 'room' && rawGame.roomId && p.roomId === rawGame.roomId) ||
                    p.user.uid === pl.uid);
                if (!alreadySent) {
                  safeSendWs(sock, serialized);
                }
              }
            }
          }
          return;
        }


        if (eventType === 'game:watch') {
          const gameId = String(msg.gameId || '');
          if (!gameId) return;
          const prevGameId = peer.spectatingGameId;
          const view = sawtnaStore.getGameView(gameId, peer.user.uid);
          if (!view.ok || !view.game) {
            ws.send(JSON.stringify({ type: 'spectate:closed', gameId, error: view.error }));
            return;
          }
          peer.spectatingGameId = gameId;
          if (prevGameId && prevGameId !== gameId) {
            const prevSpectators = getSpectatorsForGame(prevGameId);
            broadcastToGameViewers(prevGameId, {
              type: 'spectate:count',
              gameId: prevGameId,
              spectatorCount: prevSpectators.length,
              spectators: prevSpectators,
            });
          }
          const spectators = getSpectatorsForGame(gameId);
          const spectatorCount = spectators.length;
          ws.send(
            JSON.stringify({
              type: 'spectate:sync',
              game: view.game,
              chatMessages: view.chatMessages ?? [],
              spectatorCount,
              spectators,
            })
          );
          const gamePins = serializePinnedThrows(pinnedThrowsByGame.get(gameId));
          if (Object.keys(gamePins).length > 0) {
            ws.send(JSON.stringify({ type: 'game:pinned-throws', gameId, pinnedByUid: gamePins }));
          }
          broadcastToGameViewers(gameId, {
            type: 'spectate:count',
            gameId,
            spectatorCount,
            spectators,
          });
          sawtnaStore.logActivity({
            category: 'game',
            actorUid: peer.user.uid,
            actorName: peer.user.displayName,
            action: 'مشاهدة مباراة صديق',
            details: `المباراة: ${gameId}`,
          });
          return;
        }

        if (eventType === 'game:unwatch') {
          const prevGameId = peer.spectatingGameId;
          peer.spectatingGameId = null;
          if (prevGameId) {
            const prevSpectators = getSpectatorsForGame(prevGameId);
            broadcastToGameViewers(prevGameId, {
              type: 'spectate:count',
              gameId: prevGameId,
              spectatorCount: prevSpectators.length,
              spectators: prevSpectators,
            });
          }
          return;
        }

        if (eventType === 'friend:invite') {
          const targetUid = String(msg.targetUid || '');
          if (!targetUid) return;
          sendToUid(targetUid, {
            type: 'friend:invite',
            fromUid: peer.user.uid,
            fromName: peer.user.displayName,
            roomId: msg.roomId,
            roomTitle: msg.roomTitle,
          });
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      const peer = peersBySocket.get(ws);
      if (peer) {
        const watchedGameId = peer.spectatingGameId;
        peer.spectatingGameId = null;
        leaveCurrentRoom(ws);
        const set = socketsByUid.get(peer.user.uid);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            socketsByUid.delete(peer.user.uid);
          }
        }
        peersBySocket.delete(ws);
        if (watchedGameId) {
          const leftSpectators = getSpectatorsForGame(watchedGameId);
          broadcastToGameViewers(watchedGameId, {
            type: 'spectate:count',
            gameId: watchedGameId,
            spectatorCount: leftSpectators.length,
            spectators: leftSpectators,
          });
        }
      }
    });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const publicAssetsPath = path.resolve(__dirname, 'public', 'assets');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  const useProdStatic =
    process.env.NODE_ENV === 'production' || (Boolean(process.env.RENDER) && hasBuiltDist);

  // Fast immutable caching + transparent WebP serving for game icons, sprites, cards, and audio
  const assetsRootForRuntime = useProdStatic ? path.join(distPath, 'assets') : publicAssetsPath;
  app.use('/assets', (req, res, next) => {
    const reqSubPath = decodeURIComponent((req.path || '').split('?')[0]);
    if (!/^\/(uno|chess|games-hub|audio)\//.test(reqSubPath)) {
      return next();
    }
    const safeRel = path.normalize(reqSubPath).replace(/^(\.\.(\/|\\|$))+/, '');
    if (!safeRel.startsWith('/')) return next();

    const baseFile = path.join(assetsRootForRuntime, safeRel.slice(1));
    if (!baseFile.startsWith(assetsRootForRuntime + path.sep)) return next();

    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');

    const acceptsWebp = String(req.headers.accept || '').includes('image/webp');
    if (acceptsWebp && /\.png$/i.test(safeRel)) {
      const webpCandidate = baseFile.replace(/\.png$/i, '.webp');
      if (webpCandidate.startsWith(assetsRootForRuntime + path.sep) && fs.existsSync(webpCandidate)) {
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Vary', 'Accept');
        return res.sendFile(webpCandidate);
      }
    }

    if (fs.existsSync(baseFile) && fs.statSync(baseFile).isFile()) {
      return res.sendFile(baseFile);
    }
    return next();
  });

  if (!useProdStatic) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'حدث خطأ داخلي في الخادم.' });
    }
  });

  const runRoomLeagueRotation = () => {
    try {
      const res = sawtnaStore.checkAndAutoRotateRoomLeague();
      if (!res.rotated || !res.league) return;
      for (const notif of res.notifications ?? []) {
        sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
      }
      for (const targetUid of res.affectedUids ?? []) {
        const updatedUser = sawtnaStore.getUser(targetUid);
        if (updatedUser) {
          sendToUid(targetUid, { type: 'user:updated', user: updatedUser });
        }
      }
      broadcastAll({
        type: 'room_league:updated',
        roomLeague: res.league,
      });
    } catch (err) {
      console.error('[RoomLeague] Rotation check failed:', err);
    }

    try {
      const glRes = sawtnaStore.checkAndAutoRotateGameLeagues();
      if (glRes.rotatedGames.length > 0) {
        for (const notif of glRes.notifications) {
          sendToUid(notif.recipientUid, { type: 'notification:new', notification: notif });
        }
        for (const targetUid of glRes.affectedUids) {
          const updatedUser = sawtnaStore.getUser(targetUid);
          if (updatedUser) {
            sendToUid(targetUid, { type: 'user:updated', user: updatedUser });
          }
        }
        for (const gt of glRes.rotatedGames) {
          broadcastAll({ type: 'game_league:updated', gameType: gt });
        }
      }
    } catch (err) {
      console.error('[GameLeague] Rotation check failed:', err);
    }
  };

  let isNewsFeedSyncing = false;
  const runNewsFeedSync = async (options?: {
    force?: boolean;
    maxIraq?: number;
    maxWorld?: number;
    maxSports?: number;
  }): Promise<{ added: number; checkedAt: number; errors: string[] }> => {
    if (isNewsFeedSyncing) {
      return { added: 0, checkedAt: Date.now(), errors: [] };
    }
    const lastNewsAt = sawtnaStore.getLatestNewsPostTimestamp();
    if (!options?.force && lastNewsAt > 0 && Date.now() - lastNewsAt < NEWS_SYNC_INTERVAL_MS - 60_000) {
      return { added: 0, checkedAt: Date.now(), errors: [] };
    }
    isNewsFeedSyncing = true;
    try {
      const removedNonSportsIds = sawtnaStore.pruneNonSportsNewsPosts();
      for (const postId of removedNonSportsIds) {
        broadcastAll({ type: 'feed:post-deleted', postId });
      }
      const existingKeys = sawtnaStore.getExistingNewsKeys();
      const { items, errors } = await fetchLatestNewsBatch({
        maxIraq: 0,
        maxWorld: 0,
        maxSports: options?.maxSports ?? 2,
        existingKeys,
      });
      const createdPosts = sawtnaStore.createNewsBatch(items);
      for (const post of createdPosts) {
        broadcastAll({
          type: 'feed:post-created',
          post: { ...post, likedByMe: false, savedByMe: false, allowedUids: undefined },
        });
      }
      const removedIds = sawtnaStore.pruneImagelessNewsPosts();
      for (const postId of removedIds) {
        broadcastAll({ type: 'feed:post-deleted', postId });
      }
      if (createdPosts.length > 0) {
        console.log(`[NewsFeed] Published ${createdPosts.length} sports-only automated news post(s).`);
      } else if (errors.length > 0) {
        console.warn(`[NewsFeed] No new sports posts. Source warnings: ${errors.slice(0, 3).join(' | ')}`);
      }
      return { added: createdPosts.length, checkedAt: Date.now(), errors };
    } finally {
      isNewsFeedSyncing = false;
    }
  };

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sawtna Voice Server listening on http://0.0.0.0:${PORT}`);
    // Non-blocking startup sync for upcoming real football fixtures (next 7 days)
    void runMatchVotingSync().catch(() => {});
    // Prune any legacy non-sports or external-image news posts immediately on boot
    const purgedLegacyNews = [
      ...sawtnaStore.pruneNonSportsNewsPosts(),
      ...sawtnaStore.pruneImagelessNewsPosts(),
    ];
    for (const postId of purgedLegacyNews) {
      broadcastAll({ type: 'feed:post-deleted', postId });
    }
    // Non-blocking startup sync for rewritten sports-only news with original Sawtna artwork
    void runNewsFeedSync({
      force: purgedLegacyNews.length > 0,
      maxIraq: 0,
      maxWorld: 0,
      maxSports: 3,
    }).catch(() => {});
    runRoomLeagueRotation();
  });

  const matchSyncTimer = setInterval(() => {
    void runMatchVotingSync().catch(() => {});
  }, 15 * 60 * 1000);
  matchSyncTimer.unref?.();

  // Auto-publish official sports-only RSS news every 30 minutes
  const newsSyncTimer = setInterval(() => {
    void runNewsFeedSync({ force: true, maxIraq: 0, maxWorld: 0, maxSports: 2 }).catch(() => {});
  }, NEWS_SYNC_INTERVAL_MS);
  newsSyncTimer.unref?.();

  // Check Room League Friday 12:00 AM (UTC+3) weekly rollover every 30s
  const roomLeagueTimer = setInterval(() => {
    runRoomLeagueRotation();
  }, 30 * 1000);
  roomLeagueTimer.unref?.();

  // Lightweight authoritative real-time physics tick for active Tuk-Tuk Shove games (~30 Hz)
  const tukTukPhysicsTimer = setInterval(() => {
    const { updatedGameIds } = sawtnaStore.stepActiveTukTukGames(Date.now());
    for (const gid of updatedGameIds) {
      broadcastGameUpdate(gid);
    }
  }, 33);
  tukTukPhysicsTimer.unref?.();

  const shutdown = async () => {
    clearInterval(wsHeartbeatTimer);
    clearInterval(matchSyncTimer);
    clearInterval(newsSyncTimer);
    clearInterval(roomLeagueTimer);
    clearInterval(tukTukPhysicsTimer);
    for (const timer of botTimersByGameId.values()) {
      clearTimeout(timer);
    }
    botTimersByGameId.clear();
    await sawtnaStore.flushPersistence();
    await closeMongo();
    server.close(() => process.exit(0));
  };

  process.once('SIGTERM', () => {
    void shutdown();
  });
  process.once('SIGINT', () => {
    void shutdown();
  });
}

startServer();
