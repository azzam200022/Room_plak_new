import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioConnectionStatus } from '../types';

interface UseWebRTCAudioOptions {
  roomId: string | null;
  selfUid: string;
  ws: WebSocket | null;
  wsReady: boolean;
  isSeated: boolean;
  isMuted: boolean;
  allowMicCapture?: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function useWebRTCAudio({
  roomId,
  selfUid,
  ws,
  wsReady,
  isSeated,
  isMuted,
  allowMicCapture = true,
  onSpeakingChange,
}: UseWebRTCAudioOptions) {
  const [audioStatus, setAudioStatus] = useState<AudioConnectionStatus>('disconnected');
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micPermission, setMicPermission] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);
  const [channelJoined, setChannelJoined] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef(false);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const reconnectTimerRef = useRef<number | null>(null);
  const activeRoomRef = useRef<string | null>(null);

  const sendAudioStatus = useCallback(
    (targetRoomId: string, status: AudioConnectionStatus) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'audio:status', roomId: targetRoomId, audioStatus: status }));
      }
    },
    [ws]
  );

  const stopMicCapture = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setMicLevel(0);
    if (lastSpeakingRef.current) {
      lastSpeakingRef.current = false;
      setIsSpeaking(false);
      onSpeakingChange?.(false);
    }
  }, [onSpeakingChange]);

  const closeAllPeers = useCallback(() => {
    for (const pc of peerConnectionsRef.current.values()) {
      try {
        pc.close();
      } catch {
        // Ignore close error
      }
    }
    peerConnectionsRef.current.clear();
    for (const audioEl of remoteAudiosRef.current.values()) {
      try {
        audioEl.pause();
        audioEl.srcObject = null;
        audioEl.remove();
      } catch {
        // Ignore cleanup error
      }
    }
    remoteAudiosRef.current.clear();
    pendingIceRef.current.clear();
    setConnectedPeersCount(0);
  }, []);

  const leaveAudioChannel = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const prevRoom = activeRoomRef.current;
    activeRoomRef.current = null;
    setChannelJoined(false);
    setAudioStatus('disconnected');
    stopMicCapture();
    closeAllPeers();
    if (prevRoom) {
      sendAudioStatus(prevRoom, 'disconnected');
    }
  }, [closeAllPeers, sendAudioStatus, stopMicCapture]);

  const attachLocalTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const senders = pc.getSenders();
    for (const track of stream.getTracks()) {
      const exists = senders.some((s) => s.track?.id === track.id);
      if (!exists) {
        pc.addTrack(track, stream);
      }
    }
  }, []);

  const createPeer = useCallback(
    (remoteUid: string, targetRoomId: string): RTCPeerConnection => {
      const existing = peerConnectionsRef.current.get(remoteUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnectionsRef.current.set(remoteUid, pc);
      attachLocalTracks(pc);

      pc.onicecandidate = (ev) => {
        if (ev.candidate && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'webrtc:signal',
              targetUid: remoteUid,
              roomId: targetRoomId,
              signal: { candidate: ev.candidate.toJSON() },
            })
          );
        }
      };

      pc.ontrack = (ev) => {
        const [stream] = ev.streams;
        if (!stream) return;
        let audioEl = remoteAudiosRef.current.get(remoteUid);
        if (!audioEl) {
          audioEl = document.createElement('audio');
          audioEl.autoplay = true;
          audioEl.setAttribute('playsinline', 'true');
          remoteAudiosRef.current.set(remoteUid, audioEl);
        }
        audioEl.srcObject = stream;
        void audioEl.play().catch(() => {});
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'disconnected' || state === 'failed') {
          setAudioStatus('reconnecting');
          sendAudioStatus(targetRoomId, 'reconnecting');
          if (reconnectTimerRef.current === null) {
            reconnectTimerRef.current = window.setTimeout(() => {
              reconnectTimerRef.current = null;
              if (activeRoomRef.current === targetRoomId) {
                setAudioStatus('connected');
                sendAudioStatus(targetRoomId, 'connected');
              }
            }, 2200);
          }
        } else if (state === 'connected' || state === 'completed') {
          setAudioStatus('connected');
        }
        setConnectedPeersCount(peerConnectionsRef.current.size);
      };

      setConnectedPeersCount(peerConnectionsRef.current.size);
      return pc;
    },
    [attachLocalTracks, sendAudioStatus, ws]
  );

  const initiateOfferTo = useCallback(
    async (remoteUid: string, targetRoomId: string) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const pc = createPeer(remoteUid, targetRoomId);
      try {
        // Ensure at least recvonly transceiver if user has no mic
        if (pc.getTransceivers().length === 0) {
          pc.addTransceiver('audio', { direction: 'sendrecv' });
        }
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(
          JSON.stringify({
            type: 'webrtc:signal',
            targetUid: remoteUid,
            roomId: targetRoomId,
            signal: { sdp: pc.localDescription },
          })
        );
      } catch {
        // Peer negotiation will retry
      }
    },
    [createPeer, ws]
  );

  const joinAudioChannel = useCallback(
    async (targetRoomId?: string) => {
      if (!allowMicCapture) {
        setMicPermission('denied');
        return;
      }
      const rid = targetRoomId || roomId;
      if (!rid) return;
      activeRoomRef.current = rid;
      setChannelJoined(true);
      setAudioStatus('connecting');
      sendAudioStatus(rid, 'connecting');

      // Acquire mic gracefully if browser allows; still allow listen-only WebRTC if denied
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (activeRoomRef.current !== rid) {
            for (const t of stream.getTracks()) t.stop();
            return;
          }
          localStreamRef.current = stream;
          for (const t of stream.getTracks()) {
            t.enabled = isSeated && !isMuted && allowMicCapture;
          }
          setMicPermission('granted');
          for (const pc of peerConnectionsRef.current.values()) {
            attachLocalTracks(pc);
          }
        } catch {
          setMicPermission('denied');
        }
      } else {
        setMicPermission('denied');
      }

      setAudioStatus('connected');
      sendAudioStatus(rid, 'connected');
    },
    [allowMicCapture, attachLocalTracks, isMuted, isSeated, roomId, sendAudioStatus]
  );

  // Sync microphone track enabled + analyser speaking state
  useEffect(() => {
    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.enabled = allowMicCapture && channelJoined && isSeated && !isMuted;
      }
    }

    if (!allowMicCapture || !channelJoined || !isSeated || isMuted || !stream) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setMicLevel(0);
      if (lastSpeakingRef.current) {
        lastSpeakingRef.current = false;
        setIsSpeaking(false);
        onSpeakingChange?.(false);
      }
      return;
    }

    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;

    const ctx = new AudioContextCtor();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    let cancelled = false;
    const sample = () => {
      if (cancelled) return;
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const normalized = Math.min(1, sum / data.length / 55);
      setMicLevel(normalized);

      const speakingNow = normalized > 0.16;
      if (speakingNow !== lastSpeakingRef.current) {
        lastSpeakingRef.current = speakingNow;
        setIsSpeaking(speakingNow);
        onSpeakingChange?.(speakingNow);
      }
      rafRef.current = requestAnimationFrame(sample);
    };
    rafRef.current = requestAnimationFrame(sample);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [channelJoined, isMuted, isSeated, onSpeakingChange]);

  // Handle incoming WebRTC & audio peer events over WS
  useEffect(() => {
    if (!ws) return;

    const handleMessage = async (event: MessageEvent) => {
      try {
        const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        const rid = activeRoomRef.current;
        if (!rid || !channelJoined) return;

        if (msg.type === 'audio:peers-list' && msg.roomId === rid) {
          const peerUids = (msg.peerUids as string[]) ?? [];
          for (const remoteUid of peerUids) {
            if (remoteUid !== selfUid && selfUid < remoteUid) {
              void initiateOfferTo(remoteUid, rid);
            }
          }
        } else if (msg.type === 'audio:peer-joined' && msg.roomId === rid) {
          const remoteUid = String(msg.uid || '');
          if (remoteUid && remoteUid !== selfUid && selfUid < remoteUid) {
            void initiateOfferTo(remoteUid, rid);
          }
        } else if (msg.type === 'audio:peer-left' && msg.roomId === rid) {
          const remoteUid = String(msg.uid || '');
          const pc = peerConnectionsRef.current.get(remoteUid);
          if (pc) {
            pc.close();
            peerConnectionsRef.current.delete(remoteUid);
          }
          const audioEl = remoteAudiosRef.current.get(remoteUid);
          if (audioEl) {
            audioEl.pause();
            audioEl.remove();
            remoteAudiosRef.current.delete(remoteUid);
          }
          setConnectedPeersCount(peerConnectionsRef.current.size);
        } else if (msg.type === 'webrtc:signal' && msg.fromUid) {
          const fromUid = String(msg.fromUid);
          const signal = msg.signal as {
            sdp?: RTCSessionDescriptionInit;
            candidate?: RTCIceCandidateInit;
          };
          const pc = createPeer(fromUid, rid);

          if (signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const queued = pendingIceRef.current.get(fromUid) ?? [];
            for (const cand of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            pendingIceRef.current.delete(fromUid);

            if (signal.sdp.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'webrtc:signal',
                    targetUid: fromUid,
                    roomId: rid,
                    signal: { sdp: pc.localDescription },
                  })
                );
              }
            }
          } else if (signal.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              const list = pendingIceRef.current.get(fromUid) ?? [];
              list.push(signal.candidate);
              pendingIceRef.current.set(fromUid, list);
            }
          }
        }
      } catch {
        // Ignore transient signaling error
      }
    };

    ws.addEventListener('message', handleMessage);
    return () => {
      ws.removeEventListener('message', handleMessage);
    };
  }, [channelJoined, createPeer, initiateOfferTo, selfUid, ws]);

  // Auto-reconnect voice state if WS drops and recovers while in room
  useEffect(() => {
    if (!channelJoined || !activeRoomRef.current) return;
    if (!wsReady) {
      setAudioStatus('reconnecting');
    } else if (audioStatus === 'reconnecting') {
      setAudioStatus('connected');
      sendAudioStatus(activeRoomRef.current, 'connected');
    }
  }, [audioStatus, channelJoined, sendAudioStatus, wsReady]);

  // Leave audio channel if room changes or unmounts
  useEffect(() => {
    if (!roomId && channelJoined) {
      leaveAudioChannel();
    }
  }, [channelJoined, leaveAudioChannel, roomId]);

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
    micPermission,
    joinAudioChannel,
    leaveAudioChannel,
  };
}
