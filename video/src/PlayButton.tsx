// The "Play with Nailong" button image used at the top of the README (rendered as a still PNG).
import { Img, staticFile } from 'remotion';
import { COMIC } from './parts';

export const PlayButton: React.FC = () => (
  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 26,
        height: 150,
        padding: '0 22px 0 14px',
        borderRadius: 999,
        background: 'linear-gradient(#ffe36b, #ffc928)',
        border: '7px solid #1d1030',
        boxShadow: '0 12px 0 #1d1030',
        marginBottom: 12,
      }}
    >
      <div style={{ width: 118, height: 118, borderRadius: '50%', overflow: 'hidden', border: '6px solid #1d1030', background: '#fff4dc' }}>
        <Img src={staticFile('nailong-face.webp')} style={{ width: '100%', height: '100%', objectFit: 'cover', scale: '1.45', translate: '0 8px' }} />
      </div>
      <div
        style={{
          fontFamily: COMIC,
          fontSize: 84,
          lineHeight: 1,
          letterSpacing: '0.03em',
          color: '#ffffff',
          WebkitTextStroke: '9px #1d1030',
          paintOrder: 'stroke fill',
          textShadow: '0 6px 0 #1d1030',
          whiteSpace: 'nowrap',
          paddingTop: 8,
        }}
      >
        PLAY WITH <span style={{ color: '#ff7aa2' }}>NAILONG</span>
      </div>
      <svg width={104} height={104} viewBox="-52 -52 104 104">
        <circle r={46} fill="#ff7aa2" stroke="#1d1030" strokeWidth={7} />
        <path d="M-12 -20 L22 0 L-12 20 Z" fill="#ffffff" stroke="#1d1030" strokeWidth={6} strokeLinejoin="round" />
      </svg>
    </div>
  </div>
);
