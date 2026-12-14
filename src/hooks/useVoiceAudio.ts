import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceAudioOptions {
  enabled: boolean;
  isMuted: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
}

export function useVoiceAudio({ enabled, isMuted, onSpeakingChange }: UseVoiceAudioOptions) {
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micPermission, setMicPermission] = useState<'idle' | 'granted' | 'denied'>('idle');

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef(false);

  const stopAudio = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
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

  useEffect(() => {
    if (!enabled || isMuted) {
      stopAudio();
      return;
    }

    let cancelled = false;

    async function startMic() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setMicPermission('denied');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        setMicPermission('granted');

        const AudioContextCtor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextCtor) return;

        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const sample = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const normalized = Math.min(1, avg / 55);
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
      } catch {
        if (!cancelled) {
          setMicPermission('denied');
        }
      }
    }

    void startMic();

    return () => {
      cancelled = true;
      stopAudio();
    };
  }, [enabled, isMuted, onSpeakingChange, stopAudio]);

  return {
    micLevel,
    isSpeaking,
    micPermission,
  };
}
