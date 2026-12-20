// The moonlit sea behind everything, for the whole video.
import { AbsoluteFill, interpolate, random, useCurrentFrame } from 'remotion';
import { COMIC, H, HORIZON, W, clamp } from './parts';

const Cloud: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <svg width={260 * s} height={110 * s} viewBox="0 0 260 110" style={{ position: 'absolute', left: x, top: y }}>
    <g fill="#2a2f66" opacity={0.85}>
      <circle cx={70} cy={70} r={40} />
      <circle cx={120} cy={50} r={50} />
      <circle cx={180} cy={68} r={38} />
      <rect x={40} y={68} width={180} height={40} rx={20} />
    </g>
  </svg>
);

export const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const drift = frame * 0.35;
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(#0a0f33 0%, #1f2058 42%, #5b3b6e 58%, #8a5a6e 63%)' }}>
      {/* stars */}
      {Array.from({ length: 70 }, (_, i) => {
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(frame / (9 + 7 * random(`st${i}`)) + i));
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: random(`sx${i}`) * W,
              top: random(`sy${i}`) * (HORIZON - 60),
              width: 2 + 2.5 * random(`sr${i}`),
              height: 2 + 2.5 * random(`sr${i}`),
              borderRadius: '50%',
              background: '#fff8dc',
              opacity: tw,
            }}
          />
        );
      })}
      {/* moon */}
      <div style={{ position: 'absolute', left: 975, top: 70, width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,240,200,0.35), rgba(255,240,200,0) 65%)' }} />
      <div style={{ position: 'absolute', left: 1065, top: 160, width: 120, height: 120, borderRadius: '50%', background: 'radial-gradient(circle at 40% 38%, #fffbe8, #efe3bd 70%)', boxShadow: '0 0 60px 10px rgba(255,240,190,0.35)' }}>
        <div style={{ position: 'absolute', left: 30, top: 34, width: 22, height: 22, borderRadius: '50%', background: '#e2d3a6' }} />
        <div style={{ position: 'absolute', left: 66, top: 62, width: 16, height: 16, borderRadius: '50%', background: '#e2d3a6' }} />
      </div>
      <Cloud x={((80 + drift) % (W + 300)) - 260} y={60} s={1} />
      <Cloud x={((620 + drift * 0.7) % (W + 300)) - 260} y={130} s={0.8} />
      <Cloud x={((1000 + drift * 0.5) % (W + 300)) - 260} y={30} s={0.6} />
      {/* wordmark */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: HORIZON - 250,
          textAlign: 'center',
          fontFamily: COMIC,
          fontSize: 300,
          lineHeight: 1,
          letterSpacing: '0.02em',
          color: 'rgba(246,195,59,0.12)',
          WebkitTextStroke: '3px rgba(255,226,160,0.45)',
          opacity: interpolate(frame, [0, 20, 375, 390], [0, 1, 1, 0], clamp),
        }}
      >
        NAILONG
      </div>
      {/* sea */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: HORIZON, bottom: 0, background: 'linear-gradient(#26306f, #141a4a 45%, #0a0e2c)' }} />
      {/* moon path on the water */}
      {Array.from({ length: 16 }, (_, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: 1125 - (40 + i * 6) / 2 + Math.sin(frame / 10 + i) * 8,
            top: HORIZON + 8 + i * 15,
            width: 40 + i * 6,
            height: 3,
            borderRadius: 2,
            background: 'rgba(255,240,200,0.5)',
            opacity: 0.25 + 0.5 * Math.abs(Math.sin(frame / 14 + i * 0.8)),
          }}
        />
      ))}
      {/* wave lines */}
      {Array.from({ length: 5 }, (_, i) => {
        const y = HORIZON + 40 + i * 50;
        const shift = (frame * (1 + i * 0.4)) % 80;
        return (
          <svg key={i} width={W + 160} height={30} style={{ position: 'absolute', left: -80 - shift, top: y }} viewBox={`0 0 ${W + 160} 30`}>
            <path
              d={Array.from({ length: Math.ceil((W + 160) / 80) + 1 }, (_, k) => `${k === 0 ? 'M' : 'Q'}${k === 0 ? '0 15' : `${k * 80 - 40} ${i % 2 ? 5 : 25} ${k * 80} 15`}`).join(' ')}
              stroke="rgba(160,190,255,0.16)"
              strokeWidth={2.5}
              fill="none"
            />
          </svg>
        );
      })}
      <div style={{ position: 'absolute', left: 0, right: 0, top: H - 60, height: 60, background: 'linear-gradient(rgba(5,8,30,0), rgba(5,8,30,0.6))' }} />
    </AbsoluteFill>
  );
};
