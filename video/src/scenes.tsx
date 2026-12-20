// The five beats of the promo. Each scene gets `start` (its first frame in the video) so the
// boat's bob stays continuous across cuts, and fades in from the pose the previous scene ended on.
import { Easing, Interactive, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Bottle, COMIC, Dino, Heart, HeartBurst, Notes, Pop, Sparkles, UI, bob, clamp, fade, roll } from './parts';

const X = 640;
const RIM = 548;
const startSchema = { start: { type: 'number', default: 0, description: 'First frame of this scene in the video', hiddenFromList: true, integer: true } } as const;

// ─── 1. he sails in
const IntroInner: React.FC<{ start: number }> = ({ start }) => {
  const t = useCurrentFrame();
  const f = start + t;
  const p = interpolate(t, [0, 70], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const blink = t >= 76 && t < 83;
  return (
    <>
      <Dino
        x={interpolate(p, [0, 1], [-380, X])}
        y={RIM + bob(f)}
        rock={roll(f) - 7 * (1 - p) * Math.sin(t / 5)}
        lean={-6 * (1 - p)}
        weights={blink ? { happy: 1 } : { base: 1 }}
      />
      <Pop text="Meet Nailong!" x={X} y={92} at={38} dur={52} size={74} rot={-4} color="#ffd23f" />
    </>
  );
};
export const Intro = Interactive.create({ Component: IntroInner, layout: 'absolute-fill', schema: startSchema });

// ─── 2. he waves hello
const HelloInner: React.FC<{ start: number }> = ({ start }) => {
  const t = useCurrentFrame();
  const f = start + t;
  return (
    <>
      <Sparkles x={X} y={300} from={4} to={72} seed="hello" r={260} />
      <Dino x={X} y={RIM + bob(f)} rock={roll(f)} lean={Math.sin(t / 4) * 3 * interpolate(t, [0, 10], [0, 1], clamp)} weights={fade(t, 0, 8, 'base', 'wave')} />
      <Pop text="hi hi~!" x={880} y={190} at={8} dur={62} size={70} rot={8} />
    </>
  );
};
export const Hello = Interactive.create({ Component: HelloInner, layout: 'absolute-fill', schema: startSchema });

// ─── 3. the milk bottle flies in and he drinks it
const SIP = { x: 706, y: 322 };
const GULPS = [48, 63, 78];
const MilkInner: React.FC<{ start: number }> = ({ start }) => {
  const t = useCurrentFrame();
  const f = start + t;
  const fly = interpolate(t, [8, 36], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const bx = interpolate(fly, [0, 1], [1380, SIP.x]);
  const by = interpolate(fly, [0, 1], [260, SIP.y]) - Math.sin(fly * Math.PI) * 140;
  const g = GULPS.reduce((m, at) => (t >= at ? Math.max(m, Math.exp(-(t - at) / 4)) : m), 0);
  const weights =
    t < 34 ? fade(t, 0, 8, 'wave', 'base') : t < 88 ? fade(t, 34, 42, 'base', 'drink') : fade(t, 88, 94, 'drink', 'happy');
  return (
    <>
      <HeartBurst x={X} y={300} at={88} count={16} seed="milk" spread={300} />
      <Dino
        x={X}
        y={RIM + bob(f)}
        rock={roll(f)}
        lean={t > 34 && t < 88 ? 2 : 0}
        lift={6 * g}
        sx={1 + 0.035 * g}
        sy={1 - 0.05 * g}
        weights={weights}
      />
      {t >= 6 && t < 44 ? (
        <Bottle x={bx} y={by} rot={interpolate(fly, [0, 1], [10, -58])} scale={0.8} opacity={interpolate(t, [36, 43], [1, 0], clamp)} />
      ) : null}
      <Pop text="milk!!" x={1010} y={170} at={10} dur={34} size={64} rot={7} />
      {GULPS.map((at, i) => (
        <Pop key={at} text="gulp" x={835 + i * 38} y={260 - i * 26} at={at} dur={14} size={50} rot={10} />
      ))}
      <Pop text="yummy~" x={930} y={170} at={90} dur={15} size={70} rot={-6} color="#ffb3c8" />
    </>
  );
};
export const Milk = Interactive.create({ Component: MilkInner, layout: 'absolute-fill', schema: startSchema });

// ─── 4. the wiggle dance, a spin and the finale
const FocusLines: React.FC<{ opacity: number; turn: number }> = ({ opacity, turn }) => (
  <svg width={1280} height={720} viewBox="-640 -360 1280 720" style={{ position: 'absolute', inset: 0, opacity }}>
    {Array.from({ length: 44 }, (_, i) => {
      const a = (i / 44) * Math.PI * 2 + turn;
      const w = 0.012 + 0.02 * random(`fl${i}`);
      const r0 = 330 + 80 * random(`fr${i}`);
      return (
        <path
          key={i}
          d={`M${Math.cos(a - w) * 900} ${Math.sin(a - w) * 900} L${Math.cos(a) * r0} ${Math.sin(a) * r0} L${Math.cos(a + w) * 900} ${Math.sin(a + w) * 900} Z`}
          fill="#fff6dc"
        />
      );
    })}
  </svg>
);

const DanceInner: React.FC<{ start: number }> = ({ start }) => {
  const t = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = start + t;
  const hop = t >= 2 && t < 14 ? Math.sin(((t - 2) / 12) * Math.PI) * 34 : 0;
  const wig = interpolate(t, [10, 16, 46, 52], [0, 1, 1, 0], clamp);
  const spinT = interpolate(t, [52, 68], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const tada = t >= 70 ? spring({ frame: t - 70, fps, config: { damping: 8, stiffness: 160 } }) : 0;
  const shake = t >= 70 && t < 84 ? (84 - t) / 14 : 0;
  const weights = t < 70 ? fade(t, 0, 6, 'happy', 'base') : fade(t, 70, 74, 'base', 'happy');
  return (
    <div style={{ position: 'absolute', inset: 0, translate: `${Math.sin(t * 2.3) * 9 * shake}px ${Math.cos(t * 2.9) * 7 * shake}px` }}>
      <FocusLines opacity={interpolate(t, [70, 74, 96, 105], [0, 0.55, 0.55, 0], clamp)} turn={t * 0.004} />
      <Notes x={X} y={360} from={4} to={92} />
      <HeartBurst x={X} y={320} at={72} count={20} seed="tada" spread={420} />
      <Dino
        x={X + Math.sin((t - 10) / 3.2) * 16 * wig}
        y={RIM + bob(f)}
        rock={roll(f) + Math.sin((t - 10) / 3.2) * 3 * wig}
        lean={Math.sin((t - 10) / 3.2) * 9 * wig}
        lift={hop + 12 * tada}
        sx={Math.cos(spinT * Math.PI * 2) * (1 + 0.08 * tada)}
        sy={1 + 0.08 * tada}
        weights={weights}
      />
      <Pop text="wiggle wiggle~" x={X} y={92} at={14} dur={36} size={58} rot={-4} />
      <Pop text="spin!" x={930} y={200} at={54} dur={16} size={64} rot={10} color="#9fd8ff" />
      <Pop text="I'm Nailong!!" x={X} y={104} at={72} dur={33} size={100} rot={-5} color="#ffd23f" />
    </div>
  );
};
export const Dance = Interactive.create({ Component: DanceInner, layout: 'absolute-fill', schema: startSchema });

// ─── 5. heart hug and the call to action
const OutroInner: React.FC<{ start: number; url: string }> = ({ start, url }) => {
  const t = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = start + t;
  const move = interpolate(t, [0, 22], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const inAt = (at: number) => spring({ frame: t - at, fps, config: { damping: 12, stiffness: 140 } });
  const dx = interpolate(move, [0, 1], [X, 900]);
  return (
    <>
      {Array.from({ length: 10 }, (_, i) => {
        const born = i * 7;
        const k = t - born;
        if (k < 0) return null;
        return (
          <Heart
            key={i}
            x={dx + (random(`oh${i}`) - 0.5) * 420 + Math.sin(k / 8 + i) * 12}
            y={460 - k * 3.2}
            size={22 + 22 * random(`os${i}`)}
            color={i % 2 ? '#ff7aa2' : '#ffb3c8'}
            opacity={interpolate(k, [0, 6, 50, 68], [0, 0.95, 0.95, 0], clamp)}
          />
        );
      })}
      <Dino x={dx} y={RIM + bob(f)} rock={roll(f)} size={interpolate(move, [0, 1], [380, 360])} weights={fade(t, 0, 8, 'happy', 'heart')} />
      <div style={{ position: 'absolute', left: 60, top: 150, width: 520, textAlign: 'center' }}>
        <div style={{ fontFamily: UI, fontWeight: 800, fontSize: 44, color: '#fff4dc', scale: `${inAt(10)}`, textShadow: '0 3px 0 rgba(20,10,40,0.6)' }}>
          Come play with
        </div>
        <div
          style={{
            fontFamily: COMIC,
            fontSize: 132,
            lineHeight: 1,
            color: '#ffd23f',
            WebkitTextStroke: '8px #1d1030',
            paintOrder: 'stroke fill',
            textShadow: '0 7px 0 #1d1030',
            scale: `${inAt(14)}`,
            rotate: '-4deg',
            margin: '6px 0 22px',
          }}
        >
          NAILONG
        </div>
        <div
          style={{
            display: 'inline-block',
            padding: '12px 26px',
            borderRadius: 999,
            background: '#ffd23f',
            border: '4px solid #1d1030',
            boxShadow: '0 6px 0 #1d1030',
            fontFamily: UI,
            fontWeight: 800,
            fontSize: 30,
            color: '#2b1606',
            scale: `${inAt(22)}`,
          }}
        >
          {url}
        </div>
        <div style={{ marginTop: 22, fontFamily: UI, fontWeight: 600, fontSize: 25, color: 'rgba(255,244,220,0.85)', opacity: interpolate(t, [28, 36], [0, 1], clamp) }}>
          tap him · make him dance · feed him milk
        </div>
      </div>
    </>
  );
};
export const Outro = Interactive.create({
  Component: OutroInner,
  layout: 'absolute-fill',
  schema: { ...startSchema, url: { type: 'string' as const, default: 'shiroe28.github.io/Nailong', description: 'Link shown at the end' } },
});
