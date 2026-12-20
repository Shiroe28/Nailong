import { useEffect, useRef, useState } from 'react';

const fmt = n => Math.round(n).toLocaleString('en-US');

/** roll from the displayed score, even when rewards overlap */
function useRolling(value) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    const dur = Math.min(1400, 500 + Math.log10(Math.abs(value - a) + 10) * 110);
    let raf;
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - start) / dur));   // rAF stamps can predate start
      const e = 1 - Math.pow(1 - t, 4);
      const v = a + (value - a) * e;
      from.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

export default function Poster({ stats, bump, portrait, onReset }) {
  const shown = useRolling(stats.points);
  return (
    <aside className="poster" aria-label={`Nailong cuteness card. ${fmt(stats.points)} cuteness points`}>
      <div className="poster__paper">
        <p className="poster__title"><span lang="zh-Hans">最可爱</span> / CUTEST</p>
        <div className="poster__photo">
          {portrait ? <img src={portrait} alt="" width="280" height="280" /> : null}
        </div>
        <p className="poster__name">NAILONG · <span lang="zh-Hans">奶龙</span></p>
        <p className="poster__points" title="Cuteness points">
          <span className="poster__heart">♥</span>
          <span className="poster__num">{fmt(shown)}</span>
        </p>
        <p className="poster__stats">
          <span>{stats.giggle} giggles</span>
          <span>{stats.dance} dances</span>
          <span>{stats.milk} milk</span>
        </p>
        {bump && (
          <span key={bump.id} className="poster__bump" aria-hidden="true">+{fmt(bump.amount)}</span>
        )}
        <button type="button" className="poster__reset" onClick={onReset} aria-label="Reset cuteness points and stats" title="Reset cuteness points and stats">↺</button>
      </div>
    </aside>
  );
}
