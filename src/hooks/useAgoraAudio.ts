import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  IAgoraRTC,
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ILocalAudioTrack,
  IMicrophoneAudioTrack,
} from 'agora-rtc-sdk-ng';
import type { AudioConnectionStatus } from '../types';
import { fetchAgoraSessionApi } from '../services/apiClient';

interface UseAgoraAudioOptions {
  roomId: string | null;
  selfUid: string;
  ws: WebSocket | null;
  wsReady: boolean;
  isSeated: boolean;
  isMuted: boolean;
  isDeafened?: boolean;
  allowMicCapture?: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
  onAudioError?: (message: string) => void;
}

let agoraLogConfigured = false;

export function useAgoraAudio({
  roomId,
  selfUid,
  ws,
  wsReady,
  isSeated,
  isMuted,
  isDeafened = false,
  allowMicCapture = true,
  onSpeakingChange,
  onAudioError,
}: UseAgoraAudioOptions) {
  const [audioStatus, setAudioStatus] = useState<AudioConnectionStatus>('disconnected');
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micPermission, setMicPermission] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);
  const [channelJoined, setChannelJoined] = useState(false);
  const [hasRemoteSpeaker, setHasRemoteSpeaker] = useState(false);
  const [remoteSpeakingCount, setRemoteSpeakingCount] = useState(0);

  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const agoraSdkRef = useRef<IAgoraRTC | null>(null);
  const localTrackRef = useRef<IMicrophoneAudioTrack | null>(null);
  const isPublishedRef = useRef(false);
  const musicTrackRef = useRef<ILocalAudioTrack | null>(null);
  const isMusicPublishedRef = useRef(false);
  const desiredMusicMediaTrackRef = useRef<MediaStreamTrack | null>(null);
  const micSyncPromiseRef = useRef<Promise<void> | null>(null);
  const pendingMicSyncRef = useRef(false);
  const remoteUidsRef = useRef<Set<string>>(new Set());
  const activeRoomRef = useRef<string | null>(null);
  const sessionSeqRef = useRef(0);
  const meterTimerRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef(false);
  const lastVoiceTimestampRef = useRef(0);
  const micDeniedRef = useRef(false);
  const remoteSpeakingRef = useRef(false);
  const remoteSpeakingCountRef = useRef(0);
  const lastRemoteVoiceTsRef = useRef(0);

  const isSeatedRef = useRef(isSeated);
  const isMutedRef = useRef(isMuted);
  const isDeafenedRef = useRef(isDeafened);
  const allowMicCaptureRef = useRef(allowMicCapture);
  const onSpeakingChangeRef = useRef(onSpeakingChange);
  const onAudioErrorRef = useRef(onAudioError);
  const wsRef = useRef(ws);

  isSeatedRef.current = isSeated;
  isMutedRef.current = isMuted;
  isDeafenedRef.current = isDeafened;
  allowMicCaptureRef.current = allowMicCapture;
  onSpeakingChangeRef.current = onSpeakingChange;
  onAudioErrorRef.current = onAudioError;
  wsRef.current = ws;

  useEffect(() => {
    const client = clientRef.current;
    if (!client) return;
    for (const remoteUser of client.remoteUsers) {
      const track = remoteUser.audioTrack;
      if (!track) continue;
      try {
        if (isDeafened) {
          track.setVolume(0);
          track.stop();
        } else {
          track.setVolume(100);
          track.play();
        }
      } catch {
        // Ignore transient remote playback errors
      }
    }
  }, [isDeafened]);

  const sendAudioStatus = useCallback((targetRoomId: string, status: AudioConnectionStatus) => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: 'audio:status',
          roomId: targetRoomId,
          audioStatus: status,
        })
      );
    }
  }, []);

  const resetSpeakingIndicator = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    setMicLevel(0);
    if (lastSpeakingRef.current) {
      lastSpeakingRef.current = false;
      setIsSpeaking(false);
      onSpeakingChangeRef.current?.(false);
    }
  }, []);

  const stopAndReleaseLocalMic = useCallback(
    async (client: IAgoraRTCClient | null) => {
      resetSpeakingIndicator();
      const track = localTrackRef.current;
      localTrackRef.current = null;
      const wasPublished = isPublishedRef.current;
      isPublishedRef.current = false;
      if (!track) return;
      if (client && wasPublished) {
        try {
          await client.unpublish(track);
        } catch {
          // Ignore unpublish errors during teardown
        }
      }
      try {
        track.stop();
        track.close();
      } catch {
        // Ignore close errors
      }
    },
    [resetSpeakingIndicator]
  );

  const stopAndReleaseMusicTrack = useCallback(async (client: IAgoraRTCClient | null) => {
    const track = musicTrackRef.current;
    musicTrackRef.current = null;
    const wasPublished = isMusicPublishedRef.current;
    isMusicPublishedRef.current = false;
    if (!track) return;
    if (client && wasPublished) {
      try {
        await client.unpublish(track);
      } catch {
        // Ignore unpublish errors during teardown
      }
    }
    try {
      track.stop();
      track.close();
    } catch {
      // Ignore close errors
    }
  }, []);

  const syncMusicTrack = useCallback(async () => {
    const client = clientRef.current;
    const desired = desiredMusicMediaTrackRef.current;
    if (!client || !activeRoomRef.current || !isSeatedRef.current || !desired || desired.readyState !== 'live') {
      await stopAndReleaseMusicTrack(client);
      return;
    }
    const existing = musicTrackRef.current;
    if (existing && isMusicPublishedRef.current && existing.getMediaStreamTrack?.() === desired) {
      return;
    }
    await stopAndReleaseMusicTrack(client);
    try {
      const AgoraRTC = agoraSdkRef.current ?? (await import('agora-rtc-sdk-ng')).default;
      agoraSdkRef.current = AgoraRTC;
      const customTrack = AgoraRTC.createCustomAudioTrack({
        mediaStreamTrack: desired,
        encoderConfig: 'high_quality_stereo',
      });
      if (
        clientRef.current !== client ||
        !isSeatedRef.current ||
        desiredMusicMediaTrackRef.current !== desired ||
        desired.readyState !== 'live'
      ) {
        customTrack.stop();
        customTrack.close();
        return;
      }
      musicTrackRef.current = customTrack;
      await client.publish(customTrack);
      isMusicPublishedRef.current = true;
    } catch {
      onAudioErrorRef.current?.('تعذر بث الأغنية عبر القناة الصوتية؛ يستمر التشغيل محلياً.');
    }
  }, [stopAndReleaseMusicTrack]);

  const setMusicStreamTrack = useCallback(
    async (mediaStreamTrack: MediaStreamTrack | null) => {
      desiredMusicMediaTrackRef.current = mediaStreamTrack;
      await syncMusicTrack();
    },
    [syncMusicTrack]
  );

  const startSpeakingMeter = useCallback(() => {
    if (meterTimerRef.current !== null) return;
    meterTimerRef.current = window.setInterval(() => {
      const track = localTrackRef.current;
      if (!track || !isSeatedRef.current || isMutedRef.current || !allowMicCaptureRef.current) {
        setMicLevel(0);
        if (lastSpeakingRef.current) {
          lastSpeakingRef.current = false;
          setIsSpeaking(false);
          onSpeakingChangeRef.current?.(false);
        }
        return;
      }
      const raw = track.getVolumeLevel();
      const normalized = Math.min(1, Math.max(0, raw * 2.2));
      setMicLevel(normalized);

      const now = Date.now();
      if (normalized > 0.08) {
        lastVoiceTimestampRef.current = now;
        if (!lastSpeakingRef.current) {
          lastSpeakingRef.current = true;
          setIsSpeaking(true);
          onSpeakingChangeRef.current?.(true);
        }
      } else if (lastSpeakingRef.current && now - lastVoiceTimestampRef.current > 420) {
        lastSpeakingRef.current = false;
        setIsSpeaking(false);
        onSpeakingChangeRef.current?.(false);
      }
    }, 110);
  }, []);

  const syncMicrophoneTrack = useCallback(async () => {
    if (micSyncPromiseRef.current) {
      pendingMicSyncRef.current = true;
      return micSyncPromiseRef.current;
    }
    const run = async () => {
      const client = clientRef.current;
      if (!client || !activeRoomRef.current) return;

      // Only capture & publish the microphone when seated AND explicitly unmuted.
      // When muted/closed, unpublish + stop + close releases the mic hardware,
      // prevents any audio from reaching remote players, and stops Agora publish billing.
      const shouldCaptureMic =
        allowMicCaptureRef.current && isSeatedRef.current && !isMutedRef.current;
      if (!shouldCaptureMic) {
        await stopAndReleaseLocalMic(client);
        micDeniedRef.current = false;
        setAudioStatus((prev) => {
          if (prev === 'denied' && activeRoomRef.current) {
            sendAudioStatus(activeRoomRef.current, 'connected');
            return 'connected';
          }
          return prev;
        });
        return;
      }

      if (!localTrackRef.current) {
        try {
          const AgoraRTC =
            agoraSdkRef.current ?? (await import('agora-rtc-sdk-ng')).default;
          agoraSdkRef.current = AgoraRTC;
          const track = await AgoraRTC.createMicrophoneAudioTrack({
            AEC: true,
            ANS: true,
            AGC: true,
          });
          if (
            clientRef.current !== client ||
            !isSeatedRef.current ||
            !allowMicCaptureRef.current ||
            isMutedRef.current
          ) {
            track.stop();
            track.close();
            return;
          }
          localTrackRef.current = track;
          setMicPermission('granted');
          micDeniedRef.current = false;
          await client.publish(track);
          isPublishedRef.current = true;
          if (activeRoomRef.current) {
            setAudioStatus('connected');
            sendAudioStatus(activeRoomRef.current, 'connected');
          }
        } catch {
          micDeniedRef.current = true;
          setMicPermission('denied');
          setAudioStatus('denied');
          if (activeRoomRef.current) {
            sendAudioStatus(activeRoomRef.current, 'denied');
          }
          onAudioErrorRef.current?.('تعذر الوصول إلى الميكروفون؛ أنت في وضع الاستماع الآن.');
          return;
        }
      }

      const track = localTrackRef.current;
      if (track) {
        try {
          await track.setMuted(false);
        } catch {
          // Ignore mute toggle race
        }
        startSpeakingMeter();
      }
    };

    const p = run().finally(() => {
      micSyncPromiseRef.current = null;
      if (pendingMicSyncRef.current) {
        pendingMicSyncRef.current = false;
        void syncMicrophoneTrack();
      }
    });
    micSyncPromiseRef.current = p;
    return p;
  }, [sendAudioStatus, startSpeakingMeter, stopAndReleaseLocalMic]);

  const leaveAudioChannel = useCallback(() => {
    sessionSeqRef.current += 1;
    const prevRoom = activeRoomRef.current;
    activeRoomRef.current = null;
    const client = clientRef.current;
    clientRef.current = null;
    remoteUidsRef.current.clear();
    micDeniedRef.current = false;

    setConnectedPeersCount(0);
    setChannelJoined(false);
    setAudioStatus('disconnected');
    remoteSpeakingRef.current = false;
    remoteSpeakingCountRef.current = 0;
    lastRemoteVoiceTsRef.current = 0;
    setHasRemoteSpeaker(false);
    setRemoteSpeakingCount(0);

    if (prevRoom) {
      sendAudioStatus(prevRoom, 'disconnected');
    }

    void (async () => {
      await stopAndReleaseMusicTrack(client);
      await stopAndReleaseLocalMic(client);
      if (client) {
        try {
          client.removeAllListeners();
          await client.leave();
        } catch {
          // Ignore leave errors during cleanup
        }
      }
    })();
  }, [sendAudioStatus, stopAndReleaseLocalMic, stopAndReleaseMusicTrack]);

  const joinAudioChannel = useCallback(
    async (overrideRoomId?: string) => {
      const targetRoomId = overrideRoomId || roomId;
      if (!targetRoomId) return;

      if (clientRef.current && activeRoomRef.current === targetRoomId && channelJoined) {
        await syncMicrophoneTrack();
        return;
      }

      if (clientRef.current) {
        leaveAudioChannel();
      }

      const seq = ++sessionSeqRef.current;
      activeRoomRef.current = targetRoomId;
      micDeniedRef.current = false;
      remoteUidsRef.current.clear();
      setConnectedPeersCount(0);
      setAudioStatus('connecting');
      sendAudioStatus(targetRoomId, 'connecting');

      try {
        const [{ default: AgoraRTC }, session] = await Promise.all([
          import('agora-rtc-sdk-ng'),
          fetchAgoraSessionApi(selfUid, targetRoomId, 'publisher'),
        ]);
        agoraSdkRef.current = AgoraRTC;

        if (sessionSeqRef.current !== seq) {
          return;
        }

        if (!agoraLogConfigured) {
          AgoraRTC.setLogLevel(3);
          agoraLogConfigured = true;
        }

        AgoraRTC.onAutoplayFailed = () => {
          onAudioErrorRef.current?.('اضغط داخل الصفحة لتفعيل تشغيل صوت المتحدثين.');
        };

        const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
        clientRef.current = client;

        const syncPeersCount = () => {
          if (sessionSeqRef.current !== seq) return;
          setConnectedPeersCount(Math.max(remoteUidsRef.current.size, client.remoteUsers.length));
        };

        client.on('user-joined', (user: IAgoraRTCRemoteUser) => {
          remoteUidsRef.current.add(String(user.uid));
          syncPeersCount();
        });

        client.on('user-left', (user: IAgoraRTCRemoteUser) => {
          remoteUidsRef.current.delete(String(user.uid));
          syncPeersCount();
          if (remoteUidsRef.current.size === 0 && remoteSpeakingRef.current) {
            remoteSpeakingRef.current = false;
            remoteSpeakingCountRef.current = 0;
            setHasRemoteSpeaker(false);
            setRemoteSpeakingCount(0);
          }
        });

        client.on('user-published', async (user: IAgoraRTCRemoteUser, mediaType) => {
          if (sessionSeqRef.current !== seq || mediaType !== 'audio') return;
          try {
            await client.subscribe(user, 'audio');
            if (sessionSeqRef.current === seq) {
              if (isDeafenedRef.current) {
                user.audioTrack?.setVolume(0);
                user.audioTrack?.stop();
              } else {
                user.audioTrack?.setVolume(100);
                user.audioTrack?.play();
              }
              remoteUidsRef.current.add(String(user.uid));
              syncPeersCount();
            }
          } catch {
            // Ignore transient subscription failure
          }
        });

        client.on('user-unpublished', (_user: IAgoraRTCRemoteUser, mediaType) => {
          if (mediaType === 'audio') {
            syncPeersCount();
          }
        });

        client.on('connection-state-change', (curState) => {
          if (sessionSeqRef.current !== seq || activeRoomRef.current !== targetRoomId) return;
          if (curState === 'RECONNECTING' || curState === 'CONNECTING') {
            setAudioStatus('reconnecting');
            sendAudioStatus(targetRoomId, 'reconnecting');
          } else if (curState === 'CONNECTED') {
            const nextStatus: AudioConnectionStatus =
              micDeniedRef.current && isSeatedRef.current ? 'denied' : 'connected';
            setAudioStatus(nextStatus);
            sendAudioStatus(targetRoomId, nextStatus);
          } else if (curState === 'DISCONNECTED') {
            setChannelJoined(false);
            setAudioStatus('disconnected');
            sendAudioStatus(targetRoomId, 'disconnected');
          }
        });

        client.on('token-privilege-will-expire', async () => {
          try {
            const renewed = await fetchAgoraSessionApi(selfUid, targetRoomId, 'publisher');
            if (renewed.token && sessionSeqRef.current === seq) {
              await client.renewToken(renewed.token);
            }
          } catch {
            // Ignore transient token renewal failure
          }
        });

        await client.join(session.appId, session.channel, session.token, session.uid);
        if (sessionSeqRef.current !== seq) {
          await client.leave().catch(() => {});
          return;
        }

        client.enableAudioVolumeIndicator();
        client.on('volume-indicator', (volumes) => {
          if (sessionSeqRef.current !== seq) return;
          const activeRemote = volumes.filter(
            (v) => String(v.uid) !== String(session.uid) && v.level > 6
          );
          const now = Date.now();
          if (activeRemote.length > 0) {
            lastRemoteVoiceTsRef.current = now;
            if (!remoteSpeakingRef.current) {
              remoteSpeakingRef.current = true;
              setHasRemoteSpeaker(true);
            }
            if (remoteSpeakingCountRef.current !== activeRemote.length) {
              remoteSpeakingCountRef.current = activeRemote.length;
              setRemoteSpeakingCount(activeRemote.length);
            }
          } else if (remoteSpeakingRef.current && now - lastRemoteVoiceTsRef.current > 450) {
            remoteSpeakingRef.current = false;
            remoteSpeakingCountRef.current = 0;
            setHasRemoteSpeaker(false);
            setRemoteSpeakingCount(0);
          }
        });

        for (const remoteUser of client.remoteUsers) {
          remoteUidsRef.current.add(String(remoteUser.uid));
          if (remoteUser.hasAudio) {
            try {
              await client.subscribe(remoteUser, 'audio');
              if (sessionSeqRef.current === seq) {
                if (isDeafenedRef.current) {
                  remoteUser.audioTrack?.setVolume(0);
                  remoteUser.audioTrack?.stop();
                } else {
                  remoteUser.audioTrack?.setVolume(100);
                  remoteUser.audioTrack?.play();
                }
              }
            } catch {
              // Ignore remote subscribe error during initial sync
            }
          }
        }
        syncPeersCount();

        setChannelJoined(true);
        setAudioStatus('connected');
        sendAudioStatus(targetRoomId, 'connected');

        await syncMicrophoneTrack();
      } catch (err) {
        if (sessionSeqRef.current !== seq) return;
        const staleClient = clientRef.current;
        clientRef.current = null;
        activeRoomRef.current = null;
        setChannelJoined(false);
        setAudioStatus('disconnected');
        sendAudioStatus(targetRoomId, 'disconnected');
        if (staleClient) {
          try {
            staleClient.removeAllListeners();
            await staleClient.leave();
          } catch {
            // Ignore cleanup failure
          }
        }
        const message =
          err instanceof Error ? err.message : 'تعذر الاتصال بالقناة الصوتية عبر Agora.';
        onAudioErrorRef.current?.(message);
      }
    },
    [
      channelJoined,
      leaveAudioChannel,
      roomId,
      selfUid,
      sendAudioStatus,
      syncMicrophoneTrack,
    ]
  );

  // Sync mic publish / mute state whenever seat or mute state changes while connected
  useEffect(() => {
    if (!channelJoined || !clientRef.current) return;
    void syncMicrophoneTrack();
    void syncMusicTrack();
  }, [allowMicCapture, channelJoined, isMuted, isSeated, syncMicrophoneTrack, syncMusicTrack]);

  // Re-sync lightweight WS status badge if WebSocket reconnects while Agora stays live
  useEffect(() => {
    if (!channelJoined || !activeRoomRef.current || !wsReady) return;
    sendAudioStatus(activeRoomRef.current, audioStatus);
  }, [audioStatus, channelJoined, sendAudioStatus, wsReady]);

  // Leave Agora channel if user leaves room or switches rooms
  useEffect(() => {
    if (activeRoomRef.current && (!roomId || activeRoomRef.current !== roomId)) {
      leaveAudioChannel();
    }
  }, [leaveAudioChannel, roomId]);

  useEffect(() => {
    return () => {
      leaveAudioChannel();
    };
  }, [leaveAudioChannel]);

  return {
    audioStatus,
    channelJoined,
    connectedPeersCount,
    micLevel,
    isSpeaking,
    hasRemoteSpeaker,
    hasActiveSpeaker: isSpeaking || hasRemoteSpeaker,
    remoteSpeakingCount,
    micPermission,
    joinAudioChannel,
    leaveAudioChannel,
    setMusicStreamTrack,
  };
}
