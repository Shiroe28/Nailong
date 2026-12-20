// Shared drawing pieces for the promo: Nailong in his boat, the bottle, hearts, notes, pop text.
import type React from 'react';
import { Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { loadFont as loadBangers } from '@remotion/google-fonts/Bangers';
import { loadFont as loadBricolage } from '@remotion/google-fonts/BricolageGrotesque';

export const COMIC = loadBangers().fontFamily;
export const UI = loadBricolage('normal', { weights: ['600', '800'], subsets: ['latin'] }).fontFamily;

export const W = 1280;
export const H = 720;
export const HORIZON = 455;

export type Pose = 'base' | 'happy' | 'wave' | 'drink' | 'heart';
export type Weights = Partial<Record<Pose, number>>;

const POSES: Pose[] = ['base', 'happy', 'wave', 'drink', 'heart'];

// The pose pictures are 646x780 and share one frame: his body is centred at x=314 and his
// bottom sits at y=774.
const PIC_W = 646;
const PIC_H = 780;
const PIC_CX = 314;
const PIC_BOTTOM = 774;

/** Gentle boat bob and roll, from the video's absolute frame so it stays continuous across scenes. */
export const bob = (f: number) => Math.sin(f / 19) * 5;
export const roll = (f: number) => Math.sin(f / 27) * 2.2;

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Cross-fade helper: weights for going from pose a to pose b between frames f0 and f1. */
export const fade = (frame: number, f0: number, f1: number, a: Pose, b: Pose): Weights => {
  const t = interpolate(frame, [f0, f1], [0, 1], clamp);
  return a === b ? { [a]: 1 } : { [a]: 1 - t, [b]: t };
};

export const Dino: React.FC<{
  x: number;
  y: number; // y of the boat's rim
  size?: number; // on-screen width of the picture
  rock?: number; // boat roll, degrees
  lean?: number; // Nailong's own tilt, degrees
  sx?: number;
  sy?: number;
  lift?: number;
  weights: Weights;
  children?: React.ReactNode; // drawn between Nailong and the front of the boat
}> = ({ x, y, size = 380, rock = 0, lean = 0, sx = 1, sy = 1, lift = 0, weights, children }) => {
  const k = size / PIC_W;
  const ph = PIC_H * k;
  return (
    <div style={{ position: 'absolute', left: x, top: y, rotate: `${rock}deg`, transformOrigin: '0 40px' }}>
      {/* inside of the boat, behind him */}
      <svg width={620} height={80} viewBox="-310 -40 620 80" style={{ position: 'absolute', left: -310, top: -40 }}>
        <ellipse cx={0} cy={2} rx={292} ry={26} fill="#5a3418" />
        <ellipse cx={0} cy={8} rx={270} ry={18} fill="#3d220f" />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: -PIC_CX * k,
          top: 58 - PIC_BOTTOM * k - lift,
          width: size,
          height: ph,
          transformOrigin: `${PIC_CX * k}px ${PIC_BOTTOM * k}px`,
          rotate: `${lean}deg`,
          scale: `${sx} ${sy}`,
        }}
      >
        {/* The strongest pose is drawn solid and the other fades in on top, so he never goes see-through
            mid cross-fade. Keys stay stable so the images don't reload when the order flips. */}
        {POSES.filter((p) => (weights[p] ?? 0) > 0.001)
          .sort((p, q) => (weights[q] ?? 0) - (weights[p] ?? 0))
          .map((p, i) => (
            <Img
              key={p}
              src={staticFile(`pose-${p}.webp`)}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: i === 0 ? 1 : weights[p], zIndex: i }}
            />
          ))}
      </div>
      {children}
      <BoatFront />
    </div>
  );
};

const BoatFront: React.FC = () => (
  <svg width={640} height={190} viewBox="-320 -10 640 190" style={{ position: 'absolute', left: -320, top: -10 }}>
    <defs>
      <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#d99a5e" />
        <stop offset="1" stopColor="#9a5f31" />
      </linearGradient>
    </defs>
    <path d="M-305 8 Q-285 150 -110 165 L110 165 Q285 150 305 8 Q0 40 -305 8 Z" fill="url(#hull)" stroke="#2f1b0d" strokeWidth={7} strokeLinejoin="round" />
    <path d="M-290 48 Q0 82 290 48" stroke="#7a4824" strokeWidth={3} fill="none" opacity={0.7} />
    <path d="M-262 98 Q0 128 262 98" stroke="#7a4824" strokeWidth={3} fill="none" opacity={0.7} />
    <path d="M-312 6 Q0 40 312 6" stroke="#f3c48c" strokeWidth={12} fill="none" strokeLinecap="round" />
    <path d="M-312 6 Q0 40 312 6" stroke="#2f1b0d" strokeWidth={3} fill="none" strokeLinecap="round" transform="translate(0 7)" opacity={0.5} />
    {[-220, -120, 0, 120, 220].map((px) => (
      <circle key={px} cx={px} cy={70 + Math.abs(px) * -0.03} r={4} fill="#5a3418" />
    ))}
  </svg>
);

export const Bottle: React.FC<{ x: number; y: number; rot?: number; scale?: number; level?: number; opacity?: number }> = ({
  x,
  y,
  rot = 0,
  scale = 1,
  level = 1,
  opacity = 1,
}) => (
  <svg
    width={110}
    height={170}
    viewBox="-55 -85 110 170"
    style={{ position: 'absolute', left: x - 55, top: y - 85, rotate: `${rot}deg`, scale: `${scale}`, opacity }}
  >
    <defs>
      <clipPath id="bottleBody">
        <rect x={-36} y={-30} width={72} height={104} rx={24} />
      </clipPath>
    </defs>
    <path d="M-12 -80 Q0 -96 12 -80 L14 -58 L-14 -58 Z" fill="#f4b99a" stroke="#3a2414" strokeWidth={4} />
    <rect x={-26} y={-60} width={52} height={22} rx={8} fill="#7cc4f2" stroke="#3a2414" strokeWidth={4} />
    <rect x={-36} y={-30} width={72} height={104} rx={24} fill="#eef6ff" />
    <rect clipPath="url(#bottleBody)" x={-36} y={74 - 104 * level} width={72} height={104} fill="#ffffff" />
    <rect x={-36} y={-30} width={72} height={104} rx={24} fill="none" stroke="#3a2414" strokeWidth={4} />
    <path d="M0 40 C-22 24 -18 6 -6 8 C-2 9 0 12 0 14 C0 12 2 9 6 8 C18 6 22 24 0 40 Z" fill="#f06b8f" stroke="#3a2414" strokeWidth={3} />
    <rect x={-26} y={-22} width={8} height={70} rx={4} fill="#ffffff" opacity={0.9} />
  </svg>
);

export const Heart: React.FC<{ x: number; y: number; size: number; color?: string; rot?: number; opacity?: number }> = ({
  x,
  y,
  size,
  color = '#ff7aa2',
  rot = 0,
  opacity = 1,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="-12 -11 24 22"
    style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, rotate: `${rot}deg`, opacity }}
  >
    <path d="M0 9 C-14 0 -10 -11 -3 -9 C-1 -8.5 0 -7 0 -6 C0 -7 1 -8.5 3 -9 C10 -11 14 0 0 9 Z" fill={color} stroke="#5b1730" strokeWidth={1.4} />
    <ellipse cx={-4.5} cy={-4} rx={2} ry={1.3} fill="#fff" opacity={0.7} />
  </svg>
);

/** A burst of hearts flying out from (x, y), starting at frame `at`. */
export const HeartBurst: React.FC<{ x: number; y: number; at: number; count?: number; seed?: string; spread?: number }> = ({
  x,
  y,
  at,
  count = 14,
  seed = 'burst',
  spread = 260,
}) => {
  const frame = useCurrentFrame();
  const t = frame - at;
  if (t < 0 || t > 60) return null;
  const colors = ['#ff7aa2', '#ffd23f', '#ff9ec0', '#ffffff', '#ff5d8f'];
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const a = random(`${seed}a${i}`) * Math.PI * 2;
        const d = spread * (0.45 + 0.55 * random(`${seed}d${i}`));
        const p = Easing.out(Easing.cubic)(Math.min(1, t / 32));
        return (
          <Heart
            key={i}
            x={x + Math.cos(a) * (90 + d * p)}
            y={y + Math.sin(a) * (90 + d * p) * 0.8 - t * 1.4}
            size={20 + 26 * random(`${seed}s${i}`)}
            color={colors[i % colors.length]}
            rot={(random(`${seed}r${i}`) - 0.5) * 60}
            opacity={interpolate(t, [0, 4, 40, 60], [0, 1, 1, 0], clamp)}
          />
        );
      })}
    </>
  );
};

/** Comic pop text: springs in, sits, fades out. */
export const Pop: React.FC<{
  text: string;
  x: number;
  y: number;
  at: number;
  dur?: number;
  size?: number;
  rot?: number;
  color?: string;
}> = ({ text, x, y, at, dur = 40, size = 56, rot = -6, color = '#ffffff' }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - at;
  if (t < 0 || t > dur) return null;
  const s = spring({ frame: t, fps, config: { damping: 9, stiffness: 180 } });
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        rotate: `${rot}deg`,
        scale: `${s}`,
        opacity: interpolate(t, [dur - 8, dur], [1, 0], clamp),
        fontFamily: COMIC,
        fontSize: size,
        color,
        letterSpacing: '0.03em',
        whiteSpace: 'nowrap',
        WebkitTextStroke: `${Math.max(3, size / 14)}px #1d1030`,
        paintOrder: 'stroke fill',
        textShadow: '0 5px 0 #1d1030',
        translate: `-50% ${-50 - t * 0.6}%`,
      }}
    >
      {text}
    </div>
  );
};

/** Music notes rising from around (x, y) between frames from..to. */
export const Notes: React.FC<{ x: number; y: number; from: number; to: number }> = ({ x, y, from, to }) => {
  const frame = useCurrentFrame();
  const colors = ['#ffd23f', '#ff8fb1', '#ffffff', '#9fd8ff'];
  return (
    <>
      {Array.from({ length: 12 }, (_, i) => {
        const born = from + i * ((to - from) / 12);
        const t = frame - born;
        if (t < 0 || t > 45) return null;
        const side = i % 2 ? 1 : -1;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x + side * (190 + 80 * random(`nx${i}`)) + Math.sin(t / 6 + i) * 14,
              top: y - t * 4.2 - 60 * random(`ny${i}`),
              fontSize: 40 + 18 * random(`ns${i}`),
              color: colors[i % colors.length],
              opacity: interpolate(t, [0, 6, 34, 45], [0, 1, 1, 0], clamp),
              rotate: `${side * 12}deg`,
              textShadow: '0 3px 0 rgba(20,10,40,0.5)',
              fontFamily: UI,
              fontWeight: 800,
            }}
          >
            {i % 3 === 0 ? '♫' : '♪'}
          </div>
        );
      })}
    </>
  );
};

/** Little twinkling sparkles around a point. */
export const Sparkles: React.FC<{ x: number; y: number; from: number; to: number; seed?: string; r?: number }> = ({
  x,
  y,
  from,
  to,
  seed = 'sp',
  r = 240,
}) => {
  const frame = useCurrentFrame();
  if (frame < from || frame > to) return null;
  return (
    <>
      {Array.from({ length: 10 }, (_, i) => {
        const a = random(`${seed}a${i}`) * Math.PI * 2;
        const d = r * (0.6 + 0.4 * random(`${seed}d${i}`));
        const tw = Math.max(0, Math.sin((frame - from) / 5 + i * 1.7));
        return (
          <svg
            key={i}
            width={30}
            height={30}
            viewBox="-10 -10 20 20"
            style={{ position: 'absolute', left: x + Math.cos(a) * d - 15, top: y + Math.sin(a) * d * 0.7 - 15, scale: `${tw}` }}
          >
            <path d="M0 -10 Q1.5 -1.5 10 0 Q1.5 1.5 0 10 Q-1.5 1.5 -10 0 Q-1.5 -1.5 0 -10 Z" fill="#fff6c8" />
          </svg>
        );
      })}
    </>
  );
};
