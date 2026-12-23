import type { AnimatedRoomThemeVariant } from '../types';

interface AnimatedRoomBackgroundProps {
  variant: AnimatedRoomThemeVariant;
  compact?: boolean;
  className?: string;
}

const STAR_SEEDS = [
  { x: 10, y: 12, s: 2.5, d: 0 },
  { x: 24, y: 28, s: 1.8, d: 0.7 },
  { x: 38, y: 10, s: 3, d: 1.3 },
  { x: 54, y: 22, s: 2, d: 0.4 },
  { x: 68, y: 14, s: 2.8, d: 1.8 },
  { x: 84, y: 26, s: 2.2, d: 1.1 },
  { x: 16, y: 52, s: 2.1, d: 1.6 },
  { x: 46, y: 46, s: 1.8, d: 2.1 },
  { x: 76, y: 48, s: 2.4, d: 0.9 },
  { x: 90, y: 64, s: 2, d: 2.4 },
  { x: 30, y: 74, s: 2.2, d: 0.3 },
  { x: 62, y: 72, s: 1.9, d: 1.5 },
];

const PARTICLE_SEEDS = [
  { x: 8, s: 7, d: 0, dur: 7.5 },
  { x: 20, s: 5, d: 1.4, dur: 6.8 },
  { x: 34, s: 8, d: 2.7, dur: 8.2 },
  { x: 48, s: 6, d: 0.8, dur: 6.5 },
  { x: 60, s: 9, d: 3.1, dur: 8.8 },
  { x: 73, s: 5, d: 1.9, dur: 7.2 },
  { x: 85, s: 7, d: 4.0, dur: 7.9 },
  { x: 93, s: 6, d: 2.2, dur: 6.6 },
];

export function AnimatedRoomBackground({
  variant,
  compact = false,
  className = '',
}: AnimatedRoomBackgroundProps) {
  const starList = compact ? STAR_SEEDS.slice(0, 7) : STAR_SEEDS;
  const particleList = compact ? PARTICLE_SEEDS.slice(0, 5) : PARTICLE_SEEDS;

  if (variant === 'aurora_palace') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#0a0418] ${className}`}
      >
        <div
          className="anim-bg-drift-a absolute -inset-[25%] opacity-75"
          style={{
            background:
              'radial-gradient(ellipse 60% 42% at 28% 22%, rgba(168,85,247,0.68), transparent 68%), radial-gradient(ellipse 55% 40% at 75% 32%, rgba(250,204,21,0.42), transparent 66%)',
          }}
        />
        <div
          className="anim-bg-drift-b absolute -inset-[20%] opacity-65"
          style={{
            background:
              'radial-gradient(ellipse 50% 35% at 60% 15%, rgba(56,189,248,0.46), transparent 65%), radial-gradient(ellipse 60% 45% at 32% 72%, rgba(192,132,252,0.4), transparent 70%)',
          }}
        />
        {/* Royal golden arch silhouette */}
        <svg
          viewBox="0 0 360 220"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 h-1/2 w-full opacity-22"
        >
          <path
            d="M20 220V95C20 42 95 14 180 14C265 14 340 42 340 95V220"
            fill="none"
            stroke="#fde047"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <path
            d="M52 220V108C52 64 112 36 180 36C248 36 308 64 308 108V220"
            fill="none"
            stroke="#c084fc"
            strokeWidth="1.4"
          />
        </svg>
        {starList.map((st, idx) => (
          <span
            key={idx}
            className="anim-bg-twinkle absolute rounded-full bg-[#fef9c3]"
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: `${compact ? st.s * 0.9 : st.s * 1.4}px`,
              height: `${compact ? st.s * 0.9 : st.s * 1.4}px`,
              animationDelay: `${st.d}s`,
              boxShadow: '0 0 8px rgba(253,224,71,0.9)',
            }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'starlight_cosmos') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#040312] ${className}`}
      >
        <div
          className="anim-bg-drift-a absolute -inset-[24%] opacity-80"
          style={{
            background:
              'radial-gradient(ellipse 65% 48% at 50% 25%, rgba(99,102,241,0.55), transparent 68%), radial-gradient(ellipse 50% 42% at 22% 68%, rgba(236,72,153,0.34), transparent 70%)',
          }}
        />
        <div
          className="anim-bg-drift-b absolute -inset-[20%] opacity-60"
          style={{
            background:
              'conic-gradient(from 180deg at 50% 35%, rgba(56,189,248,0.2), rgba(168,85,247,0.26), rgba(250,204,21,0.12), rgba(56,189,248,0.2))',
          }}
        />
        {/* Shooting meteors */}
        <span
          className="anim-bg-meteor absolute top-[14%] -left-[25%] h-[2px] w-24 rounded-full bg-gradient-to-l from-white via-sky-200 to-transparent"
          style={{ animationDelay: '0.5s' }}
        />
        <span
          className="anim-bg-meteor absolute top-[34%] -left-[25%] h-[1.5px] w-20 rounded-full bg-gradient-to-l from-amber-100 via-purple-200 to-transparent"
          style={{ animationDelay: '3.4s' }}
        />
        {starList.map((st, idx) => (
          <span
            key={idx}
            className="anim-bg-twinkle absolute rounded-full bg-white"
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: `${compact ? st.s * 0.85 : st.s * 1.35}px`,
              height: `${compact ? st.s * 0.85 : st.s * 1.35}px`,
              animationDelay: `${st.d}s`,
              boxShadow: '0 0 8px rgba(186,230,253,0.95)',
            }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'golden_ember') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#12060f] ${className}`}
      >
        <div
          className="anim-bg-drift-a absolute -inset-[20%] opacity-80"
          style={{
            background:
              'radial-gradient(ellipse 68% 46% at 50% 85%, rgba(245,158,11,0.58), rgba(190,18,60,0.28) 48%, transparent 74%), radial-gradient(ellipse 55% 42% at 50% 10%, rgba(251,191,36,0.38), transparent 65%)',
          }}
        />
        <div
          className="anim-bg-pulse absolute inset-0 opacity-45"
          style={{
            background:
              'linear-gradient(180deg, rgba(120,53,15,0.28) 0%, transparent 45%, rgba(245,158,11,0.22) 100%)',
          }}
        />
        {particleList.map((pt, idx) => (
          <span
            key={idx}
            className="anim-bg-ember absolute bottom-[-10%] rounded-full"
            style={{
              left: `${pt.x}%`,
              width: `${compact ? pt.s * 0.75 : pt.s}px`,
              height: `${compact ? pt.s * 0.75 : pt.s}px`,
              background:
                idx % 2 === 0
                  ? 'radial-gradient(circle, #fef08a 0%, #f59e0b 65%, transparent 100%)'
                  : 'radial-gradient(circle, #fed7aa 0%, #fb923c 65%, transparent 100%)',
              animationDuration: `${pt.dur}s`,
              animationDelay: `${pt.d}s`,
              boxShadow: '0 0 10px rgba(251,191,36,0.85)',
            }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'crystal_lagoon') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#041022] ${className}`}
      >
        <div
          className="anim-bg-drift-a absolute -inset-[22%] opacity-80"
          style={{
            background:
              'radial-gradient(ellipse 65% 46% at 32% 18%, rgba(56,189,248,0.52), transparent 68%), radial-gradient(ellipse 58% 48% at 72% 76%, rgba(45,212,191,0.42), transparent 66%)',
          }}
        />
        <div
          className="anim-bg-drift-b absolute -inset-[18%] opacity-55"
          style={{
            background:
              'repeating-linear-gradient(125deg, transparent 0px, transparent 36px, rgba(125,211,252,0.14) 56px, transparent 84px)',
          }}
        />
        {particleList.map((pt, idx) => (
          <span
            key={idx}
            className="anim-bg-ember absolute bottom-[-8%] rounded-full border border-cyan-100/55 bg-cyan-200/20"
            style={{
              left: `${pt.x}%`,
              width: `${compact ? pt.s * 0.9 : pt.s * 1.4}px`,
              height: `${compact ? pt.s * 0.9 : pt.s * 1.4}px`,
              animationDuration: `${pt.dur + 1.2}s`,
              animationDelay: `${pt.d}s`,
            }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'royal_sakura') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#1a0724] ${className}`}
      >
        <div
          className="anim-bg-drift-a absolute -inset-[20%] opacity-80"
          style={{
            background:
              'radial-gradient(ellipse 62% 48% at 24% 18%, rgba(244,114,182,0.46), transparent 68%), radial-gradient(ellipse 58% 44% at 80% 68%, rgba(192,132,252,0.4), transparent 70%)',
          }}
        />
        <div
          className="anim-bg-pulse absolute inset-0 opacity-40"
          style={{
            background:
              'radial-gradient(circle at 50% 8%, rgba(253,224,71,0.34), transparent 55%)',
          }}
        />
        {particleList.map((pt, idx) => (
          <span
            key={idx}
            className="anim-bg-petal absolute -top-[10%] rounded-[65%_35%_65%_35%]"
            style={{
              left: `${pt.x}%`,
              width: `${compact ? pt.s * 1.1 : pt.s * 1.8}px`,
              height: `${compact ? pt.s * 0.75 : pt.s * 1.15}px`,
              background:
                idx % 2 === 0
                  ? 'linear-gradient(135deg, #fbcfe8 0%, #f472b6 100%)'
                  : 'linear-gradient(135deg, #fde68a 0%, #f9a8d4 100%)',
              animationDuration: `${pt.dur + 0.8}s`,
              animationDelay: `${pt.d}s`,
              boxShadow: '0 0 6px rgba(244,114,182,0.6)',
            }}
          />
        ))}
      </div>
    );
  }

  // emerald_mist
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#041414] ${className}`}
    >
      <div
        className="anim-bg-drift-a absolute -inset-[22%] opacity-80"
        style={{
          background:
            'radial-gradient(ellipse 65% 48% at 30% 24%, rgba(16,185,129,0.5), transparent 68%), radial-gradient(ellipse 56% 42% at 75% 74%, rgba(250,204,21,0.32), transparent 68%)',
        }}
      />
      <div
        className="anim-bg-drift-b absolute -inset-[20%] opacity-55"
        style={{
          background:
            'radial-gradient(ellipse 58% 44% at 62% 28%, rgba(52,211,153,0.34), transparent 70%)',
        }}
      />
      {starList.map((st, idx) => (
        <span
          key={idx}
          className="anim-bg-twinkle absolute rounded-full bg-emerald-200"
          style={{
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: `${compact ? st.s * 0.9 : st.s * 1.45}px`,
            height: `${compact ? st.s * 0.9 : st.s * 1.45}px`,
            animationDelay: `${st.d}s`,
            boxShadow: '0 0 8px rgba(52,211,153,0.9)',
          }}
        />
      ))}
    </div>
  );
}
